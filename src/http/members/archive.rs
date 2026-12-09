use std::collections::BTreeMap;

use axum::{
    Json,
    extract::{State, rejection::JsonRejection},
};
use members_grpc_service::members::admin::{
    ArchiveMemberRequest, BulkMemberOperationsRequest, MemberArchived, MemberOperation,
    MemberOperationFailed, member_operation::Operation, member_operation_result::Outcome,
};

use super::MembersApi;
use super::domain::{ArchiveFailure, ArchiveMembers, ArchiveResults};
use crate::{
    grpc::{self, MembersAdminGrpcClient, MembersGrpcClient, error::UpstreamError},
    metrics::GrpcMethod,
};

#[utoipa::path(
    post,
    path = "/api/members/archive",
    tag = "crate::http::members",
    request_body = ArchiveMembers,
    responses((status = 200, body = ArchiveResults), UpstreamError),
)]
pub async fn archive_many<MGC: MembersGrpcClient, MAGC: MembersAdminGrpcClient>(
    State(MembersApi {
        members_admin_grpc_client: mut client,
        members_admin_grpc_bulk_import_timeout,
        ..
    }): State<MembersApi<MGC, MAGC>>,
    body: Result<Json<ArchiveMembers>, JsonRejection>,
) -> Result<Json<ArchiveResults>, UpstreamError> {
    let Json(ArchiveMembers { mut member_ids }) =
        body.map_err(|_| UpstreamError::InvalidArgument)?;

    member_ids.sort_unstable();
    member_ids.dedup();

    if member_ids.is_empty() || member_ids.len() > 1000 || member_ids.iter().any(|&id| id <= 0) {
        return Err(UpstreamError::InvalidArgument);
    }

    let operations = member_ids
        .iter()
        .map(|&member_id| MemberOperation {
            operation: Some(Operation::Archive(ArchiveMemberRequest { member_id })),
        })
        .collect();

    let response = grpc::call(
        GrpcMethod::BulkMemberOperations,
        members_admin_grpc_bulk_import_timeout,
        BulkMemberOperationsRequest { operations },
        |request| async { client.bulk_member_operations(request).await },
    )
    .await?;

    let mut outcomes: BTreeMap<_, _> = response
        .results
        .into_iter()
        .map(|row| (row.index as usize, row.outcome))
        .collect();

    let mut results = ArchiveResults::default();
    for (position, member_id) in member_ids.into_iter().enumerate() {
        match outcomes.remove(&position).flatten() {
            Some(Outcome::Archived(MemberArchived { member: Some(_) }) | Outcome::Unchanged(_)) => {
                results.archived.push(member_id);
            }
            Some(Outcome::Failed(MemberOperationFailed { error })) => {
                results.failed.push(ArchiveFailure { member_id, error });
            }
            _ => results.failed.push(ArchiveFailure {
                member_id,
                error: "Could not confirm. Try again.".into(),
            }),
        }
    }

    Ok(Json(results))
}

#[cfg(test)]
mod tests {
    use axum::{Json, http::StatusCode, response::IntoResponse};
    use members_grpc_service::members::{self, admin::BulkMemberOperationsResponse};
    use std::time::Duration;
    use tonic::Code;

    use crate::grpc::fake::{FakeAdmin, Outcome, sent};
    use crate::http::members::test_support::{api, json_body, sensitive_member};

    #[tokio::test]
    async fn archive_many_sends_unique_archive_operations_and_reports_each_id() {
        use members::admin::{
            MemberArchived, MemberOperationFailed, MemberOperationResult, MemberUnchanged,
            member_operation::Operation, member_operation_result,
        };

        let admin = FakeAdmin {
            bulk_response: Outcome::Reply(BulkMemberOperationsResponse {
                results: vec![
                    MemberOperationResult {
                        index: 0,
                        outcome: Some(member_operation_result::Outcome::Archived(MemberArchived {
                            member: Some(sensitive_member()),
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
                        outcome: Some(member_operation_result::Outcome::Failed(
                            MemberOperationFailed {
                                error: "NotFound: member not found".into(),
                            },
                        )),
                    },
                    MemberOperationResult {
                        index: 3,
                        outcome: Some(member_operation_result::Outcome::Archived(MemberArchived {
                            member: None,
                        })),
                    },
                ],
            }),
            ..Default::default()
        };
        let body =
            serde_json::from_value(serde_json::json!({ "member_ids": [9, 3, 7, 3, 12, 15] }))
                .unwrap();

        let response = super::archive_many(api(admin.clone()), Ok(Json(body)))
            .await
            .into_response();

        let sent_ids: Vec<_> = sent(&admin.bulk_requests)
            .remove(0)
            .operations
            .into_iter()
            .map(|operation| match operation.operation {
                Some(Operation::Archive(archive)) => archive.member_id,
                _ => panic!("expected an archive operation"),
            })
            .collect();
        assert_eq!(sent_ids, [3, 7, 9, 12, 15]);

        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(
            json_body(response).await,
            serde_json::json!({
                "archived": [3, 7],
                "failed": [
                    { "member_id": 9, "error": "NotFound: member not found" },
                    { "member_id": 12, "error": "Could not confirm. Try again." },
                    { "member_id": 15, "error": "Could not confirm. Try again." },
                ],
            })
        );
    }

    #[tokio::test]
    async fn archive_many_rejects_invalid_lists_and_maps_upstream_errors() {
        let too_many: Vec<i32> = (1..=1001).collect();
        for member_ids in [
            serde_json::json!([]),
            serde_json::json!([1, 0]),
            serde_json::json!([-1]),
            serde_json::json!(too_many),
        ] {
            let admin = FakeAdmin::default();
            let body =
                serde_json::from_value(serde_json::json!({ "member_ids": member_ids })).unwrap();

            let response = super::archive_many(api(admin.clone()), Ok(Json(body)))
                .await
                .into_response();

            assert_eq!(response.status(), StatusCode::BAD_REQUEST);
            assert_eq!(
                sent(&admin.bulk_requests),
                [] as [members_grpc_service::members::admin::BulkMemberOperationsRequest; 0]
            );
        }

        let admin = FakeAdmin {
            bulk_response: Outcome::Fail(Code::Unavailable),
            ..Default::default()
        };
        let body = serde_json::from_value(serde_json::json!({ "member_ids": [1] })).unwrap();

        let response = super::archive_many(api(admin), Ok(Json(body)))
            .await
            .into_response();

        assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
    }

    #[tokio::test(start_paused = true)]
    async fn archive_many_uses_the_bulk_timeout_instead_of_the_general_one() {
        let admin = FakeAdmin {
            bulk_response: Outcome::Hang,
            ..Default::default()
        };
        let body = serde_json::from_value(serde_json::json!({ "member_ids": [1] })).unwrap();

        let started = tokio::time::Instant::now();
        let response = super::archive_many(api(admin), Ok(Json(body)))
            .await
            .into_response();

        assert_eq!(started.elapsed(), Duration::from_secs(15));
        assert_eq!(response.status(), StatusCode::GATEWAY_TIMEOUT);
    }
}
