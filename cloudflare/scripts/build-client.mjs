import { execSync } from 'node:child_process';
import { cpSync, mkdirSync } from 'node:fs';
mkdirSync('public', { recursive: true });
execSync('npx esbuild client/src/main.tsx --bundle --minify --format=esm --jsx=automatic --loader:.css=empty --loader:.webp=dataurl --outfile=public/app.js', { stdio: 'inherit' });
execSync('npx @tailwindcss/cli -i client/src/theme.css -o public/app.css --minify', { stdio: 'inherit' });
cpSync('client/index.html', 'public/index.html');
console.log('client built -> public/');
import { readFileSync, writeFileSync } from 'node:fs';
const assets = {
  '/': ['text/html; charset=utf-8', readFileSync('public/index.html', 'utf8')],
  '/index.html': ['text/html; charset=utf-8', readFileSync('public/index.html', 'utf8')],
  '/app.js': ['text/javascript; charset=utf-8', readFileSync('public/app.js', 'utf8')],
  '/app.css': ['text/css; charset=utf-8', readFileSync('public/app.css', 'utf8')],
};
writeFileSync('src/assets.js', `// 构建产物内嵌（Space 同一套前端打包结果，勿手改；npm run build:client 重新生成）\nexport const ASSETS = ${JSON.stringify(assets)};\n`);
console.log('assets embedded');
