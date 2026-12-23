// JSONL object filter.
//
// The grader starts this program with no arguments. The single test
// case lives in /input/<id>.in and the answer belongs in
// /output/<id>.out under the same id.
//
// A line ends at an LF byte (0x0A) and nowhere else: a CR is an
// ordinary byte of its line, so CRLF input keeps its CR in the
// output, and a final line without an LF is still a line. A line
// passes exactly when the whole line is one JSON value (RFC 8259)
// whose top level is an object. Passing lines are copied byte for
// byte, in input order, each followed by one LF. Everything else
// (arrays, strings, numbers, booleans, null, malformed JSON, blank
// lines) leaves nothing behind. The output file is always written,
// even when nothing passes or the input is empty.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const LF = 0x0a;
const CR = 0x0d;
const TAB = 0x09;
const SPACE = 0x20;
const OPEN_BRACE = 0x7b; // {
const CLOSE_BRACE = 0x7d; // }

// The grader mounts the case at /input and /output. The kit's local
// process driver mounts nothing and instead names its directories
// through these two variables, so honour them when present and fall
// back to the grader's paths when they are not.
const inputDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

function findInput(): { id: string; path: string } {
  const names = readdirSync(inputDir).filter((name) => name.endsWith(".in"));
  names.sort();
  const name = names[0];
  return { id: name.slice(0, -3), path: join(inputDir, name) };
}

// Cheap gate before parsing: after the only white space JSON allows
// inside a line (space, tab, CR; LF cannot occur within a line), an
// object must begin with {. Any other first byte means the top-level
// value cannot be an object, or the line is malformed, so it drops
// without a parse. Lines that pass the gate are still judged by
// JSON.parse, which follows the RFC grammar exactly: it rejects
// trailing commas, single quotes, bad numbers, raw control
// characters in strings, unknown escapes, and anything after the
// one value, while accepting duplicate keys, __proto__ keys, huge
// or tiny numbers, and escaped lone surrogates.
function couldBeObject(data: Buffer, start: number, end: number): boolean {
  let i = start;
  while (i < end) {
    const byte = data[i];
    if (byte === SPACE || byte === TAB || byte === CR) {
      i += 1;
    } else {
      if (byte !== OPEN_BRACE) {
        return false;
      }
      break;
    }
  }
  if (i >= end) {
    return false;
  }
  // Symmetrically, an object's last non-white-space byte is its
  // closing brace. Checking both ends first keeps long lines that
  // are broken only at the end (or carry something after the
  // object) out of the parser entirely.
  let j = end - 1;
  while (j > i) {
    const byte = data[j];
    if (byte === SPACE || byte === TAB || byte === CR) {
      j -= 1;
    } else {
      return byte === CLOSE_BRACE;
    }
  }
  return false;
}

function isObjectLine(data: Buffer, start: number, end: number): boolean {
  if (!couldBeObject(data, start, end)) {
    return false;
  }
  let value: unknown;
  try {
    value = JSON.parse(data.toString("utf8", start, end));
  } catch {
    return false;
  }
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function main(): void {
  const { id, path } = findInput();
  const data = readFileSync(path);
  const kept: Buffer[] = [];
  let keptBytes = 0;
  const newline = Buffer.from([LF]);

  let start = 0;
  while (start < data.length) {
    const lfIndex = data.indexOf(LF, start);
    const end = lfIndex === -1 ? data.length : lfIndex;
    if (isObjectLine(data, start, end)) {
      // Keep the original bytes untouched: no trimming, no
      // re-serialising, so spacing, key order, escapes, duplicate
      // keys and number spellings survive exactly as read.
      kept.push(data.subarray(start, end), newline);
      keptBytes += end - start + 1;
    }
    if (lfIndex === -1) {
      break;
    }
    start = lfIndex + 1;
  }

  mkdirSync(outputDir, { recursive: true });
  writeFileSync(join(outputDir, `${id}.out`), Buffer.concat(kept, keptBytes));
}

main();
