use axum::{
    Json,
    extract::{Path, State, rejection::JsonRejection},
};

use super::domain::{MemberUpdate, UpdateResponse};
use super::{MembersApi, sensitive_member};
use crate::{
    grpc::{self, MembersAdminGrpcClient, MembersGrpcClient, error::UpstreamError},
    metrics::GrpcMethod,
};

#[utoipa::path(
    put,
    path = "/api/members/{member_id}",
    tag = "crate::http::members",
    params(("member_id" = i32, Path)),
    request_body = MemberUpdate,
    responses(UpdateResponse, UpstreamError),
)]
pub async fn update<MGC: MembersGrpcClient, MAGC: MembersAdminGrpcClient>(
    State(MembersApi {
        members_admin_grpc_client: client,
        timeout,
        ..
    }): State<MembersApi<MGC, MAGC>>,
    Path(member_id): Path<i32>,
    body: Result<Json<MemberUpdate>, JsonRejection>,
) -> Result<UpdateResponse, UpstreamError> {
    let Json(body) = body.map_err(|_| UpstreamError::InvalidArgument)?;
    let expected = body.expected_updated_at.clone();
    let request = body.into_request(member_id)?;

    let current = sensitive_member(client.clone(), timeout, member_id).await?;
    if current
        .updated_at
        .as_ref()
        .map(ToString::to_string)
        .as_deref()
        != Some(expected.as_str())
    {
        return Err(UpstreamError::Conflict);
    }

    let mut client = client;
    let member = grpc::call(
        GrpcMethod::UpdateMember,
        timeout,
        request,
        |request| async { client.update_member(request).await },
    )
    .await?
    .member
    .ok_or(UpstreamError::Failed)?;

    Ok(UpdateResponse::Success(member.into()))
}

#[cfg(test)]
mod tests {

    use axum::{
        Json,
        body::Body,
        extract::{FromRequest, Path, rejection::JsonRejection},
        http::{Request, StatusCode},
        response::{IntoResponse, Response},
    };

    use crate::http::members::domain::MemberUpdate;
    use members_grpc_service::members::{
        self,
        admin::{GetSensitiveMemberResponse, SensitiveMember, UpdateMemberResponse},
    };
    use tonic::Code;

    use crate::grpc::fake::{FakeAdmin, Outcome, sent};
    use crate::http::members::test_support::{api, found, json_body, sensitive_member, updated};

    fn current(updated_at: &str) -> Outcome<GetSensitiveMemberResponse> {
        found(Some(SensitiveMember {
            updated_at: Some(updated_at.parse().unwrap()),
            ..sensitive_member()
        }))
    }

    async fn update_reply(
        admin: FakeAdmin,
        body: Result<Json<MemberUpdate>, JsonRejection>,
    ) -> Response {
        super::update(api(admin), Path(42), body)
            .await
            .into_response()
    }

    async fn update_body(input: serde_json::Value) -> Result<Json<MemberUpdate>, JsonRejection> {
        let request = Request::builder()
            .header("content-type", "application/json")
            .body(Body::from(input.to_string()))
            .unwrap();

        Json::from_request(request, &()).await
    }

    #[tokio::test]
    async fn update_validates_all_fields_before_calling_upstream() {
        for (field, value) in [
            ("email", "bad"),
            ("first_name", " "),
            ("last_name", " "),
            ("joined_at", "2020-01-01T00:00:00Z"),
            ("joined_at", "2999-01-01T00:00:00Z"),
            ("linkedin_username", "https://linkedin.com/in/person"),
            ("instagram_username", "@person"),
            ("roles", "unknown"),
            ("discord_id", "abc"),
            ("discord_username", "person"),
        ] {
            let mut input = serde_json::json!({ "expected_updated_at": "2020-01-01T00:00:00Z", "email": "person@example.com", "first_name": "First", "last_name": "Last" });
            input[field] = value.into();

            let response = update_reply(FakeAdmin::default(), update_body(input).await).await;

            assert_eq!(
                response.status(),
                StatusCode::BAD_REQUEST,
                "{field}={value}"
            );
        }
    }

    #[tokio::test]
    async fn update_preserves_omitted_fields_and_clears_explicit_nulls() {
        for clear in [false, true] {
            let mut input = serde_json::json!({ "expected_updated_at": "2020-01-01T00:00:00Z", "email": "person@example.com", "first_name": "First", "last_name": "Last" });

            if clear {
                for field in [
                    "discord_id",
                    "discord_username",
                    "linkedin_username",
                    "instagram_username",
                    "career",
                    "company",
                    "industry",
                    "school",
                    "grad_date",
                    "profile",
                    "roles",
                ] {
                    input[field] = serde_json::Value::Null;
                }
            }

            let admin = FakeAdmin {
                get_response: current("2020-01-01T00:00:00Z"),
                update_response: updated(),
                ..Default::default()
            };
            let response = update_reply(admin.clone(), update_body(input).await).await;

            assert_eq!(response.status(), StatusCode::OK);

            let input = sent(&admin.update_requests).remove(0);
            let expected = clear.then_some("");

            for field in [
                input.discord_id,
                input.discord_username,
                input.linkedin_username,
                input.instagram_username,
                input.career,
                input.company,
                input.industry,
                input.school,
                input.grad_date,
                input.profile,
            ] {
                assert_eq!(field.as_deref(), expected);
            }

            assert_eq!(input.roles, clear.then(members::MemberRoles::default));
            assert!(input.joined_at.is_none());
        }
    }

