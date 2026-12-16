import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const [rawId, rawName, rawUrl] = process.argv.slice(2);

if (!rawId || !/^[a-z0-9][a-z0-9_-]{1,40}$/.test(rawId)) {
  console.error('Usage: npm run init:client -- <client-id> "<Brand Name>" [https://site-url]');
  process.exit(1);
}

const targetDir = path.join(ROOT, 'clients', rawId);
if (fs.existsSync(targetDir)) {
  console.error(`Client "${rawId}" already exists at ${targetDir}`);
  process.exit(1);
}

const templateDir = path.join(ROOT, 'clients', '_template');
fs.mkdirSync(targetDir, { recursive: true });

const brand = JSON.parse(fs.readFileSync(path.join(templateDir, 'brand.json'), 'utf8'));
const displayName = (rawName || rawId).trim();
brand.id = rawId;
brand.name = displayName;
brand.mark = displayName.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || 'APP';
brand.footerBrand = `${displayName} · Web & iOS`;
if (rawUrl) {
  brand.siteBaseUrl = rawUrl.replace(/\/+$/, '');
  brand.ctaUrl = rawUrl;
}

fs.writeFileSync(path.join(targetDir, 'brand.json'), JSON.stringify(brand, null, 2) + '\n');
let queueSrc = fs.readFileSync(path.join(templateDir, 'queue.mjs'), 'utf8');
queueSrc = queueSrc.replace(/AcmeApp/g, displayName);
if (rawUrl) {
  queueSrc = queueSrc.replace(/https:\/\/example\.com\//g, rawUrl);
}
fs.writeFileSync(path.join(targetDir, 'queue.mjs'), queueSrc);

console.log(`✅ Created new client workspace: ${targetDir}`);
console.log(`Next steps:`);
console.log(`  1. Edit clients/${rawId}/brand.json & clients/${rawId}/queue.mjs`);
console.log(`  2. Preview card + copy: node scripts/distribute.mjs --client ${rawId} --dry-run`);
console.log(`  3. Generate 9:16 vertical video: node scripts/distribute.mjs --client ${rawId} --dry-run --with-video`);
