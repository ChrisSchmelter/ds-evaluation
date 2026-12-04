#!/usr/bin/env node
// Build DTCG token files for the Sparkbox Tokens Figma plugin (sparkbox/figma-token-sync)
// from the vendored USWDS source in ../uswds.
//
// Output: figma-tokens/uswds/
//   foundry.resolver.json   the file the plugin reads first (name is fixed by the plugin)
//   color.tokens.json       -> Figma collection "Color"
//   spacing.tokens.json     -> Figma collection "Spacing"
//   font-size.tokens.json   -> Figma collection "Font"
//   radius.tokens.json      -> Figma collection "Radius"
//
// Each token carries $extensions["com.foundry.figma"].name with the exact variable name used
// in the USWDS Design Kit Figma file (e.g. "!-usa/color/red/5v"), so Pull updates the existing
// variables instead of creating new ones.
//
// Run: node figma-tokens/generate-uswds.mjs

import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const uswds = join(here, '..', 'uswds', 'packages');
const out = join(here, 'uswds');
const FIGMA_PREFIX = '!-usa';
const ROOT_PX = 16;

const figma = (name) => ({ 'com.foundry.figma': { name: `${FIGMA_PREFIX}/${name}` } });

function hexToColor(hex) {
  const h = hex.replace('#', '').toLowerCase();
  const comps = [0, 2, 4].map((i) => Math.round((parseInt(h.slice(i, i + 2), 16) / 255) * 10000) / 10000);
  return { colorSpace: 'srgb', components: comps, hex: `#${h}` };
}
const rgba = (r, g, b, a) => ({ ...hexToColor('#' + [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')), alpha: a });
const px = (n) => ({ value: n, unit: 'px' });

// ---- Color: packages/uswds-tokens/colors/*.json (the same data USWDS builds its Sass maps from)
function colorTokens() {
  const doc = { color: { $type: 'color' } };
  const dir = join(uswds, 'uswds-tokens', 'colors');
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const json = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    for (const family of json.props) {
      const group = (doc.color[family.name] = {});
      for (const grade of family.value) {
        if (grade.name === 'vivid') {
          for (const v of grade.value) {
            if (v.value === false) continue; // USWDS: grade not defined
            group[`${v.name}v`] = { $value: hexToColor(v.value), $extensions: figma(`color/${family.name}/${v.name}v`) };
          }
        } else if (grade.value !== false) {
          group[grade.name] = { $value: hexToColor(grade.value), $extensions: figma(`color/${family.name}/${grade.name}`) };
        }
      }
    }
  }
  // tokens/color/_global.scss
  doc.color.white = { $value: hexToColor('#ffffff'), $extensions: figma('color/white') };
  doc.color.black = { $value: hexToColor('#000000'), $extensions: figma('color/black') };
  doc.color.transparent = {
    $value: rgba(255, 255, 255, 0),
    $description: 'CSS `transparent`',
    $extensions: figma('color/none'),
  };
  // tokens/color/_white-transparent.scss, _black-transparent.scss
  for (const [name, rgb] of [['white-transparent', [255, 255, 255]], ['black-transparent', [0, 0, 0]]]) {
    doc.color[name] = {};
    for (const [g, a] of [[5, 0.01], [10, 0.1], [20, 0.2], [30, 0.3], [40, 0.4], [50, 0.5], [60, 0.6], [70, 0.7], [80, 0.8], [90, 0.9]]) {
      doc.color[name][g] = { $value: rgba(...rgb, a), $extensions: figma(`color/${name}/${g}`) };
    }
  }
  return doc;
}

// ---- Spacing: tokens/units/spacing.scss ($system-spacing, positive values only; grid base 8px)
function spacingTokens() {
  const unit = 8;
  const steps = [
    ['0', 0], ['1px', 1], ['2px', 2], ['05', 0.5 * unit], ['1', unit], ['105', 1.5 * unit], ['2', 2 * unit],
    ['205', 2.5 * unit], ['3', 3 * unit], ['4', 4 * unit], ['5', 5 * unit], ['6', 6 * unit], ['7', 7 * unit],
    ['8', 8 * unit], ['9', 9 * unit], ['10', 10 * unit], ['15', 15 * unit], ['card', 20 * unit], ['card-lg', 30 * unit],
    ['mobile', 40 * unit], ['mobile-lg', 60 * unit], ['tablet', 80 * unit], ['tablet-lg', 110 * unit],
    ['desktop', 128 * unit], ['desktop-lg', 150 * unit], ['widescreen', 175 * unit],
  ];
  const doc = { spacing: { $type: 'dimension' } };
  for (const [k, v] of steps) doc.spacing[k] = { $value: px(v), $extensions: figma(`spacing/${k}`) };
  return doc;
}

// ---- Font size: tokens/font/type-scale.scss ($system-type-scale)
function fontSizeTokens() {
  const src = readFileSync(join(uswds, 'uswds-core', 'src', 'styles', 'tokens', 'font', 'type-scale.scss'), 'utf8');
  const doc = { 'font-size': { $type: 'dimension' } };
  for (const m of src.matchAll(/^\s*"?([\w-]+)"?:\s*(\d+)px,/gm)) {
    doc['font-size'][m[1]] = { $value: px(Number(m[2])), $extensions: figma(`font-size/${m[1]}`) };
  }
  if (Object.keys(doc['font-size']).length < 21) throw new Error('type-scale.scss: expected 21 steps');
  return doc;
}

// ---- Radius: variables/border-radius.scss ("pill": 99rem; 0)
function radiusTokens() {
  return {
    radius: {
      $type: 'dimension',
      none: { $value: px(0), $extensions: figma('radius/none') },
      pill: { $value: { value: 99, unit: 'rem' }, $extensions: figma('radius/pill') },
    },
  };
}

const files = {
  'color.tokens.json': colorTokens(),
  'spacing.tokens.json': spacingTokens(),
  'font-size.tokens.json': fontSizeTokens(),
  'radius.tokens.json': radiusTokens(),
};

const resolver = {
  name: 'USWDS (step 1: primitives)',
  version: '2025.10',
  description: 'Generated by figma-tokens/generate-uswds.mjs from the vendored USWDS source. Do not edit by hand.',
  sets: { primitives: { sources: Object.keys(files).map(($ref) => ({ $ref })) } },
  resolutionOrder: [{ $ref: '#/sets/primitives' }],
  $extensions: {
    'com.foundry': { cssPrefix: 'usa', rootFontSize: ROOT_PX },
    'com.foundry.figma': {
      collections: {
        Color: ['color.tokens.json'],
        Spacing: ['spacing.tokens.json'],
        Font: ['font-size.tokens.json'],
        Radius: ['radius.tokens.json'],
      },
      // the USWDS kit's single-mode collections use Figma's default mode name
      singleModeName: 'Mode 1',
    },
  },
};

// Keep the Figma variable IDs the plugin's Push writes back, so regenerating doesn't unlink them.
function keepVariableIds(doc, old) {
  if (!doc || !old || typeof doc !== 'object' || typeof old !== 'object') return;
  if ('$value' in doc) {
    const id = old.$extensions?.['com.foundry.figma']?.variableId;
    if (id) doc.$extensions['com.foundry.figma'].variableId = id;
    return;
  }
  for (const k of Object.keys(doc)) if (!k.startsWith('$')) keepVariableIds(doc[k], old[k]);
}
for (const [name, doc] of Object.entries(files)) {
  try { keepVariableIds(doc, JSON.parse(readFileSync(join(out, name), 'utf8'))); } catch { /* first run */ }
}

// The plugin's canonical JSON (src/vendor/serialize.mjs), so Push diffs only show real changes.
const DOLLAR_ORDER = ['$value', '$type', '$description', '$deprecated', '$extends', '$extensions', '$ref'];
const INT = /^\d+$/;
function orderedKeys(obj) {
  const keys = Object.keys(obj);
  const dollar = DOLLAR_ORDER.filter((k) => k in obj)
    .concat(keys.filter((k) => k.startsWith('$') && k !== '$root' && !DOLLAR_ORDER.includes(k)));
  const root = '$root' in obj ? ['$root'] : [];
  const ints = keys.filter((k) => INT.test(k)).sort((a, b) => Number(a) - Number(b) || (a < b ? -1 : a > b ? 1 : 0));
  const rest = keys.filter((k) => !k.startsWith('$') && !INT.test(k));
  return [...dollar, ...root, ...ints, ...rest];
}
function serialize(value, indent = '') {
  const next = indent + '  ';
  if (Array.isArray(value)) {
    if (!value.length) return '[]';
    if (value.every((v) => v === null || typeof v !== 'object')) return `[${value.map((v) => JSON.stringify(v)).join(', ')}]`;
    return `[\n${value.map((v) => next + serialize(v, next)).join(',\n')}\n${indent}]`;
  }
  if (value && typeof value === 'object') {
    const keys = orderedKeys(value);
    if (!keys.length) return '{}';
    return `{\n${keys.map((k) => `${next}${JSON.stringify(k)}: ${serialize(value[k], next)}`).join(',\n')}\n${indent}}`;
  }
  return JSON.stringify(value);
}

mkdirSync(out, { recursive: true });
const write = (name, data) => writeFileSync(join(out, name), serialize(data) + '\n');
write('foundry.resolver.json', resolver);
for (const [name, doc] of Object.entries(files)) write(name, doc);

const count = (o) => Object.entries(o).reduce((n, [k, v]) => (k.startsWith('$') ? n : n + (v && '$value' in v ? 1 : count(v))), 0);
for (const [name, doc] of Object.entries(files)) console.log(`${name.padEnd(22)} ${count(doc)} tokens`);
