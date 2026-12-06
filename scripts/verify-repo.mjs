#!/usr/bin/env node
/**
 * Repository integrity & non-vacuous self-test runner for craft-skills.
 * Checks:
 *  1. plugin.json validity
 *  2. README.md / README-CN.md presence, cross-links, and skill coverage
 *  3. Each skill under skills/<name>/:
 *     - Valid SKILL.md frontmatter (name matches dir, lowercase kebab-case, description >= 40 chars)
 *     - Concise SKILL.md length (<= 250 lines, enforcing progressive disclosure)
 *     - All relative Markdown links resolve AND stay strictly inside that skill directory (self-contained)
 *  4. Every scanner script passes `node --check` AND detects planted bugs in temporary fixtures
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const assert = (cond, msg) => { if (!cond) errors.push(msg); };

// 1. plugin.json
const pluginPath = path.join(root, 'plugin.json');
assert(fs.existsSync(pluginPath), 'Missing plugin.json');
if (fs.existsSync(pluginPath)) {
  try {
    const pj = JSON.parse(fs.readFileSync(pluginPath, 'utf8'));
    assert(typeof pj.name === 'string' && pj.name.length > 0, 'plugin.json missing name');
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

// 3. README parity
const readmeEn = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const readmeCn = fs.readFileSync(path.join(root, 'README-CN.md'), 'utf8');
assert(readmeEn.includes('README-CN.md'), 'README.md must link to README-CN.md');
assert(readmeCn.includes('README.md'), 'README-CN.md must link to README.md');

function collectMarkdownFiles(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) collectMarkdownFiles(full, out);
    else if (e.name.endsWith('.md')) out.push(full);
  }
}

for (const name of skillDirs) {
  assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name), `Skill directory name not kebab-case: ${name}`);
  assert(readmeEn.includes(name), `README.md does not mention skill: ${name}`);
  assert(readmeCn.includes(name), `README-CN.md does not mention skill: ${name}`);

  const sDir = path.join(skillsRoot, name);
  const skillMdPath = path.join(sDir, 'SKILL.md');
  assert(fs.existsSync(skillMdPath), `Missing SKILL.md in skills/${name}`);
  if (!fs.existsSync(skillMdPath)) continue;

  const content = fs.readFileSync(skillMdPath, 'utf8');
  const lineCount = content.split(/\r?\n/).length;
  assert(lineCount <= 250, `skills/${name}/SKILL.md is ${lineCount} lines (>250; move bulk detail to references/)`);

  const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  assert(Boolean(fmMatch), `skills/${name}/SKILL.md missing YAML frontmatter`);
  if (fmMatch) {
    const fm = fmMatch[1];
    const nameMatch = fm.match(/^name:\s*([^\r\n]+)$/m);
    assert(nameMatch && nameMatch[1].trim() === name, `skills/${name}/SKILL.md frontmatter name must equal "${name}"`);
    const fmLines = fm.split(/\r?\n/);
    const descIdx = fmLines.findIndex(l => /^description:\s*/.test(l));
    let descText = '';
    if (descIdx !== -1) {
      const first = fmLines[descIdx].replace(/^description:\s*/, '').replace(/^[>|]-?\s*/, '').trim();
      const parts = first ? [first] : [];
      for (let j = descIdx + 1; j < fmLines.length; j++) {
        if (/^[a-zA-Z0-9_-]+:\s*/.test(fmLines[j])) break;
        const t = fmLines[j].trim();
        if (t) parts.push(t);
      }
      descText = parts.join(' ');
    }
    assert(descText.length >= 40, `skills/${name}/SKILL.md description is too short (${descText.length} chars)`);
  }

  // Self-contained relative links check across all .md files inside skill directory
  const mdFiles = [];
  collectMarkdownFiles(sDir, mdFiles);
  assert(mdFiles.length > 0, `No markdown files scanned in skills/${name}`);
  for (const mf of mdFiles) {
    const text = fs.readFileSync(mf, 'utf8').replace(/```[\s\S]*?```/g, '');
    for (const m of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
      const href = m[1].trim().split('#')[0];
      if (!href || /^(?:https?:|mailto:|file:)/i.test(href)) continue;
      const resolved = path.resolve(path.dirname(mf), href);
      const inside = resolved === sDir || resolved.startsWith(sDir + path.sep);
      assert(inside, `${path.relative(root, mf)}: relative link escapes skill dir (${href})`);
      assert(fs.existsSync(resolved), `${path.relative(root, mf)}: broken relative link (${href})`);
    }
  }
}

