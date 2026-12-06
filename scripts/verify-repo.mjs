#!/usr/bin/env node
/**
 * Repository integrity & non-vacuous self-test runner for craft-skills.
 * Checks:
 *  1. plugin.json validity & required metadata
 *  2. README.md / README-CN.md presence, relative links, cross-links, and skill coverage
 *  3. Each skill under skills/<name>/:
 *     - Valid SKILL.md YAML frontmatter (BOM-safe, anchored closing fence, space-indented multiline description, name matches dir)
 *     - Concise SKILL.md length (<= 250 lines)
 *     - All relative Markdown links (inline + reference-style) stay inside that skill dir via realpath,
 *       ban absolute paths & file: URLs, use forward slashes, and match exact filename casing inside allowedRootDir
 *  4. Dynamically discovers EVERY skills/<name>/scripts/*.mjs, runs `node --check` with timeout,
 *     and executes dedicated positive, negative, CLI contract, and ReDoS regression tests
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync, spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const assert = (cond, msg) => { if (!cond) errors.push(msg); };

/** Verify exact path casing strictly below allowedRootDir (safe on lowercase Windows CWD or restricted parent dirs). */
function existsExactCaseBelow(absPath, allowedRootDir) {
  if (!fs.existsSync(absPath)) return false;
  const rel = path.relative(allowedRootDir, absPath);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return false;
  const parts = rel.split(path.sep).filter(Boolean);
  let cur = allowedRootDir;
  for (const part of parts) {
    let entries;
    try { entries = fs.readdirSync(cur); } catch { return false; }
    if (!entries.includes(part)) return false;
    cur = path.join(cur, part);
  }
  return true;
}

