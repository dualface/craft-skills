#!/usr/bin/env node
/**
 * Candidate copy & verb-consistency scanner for craft-copy.
 * Zero-dependency Node.js (ESM, Node >= 18.3). Outputs heuristic LEADS + verb inventory only.
 * Usage: node scan-copy.mjs [--json] [--max <N>] [--per-file <N>] [--include-tests] [--] <path...>
 */
import fs from 'fs';
import path from 'path';
import { parseArgs } from 'util';

const IGNORED_DIRS = new Set([
  '.git', 'node_modules', 'dist', 'build', 'out', 'coverage', 'vendor',
  '.next', '.nuxt', '.svelte-kit', 'target', '__pycache__', '.venv', 'venv',
  'public', 'resources', 'themes', 'tmp',
]);

const MARKUP_EXTS = new Set(['.html', '.htm', '.jsx', '.tsx', '.vue', '.svelte']);
const LOCALE_EXTS = new Set(['.json', '.yaml', '.yml', '.toml']);
const CODE_EXTS = new Set(['.js', '.mjs', '.cjs', '.ts', '.py', '.go', '.rs', '.swift', '.kt']);
const TARGET_EXTS = new Set([...MARKUP_EXTS, ...LOCALE_EXTS, ...CODE_EXTS]);

const REGEX_PREFIX_KEYWORDS = new Set([
  'return', 'throw', 'case', 'in', 'of', 'typeof', 'void', 'delete', 'await', 'yield', 'else', 'do', 'new',
]);

const TAG_PREFIX_KEYWORDS = new Set([
  'return', 'yield', 'else', 'case', 'default', 'export', 'await', 'throw', 'in', 'of',
]);

const VAGUE_EXACT_RE = /^(?:ok|cancel|yes|no|confirm|submit|确定|取消|是|否|确认|提交|はい|いいえ|キャンセル|確認)$/i;
const TUI_VAGUE_HINT_RE = /\b[yn]\s*:\s*confirm\b|Esc\s*:\s*cancel\b/i;
const WEAK_SCENT_RE = /^(?:click here|learn more|read more|more|other|others|general|misc|details|点击这里|点此|了解更多|查看更多|更多|其他|通用|详情|詳細|その他)$/i;
const EMPTY_OR_CRYPTIC_RE = /^(?:no data|no items|empty|nothing here|something went wrong|unknown error|operation failed|request failed|an error occurred|暂无数据|暂无内容|操作失败|发生错误|未知错误|请求失败|系统异常)[!！.。]*$/i;

// Precompiled verb-family matchers (EN inflections + ZH + JA)
const EN_VERB_MATCHERS = [
  ['delete', /\bdelet(?:e|ed|es|ing)\b/i],
  ['remove', /\bremov(?:e|ed|es|ing)\b/i],
  ['drop', /\bdrop(?:ped|ping|s)?\b/i],
  ['clean', /\bclean(?:ed|ing|s)?\b/i],
  ['archive', /\barchiv(?:e|ed|es|ing)\b/i],
  ['clear', /\bclear(?:ed|ing|s)?\b/i],
  ['discard', /\bdiscard(?:ed|ing|s)?\b/i],
  ['cancel', /\bcancell?(?:ed|ing|s)?\b/i],
  ['close', /\bclos(?:e|ed|es|ing)\b/i],
  ['revoke', /\brevok(?:e|ed|es|ing)\b/i],
  ['purge', /\bpurg(?:e|ed|es|ing)\b/i],
  ['reset', /\breset(?:s|ting)?\b/i],
  ['erase', /\beras(?:e|ed|es|ing)\b/i],
  ['dismiss', /\bdismiss(?:ed|es|ing)?\b/i],
];

const ZH_VERBS = ['删除', '移除', '归档', '存档', '清空', '清理', '丢弃', '放弃', '取消', '关闭', '撤销', '吊销', '重置'];
const JA_VERBS = ['削除', '除去', 'アーカイブ', 'クリア', '破棄', 'キャンセル', '閉じる', '取り消', 'リセット'];

