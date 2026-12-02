import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, '..', 'index.html'), 'utf8');
const [, , out, dir, only] = process.argv;
mkdirSync(dir, { recursive: true });
const body = readFileSync(join(root, 'tools', 'figshots-body.js'), 'utf8');
writeFileSync(out, `async (page) => {\nconst HTML = ${JSON.stringify(html)};\nconst DIR = ${JSON.stringify(resolve(dir))};\nconst ONLY = ${JSON.stringify(only ? only.split(',') : null)};\n${body}\n}`);
console.log('wrote', out);
