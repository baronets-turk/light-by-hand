import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(root, p), 'utf8');
const js = s => s.replace(/<\/script/gi, '<\\/script');
const lessonFiles = readdirSync(join(root, 'lessons')).filter(f => f.endsWith('.js')).sort();

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Light by Hand</title>
<style>
${read('src/style.css')}
</style>
</head>
<body>
<noscript>This course needs JavaScript.</noscript>
<script>
${js(read('src/runtime.js'))}
</script>
<script>
${js(read('src/core.js'))}
</script>
${lessonFiles.map(f => `<script>\n/* ${f} */\n${js(read('lessons/' + f))}\n</script>`).join('\n')}
<script>Course.boot();</script>
</body>
</html>
`;
const out = join(root, '..', 'index.html');
writeFileSync(out, html);
console.log(`Built ${out} with ${lessonFiles.length} lesson files, ${(html.length / 1024).toFixed(0)} KB`);