function printHelp() {
  console.log(`Usage: node scan-copy.mjs [options] [--] <path...>

Scan UI markup, i18n bundles, and CLI strings for copy leads (VF, FL, MC) and
extract an action verb inventory (EN/ZH/JA) to surface verb drift.

Options:
  --json             Output machine-readable JSON
  --max <N>          Maximum total leads (positive integer, default: 80)
  --per-file <N>     Maximum leads per file (default: 15)
  --include-tests    Include test files when scanning directories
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
        'include-tests': { type: 'boolean' },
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
  return {
    json: Boolean(parsed.values.json),
    includeTests: Boolean(parsed.values['include-tests']),
    max: parsePositiveInt(parsed.values.max ?? '80', '--max'),
    perFileMax: parsePositiveInt(parsed.values['per-file'] ?? '15', '--per-file'),
    targets: parsed.positionals.length ? parsed.positionals : ['.'],
  };
}

function isTestFile(filePath) {
  const base = path.basename(filePath);
  const norm = filePath.replace(/\\/g, '/');
  return /(?:^|\/)(?:__tests__|tests?|spec)\//i.test(norm) ||
    /\.(?:test|spec)\.[^.]+$/i.test(base) ||
    /_test\.(?:go|py|rs)$/i.test(base) ||
    /^test_.*\.py$/i.test(base);
}

function isLockOrConfig(filePath) {
  const lower = filePath.toLowerCase();
  const base = path.basename(lower);
  return lower.endsWith('.min.js') || lower.endsWith('.min.mjs') ||
    base === 'package-lock.json' || base === 'pnpm-lock.yaml' || base === 'yarn.lock' ||
    base === 'package.json' || base === 'tsconfig.json' || base === 'skills-lock.json';
}

function collectFiles(targets, includeTests) {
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
      if (TARGET_EXTS.has(ext) &&
          !isLockOrConfig(target) &&
          (isExplicit || includeTests || !isTestFile(target)) &&
          lst.size <= 1024 * 1024 &&
          !seenFiles.has(real)) {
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
 * Linear O(n) comment stripper preserving strings, regex literals, URLs (`https://`),
 * English contractions (`Don't`), and exact line numbers.
 */
function stripCommentsPreserveStrings(src, ext) {
  const isHtml = ext === '.html' || ext === '.htm';
  const isMarkup = MARKUP_EXTS.has(ext);
  const hashComments = ext === '.py' || ext === '.yaml' || ext === '.yml' || ext === '.toml';
  const slashComments = !hashComments && !isHtml && ext !== '.json';
  const isJsLike = ext === '.js' || ext === '.mjs' || ext === '.cjs' || ext === '.ts' || ext === '.jsx' || ext === '.tsx' || ext === '.vue' || ext === '.svelte';
  const n = src.length;
  const out = [];
  let i = 0;
  let state = 'code'; // code | bt
  let canStartRegex = true;
  let prevNonWs = '';
  const tplBraceStack = [];

  while (i < n) {
    const ch = src[i];
    const next = i + 1 < n ? src[i + 1] : '';
    const prevRaw = i > 0 ? src[i - 1] : '';

    if (state === 'bt') {
      if (ch === '\\' && i + 1 < n) {
        out.push(ch, next);
        i += 2;
        continue;
      }
      if (isJsLike && ch === '$' && next === '{') {
        tplBraceStack.push(0);
        state = 'code';
        out.push('${');
        canStartRegex = true;
        prevNonWs = '{';
        i += 2;
        continue;
      }
      out.push(ch);
      if (ch === '`') {
        state = 'code';
        canStartRegex = false;
        prevNonWs = '`';
      }
      i++;
      continue;
    }

    if (isMarkup && src.startsWith('<!--', i)) {
      const end = src.indexOf('-->', i + 4);
      const stop = end === -1 ? n : end + 3;
      for (let k = i; k < stop; k++) out.push(src[k] === '\n' ? '\n' : ' ');
      i = stop;
      continue;
    }

    if (isMarkup && src.startsWith('{/*', i)) {
      const end = src.indexOf('*/}', i + 3);
      const stop = end === -1 ? n : end + 3;
      for (let k = i; k < stop; k++) out.push(src[k] === '\n' ? '\n' : ' ');
      i = stop;
      continue;
    }

    // Preserve URLs like `https://` / `http://` / `ws://` (where `:` immediately precedes `//`)
    if (slashComments && ch === '/' && next === '/' && prevRaw !== ':') {
      while (i < n && src[i] !== '\n') { out.push(' '); i++; }
      continue;
    }

    if (slashComments && ch === '/' && next === '*') {
      const end = src.indexOf('*/', i + 2);
      const stop = end === -1 ? n : end + 2;
      for (let k = i; k < stop; k++) out.push(src[k] === '\n' ? '\n' : ' ');
      i = stop;
      continue;
    }

    if (hashComments && ch === '#') {
      while (i < n && src[i] !== '\n') { out.push(' '); i++; }
      continue;
    }

    // Preserve JS/TS regex literals (`/pattern/flags`) so `/`/g` never starts a backtick string
    if (isJsLike && ch === '/' && canStartRegex && prevNonWs !== '<') {
      let p = i + 1;
      let inClass = false;
      let closed = false;
      while (p < n && src[p] !== '\n') {
        if (src[p] === '\\' && p + 1 < n && src[p + 1] !== '\n') { p += 2; continue; }
        if (src[p] === '[') inClass = true;
        else if (src[p] === ']') inClass = false;
        else if (src[p] === '/' && !inClass) { closed = true; p++; break; }
        p++;
      }
      if (closed) {
        while (p < n && /[a-z]/i.test(src[p])) p++;
        out.push(src.slice(i, p));
        canStartRegex = false;
        prevNonWs = '/';
        i = p;
        continue;
      }
    }

    // Template literal in JS/Go
    if ((isJsLike || ext === '.go') && ch === '`') {
      state = 'bt';
      out.push('`');
      canStartRegex = false;
      prevNonWs = '`';
      i++;
      continue;
    }

    // Single/double-quoted strings (skip contractions like `Don't` in markup prose!)
    if (!isHtml && (ch === '"' || (ch === '\'' && !(isMarkup && /[a-zA-Z]/.test(prevRaw))))) {
      const quote = ch;
      out.push(ch);
      i++;
      while (i < n) {
        const c = src[i];
        if (c === '\\' && i + 1 < n) {
          out.push(c, src[i + 1]);
          i += 2;
          continue;
        }
        out.push(c);
        i++;
        if (c === quote || c === '\n') break;
      }
      canStartRegex = false;
      prevNonWs = quote;
      continue;
    }

    if (isJsLike && ch === '{' && tplBraceStack.length > 0) {
      tplBraceStack[tplBraceStack.length - 1]++;
      out.push('{');
      canStartRegex = true;
      prevNonWs = '{';
      i++;
      continue;
    }

    if (isJsLike && ch === '}' && tplBraceStack.length > 0) {
      if (tplBraceStack[tplBraceStack.length - 1] === 0) {
        tplBraceStack.pop();
        state = 'bt';
      } else {
        tplBraceStack[tplBraceStack.length - 1]--;
      }
      out.push('}');
      canStartRegex = false;
      prevNonWs = '}';
      i++;
      continue;
    }

    if (/[a-zA-Z_$]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[\w$]/.test(src[j])) j++;
      const word = src.slice(i, j);
      out.push(word);
      canStartRegex = REGEX_PREFIX_KEYWORDS.has(word);
      prevNonWs = word[word.length - 1];
      i = j;
      continue;
    }

    out.push(ch);
    if (!/\s/.test(ch)) {
      prevNonWs = ch;
      canStartRegex = !(ch === ')' || ch === ']' || ch === '}' || /[0-9]/.test(ch));
    }
    i++;
  }
  return out.join('');
}

function buildLineStarts(src) {
  const starts = [0];
  for (let i = 0; i < src.length; i++) {
    if (src[i] === '\n') starts.push(i + 1);
  }
  return starts;
}

function offsetToLine(starts, offset) {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (starts[mid] <= offset) lo = mid + 1;
    else hi = mid - 1;
  }
  return hi + 1;
}

