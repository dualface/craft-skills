#!/usr/bin/env node
/**
 * Candidate UI craft scanner for craft-ui.
 * Zero-dependency Node.js (ESM, Node >= 18.3). Outputs heuristic LEADS only — never hard findings.
 * Usage: node scan-ui.mjs [--json] [--max <N>] [--per-file <N>] [--] <path...>
 */
import fs from 'fs';
import path from 'path';
import { parseArgs } from 'util';

const IGNORED_DIRS = new Set([
  '.git', 'node_modules', 'dist', 'build', 'out', 'coverage', 'vendor',
  '.next', '.nuxt', '.svelte-kit', 'target', '__pycache__', '.venv', 'venv',
  'public', 'resources', 'themes', 'tmp',
]);

const CSS_EXTS = new Set(['.css', '.scss', '.less']);
const UI_EXTS = new Set(['.html', '.htm', '.jsx', '.tsx', '.vue', '.svelte', '.js', '.mjs', '.cjs', '.ts', '.swift']);

const REGEX_PREFIX_KEYWORDS = new Set([
  'return', 'throw', 'case', 'in', 'of', 'typeof', 'void', 'delete', 'await', 'yield', 'else', 'do', 'new',
]);

function printHelp() {
  console.log(`Usage: node scan-ui.mjs [options] [--] <path...>

Scan UI templates, components, and stylesheets (including inline <style> blocks)
for heuristic craft leads (ST, VS, MO). Outputs candidate LEADS only.

Options:
  --json             Output machine-readable JSON
  --max <N>          Maximum total leads (positive integer, default: 80)
  --per-file <N>     Maximum leads per file (default: 15)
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
  return {
    json: Boolean(parsed.values.json),
    max: parsePositiveInt(parsed.values.max ?? '80', '--max'),
    perFileMax: parsePositiveInt(parsed.values['per-file'] ?? '15', '--per-file'),
    targets: parsed.positionals.length ? parsed.positionals : ['.'],
  };
}

function isSkippableMin(filePath) {
  const lower = filePath.toLowerCase();
  return lower.endsWith('.min.js') || lower.endsWith('.min.css') || lower.endsWith('.min.mjs');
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
      if ((CSS_EXTS.has(ext) || UI_EXTS.has(ext)) && !isSkippableMin(target) && lst.size <= 1024 * 1024 && !seenFiles.has(real)) {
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

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
}

function isPureTokenSelector(selectorText) {
  const cleaned = selectorText.replace(/\s+/g, ' ').trim();
  if (!cleaned) return false;
  const parts = cleaned.split(',').map(p => p.trim()).filter(Boolean);
  if (!parts.length) return false;
  return parts.every(p => /^(?::root|html\[data-theme[^\]]*\]|\[data-theme[^\]]*\]|\.(?:dark|light))$/.test(p));
}

/** Split comma-separated CSS value ONLY at parenthesis depth 0 (keeps cubic-bezier(a,b,c,d) intact!). */
function splitTopLevelCommas(val) {
  const segs = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < val.length; i++) {
    const c = val[i];
    if (c === '(') depth++;
    else if (c === ')' && depth > 0) depth--;
    else if (c === ',' && depth === 0) {
      segs.push(val.slice(start, i));
      start = i + 1;
    }
  }
  segs.push(val.slice(start));
  return segs;
}

/**
 * Linear O(n) CSS block & declaration scanner:
 * - Correctly handles single-line blocks (`:root { --a: #fff; } .card { color: #123456; }`)
 * - Correctly handles single-line multi-declarations (`.box { opacity: 0; transition: opacity 600ms ease-in; }`)
 * - Never mistakes selector IDs (`body:not(#dead)`, `a:hover #feed`) for declaration #hex colors
 * - Never swallows `.light-card` or `[data-theme="dark"] .card` as a token block
 */
function scanCssContent(rel, cssSrc, lineOffset, leads, state, projectSignals, max, perFileMax, fileCounter) {
  const cleanCss = stripCssComments(cssSrc);
  const rawLines = cssSrc.split(/\r?\n/);
  const lineStarts = buildLineStarts(cleanCss);

  if (/@keyframes\b|\btransition(?:-duration|-property)?\s*:/.test(cleanCss)) projectSignals.hasMotion = true;
  if (/prefers-reduced-motion/.test(cleanCss)) projectSignals.hasReducedMotion = true;
  if (/:hover\b/.test(cleanCss)) projectSignals.hasHover = true;
  if (/:focus-visible\b/.test(cleanCss)) projectSignals.hasFocusVisible = true;
  if (/tabular-nums|font-feature-settings[^;\n]*tnum/.test(cleanCss)) projectSignals.hasTabularNums = true;

  const pushLead = (code, localLine1Based, reason, snippet) => {
    if (leads.length >= max || fileCounter.count >= perFileMax) {
      state.truncated = true;
      return;
    }
    fileCounter.count++;
    leads.push({
      code,
      file: rel,
      line: lineOffset + localLine1Based,
      reason,
      snippet: (snippet || rawLines[localLine1Based - 1] || '').trim().slice(0, 110),
    });
  };

  const n = cleanCss.length;
  const blockStack = []; // { isTokenBlock: bool, isRuleBlock: bool }
  let stmtStart = 0;
  let hexHits = 0;
  let inQuote = '';

  const inspectDeclaration = (declText, declStartOffset) => {
    const colon = declText.indexOf(':');
    if (colon === -1) return;
    const prop = declText.slice(0, colon).trim().toLowerCase();
    const val = declText.slice(colon + 1).trim();
    if (!prop || !val || !/^[a-z-]+$/.test(prop)) return;

    const nonWs = declText.search(/\S/);
    const localLine = offsetToLine(lineStarts, declStartOffset + (nonWs >= 0 ? nonWs : 0));
    const insideTokenBlock = blockStack.some(b => b.isTokenBlock);

    // 1. Hardcoded #hex in declaration value outside pure token blocks & mask-image & url(...)
    if (!insideTokenBlock && !prop.startsWith('--') && !prop.endsWith('mask-image') && hexHits < 5) {
      const noUrls = val.replace(/url\s*\([^)]*\)/gi, '');
      if (/#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/.test(noUrls)) {
        hexHits++;
        pushLead('VS', localLine, 'Hardcoded #hex color in declaration outside token/theme block (prefer semantic tokens)');
      }
    }

    // 2. Easing check on transition/animation properties (ignore ease-in-out, linear-gradient, linear-fade, linear(), infinite, visibility 0s linear)
    if (prop === 'transition' || prop === 'transition-timing-function' || prop === 'animation' || prop === 'animation-timing-function') {
      const strippedVal = val
        .replace(/visibility\s+0(?:\.0+)?m?s\s+linear/gi, '')
        .replace(/var\(--[^)]+\)/g, '');
      if (/(?<![-\w])(?:ease-in(?!-out)|linear(?!\s*\())(?![-\w])/.test(strippedVal) && !/\binfinite\b/i.test(val)) {
        pushLead('MO', localLine, 'ease-in or linear easing found (check if used on an entrance instead of ease-out)');
      }
    }

    // 3. Transition duration check (top-level comma split preserves cubic-bezier(a,b,c,d); checks duration, not trailing delay)
    if (prop === 'transition' || prop === 'transition-duration') {
      let maxMs = 0;
      for (const seg of splitTopLevelCommas(val)) {
        const dm = seg.match(/(?:^|[\s(])(\d+(?:\.\d+)?|\.\d+)(m?s)\b/i);
        if (dm) {
          const num = parseFloat(dm[1]);
          const ms = dm[2].toLowerCase() === 's' ? num * 1000 : num;
          if (ms > maxMs) maxMs = ms;
        }
      }
      if (maxMs >= 350) {
        pushLead('MO', localLine, `Long transition (${Math.round(maxMs)}ms) — verify frequency-gated motion budget`);
      }
    }
  };

  for (let i = 0; i < n; i++) {
    const ch = cleanCss[i];
    if (inQuote) {
      if (ch === '\\' && i + 1 < n) { i++; continue; }
      if (ch === inQuote) inQuote = '';
      continue;
    }
    if (ch === '"' || ch === '\'') { inQuote = ch; continue; }

    if (ch === '{') {
      const header = cleanCss.slice(stmtStart, i).trim();
      const isKeyframes = /^@(?:-webkit-)?keyframes\b/i.test(header);
      const isNestableAt = /^@(?:media|supports|layer|container)\b/i.test(header);
      const parent = blockStack[blockStack.length - 1];
      if (isKeyframes) {
        blockStack.push({ isTokenBlock: false, isRuleBlock: false });
      } else if (isNestableAt) {
        // Inherit enclosing rule/token context for SCSS & CSS Nesting (`card { @media (...) { ... } }`)
        blockStack.push({
          isTokenBlock: Boolean(parent?.isTokenBlock),
          isRuleBlock: Boolean(parent?.isRuleBlock),
        });
      } else {
        blockStack.push({
          isTokenBlock: isPureTokenSelector(header),
          isRuleBlock: true,
        });
      }
      stmtStart = i + 1;
    } else if (ch === ';') {
      const top = blockStack[blockStack.length - 1];
      if (top && top.isRuleBlock) {
        inspectDeclaration(cleanCss.slice(stmtStart, i), stmtStart);
      }
      stmtStart = i + 1;
    } else if (ch === '}') {
      const top = blockStack[blockStack.length - 1];
      if (top && top.isRuleBlock) {
        inspectDeclaration(cleanCss.slice(stmtStart, i), stmtStart);
      }
      if (blockStack.length > 0) blockStack.pop();
      stmtStart = i + 1;
    }
  }
}

/**
 * Linear O(n) comment & string/regex lexer for HTML/JS/TS/Vue/Svelte files.
 * Preserves exact 1:1 character offsets AND line numbers across `src`, `noComments`, and `codeOnly`:
 * - `noComments`: strips HTML/JS comments while preserving strings & URLs like `src="//cdn..."`
 * - `codeOnly`:   also replaces string/regex bodies with spaces so JS scanners never false-fire on literals
 */
function lexUiSource(src, ext) {
  const isHtml = ext === '.html' || ext === '.htm';
  const isMarkup = isHtml || ext === '.jsx' || ext === '.tsx' || ext === '.vue' || ext === '.svelte';
  const isJsLike = !isHtml;
  const n = src.length;
  const noComments = [];
  const codeOnly = [];
  let i = 0;
  let state = 'code'; // code | bt
  let canStartRegex = true;
  let prevNonWs = '';
  const tplBraceStack = [];

  const pushBoth = (s) => { noComments.push(s); codeOnly.push(s); };
  const blankKeepNewlines = (s) => s.replace(/[^\n]/g, ' ');

  while (i < n) {
    const ch = src[i];
    const next = i + 1 < n ? src[i + 1] : '';
    const prevRaw = i > 0 ? src[i - 1] : '';

    if (state === 'bt') {
      if (ch === '\\' && i + 1 < n) {
        noComments.push(ch, next);
        codeOnly.push(' ', next === '\n' ? '\n' : ' ');
        i += 2;
        continue;
      }
      if (ch === '$' && next === '{') {
        tplBraceStack.push(0);
        state = 'code';
        pushBoth('${');
        canStartRegex = true;
        prevNonWs = '{';
        i += 2;
        continue;
      }
      if (ch === '`') {
        state = 'code';
        pushBoth('`');
        canStartRegex = false;
        prevNonWs = '`';
        i += 1;
        continue;
      }
      noComments.push(ch);
      codeOnly.push(ch === '\n' ? '\n' : ' ');
      i += 1;
      continue;
    }

    if (isMarkup && src.startsWith('<!--', i)) {
      const end = src.indexOf('-->', i + 4);
      const stop = end === -1 ? n : end + 3;
      const blank = blankKeepNewlines(src.slice(i, stop));
      pushBoth(blank);
      i = stop;
      continue;
    }

    if (isMarkup && src.startsWith('{/*', i)) {
      const end = src.indexOf('*/}', i + 3);
      const stop = end === -1 ? n : end + 3;
      const blank = blankKeepNewlines(src.slice(i, stop));
      pushBoth(blank);
      i = stop;
      continue;
    }

    // Preserve URLs like `https://` / `http://` / `ws://` (where `:` immediately precedes `//`)
    if (isJsLike && ch === '/' && next === '/' && prevRaw !== ':') {
      const start = i;
      while (i < n && src[i] !== '\n') i++;
      pushBoth(' '.repeat(i - start));
      continue;
    }

    if (isJsLike && ch === '/' && next === '*') {
      const end = src.indexOf('*/', i + 2);
      const stop = end === -1 ? n : end + 2;
      const blank = blankKeepNewlines(src.slice(i, stop));
      pushBoth(blank);
      i = stop;
      continue;
    }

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
        const raw = src.slice(i, p);
        noComments.push(raw);
        codeOnly.push(' '.repeat(raw.length));
        canStartRegex = false;
        prevNonWs = '/';
        i = p;
        continue;
      }
    }

    if (isJsLike && ch === '`') {
      state = 'bt';
      pushBoth('`');
      canStartRegex = false;
      prevNonWs = '`';
      i += 1;
      continue;
    }

    // Treat quoted strings as JS literals ONLY in JS/JSX/Vue/Svelte (never in pure HTML prose),
    // and skip English contractions like `Don't` inside JSX/Vue/Svelte markup!
    if (isJsLike && (ch === '"' || (ch === '\'' && !(isMarkup && /[a-zA-Z]/.test(prevRaw))))) {
      const quote = ch;
      pushBoth(ch);
      i++;
      while (i < n) {
        const c = src[i];
        if (c === '\\' && i + 1 < n) {
          noComments.push(c, src[i + 1]);
          codeOnly.push(' ', src[i + 1] === '\n' ? '\n' : ' ');
          i += 2;
          continue;
        }
        if (c === quote) {
          pushBoth(quote);
          i++;
          break;
        }
        if (c === '\n') {
          pushBoth('\n');
          i++;
          break;
        }
        noComments.push(c);
        codeOnly.push(' ');
        i++;
      }
      canStartRegex = false;
      prevNonWs = quote;
      continue;
    }

    if (isJsLike && ch === '{' && tplBraceStack.length > 0) {
      tplBraceStack[tplBraceStack.length - 1]++;
      pushBoth('{');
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
      pushBoth('}');
      canStartRegex = false;
      prevNonWs = '}';
      i++;
      continue;
    }

    if (/[a-zA-Z_$]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[\w$]/.test(src[j])) j++;
      const word = src.slice(i, j);
      pushBoth(word);
      canStartRegex = REGEX_PREFIX_KEYWORDS.has(word);
      prevNonWs = word[word.length - 1];
      i = j;
      continue;
    }

    pushBoth(ch);
    if (!/\s/.test(ch)) {
      prevNonWs = ch;
      canStartRegex = !(ch === ')' || ch === ']' || ch === '}' || /[0-9]/.test(ch));
    }
    i++;
  }

  return { noComments: noComments.join(''), codeOnly: codeOnly.join('') };
}

