# AGENTS.md

members-admin-dashboard is a React UI (`frontend/`) served by a Rust HTTP backend (`src/`). The backend calls the members admin service through a generated gRPC client. It does not run a gRPC server or connect to the members database. CI scripts live in `.ci/scripts/`; workflows and composite actions live in `.github/`.

These rules apply to every change, whether a person or an agent makes it. They are adapted from the [fin style guide](https://github.com/tahminator/fin/blob/main/STYLEGUIDE.md) to this repo's stack. [README.md](README.md) covers setup and checks, [src/README.md](src/README.md) covers authentication, the HTTP API and environment variables, and [frontend/README.md](frontend/README.md) covers frontend development. Read the relevant README before changing behavior, and update it in the same change when behavior changes.

Before finishing a change, run `just lint` and `just test`. Both must pass.

## General

- Keep implementations simple and group code by resource or responsibility.
- Use natural blank lines between logical blocks in every file type (Rust, TS, CSS, Justfile, Dockerfile, YAML, env files). Separate declaration blocks, independent groups of statements, functions and types. Put a blank line before a `return` that follows other logic.
- No comments in code or config. Use clear names and small functions instead. The exceptions:
  - Rust doc comments (`///`, `//!`). rustdoc and utoipa read them, so they become OpenAPI descriptions.
  - TypeScript triple-slash directives (`/// <reference ... />`).
  - Generated files and `src/duration.rs`, which is a verbatim upstream copy.
- When a type or module grows beyond a few small functions, split it into sibling files. Keep request and response types in a `domain.rs` next to their handler module, as `src/http/members/domain.rs` does.
- Pin dependency versions and commit lockfiles (`Cargo.lock`, `frontend/pnpm-lock.yaml`, `.ci/scripts/bun.lock`). Install with `--locked` or `--frozen-lockfile`.
- Never commit secrets, build output (`target/`, `frontend/dist/`) or generated API files (`frontend/openapi.json`, `frontend/src/lib/api/generated/`).

## Rust backend

Structure:

- Use Axum handlers under `src/http/<resource>/`, Serde request and response types, `tracing` for logs, and explicit constructors wired through `AppState`. Do not use a DI framework.
- Make every outgoing member-service call through `grpc::call`, so both the gRPC deadline and the local timeout apply. Map upstream failures with `UpstreamError` so HTTP errors and server-side logs stay consistent.
- Keep protobuf types at the gRPC boundary. Convert them explicitly to HTTP types so internal fields cannot leak into responses.
- Every endpoint returns an explicit response enum that derives `utoipa::IntoResponses` and implements `IntoResponse`, referenced with `responses(...)` in `utoipa::path`. Include only the variants the endpoint actually returns. Register the handler in both `src/http/openapi.rs` and the Axum router.
- All `/api` routes are protected by default. Register new handlers under the existing API router so they inherit authentication, admin and CSRF checks.
- Prefer enums (with `strum` derives where useful) and exhaustive `match` over strings and booleans for closed sets of values.
- Configuration is parsed by hand in `src/config.rs`, with defaults, validation and readable errors. Missing or invalid configuration fails startup.
- Only `src/metrics.rs` touches metric names and instruments; other modules record through its functions. Label values come from typed enums. Do not add high-cardinality labels such as user IDs, emails or raw paths.

Quality and tests:

- `cargo fmt --check` and `cargo clippy --locked --all-targets -- -D warnings` must pass. `Cargo.toml` turns on `clippy::pedantic`, except `missing_errors_doc` and `must_use_candidate`.
- The comment checker (`just lint-rust-comments`) rejects non-doc comments in `src/**/*.rs`.
- Unit tests go in a `#[cfg(test)] mod tests` block in the file they test. Use handwritten fakes for traits, not mocking frameworks.
- Tests are deterministic and isolated: no network, no real Azure or member service, no sleeps. Control time with `tokio::time::pause` and generate keys in memory.
- Files listed in `exclusions.ts` are excluded from coverage. Keep that list limited to wiring and thin glue code.

## Frontend

Stack and organization:

- Vite, React, TypeScript, React Router, Mantine, TanStack Query, and the Hey API client generated from the backend's OpenAPI schema. Use pnpm, pinned through `packageManager`.
- Register every route in `src/lib/router.tsx`. Page entry points are `src/app/<route>/<Name>.page.tsx`.
- Code used only by one route lives under that route in `_components/` (and `_hooks/` when needed). Only files inside the owning route's subtree may import from it.
- Shared UI lives in `src/components/`, shared logic in `src/lib/`, and shared hooks in `src/lib/hooks/`.
- Component files and components use PascalCase. Other TypeScript files and functions use camelCase.
- Import internal modules with the `@/` alias, including re-exports and dynamic imports. Never use relative imports.
- Strict TypeScript, including `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `verbatimModuleSyntax` and `erasableSyntaxOnly`. Do not add `any` or non-null assertions (`!`). Handle every promise.
- Use named exports only.
- Give each CSS module a typed declaration next to it (`Name.module.d.css.ts`) listing its classes.

Data and components:

- Only `src/lib/` may touch the generated client (`@/lib/api/generated`) and `@/lib/api/hey-api`. Components and route code use hooks from `src/lib/api/queries/<service>/index.ts`. That includes generated types: re-export the ones components need from `src/lib/api/`.
- Do not call `useQuery`, `useMutation`, `useQueryClient` or similar hooks outside `src/lib/`. React Query is the source of truth for server data, and each mutation hook owns its own invalidations.
- Route components handle loading, error and empty states before rendering view components that can assume their data exists.
- Do not use `useEffect`, `useLayoutEffect` or `useInsertionEffect` outside `src/lib/hooks/`. Put browser subscriptions in shared hooks built on `useSyncExternalStore`.
- Each component may call `useState` at most once. Move extra state into a composite hook, either `_hooks/` for one route or `src/lib/hooks/` when shared.
- Keep functions under 80 lines and 15 statements. Split long components into smaller ones and move logic into plain functions.
- Use Mantine components and their props, with theme values from `src/lib/theme.ts`. Use `.module.css` for complex styles. Do not hard-code colors or sizes, and do not add Tailwind classes in production code.
- Use Vitest and Testing Library for component tests, with setup in `src/lib/test/setup.ts`. Test what the user sees and does, not implementation details.

## Lint

- Frontend: ESLint (`frontend/eslint.config.js`, type-aware), Stylelint, Prettier and `tsc`. `pnpm --dir frontend test` runs all of them, plus the build and Vitest. ESLint warnings fail the run.
- The repo's own ESLint rules live in `frontend/lint/dashboard-plugin.js`: `alias-imports`, `no-comments`, `route-private-imports`, `no-effects-outside-hooks` and `max-one-use-state`. `no-restricted-imports` enforces the API access rule above.
- The config also enables:
  - typescript-eslint: `strict-boolean-expressions`, `no-unnecessary-condition`, `switch-exhaustiveness-check`, `no-floating-promises`, `no-misused-promises`, `consistent-type-imports` and `no-explicit-any`
  - the React Compiler rules from `eslint-plugin-react-hooks`, and `jsx-a11y`
  - `import-x/no-cycle`, `eqeqeq`, `no-console`, named exports only, and the function size limits
- Test files may import the generated client to mock it, and are exempt from the function size limits.
- The generated client is written with `// @ts-nocheck`, because its runtime code does not compile under `exactOptionalPropertyTypes`. Its exported types are still checked where we use them.
- There is no lint baseline: the whole codebase passes every rule. Fix violations instead of suppressing them.
- Turn off a noisy rule in the config, with a reason in the PR. Never use inline `eslint-disable` or `#[allow]` to get a change through. The only `#[allow]` is the one on the verbatim `duration` module in `src/lib.rs`.

## CI and scripts

- `.ci/scripts` is a separate Bun package for CI tooling (the frontend uses pnpm). Each callable script lives in `src/<name>/index.ts`; shared constants and helpers go in `src/consts.ts`.
- Script structure:
  - Parse arguments at module scope with strict yargs, and only when the script takes arguments.
  - Do the work in `async function main()`.
  - Read required environment variables with `requiredEnv`.
  - Exit explicitly on success and on failure.
- Composite actions in `.github/composite/` use named inputs and named bash steps. Pin external actions to a full commit SHA with a version comment.
- The **Lint** job runs:
  - API client generation, which needs the VPN for the private registry
  - frontend ESLint, Stylelint and Prettier
  - the Rust comment checker
  - `cargo fmt --check`

  Clippy runs in **Backend tests**, because it needs the private registry.
- The Justfile is the common interface for dev, checks and builds: use `just run`, `just test`, `just lint` and `just fmt`.
