import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, '..', 'index.html'), 'utf8');
const [, , out, only, shot, jsWrong] = process.argv;
const body = readFileSync(join(root, 'tools', 'asmtest-body.js'), 'utf8');
writeFileSync(out, `async (page) => {\nconst HTML = ${JSON.stringify(html)};\nconst ONLY = ${JSON.stringify(only && only !== '-' ? only.split(',') : null)};\nconst SHOT = ${JSON.stringify(shot && shot !== '-' ? shot : null)};\nconst JS_WRONG = ${jsWrong === '1'};\n${body}\n}`);
console.log('wrote', out);
