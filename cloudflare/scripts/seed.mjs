// 依次把 seed/*.sql 导入 D1：node scripts/seed.mjs --local|--remote [--core]
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const mode = process.argv.includes('--remote') ? '--remote' : '--local';
const prefix = process.argv.includes('--core') ? 'seed-core' : 'seed-';
const dir = path.join(here, '..', 'seed');
const files = fs.readdirSync(dir).filter(f => f.startsWith(prefix) && f.endsWith('.sql')).sort();
if (!files.length) { console.error('无 seed 文件，先运行 npm run build-seed'); process.exit(1); }
for (const f of files) {
  console.log('import', f, mode);
  execFileSync('npx', ['wrangler', 'd1', 'execute', 'ziwei-xingtu', mode, '--file', path.join(dir, f), '-y'],
    { stdio: 'inherit', cwd: path.join(here, '..') });
}
console.log('done', files.length, 'files');
