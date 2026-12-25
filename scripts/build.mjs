import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => readFileSync(resolve(root, name), 'utf8');
// Explicit order: CoC is a standalone classic script, and some sections
// initialize shared state or DOM event listeners used by later sections.
const sections = [
  '01-language.js',
  '02-local-state.js',
  '03-workspace.js',
  '04-analysis.js',
  '05-coding.js',
  '06-dialogs.js',
  '07-office-readers.js',
  '08-import.js',
  '09-excel-export.js',
  '10-backup-and-startup.js',
];
const script = sections.map((name) => read('src/js/' + name)).join('');
const result = read('src/head.html') + '<style>' + read('src/styles.css') +
  '</style>' + read('src/app.html') + '<script>' + script +
  '</script>' + read('src/tail.html');

if (process.argv.includes('--check')) {
  if (read('index.html') !== result) {
    console.error('index.html is stale. Run node scripts/build.mjs.');
    process.exitCode = 1;
  } else console.log('index.html is up to date.');
} else {
  writeFileSync(resolve(root, 'index.html'), result, 'utf8');
  console.log('Generated standalone index.html.');
}
