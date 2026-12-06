#!/usr/bin/env node
/**
 * Candidate lead scanner for craft-correctness.
 * Zero-dependency Node.js (ESM). Outputs heuristic LEADS only — never hard findings.
 * Usage: node scan-hints.mjs [--json] [--max 80] <path...>
 */
import fs from 'fs';
import path from 'path';

const IGNORED_DIRS = new Set([
  '.git', 'node_modules', 'dist', 'build', 'out', 'coverage', 'vendor',
  '.next', '.nuxt', '.svelte-kit', 'target', '__pycache__', '.venv', 'venv', 'tmp',
]);

const CODE_EXTS = new Set([
  '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.vue', '.svelte',
  '.py', '.go', '.rs', '.java', '.kt', '.cs', '.swift', '.rb', '.php',
]);

function parseArgs(argv) {
  let json = false;
  let max = 80;
  const targets = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') json = true;
    else if (a === '--max' && argv[i + 1]) { max = Math.max(1, Number(argv[++i]) || 80); }
    else if (!a.startsWith('-')) targets.push(a);
  }
  return { json, max, targets: targets.length ? targets : ['.'] };
}

function walk(target, files) {
  let st;
  try { st = fs.statSync(target); } catch { return; }
  if (st.isFile()) {
    const ext = path.extname(target).toLowerCase();
    if (CODE_EXTS.has(ext) && !target.endsWith('.min.js') && st.size <= 1024 * 1024) {
      files.push(target);
    }
    return;
  }
  if (!st.isDirectory()) return;
  let entries;
  try { entries = fs.readdirSync(target, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (IGNORED_DIRS.has(e.name)) continue;
    walk(path.join(target, e.name), files);
  }
}

function windowText(lines, idx, before, after) {
  const start = Math.max(0, idx - before);
  const end = Math.min(lines.length, idx + after + 1);
  return lines.slice(start, end).join('\n');
}

function scanFile(filePath, leads, max) {
  let src;
  try { src = fs.readFileSync(filePath, 'utf8'); } catch { return; }
  const lines = src.split(/\r?\n/);
  const ext = path.extname(filePath).toLowerCase();
  const isTest = /(?:^|[\\/])(?:__tests__|tests?|spec)[\\/]|\.(?:test|spec)\.[^.]+$|_test\.go$|^test_.*\.py$/i.test(filePath);
  const rel = path.relative(process.cwd(), filePath).replace(/\\/g, '/');

  const pushLead = (lens, lineIdx, reason) => {
    if (leads.length >= max) return;
    leads.push({
      lens,
      file: rel,
      line: lineIdx + 1,
      reason,
      snippet: lines[lineIdx].trim().slice(0, 110),
    });
  };

  for (let i = 0; i < lines.length; i++) {
    if (leads.length >= max) break;
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('#') || trimmed.startsWith('*')) continue;

    // VT: Universal quantifiers without obvious non-empty guard
    const codeOnly = line.replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '""');
    if (/\.every\s*\(/.test(codeOnly)) {
      const ctx = windowText(lines, i, 2, 0);
      if (!/\.length\s*(?:>|>=|!==|!=)\s*0|\.length\s*===?\s*[1-9]|\.size\s*(?:>|>=|!==|!=)\s*0|isEmpty/.test(ctx)) {
        pushLead('VT', i, '.every() without visible non-empty guard (check fail-open on [])');
      }
    }
    if (ext === '.py' && /\ball\s*\(/.test(line)) {
      const ctx = windowText(lines, i, 2, 0);
      if (!/\blen\s*\(|\bif\s+\w+\s+and\b/.test(ctx)) {
        pushLead('VT', i, 'Python all() without visible non-empty check (vacuously True on empty)');
      }
    }
    if (isTest && /\b(?:for\s*\(|for\s+\w+\s+in\b|\.forEach\s*\()/.test(line)) {
      const ctx = windowText(lines, i, 2, 6);
      if (/\b(?:expect\s*\(|assert\b|t\.(?:Error|Fatal))/.test(ctx) &&
          !/toHaveLength|toBeGreaterThan|length\s*>\s*0|len\([^)]+\)\s*>\s*0|assertions\s*\(/.test(ctx)) {
        pushLead('VT', i, 'Assertion inside loop without visible non-empty or assertion-count guard');
      }
    }

    // LV: Loading/submitting/lock state set without nearby finally/defer
    if (/\bset(?:Is)?(?:Loading|Submitting|Saving|Pending|Busy)\s*\(\s*true\s*\)|\b(?:isLoading|loading|submitting)\s*=\s*true\b/.test(line)) {
      const ctx = windowText(lines, i, 1, 25);
      if (!/\bfinally\b/.test(ctx)) {
        pushLead('LV', i, 'Loading/busy state set true without visible finally block nearby');
      }
    }
    if (ext === '.go' && /\.Lock\s*\(\s*\)/.test(line)) {
      const ctx = windowText(lines, i, 0, 12);
      if (!/\bdefer\b[^\n]*Unlock\s*\(/.test(ctx)) {
        pushLead('LV', i, 'Go Lock() without visible defer Unlock() nearby');
      }
    }

    // RC: Async fetch inside effect or handler without AbortController/requestId nearby
    if (/\b(?:fetch|axios\.(?:get|post|put|patch|delete))\s*\(/.test(line)) {
      const ctx = windowText(lines, i, 12, 12);
      if (!/AbortController|\bsignal\b|requestId|reqId|seq|latest|cancelled|canceled|stale|useQuery|useSWR/.test(ctx)) {
        pushLead('RC', i, 'Network call without visible AbortController, sequence guard, or query cache');
      }
    }

    // DL: ResizeObserver mutating layout/overflow
    if (/new\s+ResizeObserver\b/.test(line)) {
      const ctx = windowText(lines, i, 0, 15);
      if (/\.style\.|classList\.|overflow|scrollHeight|setHeight|setWidth/.test(ctx)) {
        pushLead('DL', i, 'ResizeObserver mutating layout/style (check scrollbar boundary livelock)');
      }
    }

    // IB: High-frequency events or stream handlers without throttle/rAF/bound
    if (/addEventListener\s*\(\s*['"](?:scroll|resize|mousemove|pointermove|wheel)['"]/.test(line)) {
      const ctx = windowText(lines, i, 2, 10);
      if (!/throttle|requestAnimationFrame|\brAF\b|rafId|ticking|passive/.test(ctx)) {
        pushLead('IB', i, 'High-frequency DOM listener without visible throttle or rAF batching');
      }
    }
    if (/(?:\.onmessage\s*=|addEventListener\s*\(\s*['"]message['"]|\.on\s*\(\s*['"]data['"])/.test(line)) {
      const ctx = windowText(lines, i, 1, 14);
      if (/set[A-Z]\w*\s*\(|\.push\s*\(/.test(ctx) && !/slice\s*\(|shift\s*\(|ring|maxLen|MAX_|requestAnimationFrame|batch|flush/i.test(ctx)) {
        pushLead('IB', i, 'Stream handler mutating state/array without visible bound or rAF batching');
      }
    }

    // SI: Unstable list keys
    if (/\bkey\s*=\s*\{\s*(?:i|idx|index|Math\.random\(\))\s*\}|\:key\s*=\s*["'](?:i|idx|index)["']/.test(line)) {
      pushLead('SI', i, 'Array index or random value used as render key (check if list reorders/filters)');
    }
  }
}

const { json, max, targets } = parseArgs(process.argv.slice(2));
const files = [];
for (const t of targets) walk(path.resolve(t), files);
files.sort();

const leads = [];
for (const f of files) {
  if (leads.length >= max) break;
  scanFile(f, leads, max);
}

if (json) {
  console.log(JSON.stringify({ filesScanned: files.length, leadCount: leads.length, truncated: leads.length >= max, leads }, null, 2));
} else {
  console.log(`Scanned ${files.length} file(s); found ${leads.length} candidate lead(s)${leads.length >= max ? ` (capped at ${max})` : ''}.`);
  console.log('NOTE: Candidate leads only — verify in source context before reporting.');
  for (const l of leads) {
    console.log(`[${l.lens}] ${l.file}:${l.line} — ${l.reason}`);
    console.log(`    ${l.snippet}`);
  }
}
