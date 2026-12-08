import { Glob } from "bun";

import { findComments } from "./comments";

const SOURCE_GLOB = "src/**/*.rs";
const VERBATIM_UPSTREAM_FILES = new Set(["src/duration.rs"]);

async function main() {
  let ok = true;

  for await (const file of new Glob(SOURCE_GLOB).scan(".")) {
    if (VERBATIM_UPSTREAM_FILES.has(file)) {
      continue;
    }

    const lines = findComments(await Bun.file(file).text())
      .filter((comment) => !comment.doc)
      .map((comment) => comment.line);

    if (lines.length > 0) {
      ok = false;
      console.error(
        `${file}: comments on lines ${lines.join(", ")}. Comments are not allowed; doc comments (///, //!) are.`,
      );
    }
  }

  return ok;
}

main()
  .then((ok) => {
    process.exit(ok ? 0 : 1);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
