import type { LiteralCopyFinding } from "./types.ts";

const UI_TEXT_ATTRIBUTES = new Set([
  "placeholder",
  "title",
  "alt",
  "aria-label",
  "aria-description",
  "label",
]);

const HAS_WORD_LETTER = /[A-Za-z]/;
const IDENTIFIER_CHAR = /[A-Za-z0-9_$]/;
const TAG_START_CHAR = /[A-Za-z>/]/;
const IGNORE_MARKER = "i18n-ignore";

function maskWithSpacesPreservingLines(slice: string): string {
  return slice.replaceAll(/[^\n]/g, " ");
}

function collectIgnoredLines(source: string): ReadonlySet<number> {
  const ignored = new Set<number>();
  const lines = source.split("\n");
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (line !== undefined && line.includes(IGNORE_MARKER)) {
      const lineNumber = index + 1;
      ignored.add(lineNumber);
      ignored.add(lineNumber + 1);
    }
  }
  return ignored;
}

function preprocessSource(source: string): string {
  // Mask comments, <style>, <script>, and Astro frontmatter while preserving offsets/newlines.
  let masked = source.replace(
    /^---\n[\s\S]*?\n---/u,
    maskWithSpacesPreservingLines,
  );
  masked = masked.replaceAll(
    /\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|\{\/\*[\s\S]*?\*\/\}|\/\/[^\n]*/gu,
    maskWithSpacesPreservingLines,
  );
  masked = masked.replaceAll(
    /<(script|style)\b[^>]*>[\s\S]*?<\/\1>/giu,
    maskWithSpacesPreservingLines,
  );
  return masked;
}

function lineAndColumnAt(
  source: string,
  offset: number,
): { readonly line: number; readonly column: number } {
  const prefix = source.slice(0, offset);
  const lastNewline = prefix.lastIndexOf("\n");
  const line = prefix.split("\n").length;
  const column = lastNewline === -1 ? offset + 1 : offset - lastNewline;
  return { line, column };
}

const ESCAPE_STEP = 2;

function skipQuoted(source: string, start: number, quote: string): number {
  let index = start + 1;
  while (index < source.length) {
    const ch = source[index];
    if (ch === "\\") {
      index += ESCAPE_STEP;
      continue;
    }
    if (ch === quote) {
      return index + 1;
    }
    index += 1;
  }
  return source.length;
}

function skipBracedExpression(source: string, start: number): number {
  let depth = 1;
  let index = start + 1;
  while (index < source.length && depth > 0) {
    const ch = source[index];
    if (ch === '"' || ch === "'" || ch === "`") {
      index = skipQuoted(source, index, ch);
      continue;
    }
    if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
    }
    index += 1;
  }
  return index;
}

function findTagClose(source: string, tagStart: number): number {
  let index = tagStart + 1;
  while (index < source.length) {
    const ch = source[index];
    if (ch === '"' || ch === "'") {
      index = skipQuoted(source, index, ch);
      continue;
    }
    if (ch === "{") {
      index = skipBracedExpression(source, index);
      continue;
    }
    if (ch === ">") {
      return index;
    }
    index += 1;
  }
  return -1;
}

function scanTagAttributes(
  rawSource: string,
  tagSlice: string,
  tagOffset: number,
  ignoredLines: ReadonlySet<number>,
  filePath: string | undefined,
  findings: LiteralCopyFinding[],
): void {
  const attrPattern = /\b([a-zA-Z-]+)\s*=\s*(["'])([^"']+)\2/gu;
  for (const match of tagSlice.matchAll(attrPattern)) {
    const attrName = match[1];
    const attrValue = match[3];
    const matchIndex = match.index;
    if (
      attrName === undefined ||
      attrValue === undefined ||
      !UI_TEXT_ATTRIBUTES.has(attrName) ||
      !HAS_WORD_LETTER.test(attrValue)
    ) {
      continue;
    }
    const { line, column } = lineAndColumnAt(rawSource, tagOffset + matchIndex);
    if (ignoredLines.has(line)) {
      continue;
    }
    findings.push({
      line,
      column,
      kind: "attribute",
      attribute: attrName,
      text: attrValue.trim(),
      ...(filePath !== undefined ? { filePath } : {}),
    });
  }
}

function readJsxTextEnd(source: string, start: number): number {
  let index = start;
  while (index < source.length) {
    const ch = source[index];
    if (ch === "<") {
      return index;
    }
    if (ch === "{") {
      index = skipBracedExpression(source, index);
      continue;
    }
    index += 1;
  }
  return index;
}

function extractLiteralWords(segment: string): string {
  let stripped = "";
  let index = 0;
  while (index < segment.length) {
    const ch = segment[index];
    if (ch === "{") {
      index = skipBracedExpression(segment, index);
      continue;
    }
    stripped += ch ?? "";
    index += 1;
  }
  return stripped.replaceAll(/\s+/gu, " ").trim();
}

function isJsxTagStart(source: string, index: number): boolean {
  const next = source[index + 1];
  if (next === undefined || !TAG_START_CHAR.test(next)) {
    return false;
  }
  if (index === 0) {
    return true;
  }
  const prev = source[index - 1];
  return prev === undefined || !IDENTIFIER_CHAR.test(prev);
}

function recordTextFinding(
  rawSource: string,
  masked: string,
  textStart: number,
  textEnd: number,
  ignoredLines: ReadonlySet<number>,
  filePath: string | undefined,
  findings: LiteralCopyFinding[],
): void {
  const literalText = extractLiteralWords(masked.slice(textStart, textEnd));
  if (!HAS_WORD_LETTER.test(literalText)) {
    return;
  }
  const { line, column } = lineAndColumnAt(rawSource, textStart);
  if (ignoredLines.has(line)) {
    return;
  }
  findings.push({
    line,
    column,
    kind: "text",
    text: literalText,
    ...(filePath !== undefined ? { filePath } : {}),
  });
}

/**
 * Scans `.tsx` or `.astro` source text for hardcoded JSX/HTML literal copy and
 * user-facing literal attributes (such as `title`, `alt`, `aria-label`, `label`).
 */
export function scanSourceForLiteralCopy(
  source: string,
  filePath?: string,
): readonly LiteralCopyFinding[] {
  const ignoredLines = collectIgnoredLines(source);
  const masked = preprocessSource(source);
  const findings: LiteralCopyFinding[] = [];
  let cursor = 0;

  while (cursor < masked.length) {
    const ltIndex = masked.indexOf("<", cursor);
    if (ltIndex === -1) {
      break;
    }
    if (!isJsxTagStart(masked, ltIndex)) {
      cursor = ltIndex + 1;
      continue;
    }
    const gtIndex = findTagClose(masked, ltIndex);
    if (gtIndex === -1) {
      break;
    }
    const tagSlice = masked.slice(ltIndex, gtIndex + 1);
    scanTagAttributes(
      source,
      tagSlice,
      ltIndex,
      ignoredLines,
      filePath,
      findings,
    );
    const textStart = gtIndex + 1;
    const textEnd = readJsxTextEnd(masked, textStart);
    recordTextFinding(
      source,
      masked,
      textStart,
      textEnd,
      ignoredLines,
      filePath,
      findings,
    );
    cursor = textEnd;
  }
  return findings;
}
