const fs = require('fs');
const path = require('path');

function walk(dir, acc = []) {
  for (const name of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, name.name);
    if (name.isDirectory()) walk(p, acc);
    else if (name.isFile() && p.endsWith('.tsx')) acc.push(p);
  }
  return acc;
}

const roots = [path.join(__dirname, '..', 'app'), path.join(__dirname, '..', 'components')];
for (const root of roots) {
  if (!fs.existsSync(root)) continue;
  for (const file of walk(root)) {
    let s = fs.readFileSync(file, 'utf8');
    const next = s.replace(/letterSpacing:\s*[\-0-9\.]+/g, 'letterSpacing: -1');
    if (next !== s) {
      fs.writeFileSync(file, next, 'utf8');
      console.log('updated', file);
    }
  }
}
