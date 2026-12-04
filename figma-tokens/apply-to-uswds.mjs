#!/usr/bin/env node
// Figma → USWDS: copy the colors in figma-tokens/uswds/color.tokens.json (what the Sparkbox Tokens
// plugin's Push edits) into the vendored USWDS source, so a running Storybook shows them.
//
// Writes, for each color family (red, blue-cool, gray, …):
//   uswds/packages/uswds-tokens/colors/<family>.json          (USWDS's token data)
//   uswds/packages/uswds-core/src/styles/tokens/color/_<family>.scss   (what Storybook compiles)
//
// Run: node figma-tokens/apply-to-uswds.mjs            (after pulling the merged pull request)
//      node figma-tokens/apply-to-uswds.mjs --pull     (pull the branch from GitHub first)
// Undo: git checkout -- uswds/packages

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..');
const jsonDir = join(repo, 'uswds', 'packages', 'uswds-tokens', 'colors');
const scssDir = join(repo, 'uswds', 'packages', 'uswds-core', 'src', 'styles', 'tokens', 'color');

if (process.argv.includes('--pull')) {
  console.log('Pulling the latest token files from GitHub…');
  execFileSync('git', ['pull', '--ff-only'], { cwd: repo, stdio: 'inherit' });
}

const tokens = JSON.parse(readFileSync(join(here, 'uswds', 'color.tokens.json'), 'utf8')).color;
const hexOf = (t) => {
  const v = t.$value;
  return '#' + v.components.map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('');
};

const changes = [];
for (const file of readdirSync(jsonDir).filter((f) => f.endsWith('.json')).sort()) {
  const data = JSON.parse(readFileSync(join(jsonDir, file), 'utf8'));
  let changed = false;
  for (const family of data.props) {
    const group = tokens[family.name];
    if (!group) continue;
    const update = (grade, key) => {
      if (grade.value === false || !group[key]) return;
      const hex = hexOf(group[key]);
      if (hex !== grade.value.toLowerCase()) {
        changes.push(`${family.name}-${key}: ${grade.value} → ${hex}`);
        grade.value = hex;
        changed = true;
      }
    };
    for (const grade of family.value) {
      if (grade.name === 'vivid') grade.value.forEach((v) => update(v, `${v.name}v`));
      else update(grade, grade.name);
    }
    if (changed) writeFileSync(join(scssDir, `_${family.name}.scss`), toScss(family));
  }
  if (changed) writeFileSync(join(jsonDir, file), toUswdsJson(data));
}

// Same layout as USWDS's own files, so `git diff` shows only the changed hex values.
function toScss(family) {
  const line = (indent, g) => `${indent}${/^\d+$/.test(g.name) ? g.name : `"${g.name}"`}: ${g.value},`;
  const out = [`$system-color-${family.name}: (`, `  "${family.name}": (`];
  for (const g of family.value) {
    if (g.name === 'vivid') {
      out.push('    "vivid": (');
      g.value.forEach((v) => out.push(line('      ', v)));
      out.push('    ),');
    } else out.push(line('    ', g));
  }
  out.push('  ),', ');', '');
  return out.join('\n');
}

function toUswdsJson(data) {
  const grade = (g, ind) => `${ind}{ "name": "${g.name}", "value": ${JSON.stringify(g.value)} }`;
  const fam = data.props.map((family) => {
    const rows = family.value.map((g) =>
      g.name === 'vivid'
        ? `        {\n          "name": "vivid",\n          "value": [\n${g.value.map((v) => grade(v, '            ')).join(',\n')}\n          ]\n        }`
        : grade(g, '        '),
    );
    return `    {\n      "name": "${family.name}",\n      "value": [\n${rows.join(',\n')}\n      ]\n    }`;
  });
  return `{\n  "global": {\n    "category": "${data.global.category}"\n  },\n  "props": [\n${fam.join(',\n')}\n  ],\n  "options": {\n    "file": "${data.options.file}"\n  }\n}\n`;
}

if (!changes.length) console.log('USWDS already matches the token files. Nothing to change.');
else {
  console.log(`Updated ${changes.length} color(s) in USWDS:`);
  changes.forEach((c) => console.log('  ' + c));
  console.log('\nStorybook picks this up automatically if it is running (npm start in uswds/).');
  console.log('To undo: git checkout -- uswds/packages');
}
