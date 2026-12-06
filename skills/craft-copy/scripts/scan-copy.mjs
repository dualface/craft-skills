#!/usr/bin/env node
/**
 * Candidate copy & verb-consistency scanner for craft-copy.
 * Zero-dependency Node.js (ESM). Outputs heuristic LEADS + verb inventory only.
 * Usage: node scan-copy.mjs [--json] [--max 80] <path...>
 */
import fs from 'fs';
import path from 'path';

const IGNORED_DIRS = new Set([
  '.git', 'node_modules', 'dist', 'build', 'out', 'coverage', 'vendor',
  '.next', '.nuxt', '.svelte-kit', 'target', '__pycache__', '.venv', 'tmp',
]);

const TARGET_EXTS = new Set([
  '.html', '.htm', '.jsx', '.tsx', '.vue', '.svelte',
  '.json', '.yaml', '.yml', '.toml',
  '.js', '.mjs', '.cjs', '.ts', '.py', '.go', '.rs', '.swift', '.kt',
]);

const VAGUE_LABEL_RE = /(?:>|["'`])(\s*(?:OK|Ok|Cancel|Yes|No|Confirm|Submit|确定|取消|是|否|确认|提交)\s*)(?:<|["'`])/g;
const WEAK_SCENT_RE = /(?:>|["'`])(\s*(?:Click here|Learn more|Read more|More|Other|Others|General|Misc|Details|点击这里|点此|了解更多|查看更多|更多|其他|通用|详情)\s*)(?:<|["'`])/gi;
const EMPTY_OR_CRYPTIC_RE = /(?:>|["'`])(\s*(?:No data|No items|Empty|Nothing here|Something went wrong|Unknown error|Operation failed|Request failed|An error occurred|暂无数据|暂无内容|操作失败|发生错误|未知错误|请求失败|系统异常)\s*[!！.。]*\s*)(?:<|["'`])/gi;

const EN_VERBS = ['delete', 'remove', 'archive', 'clear', 'discard', 'cancel', 'close', 'revoke', 'purge', 'reset', 'erase', 'dismiss'];
const ZH_VERBS = ['删除', '移除', '归档', '清空', '清理', '丢弃', '取消', '关闭', '撤销', '吊销', '重置'];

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
    const base = path.basename(target).toLowerCase();
    if (TARGET_EXTS.has(ext) &&
        !target.endsWith('.min.js') &&
        base !== 'package-lock.json' &&
        base !== 'pnpm-lock.yaml' &&
        base !== 'yarn.lock' &&
        st.size <= 1024 * 1024) {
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

function extractUserStrings(line, ext) {
  const out = [];
  if (ext === '.html' || ext === '.htm' || ext === '.jsx' || ext === '.tsx' || ext === '.vue' || ext === '.svelte') {
    for (const m of line.matchAll(/>([^<>{}\n]{2,120})</g)) {
      const s = m[1].trim();
      if (s) out.push(s);
    }
  }
  for (const m of line.matchAll(/(?:label|title|text|placeholder|aria-label|message|error|description|cta|button|confirmText|cancelText|emptyText|help)\s*[:=]\s*["'`]([^"'`\n]{2,140})["'`]/gi)) {
    out.push(m[1].trim());
  }
  if (ext === '.json') {
    for (const m of line.matchAll(/:\s*"([^"\n]{2,140})"/g)) {
      out.push(m[1].trim());
    }
  }
  return out;
}

function scanFile(filePath, leads, verbCounts, max) {
  let src;
  try { src = fs.readFileSync(filePath, 'utf8'); } catch { return; }
  const ext = path.extname(filePath).toLowerCase();
  const rel = path.relative(process.cwd(), filePath).replace(/\\/g, '/');
  const lines = src.split(/\r?\n/);

  const pushLead = (rule, lineIdx, text, reason) => {
    if (leads.length >= max) return;
    leads.push({ rule, file: rel, line: lineIdx + 1, text: text.trim(), reason, snippet: lines[lineIdx].trim().slice(0, 110) });
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('#') || trimmed.startsWith('*')) continue;

    if (leads.length < max) {
      for (const m of line.matchAll(VAGUE_LABEL_RE)) {
        pushLead('VF', i, m[1], 'Potentially ambiguous action label (check button pairing & verb-first rule)');
      }
      for (const m of line.matchAll(WEAK_SCENT_RE)) {
        pushLead('FL', i, m[1], 'Weak information scent label (replace with specific keywords)');
      }
      for (const m of line.matchAll(EMPTY_OR_CRYPTIC_RE)) {
        pushLead('MC', i, m[1], 'Bare empty state or unhelpful error message');
      }
    }

    const strings = extractUserStrings(line, ext);
    for (const s of strings) {
      const lower = s.toLowerCase();
      for (const v of EN_VERBS) {
        if (new RegExp(`\\b${v}\\b`, 'i').test(lower)) {
          verbCounts.en[v] = (verbCounts.en[v] || 0) + 1;
        }
      }
      for (const v of ZH_VERBS) {
        if (s.includes(v)) {
          verbCounts.zh[v] = (verbCounts.zh[v] || 0) + 1;
        }
      }
    }
  }
}

const { json, max, targets } = parseArgs(process.argv.slice(2));
const files = [];
for (const t of targets) walk(path.resolve(t), files);
files.sort();

const leads = [];
const verbCounts = { en: {}, zh: {} };
for (const f of files) scanFile(f, leads, verbCounts, max);

if (json) {
  console.log(JSON.stringify({ filesScanned: files.length, leadCount: leads.length, truncated: leads.length >= max, verbCounts, leads }, null, 2));
} else {
  console.log(`Scanned ${files.length} file(s); found ${leads.length} copy lead(s)${leads.length >= max ? ` (capped at ${max})` : ''}.`);
  const enPairs = Object.entries(verbCounts.en).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(', ');
  const zhPairs = Object.entries(verbCounts.zh).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(', ');
  console.log(`Verb inventory (EN): ${enPairs || 'none detected'}`);
  console.log(`Verb inventory (ZH): ${zhPairs || 'none detected'}`);
  console.log('NOTE: Candidate leads only — verify in context before reporting.');
  for (const l of leads) {
    console.log(`[${l.rule}] ${l.file}:${l.line} — "${l.text}" (${l.reason})`);
  }
}
