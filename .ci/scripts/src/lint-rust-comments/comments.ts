export type RustComment = {
  line: number;
  doc: boolean;
};

const identChar = /[\p{L}\p{N}_]/u;

function isLineDoc(text: string) {
  return text.startsWith("//!") || (text.startsWith("///") && !text.startsWith("////"));
}

function isBlockDoc(text: string) {
  if (text.startsWith("/*!")) {
    return true;
  }

  return text.startsWith("/**") && !text.startsWith("/***") && !text.startsWith("/**/");
}

export function findComments(source: string): RustComment[] {
  const chars = Array.from(source);
  const comments: RustComment[] = [];
  let line = 1;
  let i = 0;

  const advance = (count: number) => {
    for (let n = 0; n < count && i < chars.length; n++) {
      if (chars[i] === "\n") {
        line++;
      }

      i++;
    }
  };

  const rawStringHashes = (start: number) => {
    let j = start;

    while (chars[j] === "#") {
      j++;
    }

    return chars[j] === '"' ? j - start : -1;
  };

  while (i < chars.length) {
    const c = chars[i];
    const next = chars[i + 1];
    const prevIsIdent = i > 0 && identChar.test(chars[i - 1] ?? "");

    if (c === "/" && next === "/") {
      const end = chars.indexOf("\n", i);
      const stop = end === -1 ? chars.length : end;

      comments.push({ line, doc: isLineDoc(chars.slice(i, stop).join("")) });
      advance(stop - i);
      continue;
    }

    if (c === "/" && next === "*") {
      const startLine = line;
      const start = i;
      let depth = 0;

      while (i < chars.length) {
        if (chars[i] === "/" && chars[i + 1] === "*") {
          depth++;
          advance(2);
        } else if (chars[i] === "*" && chars[i + 1] === "/") {
          depth--;
          advance(2);

          if (depth === 0) {
            break;
          }
        } else {
          advance(1);
        }
      }

      comments.push({ line: startLine, doc: isBlockDoc(chars.slice(start, i).join("")) });
      continue;
    }

    if (!prevIsIdent && (c === "r" || ((c === "b" || c === "c") && next === "r"))) {
      const hashStart = c === "r" ? i + 1 : i + 2;
      const hashes = rawStringHashes(hashStart);

      if (hashes >= 0) {
        const closing = `"${"#".repeat(hashes)}`;

        advance(hashStart - i + hashes + 1);

        while (i < chars.length && chars.slice(i, i + closing.length).join("") !== closing) {
          advance(1);
        }

        advance(closing.length);
        continue;
      }
    }

    if (c === '"') {
      advance(1);

      while (i < chars.length && chars[i] !== '"') {
        advance(chars[i] === "\\" ? 2 : 1);
      }

      advance(1);
      continue;
    }

    if (c === "'") {
      if (next === "\\") {
        advance(3);

        while (i < chars.length && chars[i] !== "'") {
          advance(1);
        }

        advance(1);
        continue;
      }

      if (chars[i + 2] === "'") {
        advance(3);
        continue;
      }
    }

    advance(1);
  }

  return comments;
}