// 4. Syntax check + planted-bug smoke tests for scanner scripts
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-skills-test-'));
try {
  // Planted fixtures
  fs.writeFileSync(path.join(tmpDir, 'buggy.tsx'), `
import React, { useState, useEffect } from 'react';
export function Widget({ items, approvers }) {
  const [loading, setLoading] = useState(false);
  const ok = approvers.every(a => a.signed);
  useEffect(() => { fetch('/api/search').then(r => r.json()); }, []);
  async function submit() {
    setLoading(true);
    await fetch('/api/save');
  }
  function onArchive() {
    if (window.confirm('Are you sure?')) submit();
  }
  return (
    <div>
      <img src="/a.png" />
      <button>OK</button>
      <button>Cancel</button>
      <a href="/x">Learn more</a>
      <span>No data</span>
      <span>Delete item</span>
      <span>Remove item</span>
      {items.map((it, index) => <div key={index}>{it.name}</div>)}
    </div>
  );
}
`);
  fs.writeFileSync(path.join(tmpDir, 'buggy.test.ts'), `
test('orders positive', () => {
  const rows = [];
  for (const r of rows) {
    expect(r.amount).toBeGreaterThan(0);
  }
});
`);
  fs.writeFileSync(path.join(tmpDir, 'buggy.css'), `
.drawer {
  color: #123456;
  transition: transform 400ms ease-in;
}
.btn:hover { opacity: 0.8; }
`);

  const checks = [
    {
      script: 'skills/craft-correctness/scripts/scan-hints.mjs',
      validate: (out) => {
        const lenses = new Set(out.leads.map(l => l.lens));
        assert(lenses.has('VT'), 'scan-hints failed to detect planted VT leads');
        assert(lenses.has('LV'), 'scan-hints failed to detect planted LV lead');
        assert(lenses.has('RC'), 'scan-hints failed to detect planted RC lead');
        assert(lenses.has('SI'), 'scan-hints failed to detect planted SI lead');
      },
    },
    {
      script: 'skills/craft-copy/scripts/scan-copy.mjs',
      validate: (out) => {
        const rules = new Set(out.leads.map(l => l.rule));
        assert(rules.has('VF'), 'scan-copy failed to detect planted VF lead');
        assert(rules.has('FL'), 'scan-copy failed to detect planted FL lead');
        assert(rules.has('MC'), 'scan-copy failed to detect planted MC lead');
        assert((out.verbCounts.en.delete || 0) >= 1 && (out.verbCounts.en.remove || 0) >= 1, 'scan-copy failed to collect EN verb inventory');
      },
    },
    {
      script: 'skills/craft-ui/scripts/scan-ui.mjs',
      validate: (out) => {
        const codes = new Set(out.leads.map(l => l.code));
        assert(codes.has('ST'), 'scan-ui failed to detect planted confirm() ST lead');
        assert(codes.has('VS'), 'scan-ui failed to detect planted CLS/hex/focus VS leads');
        assert(codes.has('MO'), 'scan-ui failed to detect planted reduced-motion/ease-in MO leads');
      },
    },
  ];

  for (const c of checks) {
    const abs = path.join(root, c.script);
    assert(fs.existsSync(abs), `Missing script: ${c.script}`);
    execFileSync(process.execPath, ['--check', abs], { stdio: 'pipe' });
    const raw = execFileSync(process.execPath, [abs, '--json', tmpDir], { encoding: 'utf8' });
    const parsed = JSON.parse(raw);
    assert(parsed.filesScanned > 0, `${c.script}: scanned 0 files in fixture`);
    c.validate(parsed);
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

if (errors.length) {
  console.error('VERIFY FAILED:\n - ' + errors.join('\n - '));
  process.exit(1);
}
console.log(`VERIFY PASSED: ${skillDirs.length} skills (${skillDirs.join(', ')}), self-contained links, README parity, and 3 scanner self-tests OK.`);
