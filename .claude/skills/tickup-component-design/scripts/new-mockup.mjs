#!/usr/bin/env node
// Starts a mockup that uses the app's real Vuetify theme, defaults and version.
// Usage (from the repo root): node .claude/skills/tickup-component-design/scripts/new-mockup.mjs <output.html> "<title>"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [out, title] = process.argv.slice(2);
if (!out || !title) {
    console.error('Usage: new-mockup.mjs <output.html> "<title>"');
    process.exit(1);
}
if (existsSync(out)) {
    console.error(`${out} already exists. Edit it, or choose another name.`);
    process.exit(1);
}

const skillDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = resolve(skillDir, '../../..');

// Node strips the types from the config itself (22.18+, 23.6+).
const config = await import(pathToFileURL(resolve(repo, 'config/vuetify.ts')).href);
const { theme, defaults } = config.default.vuetifyOptions;
const pkg = JSON.parse(readFileSync(resolve(repo, 'package.json'), 'utf8'));
const vuetify = (pkg.dependencies?.vuetify ?? pkg.devDependencies?.vuetify).replace(/^[^\d]*/, '');

// Replacer functions, so "$" in a value isn't read as a pattern.
const html = readFileSync(resolve(skillDir, 'assets/mockup-template.html'), 'utf8')
    .replaceAll('__TITLE__', () => title.replace(/&/g, '&amp;').replace(/</g, '&lt;'))
    .replaceAll('__VUETIFY_VERSION__', () => vuetify)
    .replace('__THEME__', () => JSON.stringify(theme))
    .replace('__DEFAULTS__', () => JSON.stringify(defaults));

mkdirSync(dirname(resolve(out)), { recursive: true });
writeFileSync(out, html);
console.log(`Created ${out}`);
