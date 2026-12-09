import path from "node:path";

const projectRoot = path.resolve(import.meta.dirname, "..");

const effectHooks = new Set([
  "useEffect",
  "useLayoutEffect",
  "useInsertionEffect",
]);

const privateDirs = new Set(["_components", "_hooks"]);

const tripleSlashDirective = /^\/\s*<reference\s/;

function projectPath(context) {
  return path.relative(projectRoot, context.filename).split(path.sep).join("/");
}

function hookName(call) {
  const { callee } = call;

  if (callee.type === "Identifier") {
    return callee.name;
  }

  if (
    callee.type === "MemberExpression" &&
    callee.object.type === "Identifier" &&
    callee.object.name === "React" &&
    callee.property.type === "Identifier"
  ) {
    return callee.property.name;
  }

  return null;
}

function onModuleSources(check) {
  const visit = (node, source) => {
    if (source?.type === "Literal" && typeof source.value === "string") {
      check(source.value, node);
    }
  };

  return {
    ImportDeclaration: (node) => visit(node, node.source),
    ExportNamedDeclaration: (node) => visit(node, node.source),
    ExportAllDeclaration: (node) => visit(node, node.source),
    ImportExpression: (node) => visit(node, node.source),
  };
}

const aliasImports = {
  meta: {
    type: "problem",
    docs: {
      description: "Require @/ alias imports instead of relative paths.",
    },
    schema: [],
  },
  create(context) {
    return onModuleSources((source, node) => {
      if (source.startsWith(".")) {
        context.report({
          node,
          message: `Use an "@/" import instead of "${source}".`,
        });
      }
    });
  },
};

const noComments = {
  meta: {
    type: "suggestion",
    docs: {
      description: "Disallow comments; use names and small functions instead.",
    },
    schema: [],
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (
            comment.type === "Line" &&
            tripleSlashDirective.test(comment.value)
          ) {
            continue;
          }

          context.report({
            loc: comment.loc,
            message: "Comments are not allowed.",
          });
        }
      },
    };
  },
};

const routePrivateImports = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Keep _components/ and _hooks/ private to their route subtree.",
    },
    schema: [],
  },
  create(context) {
    const file = projectPath(context);
    const fileWithoutExtension = file.slice(
      0,
      file.length - path.extname(file).length,
    );

    const checkSources = onModuleSources((source, node) => {
      if (!source.startsWith("@/")) {
        return;
      }

      const segments = source.split("/");
      const privateIndex = segments.findIndex((segment) =>
        privateDirs.has(segment),
      );

      if (privateIndex === -1) {
        return;
      }

      const owner = ["src", ...segments.slice(1, privateIndex)].join("/");
      const insideOwner =
        file.startsWith(`${owner}/`) || fileWithoutExtension === owner;

      if (!insideOwner) {
        context.report({
          node,
          message: `"${source}" is private to ${owner}/.`,
        });
      }
    });

    return {
      ...checkSources,
      Program(node) {
        const inPrivateDir = file
          .split("/")
          .some((segment) => privateDirs.has(segment));

        if (inPrivateDir && !file.startsWith("src/app/")) {
          context.report({
            node,
            message:
              "_components/ and _hooks/ directories belong under src/app/ only.",
          });
        }
      },
    };
  },
};

const noEffectsOutsideHooks = {
  meta: {
    type: "problem",
    docs: { description: "Allow effect hooks only inside src/lib/hooks/." },
    schema: [],
  },
  create(context) {
    if (projectPath(context).startsWith("src/lib/hooks/")) {
      return {};
    }

    return {
      CallExpression(node) {
        const name = hookName(node);

        if (name !== null && effectHooks.has(name)) {
          context.report({
            node,
            message: `${name} is only allowed in src/lib/hooks/; write a hook there.`,
          });
        }
      },
    };
  },
};

const maxOneUseState = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Allow at most one useState per component; extract a hook instead.",
    },
    schema: [],
  },
  create(context) {
    const file = projectPath(context);

    const exempt =
      file.startsWith("src/lib/hooks/") ||
      file.startsWith("src/lib/api/queries/") ||
      file.split("/").includes("_hooks");

    if (exempt) {
      return {};
    }

    const counts = [];

    const enter = () => {
      counts.push(0);
    };

    const exit = () => {
      counts.pop();
    };

    return {
      FunctionDeclaration: enter,
      "FunctionDeclaration:exit": exit,
      FunctionExpression: enter,
      "FunctionExpression:exit": exit,
      ArrowFunctionExpression: enter,
      "ArrowFunctionExpression:exit": exit,
      CallExpression(node) {
        const top = counts.length - 1;

        if (hookName(node) !== "useState" || top < 0) {
          return;
        }

        counts[top] += 1;

        if (counts[top] > 1) {
          context.report({
            node,
            message:
              "Only one useState per component; move related state into a composite hook.",
          });
        }
      },
    };
  },
};

export default {
  meta: { name: "dashboard" },
  rules: {
    "alias-imports": aliasImports,
    "no-comments": noComments,
    "route-private-imports": routePrivateImports,
    "no-effects-outside-hooks": noEffectsOutsideHooks,
    "max-one-use-state": maxOneUseState,
  },
};
