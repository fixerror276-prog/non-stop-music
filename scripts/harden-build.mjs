import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const DIST = path.join(ROOT, '.bla-dist');
const BLA_CLI = path.resolve(ROOT, '..', 'bla', 'dist', 'cli.js');

if (!fs.existsSync(BLA_CLI)) {
  console.error('BLA CLI not found at', BLA_CLI);
  process.exit(1);
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

// Copy public/ and src/ into isolated .bla-dist/ staging folder (source remains clean)
fs.cpSync(path.join(ROOT, 'public'), path.join(DIST, 'public'), { recursive: true, filter: (s) => !s.includes('.bla-hardened') });
fs.cpSync(path.join(ROOT, 'src'), path.join(DIST, 'src'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'wrangler.jsonc'), path.join(DIST, 'wrangler.jsonc'));
fs.copyFileSync(path.join(ROOT, 'package.json'), path.join(DIST, 'package.json'));

// Harden client JS in .bla-dist/public/js using BLA
const jsDir = path.join(DIST, 'public', 'js');
execFileSync('node', [BLA_CLI, 'harden', jsDir, '--intensity', 'balanced', '--max-artifacts', '10'], { stdio: 'inherit' });

const hardenedDir = path.join(jsDir, '.bla-hardened');
if (fs.existsSync(hardenedDir)) {
  for (const file of fs.readdirSync(hardenedDir)) {
    if (file.endsWith('.js')) {
      fs.copyFileSync(path.join(hardenedDir, file), path.join(jsDir, file));
    }
  }
  fs.rmSync(hardenedDir, { recursive: true, force: true });
}

console.log('\nREA-hardened staging build ready at:', DIST);
console.log('To deploy hardened build manually: cd .bla-dist && npx wrangler deploy');