function unescapeStr(s) {
  return s.replace(/\\(["'\\])/g, '$1').replace(/\\n/g, ' ').trim();
}

/**
 * Linear O(n) JSON string-value extractor preserving exact 1-based line numbers
 * and full dot-delimited key paths (zero collisions on repeated nested leaf keys).
 */
function extractJsonEntries(src) {
  const entries = [];
  const n = src.length;
  const stack = [];
  let i = 0;
  let line = 1;

  while (i < n) {
    const ch = src[i];
    if (ch === '\n') { line++; i++; continue; }
    if (ch === ' ' || ch === '\t' || ch === '\r') { i++; continue; }

    if (ch === '{') { stack.push({ type: 'obj', expectingKey: true, key: '' }); i++; continue; }
    if (ch === '[') { stack.push({ type: 'arr', idx: 0 }); i++; continue; }
    if (ch === '}' || ch === ']') { stack.pop(); i++; continue; }
    if (ch === ':') {
      if (stack.length && stack[stack.length - 1].type === 'obj') stack[stack.length - 1].expectingKey = false;
      i++;
      continue;
    }
    if (ch === ',') {
      if (stack.length) {
        const top = stack[stack.length - 1];
        if (top.type === 'obj') { top.expectingKey = true; top.key = ''; }
        else top.idx++;
      }
      i++;
      continue;
    }
    if (ch === '"') {
      const startLine = line;
      const start = i;
      i++;
      while (i < n) {
        if (src[i] === '\\' && i + 1 < n) {
          if (src[i + 1] === '\n') line++;
          i += 2;
        } else if (src[i] === '"') {
          i++;
          break;
        } else {
          if (src[i] === '\n') line++;
          i++;
        }
      }
      const rawToken = src.slice(start, i);
      let decoded;
      try { decoded = JSON.parse(rawToken); } catch { decoded = unescapeStr(rawToken.slice(1, -1)); }
      const top = stack[stack.length - 1];
      if (top && top.type === 'obj' && top.expectingKey) {
        top.key = decoded;
      } else {
        const text = String(decoded).replace(/\s+/g, ' ').trim();
        if (text) {
          const keyPath = stack.map(f => (f.type === 'obj' ? f.key : `[${f.idx}]`)).filter(Boolean).join('.');
          entries.push({ line: startLine, text, keyPath });
        }
      }
      continue;
    }
    i++;
  }
  return entries;
}

/**
 * Stack-based O(n) HTML/JSX markup text extractor:
 * - Handles conditional rendering `{cond && <button>OK</button>}` and `.map(x => <button>Delete</button>)`
 * - Handles `return <button>OK</button>` while rejecting TS generics (`function f<T>`, `type Fn = <T>(...)`)
 * - Captures text after self-closing children (`<button><Icon />OK</button>`), closed children (`<span>*</span> OK`),
 *   and JSX expressions (`<button>{icon} OK</button>`)
 * - Reports exact line of first non-whitespace char of extracted text
 */
function extractMarkupTextEntries(markupBody, lineStarts) {
  const entries = [];
  const n = markupBody.length;
  // Stack frames: { type: 'tag', name } | { type: 'expr', braceDepth }
  const stack = [];
  let i = 0;

  const topFrame = () => stack[stack.length - 1];
  const insideTagChildren = () => topFrame()?.type === 'tag';

  const emitTextSegment = (segStart, segEnd) => {
    const rawSeg = markupBody.slice(segStart, segEnd);
    const nonWsOffset = rawSeg.search(/\S/);
    if (nonWsOffset === -1) return;
    const text = rawSeg.replace(/\s+/g, ' ').trim();
    if (text.length >= 1 && text.length <= 240 && !/^[0-9.,:%+\-*/()[\]—–·|&;=!?]+$/.test(text)) {
      entries.push({ line: offsetToLine(lineStarts, segStart + nonWsOffset), text, keyPath: '' });
    }
  };

  const isValidTagStart = (pos, tagName) => {
    let p = pos - 1;
    while (p >= 0 && (markupBody[p] === ' ' || markupBody[p] === '\t')) p--;
    if (p >= 0) {
      const prev = markupBody[p];
      if (/[\w$]/.test(prev)) {
        // Allow JS keywords like `return <button>`, `yield <div`, `else <span`; reject `removeItem<T>`, `Array<string>`
        let w = p;
        while (w > 0 && /[\w$]/.test(markupBody[w - 1])) w--;
        const word = markupBody.slice(w, p + 1);
        if (!TAG_PREFIX_KEYWORDS.has(word)) return false;
      } else if (prev === ')' || prev === ']') {
        return false;
      }
    }
    return true;
  };

  while (i < n) {
    // When directly inside a tag's children, collect text until `<` or `{`
    if (insideTagChildren()) {
      const ch = markupBody[i];
      if (ch !== '<' && ch !== '{') {
        const segStart = i;
        while (i < n && markupBody[i] !== '<' && markupBody[i] !== '{') i++;
        emitTextSegment(segStart, i);
        continue;
      }
      if (ch === '{') {
        stack.push({ type: 'expr', braceDepth: 1 });
        i++;
        continue;
      }
    }

    const ch = markupBody[i];

    // Inside JS expression `{ ... }` embedded in JSX
    if (topFrame()?.type === 'expr') {
      if (ch === '"' || ch === '\'' || ch === '`') {
        const q = ch;
        i++;
        while (i < n) {
          if (markupBody[i] === '\\' && i + 1 < n) { i += 2; continue; }
          const c = markupBody[i++];
          if (c === q) break;
          if (q !== '`' && c === '\n') break;
        }
        continue;
      }
      if (ch === '{') { topFrame().braceDepth++; i++; continue; }
      if (ch === '}') {
        topFrame().braceDepth--;
        if (topFrame().braceDepth === 0) stack.pop();
        i++;
        continue;
      }
    }

    if (ch !== '<') {
      i++;
      continue;
    }

    // Closing tag `</tag>` or `</>`
    if (markupBody[i + 1] === '/') {
      const gt = markupBody.indexOf('>', i + 2);
      if (gt === -1) break;
      const closeName = markupBody.slice(i + 2, gt).trim();
      for (let k = stack.length - 1; k >= 0; k--) {
        if (stack[k].type === 'tag' && (stack[k].name === closeName || closeName === '')) {
          stack.splice(k, 1);
          break;
        }
      }
      i = gt + 1;
      continue;
    }

    // Fragment open `<>`
    if (markupBody[i + 1] === '>') {
      stack.push({ type: 'tag', name: '' });
      i += 2;
      continue;
    }

    const tagMatch = markupBody.slice(i + 1, i + 40).match(/^([a-zA-Z][a-zA-Z0-9._-]*)(?=[\s/>])/);
    if (!tagMatch || !isValidTagStart(i, tagMatch[1])) {
      i++;
      continue;
    }
    const tagName = tagMatch[1];

    // Scan to real end `>` of opening tag skipping quotes and balanced `{ ... }`
    let p = i + 1 + tagName.length;
    let bd = 0;
    let inQ = '';
    let tagEnd = -1;
    let selfClosing = false;
    const limit = Math.min(n, i + 2000);

    while (p < limit) {
      const c = markupBody[p];
      if (inQ) {
        if (c === '\\' && p + 1 < limit) { p += 2; continue; }
        if (c === inQ) inQ = '';
        p++;
        continue;
      }
      if (c === '"' || c === '\'' || c === '`') { inQ = c; p++; continue; }
      if (c === '{') { bd++; p++; continue; }
      if (c === '}') { if (bd > 0) bd--; p++; continue; }
      if (bd === 0 && c === '>') {
        tagEnd = p;
        let b = p - 1;
        while (b > i && /\s/.test(markupBody[b])) b--;
        selfClosing = markupBody[b] === '/';
        break;
      }
      p++;
    }

    if (tagEnd === -1) { i++; continue; }

    // Reject TS generic type parameters like `type Fn = <T>(remove: T) => void`:
    // Uppercase non-self-closing tag MUST have a matching closing tag `</TagName>` in the file.
    const isUpper = /^[A-Z]/.test(tagName);
    if (isUpper && !selfClosing && !markupBody.includes(`</${tagName}>`)) {
      i = tagEnd + 1;
      continue;
    }

    i = tagEnd + 1;
    if (!selfClosing) {
      stack.push({ type: 'tag', name: tagName });
    }
  }

  return entries;
}

function extractEntries(src, ext) {
  if (ext === '.json') return extractJsonEntries(src);

  const clean = stripCommentsPreserveStrings(src, ext);
  const lineStarts = buildLineStarts(clean);
  const lines = clean.split(/\r?\n/);
  const entries = [];

  if (ext === '.yaml' || ext === '.yml') {
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (!trimmed) continue;
      const m = lines[i].match(/^\s*([\w.-]+)\s*:\s*(?:"((?:\\.|[^"\\\n])+)"|'((?:''|[^'\n])+)'|([^\n]+?))\s*$/);
      if (m) {
        const val = (m[2] ?? m[3] ?? m[4] ?? '').trim();
        if (val && !/^[|>][-+]?$/.test(val) && !/^(?:true|false|null|\d+(?:\.\d+)?)$/i.test(val)) {
          entries.push({ line: i + 1, text: unescapeStr(val), keyPath: m[1] });
        }
      }
    }
    return entries;
  }

  if (ext === '.toml') {
    for (let i = 0; i < lines.length; i++) {
      if (!lines[i].trim()) continue;
      for (const m of lines[i].matchAll(/([\w.-]+)\s*=\s*(?:"((?:\\.|[^"\\\n])+)"|'([^'\n]+)')/g)) {
        entries.push({ line: i + 1, text: unescapeStr(m[2] ?? m[3] ?? ''), keyPath: m[1] });
      }
    }
    return entries;
  }

  let markupBody = clean;
  if (ext === '.html' || ext === '.htm' || ext === '.vue' || ext === '.svelte') {
    markupBody = clean
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, m => m.replace(/[^\n]/g, ' '))
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, m => m.replace(/[^\n]/g, ' '));
  }

  if (MARKUP_EXTS.has(ext)) {
    entries.push(...extractMarkupTextEntries(markupBody, lineStarts));
  }

  // UI attributes & named message properties across markup and code files
  const propRe = /\b(?:label|title|text|placeholder|aria-label|message|error|description|cta|button|confirmText|cancelText|emptyText|help|alt)\s*[:=]\s*(?:"((?:\\.|[^"\\\n]){1,300})"|'((?:\\.|[^'\\\n]){1,300})'|`((?:\\.|[^`\\\n]){1,300})`)/gi;
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    for (const m of lines[i].matchAll(propRe)) {
      const val = unescapeStr(m[1] ?? m[2] ?? m[3] ?? '');
      if (val) entries.push({ line: i + 1, text: val, keyPath: '' });
    }
  }

  return entries;
}