function scanUiFile(rel, src, ext, leads, state, projectSignals, max, perFileMax, fileCounter) {
  const { noComments, codeOnly } = lexUiSource(src, ext);
  const lineStarts = buildLineStarts(noComments);

  if (/tabular-nums|monospacedDigit|fontFeatureSettings[^;\n]*tnum|font-feature-settings[^;\n]*tnum/.test(noComments)) {
    projectSignals.hasTabularNums = true;
  }
  if (/prefers-reduced-motion|reducedMotion\s*=\s*["']user["']/.test(noComments)) {
    projectSignals.hasReducedMotion = true;
  }
  if (/<table\b|\b(?:countdown|timer|elapsed|price|currency|amount|counter)\b/i.test(noComments)) {
    projectSignals.hasNumericUi = true;
  }

  // Extract inline <style> blocks BEFORE JS `//` stripping (strip only HTML comments so CSS `url(https://...)` stays intact!)
  if (ext === '.html' || ext === '.htm' || ext === '.vue' || ext === '.svelte') {
    const htmlNoComments = src.replace(/<!--[\s\S]*?-->/g, m => m.replace(/[^\n]/g, ' '));
    for (const m of htmlNoComments.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
      const before = htmlNoComments.slice(0, m.index + m[0].indexOf(m[1]));
      const lineOffset = (before.match(/\n/g) || []).length;
      scanCssContent(rel, m[1], lineOffset, leads, state, projectSignals, max, perFileMax, fileCounter);
    }
  }

  const rawLines = src.split(/\r?\n/);
  const codeOnlyLines = codeOnly.split(/\r?\n/);

  const pushLead = (code, line1Based, reason, snippet) => {
    if (leads.length >= max || fileCounter.count >= perFileMax) {
      state.truncated = true;
      return;
    }
    fileCounter.count++;
    leads.push({
      code,
      file: rel,
      line: line1Based,
      reason,
      snippet: (snippet || rawLines[line1Based - 1] || '').trim().slice(0, 110),
    });
  };

  // 1. Native confirm()/alert() — run on codeOnlyLines so regex/string literals never false-fire; skip method declarations
  for (let i = 0; i < codeOnlyLines.length; i++) {
    const cl = codeOnlyLines[i];
    if (!cl.trim()) continue;
    if (/(?:^|[^.\w$])(?:window\.|globalThis\.)?(?:confirm|alert)\s*\(/.test(cl) &&
        !/\bfunction\s+(?:confirm|alert)\s*\(/.test(cl) &&
        !/^\s*(?:export\s+)?(?:async\s+|public\s+|private\s+|protected\s+|static\s+|abstract\s+)*(?:confirm|alert)\s*\([^)]*\)\s*(?::\s*[^=;]+)?(?:\{|;)/.test(cl)) {
      pushLead('ST', i + 1, 'Native confirm()/alert() — check if routine reversible action should use Undo toast');
    }
  }

  // 2. Scan ALL <img> tags linearly (supports multiple <img> on one line AND arrow functions in JSX attributes!)
  const n = noComments.length;
  const imgRe = /<img(?=[\s/>])/gi;
  let imgMatch;
  while ((imgMatch = imgRe.exec(noComments)) !== null) {
    // Skip matches inside plain JS string/regex literals (check codeOnly has '<img' at same index)
    if (!/^<img/i.test(codeOnly.slice(imgMatch.index, imgMatch.index + 4))) continue;
    let p = imgMatch.index + 4;
    let bd = 0;
    let q = '';
    const limit = Math.min(n, imgMatch.index + 1600);
    let closePos = -1;
    while (p < limit) {
      const c = noComments[p];
      if (q) {
        if (c === '\\' && p + 1 < limit) { p += 2; continue; }
        if (c === q) q = '';
        p++;
        continue;
      }
      if (c === '"' || c === '\'' || c === '`') { q = c; p++; continue; }
      if (c === '{') { bd++; p++; continue; }
      if (c === '}') { if (bd > 0) bd--; p++; continue; }
      if (bd === 0 && c === '>') { closePos = p; break; }
      p++;
    }
    const tag = closePos >= 0 ? noComments.slice(imgMatch.index, closePos + 1) : noComments.slice(imgMatch.index, limit);
    const hasBothAttr = /\bwidth\s*=/.test(tag) && /\bheight\s*=/.test(tag);
    const hasBothTw = /\bw-(?:\d|\[|full|screen)/.test(tag) && /\bh-(?:\d|\[|full|screen)/.test(tag);
    const hasAspectOrSize = /\baspect-|aspect-ratio|\bsize-(?:\d|\[)/.test(tag);
    const hasNextFill = /(?<![-\w/])fill(?=\s*(?:[/>]|=\s*\{\s*true\s*\}))/.test(tag);
    if (!hasBothAttr && !hasBothTw && !hasAspectOrSize && !hasNextFill) {
      pushLead('VS', offsetToLine(lineStarts, imgMatch.index), '<img> missing explicit width+height or aspect-ratio (CLS candidate)');
    }
  }

  // 3. Linear O(n) inline hardcoded #hex in HTML style="..." / style='...' and JSX style={{ ... }}
  // Check codeOnly at match index so JS string literals like `const s = 'style={{ color: "#123456" }}'` never false-fire!
  const hexRe = /#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/;
  const htmlStyleRe = /\bstyle\s*=\s*(?:"([^"\n]*)"|'([^'\n]*)')/g;
  let sm;
  while ((sm = htmlStyleRe.exec(noComments)) !== null) {
    if (!/^style/i.test(codeOnly.slice(sm.index, sm.index + 5))) continue;
    const val = (sm[1] ?? sm[2] ?? '').replace(/url\s*\([^)]*\)/gi, '');
    if (hexRe.test(val)) {
      pushLead('VS', offsetToLine(lineStarts, sm.index), 'Inline hardcoded #hex color (prefer semantic design tokens)');
    }
  }

  const jsxStyleRe = /\bstyle\s*=\s*\{\{/g;
  let jm;
  while ((jm = jsxStyleRe.exec(noComments)) !== null) {
    if (!/^style/i.test(codeOnly.slice(jm.index, jm.index + 5))) continue;
    let p = jm.index + jm[0].length;
    let depth = 2;
    let q = '';
    const limit = Math.min(n, p + 600);
    let endPos = -1;
    while (p < limit) {
      const c = noComments[p];
      if (q) {
        if (c === '\\' && p + 1 < limit) { p += 2; continue; }
        if (c === q) q = '';
        p++;
        continue;
      }
      if (c === '"' || c === '\'' || c === '`') { q = c; p++; continue; }
      if (c === '{') depth++;
      else if (c === '}') {
        depth--;
        if (depth === 0) { endPos = p; break; }
      }
      p++;
    }
    if (endPos !== -1) {
      const body = noComments.slice(jm.index + jm[0].length, endPos);
      if (/['"`]#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/.test(body)) {
        pushLead('VS', offsetToLine(lineStarts, jm.index), 'Inline hardcoded #hex color (prefer semantic design tokens)');
      }
    }
  }
}

const { json, max, perFileMax, targets } = parseCli(process.argv.slice(2));
const { files, unreadablePaths } = collectFiles(targets);

const leads = [];
const state = { filesScanned: 0, filesUnreadable: unreadablePaths, truncated: false };
const projectSignals = {
  hasMotion: false,
  hasReducedMotion: false,
  hasHover: false,
  hasFocusVisible: false,
  hasTabularNums: false,
  hasNumericUi: false,
};

for (const f of files) {
  let src;
  try {
    src = fs.readFileSync(f, 'utf8');
  } catch {
    state.filesUnreadable++;
    continue;
  }
  state.filesScanned++;
  const rel = path.relative(process.cwd(), f).replace(/\\/g, '/');
  const ext = path.extname(f).toLowerCase();
  const fileCounter = { count: 0 };

  if (CSS_EXTS.has(ext)) {
    scanCssContent(rel, src, 0, leads, state, projectSignals, max, perFileMax, fileCounter);
  } else {
    scanUiFile(rel, src, ext, leads, state, projectSignals, max, perFileMax, fileCounter);
  }
}

const pushProjectLead = (code, reason, snippet) => {
  if (leads.length >= max) {
    state.truncated = true;
    return;
  }
  leads.push({ code, file: '(project-wide)', line: 0, reason, snippet });
};

if (projectSignals.hasMotion && !projectSignals.hasReducedMotion) {
  pushProjectLead('MO', 'Transitions/keyframes found across scanned files with no prefers-reduced-motion rule (verify global/theme CSS)', '@media (prefers-reduced-motion: reduce) not found in scanned scope');
}
if (projectSignals.hasHover && !projectSignals.hasFocusVisible) {
  pushProjectLead('VS', ':hover styles found across scanned files with no :focus-visible rule (verify global/theme CSS)', ':focus-visible not found in scanned scope');
}
if (projectSignals.hasNumericUi && !projectSignals.hasTabularNums) {
  pushProjectLead('VS', 'Tables/timers/prices detected with no tabular-nums rule found in scanned scope', 'Consider font-variant-numeric: tabular-nums on live metrics & numeric columns');
}

if (json) {
  console.log(JSON.stringify({
    filesDiscovered: files.length,
    filesScanned: state.filesScanned,
    filesUnreadable: state.filesUnreadable,
    leadCount: leads.length,
    truncated: state.truncated,
    leads,
  }, null, 2));
} else {
  const unreadNote = state.filesUnreadable > 0 ? ` (${state.filesUnreadable} unreadable path(s) skipped)` : '';
  console.log(`Scanned ${state.filesScanned}/${files.length} file(s); found ${leads.length} UI craft lead(s)${state.truncated ? ' [truncated]' : ''}${unreadNote}.`);
  console.log('NOTE: Candidate leads only — verify in source, global theme CSS, and product profile context before reporting.');
  for (const l of leads) {
    const loc = l.line > 0 ? `${l.file}:${l.line}` : l.file;
    console.log(`[${l.code}] ${loc} — ${l.reason}`);
    if (l.snippet) console.log(`    ${l.snippet}`);
  }
}
