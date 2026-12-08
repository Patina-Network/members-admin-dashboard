import { $ } from "bun";

async function main() {
  await $`cargo fmt --check`;
  await $`bun run .ci/scripts/src/lint-rust-comments`;
  await $`cargo clippy --locked --all-targets -- -D warnings`;
}

main()
  .then(() => {
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
