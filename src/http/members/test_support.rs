use crate::grpc::fake::{FakeAdmin, FakeMembers, Outcome};
use crate::http::members::MembersApi;
use axum::{extract::State, http::StatusCode, response::Response};
use http_body_util::BodyExt;
use members_grpc_service::members::admin::{
    CreateMemberResponse, GetSensitiveMemberResponse, SensitiveMember, UpdateMemberResponse,
};
use std::time::Duration;
use tonic::Code;

pub(super) type Api = State<MembersApi<FakeMembers, FakeAdmin>>;

pub(super) fn api_with_timeout(members: FakeMembers, admin: FakeAdmin, timeout: Duration) -> Api {
    State(MembersApi::new(
        members,
        admin,
        timeout,
        Duration::from_secs(15),
    ))
}

pub(super) fn api(admin: FakeAdmin) -> Api {
    api_with_timeout(FakeMembers::default(), admin, Duration::from_secs(1))
}

pub(super) fn sensitive_member() -> SensitiveMember {
    SensitiveMember {
        member_id: 42,
        email: "person@example.com".into(),
        first_name: "First".into(),
        last_name: "Last".into(),
        joined_at: Some("2026-10-24T12:00:00Z".parse().unwrap()),
        discord_id: Some("123".into()),
        discord_username: Some("person".into()),
        profile: Some("private notes".into()),
        ..Default::default()
    }
}

pub(super) fn found(member: Option<SensitiveMember>) -> Outcome<GetSensitiveMemberResponse> {
    Outcome::Reply(GetSensitiveMemberResponse { member })
}

pub(super) fn created() -> Outcome<CreateMemberResponse> {
    Outcome::Reply(CreateMemberResponse {
        member: Some(sensitive_member()),
    })
}

pub(super) fn updated() -> Outcome<UpdateMemberResponse> {
    Outcome::Reply(UpdateMemberResponse {
        member: Some(sensitive_member()),
    })
}

pub(super) async fn json_body(response: Response) -> serde_json::Value {
    serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).unwrap()
}

pub(super) const UPSTREAM_ERRORS: [(Code, StatusCode, &str); 4] = [
    (Code::AlreadyExists, StatusCode::CONFLICT, "already exists"),
    (
        Code::PermissionDenied,
        StatusCode::FORBIDDEN,
        "permission denied",
    ),
    (
        Code::Unavailable,
        StatusCode::SERVICE_UNAVAILABLE,
        "service unavailable",
    ),
    (
        Code::DeadlineExceeded,
        StatusCode::GATEWAY_TIMEOUT,
        "upstream timeout",
    ),
];
