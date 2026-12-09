<a id="readme-top"></a>

<h1>
  <a href="https://members-admin-dashboard.vpn.patinanetwork.org">
    <img src="frontend/public/logo.svg" alt="Logo" width="40" height="40" align="absmiddle">
  </a>
  <a href="https://members-admin-dashboard.vpn.patinanetwork.org">
    members-admin-dashboard.vpn.patinanetwork.org
  </a>
</h1>

[![COVERAGE](https://img.shields.io/sonar/coverage/Patina-Network_members-admin-dashboard?server=https%3A%2F%2Fsonarcloud.io&style=flat&label=COVERAGE)](https://sonarcloud.io/dashboard?id=Patina-Network_members-admin-dashboard)
[![TOTAL BUILDS](https://img.shields.io/badge/dynamic/json?label=TOTAL%20BUILDS&query=$.total_count&url=https://api.github.com/repos/Patina-Network/members-admin-dashboard/actions/runs&style=flat&color=blue)](https://github.com/Patina-Network/members-admin-dashboard/actions)

The Members Admin Dashboard is Patina Network's internal tool for managing its members database. It is only reachable on the [Patina VPN](https://docs.patinanetwork.org/infra/how-to-connect-to-vpn/).

## Features

- Member search and role filters
- Add, edit and archive members
- Bulk CSV import
- Microsoft sign-in with an admin allowlist

[View the members database documentation](https://docs.patinanetwork.org/membersdb/)

## Structure

- Our backend, written in [Rust](https://rust-lang.org/) and [Axum](https://github.com/tokio-rs/axum), which calls [`members-grpc-service`](https://github.com/Patina-Network/members-grpc-service).
  - [Goto `src/`](./src/)
  - [View detailed documentation](./src/README.md)
- Our frontend, written in [TypeScript](https://www.typescriptlang.org/) and [React](https://react.dev/) + [Vite](https://vite.dev/).
  - [Goto `frontend/`](./frontend/)
  - [View detailed documentation](./frontend/README.md)
- Our CI/CD pipeline, which uses [GitHub Actions](https://github.com/features/actions) with [Bun Shell](https://bun.com/docs/runtime/shell) scripts.
  - [Goto `.github/`](./.github/)
  - [Goto `.ci/scripts/`](./.ci/scripts/)
- Our engineering and lint rules.
  - [View `AGENTS.md`](./AGENTS.md)

## Setup

Connect to the Patina VPN, then run:

```sh
just install
just run
```

See the [backend documentation](./src/README.md#local-development) for more.

## Authors

- Tahmid Ahmed
- Nancy Huang
- Angela Yu
- Derek Chen

## Patina Network

The Members Admin Dashboard is a project under [Patina Network](https://www.patinanetwork.org/), a non-profit organization that is on a mission to address the unique struggles of AANHPI women and foster the diverse, inclusionary leaders of tomorrow.

[Learn more about Patina Network here](https://www.patinanetwork.org/)
