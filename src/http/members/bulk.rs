use std::collections::BTreeMap;

use axum::{
    Json,
    extract::{State, rejection::JsonRejection},
};
use members_grpc_service::members::admin::{BulkMemberOperationsRequest, CreateMemberRequest};

use super::MembersApi;
use super::domain::{BulkMembers, BulkOutcome, BulkResult, BulkResults};
use crate::{
    grpc::{self, MembersAdminGrpcClient, MembersGrpcClient, error::UpstreamError},
    metrics::GrpcMethod,
};

#[utoipa::path(
    post,
    path = "/api/members/bulk",
    tag = "crate::http::members",
    request_body = BulkMembers,
    responses((status = 200, body = BulkResults), UpstreamError),
)]
pub async fn bulk_import<MGC: MembersGrpcClient, MAGC: MembersAdminGrpcClient>(
    State(MembersApi {
        members_admin_grpc_client: mut client,
        members_admin_grpc_bulk_import_timeout,
        ..
    }): State<MembersApi<MGC, MAGC>>,
    body: Result<Json<BulkMembers>, JsonRejection>,
) -> Result<Json<BulkResults>, UpstreamError> {
    let Json(BulkMembers { members, mode }) = body.map_err(|_| UpstreamError::InvalidArgument)?;

    if members.is_empty() || members.len() > 1000 {
        return Err(UpstreamError::InvalidArgument);
    }

    let mut results = Vec::with_capacity(members.len());
    let mut operations = Vec::new();
    let mut indices = Vec::new();

    for (index, member) in members.into_iter().enumerate() {
        match CreateMemberRequest::try_from(member) {
            Ok(request) => {
                indices.push(index);
                operations.push(mode.operation(request));
            }
            Err(_) => results.push(BulkResult {
                index,
                outcome: BulkOutcome::Failed {
                    error: "Invalid member fields".into(),
                },
            }),
        }
    }

    if !operations.is_empty() {
        let response = grpc::call(
            GrpcMethod::BulkMemberOperations,
            members_admin_grpc_bulk_import_timeout,
            BulkMemberOperationsRequest { operations },
            |request| async { client.bulk_member_operations(request).await },
        )
        .await?;

        let mut outcomes_by_operation_position: BTreeMap<_, _> = response
            .results
            .into_iter()
            .map(|row| (row.index as usize, row.outcome))
            .collect();

        results.extend(indices.into_iter().enumerate().map(|(position, index)| {
            BulkResult {
                index,
                outcome: outcomes_by_operation_position
                    .remove(&position)
                    .flatten()
                    .into(),
            }
        }));
    }

    results.sort_by_key(|row| row.index);
    Ok(Json(BulkResults { results }))
}

#[cfg(test)]
mod tests {
    use axum::{
        Json,
        body::Body,
        http::{Request, StatusCode},
        response::IntoResponse,
    };
    use members_grpc_service::members::{
        self,
        admin::{BulkMemberOperationsResponse, SensitiveMember},
    };
    use std::time::Duration;

    use crate::http::members::MembersApi;

    use crate::grpc::fake::{FakeAdmin, FakeMembers, Outcome, sent};
    use crate::http::members::test_support::{api, json_body, sensitive_member};

    fn bulk_outcome() -> Outcome<BulkMemberOperationsResponse> {
        use members::admin::{
            MemberCreated, MemberOperationFailed, MemberOperationResult, member_operation_result,
        };

        Outcome::Reply(BulkMemberOperationsResponse {
            results: vec![
                MemberOperationResult {
                    index: 1,
                    outcome: Some(member_operation_result::Outcome::Failed(
                        MemberOperationFailed {
                            error: "Duplicate email".into(),
                        },
                    )),
                },
                MemberOperationResult {
                    index: 0,
                    outcome: Some(member_operation_result::Outcome::Created(MemberCreated {
                        member: Some(sensitive_member()),
                    })),
                },
            ],
        })
    }

    fn mixed_bulk_outcomes() -> BulkMemberOperationsResponse {
        use members::admin::{
            MemberCreated, MemberOperationFailed, MemberOperationResult, MemberUnchanged,
            MemberUpdated, member_operation_result,
        };

        let updated = SensitiveMember {
            member_id: 7,
            career: Some("Engineer".into()),
            ..sensitive_member()
        };
        BulkMemberOperationsResponse {
            results: vec![
                MemberOperationResult {
                    index: 0,
                    outcome: Some(member_operation_result::Outcome::Updated(MemberUpdated {
                        before: Some(sensitive_member()),
                        after: Some(updated),
                        changed_fields: None,
                    })),
                },
                MemberOperationResult {
                    index: 1,
                    outcome: Some(member_operation_result::Outcome::Unchanged(
                        MemberUnchanged {
                            member: Some(sensitive_member()),
                        },
                    )),
                },
                MemberOperationResult {
                    index: 2,
                    outcome: Some(member_operation_result::Outcome::Created(MemberCreated {
                        member: Some(SensitiveMember {
                            member_id: 8,
                            ..sensitive_member()
                        }),
                    })),
                },
                MemberOperationResult {
                    index: 3,
                    outcome: Some(member_operation_result::Outcome::Failed(
                        MemberOperationFailed {
                            error: "Duplicate LinkedIn".into(),
                        },
                    )),
                },
            ],
        }
    }

