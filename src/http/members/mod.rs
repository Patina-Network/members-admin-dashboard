pub mod archive;
pub mod bulk;
pub mod create;
pub mod details;
pub mod domain;
pub mod list;
pub mod update;

#[cfg(test)]
mod test_support;

use std::time::Duration;

use axum::{
    Router,
    extract::DefaultBodyLimit,
    routing::{get, post},
};
use members_grpc_service::members::{self, admin::SensitiveMember};

use crate::{
    grpc::{self, MembersAdminGrpcClient, error::UpstreamError},
    metrics::GrpcMethod,
};

#[derive(Clone)]
pub struct MembersApi<MAGC: MembersAdminGrpcClient> {
    members_admin_grpc_client: MAGC,
    timeout: Duration,
    members_admin_grpc_bulk_import_timeout: Duration,
}

impl<MAGC: MembersAdminGrpcClient> MembersApi<MAGC> {
    pub fn new(
        members_admin_grpc_client: MAGC,
        timeout: Duration,
        members_admin_grpc_bulk_import_timeout: Duration,
    ) -> Self {
        Self {
            members_admin_grpc_client,
            timeout,
            members_admin_grpc_bulk_import_timeout,
        }
    }

    pub fn router<S: Clone + Send + Sync + 'static>(self) -> Router<S> {
        Router::new()
            .route(
                "/members",
                get(list::list::<MAGC>).post(create::create::<MAGC>),
            )
            .route(
                "/members/bulk",
                post(bulk::bulk_import::<MAGC>).layer(DefaultBodyLimit::max(2 * 1024 * 1024)),
            )
            .route("/members/archive", post(archive::archive_many::<MAGC>))
            .route(
                "/members/{member_id}",
                get(details::details::<MAGC>).put(update::update::<MAGC>),
            )
            .with_state(self)
    }
}

async fn sensitive_member<MAGC: MembersAdminGrpcClient>(
    mut client: MAGC,
    timeout: Duration,
    member_id: i32,
) -> Result<SensitiveMember, UpstreamError> {
    grpc::call(
        GrpcMethod::GetSensitiveMember,
        timeout,
        members::GetMemberRequest {
            identifier: Some(members::get_member_request::Identifier::MemberId(member_id)),
        },
        |request| async { client.get_sensitive_member(request).await },
    )
    .await?
    .member
    .ok_or(UpstreamError::Failed)
}
