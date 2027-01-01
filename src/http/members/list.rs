use axum::extract::State;
use axum_extra::extract::{Query, QueryRejection};
use members_grpc_service::members::admin;
use serde::Deserialize;

use super::MembersApi;
use super::domain::{Gender, ListResponse, Member, MemberList, MemberRole};
use crate::{
    grpc::{self, MembersAdminGrpcClient, error::UpstreamError},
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
    /// Returns only members whose company is Google (case-insensitive).
    #[serde(default)]
    googler: bool,
    /// Earliest birth year to include (inclusive).
    #[serde(default)]
    min_birth_year: Option<i32>,
    /// Latest birth year to include (inclusive).
    #[serde(default)]
    max_birth_year: Option<i32>,
    /// Comma-separated genders. Returns members whose gender is one of them.
    #[serde(default)]
    genders: String,
    /// Careers, one per repeated parameter. Returns members whose career is one of them.
    #[serde(default)]
    careers: Vec<String>,
}

const GOOGLE: &str = "Google";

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
pub async fn list<MAGC: MembersAdminGrpcClient>(
    State(MembersApi {
        members_admin_grpc_client: mut client,
        timeout,
        ..
    }): State<MembersApi<MAGC>>,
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

    if let (Some(min), Some(max)) = (query.min_birth_year, query.max_birth_year)
        && min > max
    {
        return Err(UpstreamError::InvalidArgument);
    }

    let genders = if query.genders.is_empty() {
        Vec::new()
    } else {
        query
            .genders
            .split(',')
            .map(|gender| {
                gender
                    .parse::<Gender>()
                    .map(i32::from)
                    .map_err(|_| UpstreamError::InvalidArgument)
            })
            .collect::<Result<Vec<_>, _>>()?
    };

    let careers = query
        .careers
        .iter()
        .map(|career| career.trim())
        .filter(|career| !career.is_empty())
        .map(str::to_owned)
        .collect();

    let companies = if query.googler {
        vec![GOOGLE.to_owned()]
    } else {
        Vec::new()
    };

    let response = grpc::call(
        GrpcMethod::ListSensitiveMembers,
        timeout,
        admin::ListSensitiveMembersRequest {
            query: query.query.trim().to_owned(),
            roles,
            careers,
            companies,
            min_birth_year: query.min_birth_year,
            max_birth_year: query.max_birth_year,
            genders,
            page: query.page,
            page_size,
            ..Default::default()
        },
        |request| async { client.list_sensitive_members(request).await },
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
        http::{StatusCode, Uri},
        response::{IntoResponse, Response},
    };
    use axum_extra::extract::{Query, QueryRejection};
    use members_grpc_service::members::{self, admin};
    use std::time::Duration;

    use crate::grpc::error::UpstreamError;
    use crate::grpc::fake::{FakeAdmin, Outcome, sent};
    use crate::http::members::test_support::{
        UPSTREAM_ERRORS, api_with_timeout, json_body, sensitive_member,
    };

    fn page(ids: &[i32]) -> Outcome<admin::ListSensitiveMembersResponse> {
        Outcome::Reply(admin::ListSensitiveMembersResponse {
            members: ids
                .iter()
                .map(|&member_id| admin::SensitiveMember {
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
        page: Outcome<admin::ListSensitiveMembersResponse>,
        query: Result<Query<super::MemberListQuery>, QueryRejection>,
    ) -> Response {
        super::list(
            api_with_timeout(
                FakeAdmin {
                    list_response: page,
                    ..Default::default()
                },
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
        let client = FakeAdmin {
            list_response: Outcome::Reply(admin::ListSensitiveMembersResponse {
                members: vec![admin::SensitiveMember {
                    member_id: 42,
                    ..Default::default()
                }],
                total: 1000,
                matching_total: 25,
                pages: 3,
                has_next_page: true,
                page: 2,
                ..Default::default()
            }),
            ..Default::default()
        };
        let response = super::list(
            api_with_timeout(client.clone(), Duration::from_secs(1)),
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
            (
                "recruitment_lead",
                vec![members::MemberRole::RecruitmentLead],
            ),
            (
                "donor,volunteer",
                vec![members::MemberRole::Donor, members::MemberRole::Volunteer],
            ),
        ] {
            let client = FakeAdmin {
                list_response: page(&[42]),
                ..Default::default()
            };
            let uri = format!("/api/members?roles={roles}");
            let response = super::list(
                api_with_timeout(client.clone(), Duration::from_secs(1)),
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
    async fn googler_filter_searches_by_company_alongside_roles() {
        let lead = members::MemberRole::RecruitmentLead as i32;

        for (params, companies, roles) in [
            ("", vec![], vec![]),
            ("googler=false", vec![], vec![]),
            ("googler=true", vec!["Google"], vec![]),
            (
                "googler=true&roles=recruitment_lead",
                vec!["Google"],
                vec![lead],
            ),
        ] {
            let client = FakeAdmin {
                list_response: page(&[42]),
                ..Default::default()
            };
            let response = super::list(
                api_with_timeout(client.clone(), Duration::from_secs(1)),
                Query::try_from_uri(&format!("/api/members?{params}").parse::<Uri>().unwrap()),
            )
            .await
            .into_response();

            assert_eq!(response.status(), StatusCode::OK);

            let requests = sent(&client.list_requests);
            assert_eq!(requests[0].companies, companies, "{params}");
            assert_eq!(requests[0].roles, roles, "{params}");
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
            "roles=googler",
            "googler=maybe",
            "roles=donor,unknown",
        ] {
            let client = FakeAdmin::default();
            let result = super::list(
                api_with_timeout(client.clone(), Duration::from_secs(1)),
                Query::try_from_uri(&format!("/api/members?{query}").parse::<Uri>().unwrap()),
            )
            .await;
            assert!(matches!(result, Err(UpstreamError::InvalidArgument)));
            assert_eq!(
                sent(&client.list_requests),
                [] as [admin::ListSensitiveMembersRequest; 0]
            );
        }
    }

    #[tokio::test]
    async fn paginated_search_obeys_deadline() {
        let client = FakeAdmin {
            list_response: Outcome::Hang,
            ..Default::default()
        };
        let result = super::list(
            api_with_timeout(client.clone(), Duration::from_millis(1)),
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

    #[tokio::test]
    async fn list_returns_birth_year_and_gender_without_profile() {
        let response = list_reply(
            Outcome::Reply(admin::ListSensitiveMembersResponse {
                members: vec![admin::SensitiveMember {
                    birth_year: Some(1998),
                    gender: Some(admin::Gender::NonBinary as i32),
                    ..sensitive_member()
                }],
                ..Default::default()
            }),
            member_list_query(""),
        )
        .await;

        assert_eq!(response.status(), StatusCode::OK);
        let member = &json_body(response).await["members"][0];
        assert_eq!(member["birth_year"], 1998);
        assert_eq!(member["gender"], "non_binary");
        assert!(member.get("profile").is_none());
    }

    #[tokio::test]
    async fn forwards_birth_year_and_gender_filters() {
        use admin::Gender::{Female, Male, NonBinary, Other};

        for (params, min, max, genders) in [
            ("", None, None, vec![]),
            ("min_birth_year=1990", Some(1990), None, vec![]),
            ("max_birth_year=2005", None, Some(2005), vec![]),
            (
                "min_birth_year=2000&max_birth_year=2000&genders=male,female,non_binary,other",
                Some(2000),
                Some(2000),
                vec![Male, Female, NonBinary, Other],
            ),
        ] {
            let client = FakeAdmin {
                list_response: page(&[42]),
                ..Default::default()
            };
            let response = super::list(
                api_with_timeout(client.clone(), Duration::from_secs(1)),
                Query::try_from_uri(&format!("/api/members?{params}").parse::<Uri>().unwrap()),
            )
            .await
            .into_response();

            assert_eq!(response.status(), StatusCode::OK);

            let requests = sent(&client.list_requests);
            assert_eq!(requests[0].min_birth_year, min);
            assert_eq!(requests[0].max_birth_year, max);
            assert_eq!(
                requests[0].genders,
                genders.into_iter().map(|g| g as i32).collect::<Vec<_>>()
            );
        }
    }

    #[tokio::test]
    async fn forwards_trimmed_career_filters_and_drops_blank_ones() {
        for (params, careers) in [
            ("", vec![]),
            ("careers=", vec![]),
            ("careers=Designer", vec!["Designer"]),
            (
                "careers=%20Engineer%2C%20Senior%20&careers=%20&careers=Designer",
                vec!["Engineer, Senior", "Designer"],
            ),
        ] {
            let client = FakeAdmin {
                list_response: page(&[42]),
                ..Default::default()
            };
            let response = super::list(
                api_with_timeout(client.clone(), Duration::from_secs(1)),
                Query::try_from_uri(&format!("/api/members?{params}").parse::<Uri>().unwrap()),
            )
            .await
            .into_response();

            assert_eq!(response.status(), StatusCode::OK);
            assert_eq!(sent(&client.list_requests)[0].careers, careers, "{params}");
        }
    }

    #[tokio::test]
    async fn rejects_invalid_birth_year_and_gender_filters_before_calling_upstream() {
        for params in [
            "genders=unknown",
            "genders=female,unknown",
            "genders=unspecified",
            "min_birth_year=abc",
            "max_birth_year=1990.5",
            "min_birth_year=2000&max_birth_year=1990",
        ] {
            let client = FakeAdmin::default();
            let result = super::list(
                api_with_timeout(client.clone(), Duration::from_secs(1)),
                Query::try_from_uri(&format!("/api/members?{params}").parse::<Uri>().unwrap()),
            )
            .await;

            assert!(
                matches!(result, Err(UpstreamError::InvalidArgument)),
                "{params}"
            );
            assert!(sent(&client.list_requests).is_empty(), "{params}");
        }
    }
}
