// Reads a git patch. No parser: a line is a comment by how it looks, with the state of a block comment kept between lines.
import { kindOf } from "../lib.mjs";

/** The files of a patch: name, whether it is new or deleted, and its added lines. Binary files have none. */
export function filesOf(patch) {
  const out = [];
  let file, inHunk = false;
  for (const line of patch.split("\n")) {
    const head = /^diff --git a\/(.*) b\/\1$/.exec(line);
    if (head) { out.push((file = { file: head[1], created: false, deleted: false, lines: [], added: [] })); inHunk = false; continue; }
    if (!file) continue;
    if (line.startsWith("@@")) { inHunk = true; file.lines.push({ kind: "@" }); continue; }
    if (!inHunk) { file.created ||= line.startsWith("new file"); file.deleted ||= line.startsWith("deleted file"); continue; }
    if (line[0] === "+" || line[0] === " ") file.lines.push({ kind: line[0], text: line.slice(1) });
    if (line[0] === "+") file.added.push(line.slice(1));
  }
  return out;
}

const OPEN = [["/*", "*/"], ["{/*", "*/}"], ["<!--", "-->"]];

/** Added source lines that are not blank and not only a comment, without the spaces at the ends. A comment that shares its line with code stays. */
export function codeOf(patch) {
  const out = [];
  for (const { file, lines } of filesOf(patch)) {
    if (kindOf(file) !== "source") continue;
    let closes = null;
    for (const { kind, text } of lines) {
      if (kind === "@") { closes = null; continue; }
      let t = text.trim(), comment = false;
      if (closes) {
        const end = t.indexOf(closes);
        if (end < 0) comment = true;
        else { t = t.slice(end + closes.length).trim(); closes = null; comment = !t; }
      } else if (/^\*(\/|\s|$)/.test(t)) comment = true; // inside a doc comment that starts before the hunk
      if (!comment) for (const [open, close] of OPEN) {
        if (!t.startsWith(open)) continue;
        const end = t.indexOf(close, open.length);
        if (end < 0) { closes = close; comment = true; } else comment = !t.slice(end + close.length).trim();
        break;
      }
      if (kind === "+" && t && !comment && !t.startsWith("//")) out.push(t);
    }
  }
  return out;
}
