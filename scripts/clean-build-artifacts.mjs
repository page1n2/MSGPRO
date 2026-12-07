import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const publicDir = path.join(root, 'public');

const removePath = (relativePath, recursive = false) => {
  const target = path.join(root, relativePath);
  fs.rmSync(target, { force: true, recursive });
};

removePath('.next', true);
removePath(path.join('public', 'sw.js'));

if (fs.existsSync(publicDir)) {
  for (const entry of fs.readdirSync(publicDir)) {
    if (/^(workbox-.*\.js|fallback-.*\.js)$/.test(entry)) {
      removePath(path.join('public', entry));
    }
  }
}

console.log('Cleaned MRP build artifacts.');
