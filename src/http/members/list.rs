use axum::extract::{Query, State, rejection::QueryRejection};
use members_grpc_service::members::{self};
use serde::Deserialize;

use super::MembersApi;
use super::domain::{ListResponse, Member, MemberList, MemberRole};
use crate::{
    grpc::{self, MembersAdminGrpcClient, MembersGrpcClient, error::UpstreamError},
    metrics::GrpcMethod,
};

#[derive(Deserialize, utoipa::IntoParams)]
#[into_params(parameter_in = Query)]
pub struct MemberListQuery {
    /// Case-insensitive prefix on name, email, Discord id, Discord username, Instagram, `LinkedIn`, and member id.
    #[serde(default)]
    query: String,
    #[serde(default = "default_page")]
    page: u32,
    #[serde(default = "default_page_size")]
    page_size: u32,
    /// Comma-separated roles. Returns members that have at least one of them.
    #[serde(default)]
    roles: String,
}

fn default_page() -> u32 {
    1
}

fn default_page_size() -> u32 {
    10
}

#[utoipa::path(
    get,
    path = "/api/members",
    tag = "crate::http::members",
    params(MemberListQuery),
    responses(ListResponse, UpstreamError)
)]
pub async fn list<MGC: MembersGrpcClient, MAGC: MembersAdminGrpcClient>(
    State(MembersApi {
        members_grpc_client: mut client,
        timeout,
        ..
    }): State<MembersApi<MGC, MAGC>>,
    query: Result<Query<MemberListQuery>, QueryRejection>,
) -> Result<ListResponse, UpstreamError> {
    let Query(query) = query.map_err(|_| UpstreamError::InvalidArgument)?;

    if query.page == 0 || !(1..=100).contains(&query.page_size) || query.query.trim().len() > 256 {
        return Err(UpstreamError::InvalidArgument);
    }

    let page_size = i32::try_from(query.page_size).map_err(|_| UpstreamError::InvalidArgument)?;

    let roles = if query.roles.is_empty() {
        Vec::new()
    } else {
        query
            .roles
            .split(',')
            .map(|role| {
                role.parse::<MemberRole>()
                    .map(i32::from)
                    .map_err(|_| UpstreamError::InvalidArgument)
            })
            .collect::<Result<Vec<_>, _>>()?
    };

    let response = grpc::call(
        GrpcMethod::ListMembers,
        timeout,
        members::ListMembersRequest {
            query: query.query.trim().to_owned(),
            roles,
            page: query.page,
            page_size,
            ..Default::default()
        },
        |request| async { client.list_members(request).await },
    )
    .await?;

    Ok(ListResponse::Success(MemberList {
        members: response.members.into_iter().map(Member::from).collect(),
        total: response.total,
        matching_total: response.matching_total,
        pages: response.pages,
        has_next_page: response.has_next_page,
        page: response.page,
        page_size: query.page_size,
    }))
}

#[cfg(test)]
mod tests {
    use axum::{
        extract::{Query, rejection::QueryRejection},
        http::{StatusCode, Uri},
        response::{IntoResponse, Response},
    };
    use members_grpc_service::members::{self};
    use std::time::Duration;

    use crate::grpc::error::UpstreamError;
    use crate::grpc::fake::{FakeAdmin, FakeMembers, Outcome, sent};
    use crate::http::members::test_support::{
        UPSTREAM_ERRORS, api_with_timeout, json_body, sensitive_member,
    };

    fn page(ids: &[i32]) -> Outcome<members::ListMembersResponse> {
        Outcome::Reply(members::ListMembersResponse {
            members: ids
                .iter()
                .map(|&member_id| members::Member {
                    member_id,
                    joined_at: sensitive_member().joined_at,
                    ..Default::default()
                })
                .collect(),
            total: ids.len() as u64,
            matching_total: ids.len() as u64,
            pages: u64::from(!ids.is_empty()),
            has_next_page: false,
            page: 1,
            ..Default::default()
        })
    }

    async fn list_reply(
        page: Outcome<members::ListMembersResponse>,
        query: Result<Query<super::MemberListQuery>, QueryRejection>,
    ) -> Response {
        super::list(
            api_with_timeout(
                FakeMembers::pages([page]),
                FakeAdmin::default(),
                Duration::from_secs(1),
            ),
            query,
        )
        .await
        .into_response()
    }

    fn member_list_query(query: &str) -> Result<Query<super::MemberListQuery>, QueryRejection> {
        use std::fmt::Write;

        let mut encoded = String::new();
        for byte in query.bytes() {
            match byte {
                b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'.' | b'_' => {
                    encoded.push(char::from(byte));
                }
                _ => {
                    let _ = write!(encoded, "%{byte:02X}");
                }
            }
        }
        let uri = format!("/api/members?query={encoded}");
        Query::try_from_uri(&uri.parse::<Uri>().unwrap())
    }

