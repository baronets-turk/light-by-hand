import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, '..', 'index.html'), 'utf8');
const out = process.argv[2];
const body = readFileSync(join(root, 'tools', 'pwtest-body.js'), 'utf8');
const only = process.argv[3] ? process.argv[3].split(',') : null;
writeFileSync(out, `async (page) => {\nconst HTML = ${JSON.stringify(html)};\nconst ONLY_LESSONS = ${JSON.stringify(only)};\n${body}\n}`);
console.log('wrote', out);
