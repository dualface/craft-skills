#!/usr/bin/env node
/**
 * Candidate lead scanner for craft-correctness.
 * Zero-dependency Node.js (ESM, Node >= 18.3). Outputs heuristic LEADS only — never hard findings.
 * Usage: node scan-hints.mjs [--json] [--max <N>] [--per-file <N>] [--] <path...>
 */
import fs from 'fs';
import path from 'path';
import { parseArgs } from 'util';

const IGNORED_DIRS = new Set([
  '.git', 'node_modules', 'dist', 'build', 'out', 'coverage', 'vendor',
  '.next', '.nuxt', '.svelte-kit', 'target', '__pycache__', '.venv', 'venv',
  'public', 'resources', 'themes', 'tmp',
]);

const CODE_EXTS = new Set([
  '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.vue', '.svelte',
  '.py', '.go', '.rs', '.java', '.kt', '.cs', '.swift', '.rb', '.php',
]);

const JS_EXTS = new Set(['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.vue', '.svelte']);

const REGEX_PREFIX_KEYWORDS = new Set([
  'return', 'throw', 'case', 'in', 'of', 'typeof', 'void', 'delete',
  'await', 'yield', 'else', 'do', 'new', 'export', 'default',
]);

function printHelp() {
  console.log(`Usage: node scan-hints.mjs [options] [--] <path...>

Scan source and test files for heuristic correctness leads (VT, LV, RC, DL, IB, SI).
Outputs candidate LEADS only — verify every hit in source context before reporting.

Options:
  --json             Output machine-readable JSON
  --max <N>          Maximum total leads (positive integer, default: 80)
  --per-file <N>     Maximum leads per file to avoid starvation (default: 15)
  -h, --help         Show this help message and exit`);
}

function parsePositiveInt(raw, flag) {
  if (!/^[1-9]\d*$/.test(String(raw))) {
    console.error(`Error: ${flag} requires a positive integer, got "${raw}".`);
    process.exit(2);
  }
  return Number(raw);
}

function parseCli(argv) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      strict: true,
      allowPositionals: true,
      options: {
        json: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
        max: { type: 'string' },
        'per-file': { type: 'string' },
      },
    });
  } catch (err) {
    console.error(`Error: ${err.message}`);
    console.error('Run with --help for usage.');
    process.exit(2);
  }
  if (parsed.values.help) {
    printHelp();
    process.exit(0);
  }
  const max = parsePositiveInt(parsed.values.max ?? '80', '--max');
  const perFileMax = parsePositiveInt(parsed.values['per-file'] ?? '15', '--per-file');
  const targets = parsed.positionals.length ? parsed.positionals : ['.'];
  return { json: Boolean(parsed.values.json), max, perFileMax, targets };
}

function isSkippableMinFile(filePath) {
  const lower = filePath.toLowerCase();
  return lower.endsWith('.min.js') || lower.endsWith('.min.mjs') || lower.endsWith('.min.cjs');
}

function collectFiles(targets) {
  const files = [];
  const seenFiles = new Set();
  const visitedDirs = new Set();
  let unreadablePaths = 0;

  function walk(target, isExplicit) {
    let lst;
    try {
      lst = fs.lstatSync(target);
    } catch (err) {
      if (isExplicit) {
        console.error(`Error: Cannot access target "${target}": ${err.code || err.message}`);
        process.exit(2);
      }
      unreadablePaths++;
      return;
    }

    if (lst.isSymbolicLink()) {
      if (!isExplicit) return;
      try {
        lst = fs.statSync(target);
      } catch (err) {
        console.error(`Error: Broken symlink target "${target}": ${err.code || err.message}`);
        process.exit(2);
      }
    }

    let real;
    try { real = fs.realpathSync(target); } catch { real = path.resolve(target); }

    if (lst.isFile()) {
      const ext = path.extname(target).toLowerCase();
      if (CODE_EXTS.has(ext) && !isSkippableMinFile(target) && lst.size <= 1024 * 1024 && !seenFiles.has(real)) {
        seenFiles.add(real);
        files.push(target);
      }
      return;
    }
    if (!lst.isDirectory()) return;
    if (visitedDirs.has(real)) return;
    visitedDirs.add(real);

    let entries;
    try {
      entries = fs.readdirSync(target, { withFileTypes: true });
    } catch {
      unreadablePaths++;
      return;
    }
    for (const e of entries) {
      if (IGNORED_DIRS.has(e.name)) continue;
      if (e.isSymbolicLink()) continue;
      walk(path.join(target, e.name), false);
    }
  }

  for (const t of targets) walk(path.resolve(t), true);
  files.sort();
  return { files, unreadablePaths };
}

