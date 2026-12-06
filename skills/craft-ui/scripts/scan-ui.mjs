#!/usr/bin/env node
/**
 * Candidate UI craft scanner for craft-ui.
 * Zero-dependency Node.js (ESM). Outputs heuristic LEADS only — never hard findings.
 * Usage: node scan-ui.mjs [--json] [--max 80] <path...>
 */
import fs from 'fs';
import path from 'path';

const IGNORED_DIRS = new Set([
  '.git', 'node_modules', 'dist', 'build', 'out', 'coverage', 'vendor',
  '.next', '.nuxt', '.svelte-kit', 'target', '__pycache__', 'tmp',
]);

const CSS_EXTS = new Set(['.css', '.scss', '.less']);
const UI_EXTS = new Set(['.html', '.htm', '.jsx', '.tsx', '.vue', '.svelte', '.js', '.ts']);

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
    if ((CSS_EXTS.has(ext) || UI_EXTS.has(ext)) && !target.endsWith('.min.js') && !target.endsWith('.min.css') && st.size <= 1024 * 1024) {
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

function scanCss(filePath, src, leads, max) {
  const rel = path.relative(process.cwd(), filePath).replace(/\\/g, '/');
  const lines = src.split(/\r?\n/);
  const pushLead = (code, lineNum, reason, snippet) => {
    if (leads.length >= max) return;
    leads.push({ code, file: rel, line: lineNum, reason, snippet: (snippet || '').trim().slice(0, 110) });
  };

  // File-level motion & focus checks
  if ((/@keyframes\b|\btransition\s*:/.test(src)) && !/prefers-reduced-motion/.test(src)) {
    pushLead('MO', 1, 'Stylesheet defines transitions/keyframes without prefers-reduced-motion rule', '@media (prefers-reduced-motion: reduce) missing');
  }
  if ((/:hover\b/.test(src)) && !/:focus-visible\b/.test(src)) {
    pushLead('VS', 1, 'Stylesheet styles :hover states without any :focus-visible rule', ':focus-visible missing');
  }

  let inRootBlock = false;
  let braceDepth = 0;
  let hexHits = 0;

  for (let i = 0; i < lines.length; i++) {
    if (leads.length >= max) break;
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('/*') || trimmed.startsWith('*') || trimmed.startsWith('//')) continue;

    if (/^(?::root|html\[data-theme|\[data-theme|\.(?:dark|light)\b)/.test(trimmed) && line.includes('{')) {
      inRootBlock = true;
      braceDepth = 1;
      continue;
    }
    if (inRootBlock) {
      braceDepth += (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length;
      if (braceDepth <= 0) inRootBlock = false;
      continue;
    }

    // Hardcoded hex colors outside token blocks (ignore mask-image alpha #000/#fff; cap per file)
    if (hexHits < 5 && !trimmed.startsWith('--') && !/mask-image\s*:/i.test(line) && /#[0-9a-fA-F]{3,8}\b/.test(line)) {
      hexHits++;
      pushLead('VS', i + 1, 'Hardcoded #hex color outside token/theme block (prefer semantic design tokens)', line);
    }

    // Ease-in or linear on transition/animation (ignore infinite spin/shimmer, visibility 0s linear, and intentional exit tokens)
    const strippedLine = line
      .replace(/visibility\s+0m?s\s+linear/gi, '')
      .replace(/var\(--[^)]+\)/g, '');
    if (/\b(?:transition|animation)\s*:[^;]*\b(?:ease-in\b|linear\b)/.test(strippedLine) &&
        !/\binfinite\b/i.test(line)) {
      pushLead('MO', i + 1, 'ease-in or linear easing found (check if used on an entrance instead of ease-out)', line);
    }

    // Long transitions (>= 350ms)
    const durMatch = line.match(/\btransition(?:-duration)?\s*:[^;]*?\b(\d+(?:\.\d+)?)(m?s)\b/);
    if (durMatch) {
      const ms = durMatch[2] === 's' ? parseFloat(durMatch[1]) * 1000 : parseFloat(durMatch[1]);
      if (ms >= 350) {
        pushLead('MO', i + 1, `Long transition (${ms}ms) — verify frequency-gated motion budget`, line);
      }
    }
  }
}

function scanUi(filePath, src, leads, max) {
  const rel = path.relative(process.cwd(), filePath).replace(/\\/g, '/');
  const lines = src.split(/\r?\n/);
  const pushLead = (code, lineNum, reason, snippet) => {
    if (leads.length >= max) return;
    leads.push({ code, file: rel, line: lineNum, reason, snippet: (snippet || '').trim().slice(0, 110) });
  };

  for (let i = 0; i < lines.length; i++) {
    if (leads.length >= max) break;
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('*')) continue;

    // Blocking native confirm()/alert()
    if (/\b(?:window\.)?(?:confirm|alert)\s*\(/.test(line)) {
      pushLead('ST', i + 1, 'Native confirm()/alert() — check if routine reversible action should use Undo toast', line);
    }

    // <img> missing explicit dimensions / aspect-ratio
    if (/<img\b/i.test(line)) {
      const tagCtx = lines.slice(i, Math.min(lines.length, i + 4)).join(' ');
      if (!/\b(?:width|height)\s*=|aspect-|aspect-ratio|\bh-\d|\bw-\d|\bsize-\d/i.test(tagCtx)) {
        pushLead('VS', i + 1, '<img> without explicit width/height or aspect-ratio (CLS candidate)', line);
      }
    }

    // Inline hardcoded hex color
    if (/style\s*=\s*["'{][^"'}]*#[0-9a-fA-F]{3,8}\b/.test(line)) {
      pushLead('VS', i + 1, 'Inline hardcoded #hex color (prefer semantic design token)', line);
    }
  }
}

const { json, max, targets } = parseArgs(process.argv.slice(2));
const files = [];
for (const t of targets) walk(path.resolve(t), files);
files.sort();

const leads = [];
let hasTabularNums = false;
let hasNumericUiSignal = false;

for (const f of files) {
  let src;
  try { src = fs.readFileSync(f, 'utf8'); } catch { continue; }
  if (/tabular-nums|monospacedDigit|fontFeatureSettings.*tnum/.test(src)) hasTabularNums = true;
  if (/<table\b|countdown|timer|elapsed|price|currency|amount|counter/i.test(src)) hasNumericUiSignal = true;

  if (leads.length >= max) continue;
  const ext = path.extname(f).toLowerCase();
  if (CSS_EXTS.has(ext)) scanCss(f, src, leads, max);
  else scanUi(f, src, leads, max);
}

if (hasNumericUiSignal && !hasTabularNums && leads.length < max && files.length > 0) {
  leads.push({
    code: 'VS',
    file: '(project-wide)',
    line: 0,
    reason: 'Tables/timers/prices detected with no tabular-nums rule found in scanned files',
    snippet: 'Consider font-variant-numeric: tabular-nums on numeric metrics & columns',
  });
}

if (json) {
  console.log(JSON.stringify({ filesScanned: files.length, leadCount: leads.length, truncated: leads.length >= max, leads }, null, 2));
} else {
  console.log(`Scanned ${files.length} file(s); found ${leads.length} UI craft lead(s)${leads.length >= max ? ` (capped at ${max})` : ''}.`);
  console.log('NOTE: Candidate leads only — verify in source & product profile context before reporting.');
  for (const l of leads) {
    const loc = l.line > 0 ? `${l.file}:${l.line}` : l.file;
    console.log(`[${l.code}] ${loc} — ${l.reason}`);
    if (l.snippet) console.log(`    ${l.snippet}`);
  }
}
