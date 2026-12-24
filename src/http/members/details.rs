use axum::extract::{Path, State};

use super::domain::{DetailsResponse, MemberDetails};
use super::{MembersApi, sensitive_member};
use crate::grpc::{MembersAdminGrpcClient, MembersGrpcClient, error::UpstreamError};

#[utoipa::path(
    get,
    path = "/api/members/{member_id}",
    tag = "crate::http::members",
    params(("member_id" = i32, Path)),
    responses(DetailsResponse, UpstreamError),
)]
pub async fn details<MGC: MembersGrpcClient, MAGC: MembersAdminGrpcClient>(
    State(MembersApi {
        members_admin_grpc_client: client,
        timeout,
        ..
    }): State<MembersApi<MGC, MAGC>>,
    Path(member_id): Path<i32>,
) -> Result<DetailsResponse, UpstreamError> {
    if member_id <= 0 {
        return Err(UpstreamError::InvalidArgument);
    }

    let member = sensitive_member(client, timeout, member_id).await?;
    Ok(DetailsResponse::Success(MemberDetails::from(member)))
}

#[cfg(test)]
mod tests {
    use axum::{
        extract::Path,
        http::StatusCode,
        response::{IntoResponse, Response},
    };
    use std::time::Duration;

    use members_grpc_service::members::{self, admin::SensitiveMember};
    use tonic::Code;

    use crate::grpc::fake::{FakeAdmin, FakeMembers, Outcome, sent};
    use crate::http::members::test_support::{
        api, api_with_timeout, found, json_body, sensitive_member,
    };

    async fn details_reply(admin: FakeAdmin, member_id: i32) -> Response {
        super::details(api(admin), Path(member_id))
            .await
            .into_response()
    }

    #[tokio::test]
    async fn details_returns_full_record_with_admin_metadata() {
        let mut member = sensitive_member();
        member.linkedin_username = Some("person-linkedin".into());
        member.instagram_username = Some("person.photo".into());
        member.updated_at = Some("2020-01-01T00:00:00Z".parse().unwrap());
        member.career = Some("Engineer".into());
        member.company = Some("Acme".into());
        member.industry = Some("Technology".into());
        member.school = Some("Example University".into());
        member.grad_date = Some("Spring 2028".into());
        member.roles = Some(members::MemberRoles {
            values: vec![
                members::MemberRole::Mentor as i32,
                members::MemberRole::Donor as i32,
            ],
        });

        let admin = FakeAdmin {
            get_response: found(Some(member)),
            ..Default::default()
        };
        let response = details_reply(admin.clone(), 42).await;

        assert!(matches!(
            sent(&admin.get_requests)[0].identifier,
            Some(members::get_member_request::Identifier::MemberId(42))
        ));

        assert_eq!(response.status(), StatusCode::OK);
        let body = json_body(response).await;
        assert_eq!(body["member_id"], 42);
        assert_eq!(body["profile"], "private notes");
        assert_eq!(body["linkedin_username"], "person-linkedin");
        assert_eq!(body["instagram_username"], "person.photo");
        assert_eq!(body["career"], "Engineer");
        assert_eq!(body["company"], "Acme");
        assert_eq!(body["industry"], "Technology");
        assert_eq!(body["school"], "Example University");
        assert_eq!(body["grad_date"], "Spring 2028");
        assert_eq!(body["roles"], serde_json::json!(["mentor", "donor"]));
        assert_eq!(body["updated_at"], "2020-01-01T00:00:00Z");
        assert!(body.get("archived_at").is_none());
    }

    #[tokio::test]
    async fn details_handles_invalid_ids_missing_records_and_upstream_errors() {
        for id in [0, -1] {
            let response = details_reply(FakeAdmin::default(), id).await;
            assert_eq!(response.status(), StatusCode::BAD_REQUEST);
        }

        let response = details_reply(
            FakeAdmin {
                get_response: found(None),
                ..Default::default()
            },
            42,
        )
        .await;

        assert_eq!(response.status(), StatusCode::BAD_GATEWAY);

        for (code, expected) in [
            (Code::NotFound, StatusCode::NOT_FOUND),
            (Code::PermissionDenied, StatusCode::FORBIDDEN),
            (Code::Unavailable, StatusCode::SERVICE_UNAVAILABLE),
        ] {
            let response = details_reply(
                FakeAdmin {
                    get_response: Outcome::Fail(code),
                    ..Default::default()
                },
                42,
            )
            .await;

            assert_eq!(response.status(), expected);
            assert!(
                !json_body(response)
                    .await
                    .to_string()
                    .contains("private upstream detail")
            );
        }

        let response = super::details(
            api_with_timeout(
                FakeMembers::default(),
                FakeAdmin {
                    get_response: Outcome::Hang,
                    ..Default::default()
                },
                Duration::from_millis(1),
            ),
            Path(42),
        )
        .await
        .into_response();

        assert_eq!(response.status(), StatusCode::GATEWAY_TIMEOUT);
    }

    #[tokio::test]
    async fn details_serializes_every_role_and_handles_missing_timestamps() {
        for (values, expected) in [
            (
                Some(vec![
                    members::MemberRole::Board as i32,
                    members::MemberRole::Mentor as i32,
                    members::MemberRole::Mentee as i32,
                    members::MemberRole::Donor as i32,
                    members::MemberRole::Volunteer as i32,
                    members::MemberRole::Googler as i32,
                    members::MemberRole::RecruitmentLead as i32,
                ]),
                serde_json::json!([
                    "board",
                    "mentor",
                    "mentee",
                    "donor",
                    "volunteer",
                    "googler",
                    "recruitment_lead"
                ]),
            ),
            (
                Some(vec![members::MemberRole::Unspecified as i32, i32::MAX]),
                serde_json::Value::Null,
            ),
            (Some(vec![]), serde_json::Value::Null),
            (None, serde_json::Value::Null),
        ] {
            let admin = FakeAdmin {
                get_response: found(Some(SensitiveMember {
                    roles: values.map(|values| members::MemberRoles { values }),
                    ..sensitive_member()
                })),
                ..Default::default()
            };
            let response = details_reply(admin, 42).await;

            assert_eq!(response.status(), StatusCode::OK);
            let body = json_body(response).await;
            assert_eq!(body["roles"], expected);
            assert_eq!(body["updated_at"], "");
        }
    }
}
