use axum::{
    Json,
    extract::{State, rejection::JsonRejection},
};

use super::MembersApi;
use super::domain::{CreateResponse, NewMember};
use crate::{
    grpc::{self, MembersAdminGrpcClient, MembersGrpcClient, error::UpstreamError},
    metrics::GrpcMethod,
};

#[utoipa::path(
    post,
    path = "/api/members",
    tag = "crate::http::members",
    request_body = NewMember,
    responses(CreateResponse, UpstreamError),
)]
pub async fn create<MGC: MembersGrpcClient, MAGC: MembersAdminGrpcClient>(
    State(MembersApi {
        members_admin_grpc_client: mut client,
        timeout,
        ..
    }): State<MembersApi<MGC, MAGC>>,
    body: Result<Json<NewMember>, JsonRejection>,
) -> Result<CreateResponse, UpstreamError> {
    let Json(body) = body.map_err(|_| UpstreamError::InvalidArgument)?;

    let member = grpc::call(
        GrpcMethod::CreateMember,
        timeout,
        body.try_into()?,
        |request| async { client.create_member(request).await },
    )
    .await?
    .member
    .ok_or(UpstreamError::Failed)?;

    Ok(CreateResponse::Created(member.into()))
}

#[cfg(test)]
mod tests {

    use axum::{
        Json,
        body::Body,
        extract::{FromRequest, rejection::JsonRejection},
        http::{Request, StatusCode},
        response::{IntoResponse, Response},
    };

    use members_grpc_service::members::admin::CreateMemberResponse;

    use crate::http::members::domain::NewMember;

    use crate::grpc::fake::{FakeAdmin, Outcome, sent};
    use crate::http::members::test_support::{UPSTREAM_ERRORS, api, created, json_body};

    async fn create_reply(
        body: Result<Json<NewMember>, JsonRejection>,
        create_response: Outcome<CreateMemberResponse>,
    ) -> (Response, FakeAdmin) {
        let admin = FakeAdmin {
            create_response,
            ..Default::default()
        };
        let response = super::create(api(admin.clone()), body)
            .await
            .into_response();
        (response, admin)
    }

    async fn request_body(body: &str) -> Result<Json<NewMember>, JsonRejection> {
        let request = Request::builder()
            .header("content-type", "application/json")
            .body(Body::from(body.to_owned()))
            .unwrap();

        Json::from_request(request, &()).await
    }

    const VALID_MEMBER: &str =
        r#"{"email":" person@example.com ","first_name":" First ","last_name":" Last "}"#;

    #[tokio::test]
    async fn create_sends_normalized_fields_and_admin_metadata_and_returns_created_member() {
        let (response, admin) = create_reply(request_body(VALID_MEMBER).await, created()).await;

        let sent = sent(&admin.create_requests);
        assert_eq!(sent.len(), 1);
        assert_eq!(sent[0].email, "person@example.com");
        assert_eq!(sent[0].first_name, "First");
        assert_eq!(sent[0].last_name, "Last");

        assert_eq!(response.status(), StatusCode::CREATED);
        assert_eq!(response.headers()["content-type"], "application/json");
        assert_eq!(
            json_body(response).await,
            serde_json::json!({
                "member_id":42, "email":"person@example.com", "first_name":"First", "last_name":"Last",
                "joined_at":"2026-10-24T12:00:00Z", "discord_id":"123", "discord_username":"person"
            })
        );
    }

    #[tokio::test]
    async fn create_forwards_extra_fields_and_keeps_profile_notes_separate_from_admin_metadata() {
        let body = request_body(
            r#"{
        "email":"person@example.com", "first_name":"First", "last_name":"Last",
        "linkedin_username":" person-linkedin ", "instagram_username":" person.instagram ",
        "career":" Engineer ", "company":" Acme ", "industry":" Technology ",
        "school":" Example University ", "grad_date":" Spring 2028 ", "profile":" Private notes "
    }"#,
        )
        .await;

        let (response, admin) = create_reply(body, created()).await;

        let sent = sent(&admin.create_requests);
        let input = &sent[0];
        assert_eq!(input.linkedin_username.as_deref(), Some("person-linkedin"));
        assert_eq!(
            input.instagram_username.as_deref(),
            Some("person.instagram")
        );
        assert_eq!(input.career.as_deref(), Some("Engineer"));
        assert_eq!(input.company.as_deref(), Some("Acme"));
        assert_eq!(input.industry.as_deref(), Some("Technology"));
        assert_eq!(input.school.as_deref(), Some("Example University"));
        assert_eq!(input.grad_date.as_deref(), Some("Spring 2028"));
        assert_eq!(input.profile.as_deref(), Some("Private notes"));

        assert_eq!(response.status(), StatusCode::CREATED);
        assert!(json_body(response).await.get("profile").is_none());
    }

    #[tokio::test]
    async fn create_rejects_malformed_or_invalid_input() {
        for body in [
            "{",
            "{}",
            r#"{"email":" ","first_name":"First","last_name":"Last"}"#,
        ] {
            let (response, _) = create_reply(request_body(body).await, Outcome::Unexpected).await;

            assert_eq!(response.status(), StatusCode::BAD_REQUEST);
            assert_eq!(
                json_body(response).await,
                serde_json::json!({"error":"invalid request"})
            );
        }
    }

    #[tokio::test]
    async fn create_rejects_a_successful_rpc_without_a_member() {
        let (response, _) = create_reply(
            request_body(VALID_MEMBER).await,
            Outcome::Reply(CreateMemberResponse { member: None }),
        )
        .await;

        assert_eq!(response.status(), StatusCode::BAD_GATEWAY);
        assert_eq!(
            json_body(response).await,
            serde_json::json!({"error":"upstream request failed"})
        );
    }

    #[tokio::test]
    async fn create_preserves_upstream_error_statuses_without_leaking_details() {
        for (code, expected, message) in UPSTREAM_ERRORS {
            let response = create_reply(request_body(VALID_MEMBER).await, Outcome::Fail(code))
                .await
                .0;

            assert_eq!(response.status(), expected);
            assert_eq!(
                json_body(response).await,
                serde_json::json!({"error":message})
            );
        }
    }
}