/**
 * Single-pass O(n) lexer preserving exact line numbers.
 * Handles JS/TS regex literals (/pattern/flags including `[/*]` and `/`/g),
 * nested template literal `${...}` interpolations, Python triple quotes,
 * and Rust lifetimes. Returns both:
 *   - noComments: comments removed, strings/regexes kept
 *   - codeOnly:   comments removed, string/regex bodies blanked
 */
function lexSource(src, ext) {
  const isJs = JS_EXTS.has(ext);
  const hashComments = ext === '.py' || ext === '.rb';
  const backtickStrings = isJs || ext === '.go';
  const noComments = [];
  const codeOnly = [];
  const n = src.length;

  let i = 0;
  let state = 'code'; // code | lineComment | blockComment | sq | dq | bt | regex | pyTdq | pyTsq
  let regexInClass = false;
  let canStartRegex = true;
  let prevNonWs = '';
  const tplBraceStack = []; // tracks nested `{` inside `${ ... }`

  const pushBoth = (s) => { noComments.push(s); codeOnly.push(s); };
  const pushString = (s) => { noComments.push(s); if (s === '\n') codeOnly.push('\n'); };

  while (i < n) {
    const ch = src[i];
    const next = i + 1 < n ? src[i + 1] : '';

    if (state === 'code') {
      if (!hashComments && ch === '/' && next === '/') {
        state = 'lineComment';
        pushBoth('  ');
        i += 2;
      } else if (!hashComments && ch === '/' && next === '*') {
        state = 'blockComment';
        pushBoth('  ');
        i += 2;
      } else if (hashComments && ch === '#') {
        state = 'lineComment';
        pushBoth(' ');
        i += 1;
      } else if (isJs && ch === '/' && canStartRegex && prevNonWs !== '<') {
        state = 'regex';
        regexInClass = false;
        noComments.push('/');
        codeOnly.push('/');
        prevNonWs = '/';
        i += 1;
      } else if (ext === '.py' && ch === '"' && src.slice(i, i + 3) === '"""') {
        state = 'pyTdq';
        noComments.push('"""');
        codeOnly.push('"" ');
        canStartRegex = false;
        i += 3;
      } else if (ext === '.py' && ch === '\'' && src.slice(i, i + 3) === "'''") {
        state = 'pyTsq';
        noComments.push("'''");
        codeOnly.push("'' ");
        canStartRegex = false;
        i += 3;
      } else if (ch === '"') {
        state = 'dq';
        pushBoth('"');
        canStartRegex = false;
        i += 1;
      } else if (ch === '\'') {
        if (ext === '.rs' && /[a-zA-Z_]/.test(next) && src[i + 2] !== '\'') {
          pushBoth(ch);
          i += 1;
        } else {
          state = 'sq';
          pushBoth('\'');
          canStartRegex = false;
          i += 1;
        }
      } else if (backtickStrings && ch === '`') {
        state = 'bt';
        pushBoth('`');
        canStartRegex = false;
        i += 1;
      } else if (isJs && ch === '{' && tplBraceStack.length > 0) {
        tplBraceStack[tplBraceStack.length - 1]++;
        pushBoth('{');
        canStartRegex = true;
        i += 1;
      } else if (isJs && ch === '}' && tplBraceStack.length > 0) {
        if (tplBraceStack[tplBraceStack.length - 1] === 0) {
          tplBraceStack.pop();
          state = 'bt';
          pushBoth('}');
          canStartRegex = false;
        } else {
          tplBraceStack[tplBraceStack.length - 1]--;
          pushBoth('}');
          canStartRegex = false;
        }
        i += 1;
      } else if (/[a-zA-Z_$]/.test(ch)) {
        let j = i + 1;
        while (j < n && /[\w$]/.test(src[j])) j++;
        const word = src.slice(i, j);
        pushBoth(word);
        canStartRegex = REGEX_PREFIX_KEYWORDS.has(word);
        prevNonWs = word[word.length - 1];
        i = j;
      } else {
        pushBoth(ch);
        if (!/\s/.test(ch)) {
          prevNonWs = ch;
          if (ch === ')' || ch === ']' || ch === '}' || /[0-9]/.test(ch)) {
            canStartRegex = false;
          } else {
            canStartRegex = true;
          }
        }
        i += 1;
      }
    } else if (state === 'lineComment') {
      if (ch === '\n') {
        state = 'code';
        pushBoth('\n');
      }
      i += 1;
    } else if (state === 'blockComment') {
      if (ch === '*' && next === '/') {
        state = 'code';
        pushBoth('  ');
        i += 2;
      } else {
        if (ch === '\n') pushBoth('\n');
        i += 1;
      }
    } else if (state === 'regex') {
      if (ch === '\\' && i + 1 < n && next !== '\n') {
        noComments.push(ch + next);
        i += 2;
      } else if (ch === '\n') {
        // Unterminated regex on line — recover gracefully
        state = 'code';
        pushBoth('\n');
        canStartRegex = true;
        i += 1;
      } else if (ch === '[') {
        regexInClass = true;
        noComments.push(ch);
        i += 1;
      } else if (ch === ']') {
        regexInClass = false;
        noComments.push(ch);
        i += 1;
      } else if (ch === '/' && !regexInClass) {
        state = 'code';
        noComments.push('/');
        codeOnly.push('/');
        canStartRegex = false;
        i += 1;
        while (i < n && /[a-z]/i.test(src[i])) {
          noComments.push(src[i]);
          i += 1;
        }
      } else {
        noComments.push(ch);
        i += 1;
      }
    } else if (state === 'dq' || state === 'sq') {
      const quote = state === 'dq' ? '"' : '\'';
      if (ch === '\\' && i + 1 < n) {
        noComments.push(ch + next);
        if (next === '\n') codeOnly.push('\n');
        i += 2;
      } else if (ch === quote) {
        state = 'code';
        pushBoth(quote);
        canStartRegex = false;
        i += 1;
      } else if (ch === '\n') {
        state = 'code';
        pushBoth('\n');
        canStartRegex = true;
        i += 1;
      } else {
        pushString(ch);
        i += 1;
      }
    } else if (state === 'bt') {
      if (ext !== '.go' && ch === '\\' && i + 1 < n) {
        noComments.push(ch + next);
        if (next === '\n') codeOnly.push('\n');
        i += 2;
      } else if (isJs && ch === '$' && next === '{') {
        tplBraceStack.push(0);
        state = 'code';
        pushBoth('${');
        canStartRegex = true;
        i += 2;
      } else if (ch === '`') {
        state = 'code';
        pushBoth('`');
        canStartRegex = false;
        i += 1;
      } else {
        pushString(ch);
        i += 1;
      }
    } else if (state === 'pyTdq' || state === 'pyTsq') {
      const triple = state === 'pyTdq' ? '"""' : "'''";
      if (ch === '\\' && i + 1 < n) {
        noComments.push(ch + next);
        if (next === '\n') codeOnly.push('\n');
        i += 2;
      } else if (src.slice(i, i + 3) === triple) {
        state = 'code';
        noComments.push(triple);
        i += 3;
      } else {
        pushString(ch);
        i += 1;
      }
    }
  }

  return { noComments: noComments.join(''), codeOnly: codeOnly.join('') };
}