function scanFile(filePath, leads, verbCounts, state, max, perFileMax) {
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
  const entries = extractEntries(src, ext);
  let fileLeadCount = 0;

  const seen = new Set();

  const pushLead = (rule, lineNum, text, reason) => {
    if (leads.length >= max || fileLeadCount >= perFileMax) {
      state.truncated = true;
      return;
    }
    fileLeadCount++;
    leads.push({
      rule,
      file: rel,
      line: lineNum,
      text: text.slice(0, 100),
      reason,
      snippet: (rawLines[lineNum - 1] || '').trim().slice(0, 110),
    });
  };

  for (const e of entries) {
    const dedupKey = `${e.line}::${e.keyPath || ''}::${e.text.toLowerCase()}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    if (VAGUE_EXACT_RE.test(e.text) || TUI_VAGUE_HINT_RE.test(e.text)) {
      pushLead('VF', e.line, e.text, 'Potentially ambiguous action label or TUI confirm hint (check verb-first rule)');
    } else if (WEAK_SCENT_RE.test(e.text)) {
      pushLead('FL', e.line, e.text, 'Weak information scent label (replace with specific keywords)');
    } else if (EMPTY_OR_CRYPTIC_RE.test(e.text)) {
      pushLead('MC', e.line, e.text, 'Bare empty state or dead-end error message');
    }

    for (const [canon, re] of EN_VERB_MATCHERS) {
      if (re.test(e.text)) verbCounts.en[canon] = (verbCounts.en[canon] || 0) + 1;
    }
    for (const v of ZH_VERBS) {
      if (e.text.includes(v)) verbCounts.zh[v] = (verbCounts.zh[v] || 0) + 1;
    }
    for (const v of JA_VERBS) {
      if (e.text.includes(v)) verbCounts.ja[v] = (verbCounts.ja[v] || 0) + 1;
    }
  }
}

const { json, includeTests, max, perFileMax, targets } = parseCli(process.argv.slice(2));
const { files, unreadablePaths } = collectFiles(targets, includeTests);

const leads = [];
const verbCounts = { en: {}, zh: {}, ja: {} };
const state = { filesScanned: 0, filesUnreadable: unreadablePaths, truncated: false };

for (const f of files) {
  scanFile(f, leads, verbCounts, state, max, perFileMax);
}

if (json) {
  console.log(JSON.stringify({
    filesDiscovered: files.length,
    filesScanned: state.filesScanned,
    filesUnreadable: state.filesUnreadable,
    leadCount: leads.length,
    truncated: state.truncated,
    verbCounts,
    leads,
  }, null, 2));
} else {
  const fmt = obj => Object.entries(obj).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(', ');
  const unreadNote = state.filesUnreadable > 0 ? ` (${state.filesUnreadable} unreadable path(s) skipped)` : '';
  console.log(`Scanned ${state.filesScanned}/${files.length} file(s); found ${leads.length} copy lead(s)${state.truncated ? ' [truncated]' : ''}${unreadNote}.`);
  console.log(`Verb inventory (EN): ${fmt(verbCounts.en) || 'none detected'}`);
  console.log(`Verb inventory (ZH): ${fmt(verbCounts.zh) || 'none detected'}`);
  if (Object.keys(verbCounts.ja).length) console.log(`Verb inventory (JA): ${fmt(verbCounts.ja)}`);
  console.log('NOTE: Candidate leads only — verify in UI/call-site context before reporting.');
  for (const l of leads) {
    console.log(`[${l.rule}] ${l.file}:${l.line} — "${l.text}" (${l.reason})`);
  }
}