    #[tokio::test]
    async fn bulk_import_sends_create_operations_and_maps_indexed_results() {
        let admin = FakeAdmin {
            bulk_response: bulk_outcome(),
            ..Default::default()
        };
        let body = serde_json::from_value(serde_json::json!({ "members": [
        { "email": "person@example.com", "first_name": "A", "last_name": "B" },
        { "email": "person@example.com", "first_name": "A", "last_name": "B" }
    ] }))
        .unwrap();

        let response = super::bulk_import(api(admin.clone()), Ok(Json(body)))
            .await
            .into_response();

        let operations = sent(&admin.bulk_requests).remove(0).operations;
        assert_eq!(operations.len(), 2);
        for operation in operations {
            assert!(matches!(
                operation.operation,
                Some(members::admin::member_operation::Operation::Create(_))
            ));
        }

        assert_eq!(response.status(), StatusCode::OK);
        let body = json_body(response).await;
        assert_eq!(body["results"][0]["index"], 0);
        assert_eq!(body["results"][0]["outcome"], "created");
        assert_eq!(body["results"][0]["member"]["member_id"], 42);
        assert_eq!(
            body["results"][1],
            serde_json::json!({ "index": 1, "outcome": "failed", "error": "Duplicate email" })
        );
    }

    #[tokio::test]
    async fn bulk_upsert_sends_upserts_without_blank_fields_and_maps_each_outcome() {
        use members::admin::member_operation::Operation;

        let admin = FakeAdmin {
            bulk_response: Outcome::Reply(mixed_bulk_outcomes()),
            ..Default::default()
        };
        let body = serde_json::from_value(serde_json::json!({ "mode": "upsert", "members": [
            { "email": " ", "first_name": "No", "last_name": "Email" },
            { "email": "person@example.com", "first_name": "A", "last_name": "B", "career": "Engineer", "company": " ", "industry": " " },
            { "email": "person@example.com", "first_name": "First", "last_name": "Last" },
            { "email": "new@example.com", "first_name": "N", "last_name": "M" },
            { "email": "taken@example.com", "first_name": "T", "last_name": "U" }
        ] }))
        .unwrap();

        let response = super::bulk_import(api(admin.clone()), Ok(Json(body)))
            .await
            .into_response();

        let operations = sent(&admin.bulk_requests).remove(0).operations;
        assert_eq!(
            operations.len(),
            4,
            "the invalid first row is not sent, so each CSV index is one past its operation position"
        );
        let Some(Operation::Upsert(upsert)) = &operations[0].operation else {
            panic!("expected an upsert operation");
        };
        let member = upsert.member.as_ref().unwrap();
        assert_eq!(member.career.as_deref(), Some("Engineer"));
        assert_eq!(
            member.company, None,
            "blank fields must not clear stored values"
        );
        assert_eq!(
            member.industry, None,
            "blank fields must not clear stored values"
        );
        assert_eq!(member.profile, None);
        assert!(
            operations
                .iter()
                .all(|operation| matches!(operation.operation, Some(Operation::Upsert(_))))
        );

        assert_eq!(response.status(), StatusCode::OK);
        let body = json_body(response).await;
        let summary: Vec<_> = body["results"]
            .as_array()
            .unwrap()
            .iter()
            .map(|row| {
                (
                    row["index"].as_u64().unwrap(),
                    row["outcome"].as_str().unwrap(),
                    row["member"]["member_id"].as_i64(),
                    row["error"].as_str(),
                )
            })
            .collect();
        assert_eq!(
            summary,
            [
                (0, "failed", None, Some("Invalid member fields")),
                (1, "updated", Some(7), None),
                (2, "unchanged", Some(42), None),
                (3, "created", Some(8), None),
                (4, "failed", None, Some("Duplicate LinkedIn")),
            ]
        );
        assert_eq!(body["results"][1]["member"]["career"], "Engineer");
    }

    #[tokio::test]
    async fn bulk_rejects_an_unknown_mode_before_calling_upstream() {
        use tower::ServiceExt;

        let admin = FakeAdmin::default();
        let router = MembersApi::new(
            FakeMembers::default(),
            admin.clone(),
            Duration::from_secs(1),
            Duration::from_secs(15),
        )
        .router::<()>();
        let body = serde_json::json!({ "mode": "replace", "members": [
            { "email": "person@example.com", "first_name": "A", "last_name": "B" }
        ] });

        let response = router
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/members/bulk")
                    .header("content-type", "application/json")
                    .body(Body::from(body.to_string()))
                    .unwrap(),
            )
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::BAD_REQUEST);
        assert_eq!(
            sent(&admin.bulk_requests),
            [] as [members_grpc_service::members::admin::BulkMemberOperationsRequest; 0]
        );
    }

    #[tokio::test]
    async fn bulk_route_enforces_the_encoded_request_limit() {
        use tower::ServiceExt;

        const LIMIT: usize = 2 * 1024 * 1024;

        let router = MembersApi::new(
            FakeMembers::default(),
            FakeAdmin {
                bulk_response: bulk_outcome(),
                ..Default::default()
            },
            Duration::from_secs(1),
            Duration::from_secs(15),
        )
        .router::<()>();
        let body = serde_json::json!({ "members": [
        { "email": "first@example.com", "first_name": "A", "last_name": "B", "profile": "x".repeat(1024 * 1024 - 200) },
        { "email": "second@example.com", "first_name": "C", "last_name": "D" },
    ] }).to_string();

        for (size, status) in [
            (body.len(), StatusCode::OK),
            (LIMIT, StatusCode::OK),
            (LIMIT + 1, StatusCode::BAD_REQUEST),
        ] {
            let mut padded_body = body.clone();
            padded_body.extend(std::iter::repeat_n(' ', size - body.len()));

            let response = router
                .clone()
                .oneshot(
                    Request::builder()
                        .method("POST")
                        .uri("/members/bulk")
                        .header("content-type", "application/json")
                        .body(Body::from(padded_body))
                        .unwrap(),
                )
                .await
                .unwrap();

            assert_eq!(response.status(), status, "request size: {size}");
        }
    }
}