    #[tokio::test]
    async fn list_returns_members_and_total_as_json() {
        let response = list_reply(page(&[42]), member_list_query("")).await;

        assert_eq!(response.status(), StatusCode::OK);
        let body = json_body(response).await;
        assert_eq!(body["total"], 1);
        assert_eq!(body["members"][0]["member_id"], 42);
        assert_eq!(body["members"][0]["joined_at"], "2026-10-24T12:00:00Z");
    }

    #[tokio::test]
    async fn forwards_one_search_page_without_collecting_or_filtering() {
        let client = FakeMembers::pages([Outcome::Reply(members::ListMembersResponse {
            members: vec![members::Member {
                member_id: 42,
                ..Default::default()
            }],
            total: 1000,
            matching_total: 25,
            pages: 3,
            has_next_page: true,
            page: 2,
            ..Default::default()
        })]);
        let response = super::list(
            api_with_timeout(client.clone(), FakeAdmin::default(), Duration::from_secs(1)),
            Query::try_from_uri(
                &"/api/members?query=%20alice%20&page=2&page_size=10&roles=mentor,board"
                    .parse::<Uri>()
                    .unwrap(),
            ),
        )
        .await
        .unwrap()
        .into_response();
        let requests = sent(&client.list_requests);
        assert_eq!(requests.len(), 1);
        assert_eq!(requests[0].query, "alice");
        assert_eq!(requests[0].page, 2);
        assert_eq!(requests[0].page_size, 10);
        assert_eq!(
            requests[0].roles,
            [
                members::MemberRole::Mentor as i32,
                members::MemberRole::Board as i32
            ]
        );
        let body = json_body(response).await;
        assert_eq!(body["members"][0]["member_id"], 42);
        assert_eq!(body["total"], 1000);
        assert_eq!(body["matching_total"], 25);
        assert_eq!(body["pages"], 3);
        assert_eq!(body["hasNextPage"], true);
        assert_eq!(body["page"], 2);
    }

    #[tokio::test]
    async fn forwards_every_role_filter() {
        for (roles, expected) in [
            ("board", vec![members::MemberRole::Board]),
            ("mentor", vec![members::MemberRole::Mentor]),
            ("mentee", vec![members::MemberRole::Mentee]),
            ("donor", vec![members::MemberRole::Donor]),
            ("volunteer", vec![members::MemberRole::Volunteer]),
            ("googler", vec![members::MemberRole::Googler]),
            (
                "recruitment_lead",
                vec![members::MemberRole::RecruitmentLead],
            ),
            (
                "mentor,googler,recruitment_lead",
                vec![
                    members::MemberRole::Mentor,
                    members::MemberRole::Googler,
                    members::MemberRole::RecruitmentLead,
                ],
            ),
            (
                "donor,volunteer",
                vec![members::MemberRole::Donor, members::MemberRole::Volunteer],
            ),
        ] {
            let client = FakeMembers::pages([page(&[42])]);
            let uri = format!("/api/members?roles={roles}");
            let response = super::list(
                api_with_timeout(client.clone(), FakeAdmin::default(), Duration::from_secs(1)),
                Query::try_from_uri(&uri.parse::<Uri>().unwrap()),
            )
            .await
            .into_response();

            assert_eq!(response.status(), StatusCode::OK);

            let expected: Vec<_> = expected.into_iter().map(|role| role as i32).collect();
            assert_eq!(sent(&client.list_requests)[0].roles, expected);
        }
    }

    #[tokio::test]
    async fn rejects_invalid_pagination_before_calling_upstream() {
        for query in [
            "page=0",
            "page=-1",
            "page_size=0",
            "page_size=101",
            "roles=unknown",
            "roles=donor,unknown",
        ] {
            let client = FakeMembers::default();
            let result = super::list(
                api_with_timeout(client.clone(), FakeAdmin::default(), Duration::from_secs(1)),
                Query::try_from_uri(&format!("/api/members?{query}").parse::<Uri>().unwrap()),
            )
            .await;
            assert!(matches!(result, Err(UpstreamError::InvalidArgument)));
            assert_eq!(
                sent(&client.list_requests),
                [] as [members_grpc_service::members::ListMembersRequest; 0]
            );
        }
    }

    #[tokio::test]
    async fn paginated_search_obeys_deadline() {
        let client = FakeMembers::pages([Outcome::Hang]);
        let result = super::list(
            api_with_timeout(
                client.clone(),
                FakeAdmin::default(),
                Duration::from_millis(1),
            ),
            member_list_query(""),
        )
        .await;
        assert!(matches!(result, Err(UpstreamError::Timeout)));
        assert_eq!(sent(&client.list_requests).len(), 1);
    }

    #[tokio::test]
    async fn list_preserves_upstream_error_statuses_without_leaking_details() {
        for (code, expected, message) in UPSTREAM_ERRORS {
            let response = list_reply(Outcome::Fail(code), member_list_query("")).await;

            assert_eq!(response.status(), expected);
            assert_eq!(
                json_body(response).await,
                serde_json::json!({"error":message})
            );
        }
    }
}