/** Strip CommonMark fenced code blocks (>=3 backticks with no backticks in info string, or >=3 tildes) and inline code spans. */
function stripMarkdownCode(md) {
  const lines = md.split(/\r?\n/);
  const out = [];
  let fenceChar = null;
  let fenceLen = 0;

  for (const line of lines) {
    const trimmed = line.trimStart();
    if (!fenceChar) {
      const btMatch = trimmed.match(/^(`{3,})[^`]*$/);
      const tdMatch = trimmed.match(/^(~{3,}).*$/);
      const m = btMatch || tdMatch;
      if (m) {
        fenceChar = m[1][0];
        fenceLen = m[1].length;
        continue;
      }
      out.push(line.replace(/(`+)([\s\S]*?)\1/g, ''));
    } else {
      const closeRe = new RegExp(`^${fenceChar}{${fenceLen},}\\s*$`);
      if (closeRe.test(trimmed)) {
        fenceChar = null;
        fenceLen = 0;
      }
    }
  }
  return out.join('\n');
}

function extractMarkdownLinks(md) {
  const prose = stripMarkdownCode(md);
  const links = [];

  for (const m of prose.matchAll(/\[(?:[^\[\]]|\[[^\[\]]*\])*\]\(([^)\n]+)\)/g)) {
    links.push(m[1].trim());
  }
  for (const m of prose.matchAll(/^\s*\[[^\]]+\]:\s*(\S+)/gm)) {
    links.push(m[1].trim());
  }
  return links;
}

function unwrapAngleHref(rawHref) {
  let h = rawHref.trim();
  if (h.startsWith('<') && h.includes('>')) {
    h = h.slice(1, h.indexOf('>')).trim();
  } else {
    h = h.replace(/\s+(?:"[^"]*"|'[^']*')\s*$/, '').trim();
  }
  return h;
}

function checkMarkdownLinksInFile(filePath, allowedRootDir, labelPrefix) {
  const content = fs.readFileSync(filePath, 'utf8');
  const allowedReal = fs.realpathSync(allowedRootDir);
  const relFile = path.relative(root, filePath).replace(/\\/g, '/');

  for (const raw of extractMarkdownLinks(content)) {
    if (!raw) continue;
    const unwrapped = unwrapAngleHref(raw);
    if (!unwrapped) continue;

    if (/^file:/i.test(unwrapped)) {
      errors.push(`${labelPrefix}${relFile}: forbidden file: link (${raw})`);
      continue;
    }
    if (/^(?:https?:|mailto:)/i.test(unwrapped)) continue;

    let href = unwrapped.split('#')[0].split('?')[0].trim();
    if (!href) continue; // pure #anchor
    try { href = decodeURIComponent(href); } catch {}

    if (href.includes('\\')) {
      errors.push(`${labelPrefix}${relFile}: backslash in relative link (${raw})`);
      continue;
    }
    if (path.isAbsolute(href) || /^[a-zA-Z]:/.test(href)) {
      errors.push(`${labelPrefix}${relFile}: forbidden absolute path link (${raw})`);
      continue;
    }

    const resolved = path.resolve(path.dirname(filePath), href);
    if (!fs.existsSync(resolved)) {
      errors.push(`${labelPrefix}${relFile}: broken relative link (${raw})`);
      continue;
    }
    const st = fs.statSync(resolved);
    if (!st.isFile()) {
      errors.push(`${labelPrefix}${relFile}: link points to non-file (${raw})`);
      continue;
    }
    const targetReal = fs.realpathSync(resolved);
    const inside = targetReal === allowedReal || targetReal.startsWith(allowedReal + path.sep);
    if (!inside) {
      errors.push(`${labelPrefix}${relFile}: relative link escapes allowed root (${raw})`);
      continue;
    }
    if (!existsExactCaseBelow(targetReal, allowedReal)) {
      errors.push(`${labelPrefix}${relFile}: filename casing mismatch (${raw})`);
    }
  }
}

// 1. plugin.json
const pluginPath = path.join(root, 'plugin.json');
assert(fs.existsSync(pluginPath), 'Missing plugin.json');
if (fs.existsSync(pluginPath)) {
  try {
    const pj = JSON.parse(fs.readFileSync(pluginPath, 'utf8'));
    assert(typeof pj.name === 'string' && pj.name.length > 0, 'plugin.json missing name');
    assert(typeof pj.version === 'string' && /^\d+\.\d+\.\d+/.test(pj.version), 'plugin.json missing semver version');
    assert(typeof pj.description === 'string' && pj.description.length >= 20, 'plugin.json missing description');
  } catch (e) {
    errors.push(`Invalid plugin.json: ${e.message}`);
  }
}

// 2. Discover skills
const skillsRoot = path.join(root, 'skills');
assert(fs.existsSync(skillsRoot), 'Missing skills/ directory');
const skillDirs = fs.existsSync(skillsRoot)
  ? fs.readdirSync(skillsRoot, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort()
  : [];
assert(skillDirs.length > 0, 'No skills found under skills/ (vacuous check guard)');

// 3. README presence, links, and skill coverage
const readmeEnPath = path.join(root, 'README.md');
const readmeCnPath = path.join(root, 'README-CN.md');
assert(fs.existsSync(readmeEnPath), 'Missing README.md');
assert(fs.existsSync(readmeCnPath), 'Missing README-CN.md');
const readmeEn = fs.existsSync(readmeEnPath) ? fs.readFileSync(readmeEnPath, 'utf8') : '';
const readmeCn = fs.existsSync(readmeCnPath) ? fs.readFileSync(readmeCnPath, 'utf8') : '';
if (readmeEn) {
  assert(readmeEn.includes('(README-CN.md)'), 'README.md must link to README-CN.md');
  checkMarkdownLinksInFile(readmeEnPath, root, '');
}
if (readmeCn) {
  assert(readmeCn.includes('(README.md)'), 'README-CN.md must link to README.md');
  checkMarkdownLinksInFile(readmeCnPath, root, '');
}

function collectFilesByExt(dir, ext, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) collectFilesByExt(full, ext, out);
    else if (e.name.endsWith(ext)) out.push(full);
  }
}

const discoveredScripts = [];

for (const name of skillDirs) {
  assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name), `Skill directory name not kebab-case: ${name}`);
  const expectedSkillLink = `skills/${name}/SKILL.md`;
  assert(readmeEn.includes(expectedSkillLink), `README.md missing link to ${expectedSkillLink}`);
  assert(readmeCn.includes(expectedSkillLink), `README-CN.md missing link to ${expectedSkillLink}`);

  const sDir = path.join(skillsRoot, name);
  const skillMdPath = path.join(sDir, 'SKILL.md');
  assert(fs.existsSync(skillMdPath), `Missing SKILL.md in skills/${name}`);
  if (!fs.existsSync(skillMdPath)) continue;

  const rawContent = fs.readFileSync(skillMdPath, 'utf8').replace(/^\uFEFF/, '');
  const lineCount = rawContent.split(/\r?\n/).length;
  assert(lineCount <= 250, `skills/${name}/SKILL.md is ${lineCount} lines (>250; move bulk detail to references/)`);

  const fmMatch = rawContent.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  assert(Boolean(fmMatch), `skills/${name}/SKILL.md missing valid anchored YAML frontmatter`);
  if (fmMatch) {
    const fm = fmMatch[1];
    const fmLines = fm.split(/\r?\n/);
    for (const l of fmLines) {
      assert(!/^\t/.test(l), `skills/${name}/SKILL.md YAML frontmatter contains forbidden tab indentation`);
    }
    const nameLine = fmLines.find(l => /^name:\s*/.test(l));
    const parsedName = nameLine ? nameLine.replace(/^name:\s*/, '').trim().replace(/^(['"])(.*)\1$/, '$2') : '';
    assert(parsedName === name, `skills/${name}/SKILL.md frontmatter name must equal "${name}" (got "${parsedName}")`);

    const descIdx = fmLines.findIndex(l => /^description:\s*/.test(l));
    let descText = '';
    if (descIdx !== -1) {
      const rest = fmLines[descIdx].replace(/^description:\s*/, '').trim();
      const isBlockScalar = /^[>|][-+]?$/.test(rest);
      const parts = isBlockScalar ? [] : [rest.replace(/^(['"])(.*)\1$/, '$2')];
      for (let j = descIdx + 1; j < fmLines.length; j++) {
        const l = fmLines[j];
        if (/^[a-zA-Z0-9_-]+:\s*/.test(l)) break;
        if (!l.trim() || /^\s*#/.test(l)) continue;
        assert(/^ +/.test(l), `skills/${name}/SKILL.md unindented continuation line in description: "${l}"`);
        parts.push(l.trim());
      }
      descText = parts.join(' ').trim();
    }
    assert(descText.length >= 40, `skills/${name}/SKILL.md description is too short (${descText.length} chars)`);
  }

  const mdFiles = [];
  collectFilesByExt(sDir, '.md', mdFiles);
  assert(mdFiles.length > 0, `No markdown files scanned in skills/${name}`);
  for (const mf of mdFiles) {
    checkMarkdownLinksInFile(mf, sDir, `[self-contained] `);
  }

  const scriptsDir = path.join(sDir, 'scripts');
  if (fs.existsSync(scriptsDir)) {
    collectFilesByExt(scriptsDir, '.mjs', discoveredScripts);
  }
}

assert(discoveredScripts.length > 0, 'No skill scanner scripts discovered (vacuous check guard)');

// 4. Syntax check + CLI contract + positive/negative/ReDoS regression tests for EVERY discovered script
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-skills-test-'));
const posDir = path.join(tmpDir, 'positive');
const negDir = path.join(tmpDir, 'negative');
fs.mkdirSync(posDir, { recursive: true });
fs.mkdirSync(negDir, { recursive: true });

try {
  // --- Positive fixtures ---
  fs.writeFileSync(path.join(posDir, 'buggy.tsx'), `
import React, { useState, useEffect } from 'react';
export function Widget({ items, approvers }) {
  const re1 = /\`/g;
  const re2 = /[/*]/;
  const url = \`/api?q=\${items.join('').replace(/\`/g, '')}\`;
  const [loading, setLoading] = useState(false);
  const ok = approvers.every(a => a.signed);
  useEffect(() => { fetch('/api/posts/latest').then(r => r.json()); }, []);
  async function submit() {
    setLoading(true);
    await fetch('/api/save');
  }
  function onArchive() {
    if (window.confirm('Are you sure?')) submit();
  }
  const ro = new ResizeObserver(() => { el.style.height = '100px'; });
  window.addEventListener('scroll', () => { setLoading(false); }, { passive: true });
  ws.onmessage = (e) => { items.push(e.data.toString()); };
  const backslashReDoS = '${'\\'.repeat(50)}
  const jsxReDoS = '${'style={{ "#aaa" '.repeat(300)}';
  return (
    <div style={{ color: '#123456' }}>
      <img src="/a.png" width="100%" className="object-fill" /><img src="/b.png" />
      <button className="primary" onClick={() => submit()}>
        OK
      </button>
      <button disabled={items.length > 0}>SUBMIT</button>
      <a href="/x">Learn more</a>
      <span>No data</span>
      <button>Delete <Icon /></button>
      <button>{icon} Remove</button>
      {items.map((it, index) => <div key={\`row-\${index}\`}>{it.name}</div>)}
    </div>
  );
}
`);
  fs.writeFileSync(path.join(posDir, 'buggy.test.ts'), `
test('orders positive', () => {
  const rows = [];
  for (const r of rows) {
    expect(r.amount).toBeGreaterThan(0);
  }
});
`);
  fs.writeFileSync(path.join(posDir, 'buggy_test.go'), `
package orders
import "testing"
func TestOrders(t *testing.T) {
  for _, r := range rows {
    if r.Amount <= 0 { t.Fatal("bad") }
  }
}
`);
  fs.writeFileSync(path.join(posDir, 'lock.go'), `
package lock
func badLock() error {
  mu.RLock()
  if fail { return err }
  mu.RUnlock()
  return nil
}
`);
  fs.writeFileSync(path.join(posDir, 'test_orders.py'), `
def test_all_positive(rows):
    ok = all(r > 0 for r in rows)
    for i, r in enumerate(rows):
        assert r > 0
`);
  fs.writeFileSync(path.join(posDir, 'buggy.css'), `
:root { --accent: #3b82f6; } .inline-card { color: #abcdef; }
[data-theme="dark"] .light-card {
  color: #123456;
  opacity: 0; transition: opacity 150ms ease-out, transform 600ms ease-in;
}
.btn:hover { opacity: 0.8; }
`);
  fs.writeFileSync(path.join(posDir, 'jsx_edges.tsx'), `
export function Edges({ open, items }) {
  const re = /\`/g;
  // <button>Yes</button>
  if (!open) return <button>OK</button>;
  return (
    <div>
      {open && <button>Cancel</button>}
      {items.map(it => <button key={it.id}>Delete</button>)}
      <button><Icon />OK</button>
      <button><span>*</span> OK</button>
      <p>See https://docs.example.com</p><button>Confirm</button><img src="/x.png" />
      <p>Don't miss <img src="/logo.png" /></p>
    </div>
  );
}
`);
  fs.writeFileSync(path.join(posDir, 'nested.scss'), `
.card {
  @media (min-width: 768px) {
    color: #123456;
    transition: opacity 600ms ease-in;
  }
}
`);
  fs.writeFileSync(path.join(posDir, 'comp.vue'), `
<template><p>Don't miss <img src="/v.png" /></p></template>
<style>
.btn {
  background: url(https://cdn.example.com/a.png);
  transition: opacity 600ms ease-in;
}
</style>
`);
  fs.writeFileSync(path.join(posDir, 'inline.html'), `
<style>.box { color: #fedcba; }</style>
<p>Don't miss <img src="/hero.webp" height="30" /></p>
<p>确认</p>
`);
  fs.writeFileSync(path.join(posDir, 'locales.json'), JSON.stringify({
    settings: { submit: 'Save settings', cancel: 'Cancel', action: 'Delete item' },
    billing: { submit: 'Submit', cancel: 'Cancel', action: 'Delete item' },
    tui: { hint: 'y: confirm; n / Esc: cancel', msg: 'Click "Deleted" to drop entry', zh: '删除并归档记录' },
  }, null, 2));
  fs.writeFileSync(path.join(posDir, 'locales.yml'), `
ok_btn: OK
delete_action: Remove item
`);

  // --- Negative clean fixtures (must produce 0 false positives!) ---
  fs.writeFileSync(path.join(negDir, 'clean.tsx'), `
import React, { useState, useEffect } from 'react';
function removeItem<T>(remove: boolean): T | null { return null; }
type Fn = <T>(remove: T) => void;
class Service {
  confirm(id: string): boolean { return Boolean(id); }
}
export function Clean({ items, approvers, api }) {
  const [loading, setLoading] = useState(false);
  const example = 'style={{ color: "#123456" }}';
  const ok = approvers.length > 0 && approvers.every(a => a.signed);
  const strA = "src/*";
  const strB = "*/dist";
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/items', { signal: controller.signal });
    return () => controller.abort();
  }, []);
  async function save() {
    setLoading(true);
    try { await api.confirm('id'); } finally { setLoading(false); }
  }
  // <button>OK</button>
  return (
    <div style={{ display: 'flex' }}>
      <a href="#feed">Feed</a>
      <div style={{ gap: 8 }}>Ready</div>
      <img src="//cdn.example.com/ok.webp" onLoad={() => save()} width={320} height={180} alt="Chart" />
      <img src="/next.webp" fill />
      <button onClick={save}>Save changes</button>
      {items.map((it) => <div key={it.id}>{it.name}</div>)} {/* avoid key={index} */}
    </div>
  );
}
`);
  fs.writeFileSync(path.join(negDir, 'clean.test.ts'), `
test('orders positive guarded', () => {
  expect(rows.length).toBeGreaterThan(0);
  for (const r of rows) {
    expect(r.amount).toBeGreaterThan(0);
  }
});
`);
  fs.writeFileSync(path.join(negDir, 'clean.go'), `
package clean
func shortCritical() {
  mu.Lock(); defer mu.Unlock()
  count++
}
func shortPair() {
  mu.Lock()
  count++
  mu.Unlock()
}
`);
  fs.writeFileSync(path.join(negDir, 'clean.py'), `
def list_users(User):
    return User.objects.all()
`);
  fs.writeFileSync(path.join(negDir, 'clean.html'), `
<!-- <style>.ignored { color: #123456; }</style> -->
<img src="//cdn.example.com/a.webp" width="100" height="100" />
`);
  fs.writeFileSync(path.join(negDir, 'clean.css'), `
:root { --accent: #3b82f6; }
body:not(#dead) { display: block; }
a:hover #feed { display: block; background: linear-gradient(var(--accent), transparent), url(icons.svg#fade); }
.card {
  font-variant-numeric: tabular-nums;
  animation: linear-fade 200ms ease-out;
  transition: opacity .15s cubic-bezier(0.16, 1, 0.3, 1) 500ms;
}
.btn:hover { opacity: 0.9; }
.btn:focus-visible { outline: 2px solid var(--accent); }
@media (prefers-reduced-motion: reduce) { .card { transition: opacity 150ms ease; } }
`);

  const runScript = (absScript, args) => {
    const t0 = Date.now();
    const res = spawnSync(process.execPath, [absScript, ...args], {
      encoding: 'utf8',
      timeout: 15000,
    });
    return { status: res.status, stdout: res.stdout || '', stderr: res.stderr || '', error: res.error, ms: Date.now() - t0 };
  };

  const validators = {
    'skills/craft-correctness/scripts/scan-hints.mjs': (pos, neg, elapsedMs) => {
      assert(elapsedMs < 3000, `scan-hints too slow (${elapsedMs}ms) — ReDoS regression`);
      const has = (fileEnd, lens, re) => pos.leads.some(l => l.file.endsWith(fileEnd) && l.lens === lens && re.test(l.reason));
      assert(has('buggy.tsx', 'VT', /\.every/), 'scan-hints missed buggy.tsx .every() after regex/template');
      assert(has('buggy.tsx', 'LV', /finally/), 'scan-hints missed buggy.tsx loading LV');
      assert(has('buggy.tsx', 'RC', /AbortController/), 'scan-hints missed buggy.tsx /latest fetch RC');
      assert(has('buggy.tsx', 'DL', /ResizeObserver/), 'scan-hints missed buggy.tsx ResizeObserver DL');
      assert(has('buggy.tsx', 'IB', /DOM listener/), 'scan-hints missed buggy.tsx passive scroll IB');
      assert(has('buggy.tsx', 'IB', /Stream handler/), 'scan-hints missed buggy.tsx toString() stream IB');
      assert(has('buggy.tsx', 'SI', /render key/), 'scan-hints missed buggy.tsx template index SI');
      assert(has('buggy.test.ts', 'VT', /loop/), 'scan-hints missed buggy.test.ts loop VT');
      assert(has('buggy_test.go', 'VT', /loop/), 'scan-hints missed buggy_test.go Go range VT');
      assert(has('lock.go', 'LV', /RLock/), 'scan-hints missed lock.go RLock early-return LV');
      assert(has('test_orders.py', 'VT', /all\(\)/), 'scan-hints missed test_orders.py Python all() VT');
      assert(has('test_orders.py', 'VT', /loop/), 'scan-hints missed test_orders.py Python loop VT');
      assert(neg.leadCount === 0, `scan-hints produced ${neg.leadCount} false positive(s) on clean fixtures: ${JSON.stringify(neg.leads)}`);
    },
    'skills/craft-copy/scripts/scan-copy.mjs': (pos, neg, elapsedMs) => {
      assert(elapsedMs < 3000, `scan-copy too slow (${elapsedMs}ms) — ReDoS regression`);
      const has = (fileEnd, rule, textRe) => pos.leads.some(l => l.file.endsWith(fileEnd) && l.rule === rule && textRe.test(l.text));
      assert(has('buggy.tsx', 'VF', /^OK$/i), 'scan-copy missed multiline JSX arrow-handler OK');
      assert(has('jsx_edges.tsx', 'VF', /^OK$/i), 'scan-copy missed return/sibling OK in jsx_edges.tsx');
      assert(has('jsx_edges.tsx', 'VF', /^Cancel$/i), 'scan-copy missed {open && <button>Cancel</button>}');
      assert(has('jsx_edges.tsx', 'VF', /^Confirm$/i), 'scan-copy missed button after https:// URL in JSX');
      assert(!has('jsx_edges.tsx', 'VF', /^Yes$/i), 'scan-copy leaked commented Yes after /`/g regex');
      const edgeOks = pos.leads.filter(l => l.file.endsWith('jsx_edges.tsx') && l.text === 'OK');
      assert(edgeOks.length === 3, `scan-copy expected 3 OK leads in jsx_edges.tsx (return + <Icon />OK + <span>*</span> OK), got ${edgeOks.length}`);
      assert(has('buggy.tsx', 'VF', /^SUBMIT$/i), 'scan-copy missed comparison-attr SUBMIT');
      assert(has('buggy.tsx', 'FL', /Learn more/i), 'scan-copy missed Learn more');
      assert(has('buggy.tsx', 'MC', /No data/i), 'scan-copy missed No data');
      assert(has('inline.html', 'VF', /确认/), 'scan-copy missed Chinese 确认');
      assert(has('locales.json', 'VF', /y: confirm/i), 'scan-copy missed TUI confirm hint');
      assert(has('locales.yml', 'VF', /^OK$/i), 'scan-copy missed YAML unquoted OK');
      // Nested JSON duplicate leaf keys must keep distinct line numbers & both counts!
      const jsonCancels = pos.leads.filter(l => l.file.endsWith('locales.json') && l.text === 'Cancel');
      assert(jsonCancels.length === 2 && jsonCancels[0].line !== jsonCancels[1].line, `scan-copy collapsed nested JSON Cancel leads: ${JSON.stringify(jsonCancels)}`);
      const jsonSubmit = pos.leads.find(l => l.file.endsWith('locales.json') && l.text === 'Submit');
      assert(jsonSubmit && jsonSubmit.line >= 6, `scan-copy reported wrong line for billing.submit: ${JSON.stringify(jsonSubmit)}`);
      assert((pos.verbCounts.en.delete || 0) >= 4, `scan-copy undercounted delete (expected >=4 incl. nested JSON + JSX <Icon />): ${JSON.stringify(pos.verbCounts.en)}`);
      assert((pos.verbCounts.en.remove || 0) >= 2, `scan-copy undercounted remove (JSX {icon} Remove + YAML): ${JSON.stringify(pos.verbCounts.en)}`);
      assert((pos.verbCounts.en.drop || 0) >= 1, `scan-copy missed JSON drop: ${JSON.stringify(pos.verbCounts.en)}`);
      assert((pos.verbCounts.zh['删除'] || 0) >= 1 && (pos.verbCounts.zh['归档'] || 0) >= 1, 'scan-copy missed ZH verbs in JSON');
      assert(neg.leadCount === 0, `scan-copy produced ${neg.leadCount} false positive(s) on clean fixtures: ${JSON.stringify(neg.leads)}`);
      assert((neg.verbCounts.en.remove || 0) === 0, `scan-copy leaked TS generic into verbCounts: ${JSON.stringify(neg.verbCounts.en)}`);
    },
    'skills/craft-ui/scripts/scan-ui.mjs': (pos, neg, elapsedMs) => {
      assert(elapsedMs < 3000, `scan-ui too slow (${elapsedMs}ms) — ReDoS regression`);
      const has = (fileEnd, code, re) => pos.leads.some(l => l.file.endsWith(fileEnd) && l.code === code && re.test(l.reason));
      const buggyImgs = pos.leads.filter(l => l.file.endsWith('buggy.tsx') && l.code === 'VS' && /<img>/.test(l.reason));
      assert(buggyImgs.length === 2, `scan-ui expected 2 <img> leads on buggy.tsx (object-fill + same-line second img), got ${buggyImgs.length}`);
      assert(has('buggy.tsx', 'ST', /confirm/i), 'scan-ui missed window.confirm ST');
      assert(has('buggy.tsx', 'VS', /Inline hardcoded #hex/), 'scan-ui missed JSX style={{ color: "#123456" }}');
      const cssHexes = pos.leads.filter(l => l.file.endsWith('buggy.css') && l.code === 'VS' && /Hardcoded #hex/.test(l.reason));
      assert(cssHexes.length === 2, `scan-ui expected 2 CSS #hex leads (.inline-card after :root + [data-theme] .light-card), got ${cssHexes.length}`);
      assert(has('buggy.css', 'MO', /ease-in/), 'scan-ui missed single-line multi-decl ease-in');
      assert(has('buggy.css', 'MO', /600ms/), 'scan-ui missed single-line multi-decl 600ms');
      assert(has('inline.html', 'VS', /Hardcoded #hex/), 'scan-ui missed inline <style> #hex');
      assert(has('inline.html', 'VS', /<img>/), 'scan-ui missed height-only <img> after HTML apostrophe');
      assert(has('jsx_edges.tsx', 'VS', /<img>/), 'scan-ui missed <img> after JSX https:// or apostrophe');
      const edgeImgs = pos.leads.filter(l => l.file.endsWith('jsx_edges.tsx') && /<img>/.test(l.reason));
      assert(edgeImgs.length === 2, `scan-ui expected 2 <img> leads in jsx_edges.tsx, got ${edgeImgs.length}`);
      assert(has('nested.scss', 'VS', /Hardcoded #hex/), 'scan-ui missed nested @media #hex in SCSS');
      assert(has('nested.scss', 'MO', /ease-in/), 'scan-ui missed nested @media ease-in in SCSS');
      assert(has('nested.scss', 'MO', /600ms/), 'scan-ui missed nested @media 600ms in SCSS');
      assert(has('comp.vue', 'MO', /ease-in/), 'scan-ui missed Vue <style> ease-in after url(https://...)');
      assert(has('comp.vue', 'MO', /600ms/), 'scan-ui missed Vue <style> 600ms after url(https://...)');
      assert(has('comp.vue', 'VS', /<img>/), 'scan-ui missed Vue <img> after apostrophe');
      assert(has('(project-wide)', 'MO', /prefers-reduced-motion/), 'scan-ui missed project-wide reduced-motion');
      assert(has('(project-wide)', 'VS', /:focus-visible/), 'scan-ui missed project-wide focus-visible');
      assert(neg.leadCount === 0, `scan-ui produced ${neg.leadCount} false positive(s) on clean fixtures: ${JSON.stringify(neg.leads)}`);
    },
  };

  for (const absScript of discoveredScripts) {
    const relScript = path.relative(root, absScript).replace(/\\/g, '/');

    try {
      execFileSync(process.execPath, ['--check', absScript], { stdio: 'pipe', timeout: 15000 });
    } catch (e) {
      errors.push(`${relScript}: syntax check failed (${e.message})`);
      continue;
    }

    const helpRes = runScript(absScript, ['--help']);
    assert(helpRes.status === 0 && /Usage:/i.test(helpRes.stdout), `${relScript}: --help failed (status=${helpRes.status})`);

    const missingRes = runScript(absScript, [path.join(tmpDir, 'does-not-exist-xyz')]);
    assert(missingRes.status === 2, `${relScript}: nonexistent path must exit 2, got ${missingRes.status}`);

    const badFlagRes = runScript(absScript, ['--max', '--json', posDir]);
    assert(badFlagRes.status === 2, `${relScript}: malformed --max --json must exit 2, got ${badFlagRes.status}`);

    const validate = validators[relScript];
    assert(typeof validate === 'function', `${relScript}: discovered script has no test validator in verify-repo.mjs`);
    if (!validate) continue;

    const posRes = runScript(absScript, ['--json', posDir]);
    assert(posRes.status === 0 && !posRes.error, `${relScript}: positive fixture run failed (${posRes.stderr || posRes.error})`);
    const negRes = runScript(absScript, ['--json', negDir]);
    assert(negRes.status === 0 && !negRes.error, `${relScript}: negative fixture run failed (${negRes.stderr || negRes.error})`);
    if (posRes.status === 0 && negRes.status === 0) {
      const posParsed = JSON.parse(posRes.stdout);
      const negParsed = JSON.parse(negRes.stdout);
      assert(posParsed.filesScanned > 0, `${relScript}: scanned 0 positive files`);
      assert(negParsed.filesScanned > 0, `${relScript}: scanned 0 negative files`);
      validate(posParsed, negParsed, Math.max(posRes.ms, negRes.ms));
    }
  }

  // Self-scan guard: scan-ui.mjs scanning itself must produce 0 leads
  const uiSelfRes = runScript(path.join(root, 'skills/craft-ui/scripts/scan-ui.mjs'), ['--json', path.join(root, 'skills/craft-ui/scripts/scan-ui.mjs')]);
  assert(uiSelfRes.status === 0 && JSON.parse(uiSelfRes.stdout).leadCount === 0, `scan-ui self-scan produced false positives: ${uiSelfRes.stdout}`);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

if (errors.length) {
  console.error('VERIFY FAILED:\n - ' + errors.join('\n - '));
  process.exit(1);
}
console.log(`VERIFY PASSED: ${skillDirs.length} skills (${skillDirs.join(', ')}), ${discoveredScripts.length} scripts checked with positive/negative/CLI/ReDoS/self-scan tests, self-contained links, and README parity OK.`);
