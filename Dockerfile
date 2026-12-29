FROM lukemathwalker/cargo-chef:0.1.78-rust-1.99-bookworm AS chef
WORKDIR /src/app
COPY .cargo/config.toml .cargo/config.toml

FROM chef AS planner
COPY Cargo.toml Cargo.lock ./
COPY src/ src/
RUN cargo chef prepare --recipe-path recipe.json

# Release dependencies, shared by the schema export and the server build.
# Only invalidated when the dependencies change, so they come from the layer cache.
FROM chef AS deps
COPY --from=planner /src/app/recipe.json recipe.json
RUN cargo chef cook --locked --release --recipe-path recipe.json

FROM deps AS schema
COPY Cargo.toml Cargo.lock ./
COPY src/ src/
RUN mkdir -p frontend/dist
RUN cargo run --locked --release --bin export-openapi > /openapi.json \
    && rm -rf target

FROM node:22-bookworm AS frontend
WORKDIR /src/app/frontend
COPY frontend/package.json frontend/pnpm-lock.yaml ./
RUN corepack enable && pnpm install --frozen-lockfile
COPY frontend/ ./
COPY --from=schema /openapi.json ./openapi.json
RUN pnpm exec openapi-ts && pnpm exec vite build

FROM deps AS rust-build
COPY Cargo.toml Cargo.lock ./
COPY src/ src/
COPY --from=frontend /src/app/frontend/dist frontend/dist
# Drop target/ in the same layer so the cached layer holds only the binary, not the build output.
RUN cargo build --locked --release --bin members-admin-dashboard \
    && cp target/release/members-admin-dashboard /server \
    && rm -rf target

FROM gcr.io/distroless/cc-debian12:nonroot AS rust
WORKDIR /app
COPY --from=rust-build /server /app/server
ENV HTTP_PORT=8080
EXPOSE 8080
USER 65532:65532
ENTRYPOINT ["/app/server"]