function windowText(lines, idx, before, after) {
  const start = Math.max(0, idx - before);
  const end = Math.min(lines.length, idx + after + 1);
  return lines.slice(start, end).join('\n');
}

function isTestFile(filePath) {
  const base = path.basename(filePath);
  const norm = filePath.replace(/\\/g, '/');
  return /(?:^|\/)(?:__tests__|tests?|spec)\//i.test(norm) ||
    /\.(?:test|spec)\.[^.]+$/i.test(base) ||
    /_test\.(?:go|py|rs)$/i.test(base) ||
    /^test_.*\.py$/i.test(base);
}

function scanFile(filePath, leads, state, max, perFileMax) {
  let src;
  try {
    src = fs.readFileSync(filePath, 'utf8');
  } catch {
    state.filesUnreadable++;
    return;
  }
  state.filesScanned++;

  const ext = path.extname(filePath).toLowerCase();
  const rel = path.relative(process.cwd(), filePath).replace(/\\/g, '/');
  const rawLines = src.split(/\r?\n/);
  const { noComments, codeOnly } = lexSource(src, ext);
  const noCommentLines = noComments.split(/\r?\n/);
  const cleanLines = codeOnly.split(/\r?\n/);
  const isTest = isTestFile(filePath);
  const isJs = JS_EXTS.has(ext);
  let fileLeadCount = 0;

  const pushLead = (lens, lineIdx, reason) => {
    if (leads.length >= max || fileLeadCount >= perFileMax) {
      state.truncated = true;
      return;
    }
    fileLeadCount++;
    leads.push({
      lens,
      file: rel,
      line: lineIdx + 1,
      reason,
      snippet: (rawLines[lineIdx] || '').trim().slice(0, 110),
    });
  };

  for (let i = 0; i < cleanLines.length; i++) {
    const line = cleanLines[i];
    const noCommLine = noCommentLines[i] || '';
    const trimmed = line.trim();
    if (!trimmed) continue;

    // VT: Universal quantifiers without non-empty guard (reject tautologies like .length >= 0)
    if (/\.every\s*\(/.test(line)) {
      const beforeCtx = windowText(cleanLines, i, 3, 0);
      if (!/\.(?:length|size)\s*(?:>\s*0|>=\s*[1-9]|!==?\s*0|===?\s*[1-9])|!\s*isEmpty\b|\bisNonEmpty\b/.test(beforeCtx)) {
        pushLead('VT', i, '.every() without visible non-empty guard (check fail-open on [])');
      }
    }
    // Python built-in all() — exclude ORM method calls like User.objects.all()
    if (ext === '.py' && /(?<!\.)\ball\s*\(/.test(line)) {
      const beforeCtx = windowText(cleanLines, i, 3, 0);
      if (!/\blen\s*\([^)]+\)\s*(?:>\s*0|>=\s*[1-9]|!=\s*0|==\s*[1-9])|\bif\s+\w+\s+and\b/.test(beforeCtx)) {
        pushLead('VT', i, 'Python all() without visible non-empty check (vacuously True on empty)');
      }
    }

    // VT: Test assertions inside loops without a preceding non-empty / assertion-count guard
    const isFixedBoundOrLiteralLoop =
      /\bfor\s+\w+\s*:?=\s*0\s*;\s*\w+\s*<\s*[1-9]\d*\s*;/.test(line) ||
      /\brange\s+(?:\[\][^\s{]+|map\[[^\]]+\][^\s{]+)\s*\{\s*[^}\s]/.test(line) ||
      /\bfor\s+deadline\b/.test(line);
    if (isTest && !isFixedBoundOrLiteralLoop && /\bfor\s*\(|\bfor\s+[^;{\n]+\b(?:in|range)\b|\bfor\s+[^;{\n]+;[^;{\n]+;|\.forEach\s*\(/.test(line)) {
      const beforeCtx = windowText(cleanLines, i, 4, 0);
      const bodyCtx = windowText(cleanLines, i, 0, 8);
      const hasBodyAssertion = /\b(?:expect\s*\(|assert\b|t\.(?:Error|Errorf|Fatal|Fatalf|Fail|FailNow)\b|require\.|assert\.)/.test(bodyCtx);
      const hasPriorGuard =
        /\.(?:length|size)\b[^\n]*(?:toBeGreaterThan\s*\(\s*0\s*\)|toBe\s*\(\s*[1-9]|>\s*0|>=\s*[1-9]|!==?\s*0|===?\s*[1-9])/.test(beforeCtx) ||
        /\btoHaveLength\s*\(\s*[1-9]/.test(beforeCtx) ||
        /\blen\s*\([^)]+\)\s*(?:>\s*0|>=\s*[1-9]|!=\s*0|==\s*[1-9])/.test(beforeCtx) ||
        /\bassertions\s*\(\s*[1-9]/.test(beforeCtx) ||
        /\bNotEmpty\s*\(/.test(beforeCtx);
      if (hasBodyAssertion && !hasPriorGuard) {
        pushLead('VT', i, 'Test assertion inside loop without visible preceding non-empty or assertion-count guard');
      }
    }

    // LV: Loading/submitting/busy state set true without nearby finally (skip param defaults)
    if (isJs &&
        /\bset(?:Is)?(?:Loading|Submitting|Saving|Pending|Busy)\s*\(\s*true\s*\)|\b(?:isLoading|loading|submitting)(?:\.value)?\s*=\s*true\b/.test(line) &&
        !/\b(?:function|const|let|var)\b[^{]*\{[^}]*=\s*true/.test(line) &&
        !/^\s*\w+\s*=\s*true\s*[,)]/.test(line)) {
      const afterCtx = windowText(cleanLines, i, 1, 25);
      if (!/\bfinally\b/.test(afterCtx)) {
        pushLead('LV', i, 'Loading/busy state set true without visible finally block nearby');
      }
    }

    // LV (Go): Linear-time Lock/RLock check (handles single-line `mu.Lock(); defer mu.Unlock()`)
    if (ext === '.go') {
      const lockMatch = line.match(/(?<![\w.])([\w.]+\.)(R?Lock)\s*\(\s*\)/);
      if (lockMatch) {
        const recv = lockMatch[1];
        const unlockName = lockMatch[2] === 'RLock' ? 'RUnlock' : 'Unlock';
        const escapedRecv = recv.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const deferRe = new RegExp(`\\bdefer\\s+${escapedRecv}${unlockName}\\s*\\(`);
        const unlockRe = new RegExp(`${escapedRecv}${unlockName}\\s*\\(`);
        const sameLineRest = line.slice(lockMatch.index + lockMatch[0].length);
        const afterLines = [sameLineRest, ...cleanLines.slice(i + 1, Math.min(cleanLines.length, i + 20))];
        const afterText = afterLines.join('\n');
        if (!deferRe.test(afterText)) {
          const unlockIdx = afterLines.findIndex(l => unlockRe.test(l));
          if (unlockIdx === -1) {
            pushLead('LV', i, `Go ${lockMatch[2]}() without visible ${unlockName}() or defer ${unlockName}() nearby`);
          } else {
            const between = afterLines.slice(0, unlockIdx).join('\n');
            if (/\b(?:return|continue|break|goto)\b/.test(between)) {
              pushLead('LV', i, `Go ${lockMatch[2]}() has early exit before ${unlockName}() without defer`);
            }
          }
        }
      }
      if (/\berr\s*==\s*context\.(?:Canceled|DeadlineExceeded)\b/.test(line)) {
        pushLead('LV', i, 'Direct == check against context sentinel error (wrapped errors miss; prefer errors.Is)');
      }
    }

    // RC: Network calls in JS/TS UI without AbortController/sequence guard/query cache
    if (isJs && /(?<!\.)\bfetch\s*\(|\baxios\.(?:get|post|put|patch|delete|request)\s*\(/.test(line)) {
      const ctx = windowText(cleanLines, i, 12, 12);
      if (!/\b(?:AbortController|signal|requestId|reqId|seq|latestReq|latestId|cancelled|canceled|isStale|useQuery|useSWR)\b/.test(ctx)) {
        pushLead('RC', i, 'Network call without visible AbortController, sequence guard, or query cache');
      }
    }

    // DL: ResizeObserver mutating layout/overflow
    if (isJs && /\bnew\s+ResizeObserver\b/.test(line)) {
      const afterCtx = windowText(cleanLines, i, 0, 15);
      if (/\.style\.|classList\.|\boverflow\b|\bscrollHeight\b|\bsetHeight\b|\bsetWidth\b/.test(afterCtx)) {
        pushLead('DL', i, 'ResizeObserver mutating layout/style (check scrollbar boundary livelock)');
      }
    }

    // IB: High-frequency DOM listeners without throttle or rAF (run on comment-stripped line!)
    if (isJs && /\baddEventListener\s*\(\s*['"](?:scroll|resize|mousemove|pointermove|wheel)['"]/.test(noCommLine)) {
      const ctx = windowText(cleanLines, i, 2, 10);
      if (!/\b(?:throttle|requestAnimationFrame|rAF|rafId|ticking)\b/.test(ctx)) {
        pushLead('IB', i, 'High-frequency DOM listener without visible throttle or rAF batching');
      }
    }
    if (isJs && /(?:\.onmessage\s*=|\baddEventListener\s*\(\s*['"]message['"]|\.on\s*\(\s*['"]data['"])/.test(noCommLine)) {
      const ctx = windowText(cleanLines, i, 1, 14);
      if (/\bset[A-Z]\w*\s*\(|\.push\s*\(/.test(ctx) &&
          !/\b(?:slice|shift)\s*\(|\bring(?:Buffer|_?buf)?\b|\bmax(?:Len|Size|Items)\b|\bMAX_|\brequestAnimationFrame\b|\bbatch\b|\bflush\b/i.test(ctx)) {
        pushLead('IB', i, 'Stream handler mutating state/array without visible bound or rAF batching');
      }
    }

    // SI: Unstable render keys (run on comment-stripped line so trailing comments don't false-fire!)
    if (isJs && (
      /\bkey\s*=\s*\{\s*(?:i|idx|index|Math\.random\s*\(\s*\)|(?:crypto\.)?randomUUID\s*\(\s*\)|uuid(?:v4)?\s*\(\s*\))\s*\}/.test(noCommLine) ||
      /\bkey\s*=\s*\{\s*`[^`]*\$\{\s*(?:i|idx|index)\s*\}[^`]*`\s*\}/.test(noCommLine) ||
      /:key\s*=\s*["'](?:i|idx|index)["']/.test(noCommLine)
    )) {
      pushLead('SI', i, 'Array index or random ID used as render key (check if list reorders/filters)');
    }
  }
}

const { json, max, perFileMax, targets } = parseCli(process.argv.slice(2));
const { files, unreadablePaths } = collectFiles(targets);

const leads = [];
const state = { filesScanned: 0, filesUnreadable: unreadablePaths, filesSkippedDueToCap: 0, truncated: false };

for (const f of files) {
  if (leads.length >= max) {
    state.filesSkippedDueToCap++;
    state.truncated = true;
    continue;
  }
  scanFile(f, leads, state, max, perFileMax);
}

if (json) {
  console.log(JSON.stringify({
    filesDiscovered: files.length,
    filesScanned: state.filesScanned,
    filesUnreadable: state.filesUnreadable,
    filesSkippedDueToCap: state.filesSkippedDueToCap,
    leadCount: leads.length,
    truncated: state.truncated,
    leads,
  }, null, 2));
} else {
  const skipNote = state.filesSkippedDueToCap > 0 ? ` (${state.filesSkippedDueToCap} file(s) skipped due to --max ${max})` : '';
  const unreadNote = state.filesUnreadable > 0 ? ` (${state.filesUnreadable} unreadable path(s) skipped)` : '';
  console.log(`Scanned ${state.filesScanned}/${files.length} file(s); found ${leads.length} candidate lead(s)${state.truncated ? ' [truncated]' : ''}${skipNote}${unreadNote}.`);
  console.log('NOTE: Candidate leads only — verify in source context before reporting.');
  for (const l of leads) {
    console.log(`[${l.lens}] ${l.file}:${l.line} — ${l.reason}`);
    console.log(`    ${l.snippet}`);
  }
}
