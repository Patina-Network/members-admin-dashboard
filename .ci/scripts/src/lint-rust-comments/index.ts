import { Glob } from "bun";
import yargs from "yargs";
import { hideBin } from "yargs/helpers";

import { findComments } from "./comments";

const { suppressAll, pruneSuppressions } = await yargs(hideBin(process.argv))
  .option("suppressAll", {
    type: "boolean",
    describe: "Record every current violation in the suppressions file",
    default: false,
  })
  .option("pruneSuppressions", {
    type: "boolean",
    describe: "Lower suppressed counts to the current violations",
    default: false,
  })
  .strict()
  .parse();

const SOURCE_GLOB = "src/**/*.rs";
const SUPPRESSIONS_FILE = "rust-comment-suppressions.json";
const VERBATIM_UPSTREAM_FILES = new Set(["src/duration.rs"]);

type Suppressions = Record<string, number>;

async function collectViolations() {
  const violations = new Map<string, number[]>();

  for await (const file of new Glob(SOURCE_GLOB).scan(".")) {
    if (VERBATIM_UPSTREAM_FILES.has(file)) {
      continue;
    }

    const lines = findComments(await Bun.file(file).text())
      .filter((comment) => !comment.doc)
      .map((comment) => comment.line);

    if (lines.length > 0) {
      violations.set(file, lines);
    }
  }

  return violations;
}

async function readSuppressions(): Promise<Suppressions> {
  const file = Bun.file(SUPPRESSIONS_FILE);

  return (await file.exists()) ? ((await file.json()) as Suppressions) : {};
}

async function writeSuppressions(suppressions: Suppressions) {
  const sorted = Object.fromEntries(
    Object.entries(suppressions).sort(([a], [b]) => a.localeCompare(b)),
  );

  await Bun.write(SUPPRESSIONS_FILE, `${JSON.stringify(sorted, null, 2)}\n`);
}

async function main() {
  const violations = await collectViolations();
  const suppressions = await readSuppressions();

  if (suppressAll) {
    await writeSuppressions(
      Object.fromEntries([...violations].map(([file, lines]) => [file, lines.length])),
    );

    return true;
  }

  if (pruneSuppressions) {
    const pruned = Object.fromEntries(
      Object.entries(suppressions)
        .map(([file, count]) => [file, Math.min(count, violations.get(file)?.length ?? 0)] as const)
        .filter(([, count]) => count > 0),
    );

    await writeSuppressions(pruned);

    return true;
  }

  let ok = true;

  for (const [file, lines] of violations) {
    const allowed = suppressions[file] ?? 0;

    if (lines.length > allowed) {
      ok = false;
      console.error(
        `${file}: ${lines.length} comments, ${allowed} suppressed (lines ${lines.join(", ")}). Comments are not allowed; doc comments (///, //!) are.`,
      );
    }
  }

  for (const [file, allowed] of Object.entries(suppressions)) {
    const found = violations.get(file)?.length ?? 0;

    if (found < allowed) {
      ok = false;
      console.error(
        `${file}: ${allowed} comments suppressed but only ${found} remain. Run \`just lint-rust-comments-prune\`.`,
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