    #[tokio::test]
    async fn checked_update_rejects_stale_versions_without_writing() {
        let admin = FakeAdmin {
            get_response: current("2020-01-02T00:00:00Z"),
            ..Default::default()
        };
        let response = update_reply(
            admin,
            update_body(serde_json::json!({
                "expected_updated_at": "2020-01-01T00:00:00Z", "first_name": "Changed"
            }))
            .await,
        )
        .await;

        assert_eq!(response.status(), StatusCode::CONFLICT);
        assert!(
            json_body(response).await["error"]
                .as_str()
                .unwrap()
                .contains("member changed")
        );
    }

    #[tokio::test]
    async fn checked_update_allows_unrelated_edits_to_incomplete_discord_records() {
        let admin = FakeAdmin {
            get_response: found(Some(SensitiveMember {
                updated_at: Some("2020-01-01T00:00:00Z".parse().unwrap()),
                discord_username: None,
                ..sensitive_member()
            })),
            update_response: updated(),
            ..Default::default()
        };
        let response = update_reply(
            admin.clone(),
            update_body(serde_json::json!({
                "expected_updated_at": "2020-01-01T00:00:00Z", "first_name": "Changed"
            }))
            .await,
        )
        .await;

        assert_eq!(response.status(), StatusCode::OK);

        let input = sent(&admin.update_requests).remove(0);
        assert_eq!(input.first_name.as_deref(), Some("Changed"));
        assert!(input.email.is_none());
        assert!(input.last_name.is_none());
        assert!(input.discord_id.is_none());
        assert!(input.discord_username.is_none());
        assert!(input.roles.is_none());
        assert!(input.joined_at.is_none());
    }

    #[tokio::test]
    async fn checked_update_requires_version_and_stops_when_read_fails() {
        for input in [
            serde_json::json!({ "first_name": "Changed" }),
            serde_json::json!({ "expected_updated_at": "", "first_name": "Changed" }),
        ] {
            let response = update_reply(FakeAdmin::default(), update_body(input).await).await;

            assert_eq!(response.status(), StatusCode::BAD_REQUEST);
        }

        let response = update_reply(
            FakeAdmin {
                get_response: Outcome::Fail(Code::Unavailable),
                ..Default::default()
            },
            update_body(serde_json::json!({ "expected_updated_at": "2020-01-01T00:00:00Z", "first_name": "Changed" })).await,
        )
        .await;

        assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
    }

    #[tokio::test]
    async fn checked_update_stops_on_missing_member_or_version() {
        for missing_member in [true, false] {
            let admin = FakeAdmin {
                get_response: found((!missing_member).then(sensitive_member)),
                ..Default::default()
            };
            let response = update_reply(
                admin.clone(),
                update_body(serde_json::json!({
                    "expected_updated_at": "2020-01-01T00:00:00Z", "first_name": "Changed"
                }))
                .await,
            )
            .await;

            assert!(matches!(
                sent(&admin.get_requests)[0].identifier,
                Some(members::get_member_request::Identifier::MemberId(42))
            ));
            assert_eq!(
                response.status(),
                if missing_member {
                    StatusCode::BAD_GATEWAY
                } else {
                    StatusCode::CONFLICT
                }
            );
        }
    }

    #[tokio::test(start_paused = true)]
    async fn checked_update_read_timeout_prevents_writes() {
        let response = update_reply(
            FakeAdmin {
                get_response: Outcome::Hang,
                ..Default::default()
            },
            update_body(serde_json::json!({ "expected_updated_at": "2020-01-01T00:00:00Z" })).await,
        )
        .await;

        assert_eq!(response.status(), StatusCode::GATEWAY_TIMEOUT);
        assert_eq!(
            json_body(response).await,
            serde_json::json!({"error": "upstream timeout"})
        );
    }

    #[tokio::test]
    async fn update_reads_current_version_then_writes_trimmed_changes() {
        let admin = FakeAdmin {
            get_response: current("2020-01-01T00:00:00Z"),
            update_response: Outcome::Reply(UpdateMemberResponse {
                member: Some(SensitiveMember {
                    first_name: "Changed".into(),
                    ..sensitive_member()
                }),
            }),
            ..Default::default()
        };
        let response = update_reply(
            admin.clone(),
            update_body(serde_json::json!({
                "expected_updated_at": "2020-01-01T00:00:00Z", "first_name": " Changed "
            }))
            .await,
        )
        .await;

        assert_eq!(sent(&admin.get_requests).len(), 1);
        let input = sent(&admin.update_requests).remove(0);
        assert_eq!(input.member_id, 42);
        assert_eq!(input.first_name.as_deref(), Some("Changed"));
        assert!(input.email.is_none());
        assert!(input.joined_at.is_none());

        assert_eq!(response.status(), StatusCode::OK);
        let body = json_body(response).await;
        assert_eq!(body["member_id"], 42);
        assert_eq!(body["first_name"], "Changed");
        assert!(body.get("profile").is_none());
    }

    #[tokio::test]
    async fn update_maps_missing_member_and_write_errors() {
        for (update, status) in [
            (
                Outcome::Reply(UpdateMemberResponse { member: None }),
                StatusCode::BAD_GATEWAY,
            ),
            (Outcome::Fail(Code::AlreadyExists), StatusCode::CONFLICT),
        ] {
            let admin = FakeAdmin {
                get_response: current("2020-01-01T00:00:00Z"),
                update_response: update,
                ..Default::default()
            };
            let response = update_reply(
                admin,
                update_body(serde_json::json!({
                    "expected_updated_at": "2020-01-01T00:00:00Z", "first_name": "First"
                }))
                .await,
            )
            .await;

            assert_eq!(response.status(), status);
        }
    }
}
