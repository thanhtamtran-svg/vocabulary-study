// Helper for making the missing Schritte A1 images in ChatGPT, one at a time.
//
// The prompts and the idx→word manifest come from generate-a11-prompts.mjs
// (queue.json + manifest.json in the round's prompt folder). This script is
// the bookkeeping around the browser work:
//
//   node scripts/a11-chatgpt-round.mjs status
//       How many images are done / left in the round.
//   node scripts/a11-chatgpt-round.mjs next --limit=35
//       JSON list of the next images to make (not on disk, not in the app).
//   node scripts/a11-chatgpt-round.mjs collect <idx> --since=<epoch-ms>
//       Take the image ChatGPT just downloaded (newest image file in Downloads
//       modified at or after --since), shrink it to the app standard (PNG,
//       longest side 512px, aspect kept) and file it as batch-N/<idx>.png.
//       Refuses a file whose content was already filed for another word —
//       that means the previous picture was downloaded again by mistake.
//
// Uploading stays with upload-a11-images.mjs --round=<round>.

import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync, renameSync, copyFileSync, unlinkSync } from 'fs';
import { join, extname } from 'path';
import { createHash } from 'crypto';
import { homedir } from 'os';
import sharp from 'sharp';

const SUPABASE_URL = 'https://qpzepnbqdscshylcwvhr.supabase.co';
const SUPABASE_KEY = 'sb_publishable_jHgz4-egQIk9dYaV7HhR5w_MK3AYdC0';
const GEN_ROOT = 'C:/Users/ASUS/Documents/Claude/Projects/Image Gen';
const arg = name => {
  const a = process.argv.find(x => x.startsWith('--' + name + '='));
  return a ? a.slice(name.length + 3) : null;
};
const ROUND = arg('round') || '2026-12';
const PROMPT_ROOT = GEN_ROOT + '/a11-image-prompts-' + ROUND;
const IMAGE_ROOT = GEN_ROOT + '/a11-images-' + ROUND;
const DOWNLOADS = arg('downloads') || join(homedir(), 'Downloads');
const HASHES = join(IMAGE_ROOT, 'hashes.json');
const MAX_SIDE = 512;

function loadQueue() {
  const p = join(PROMPT_ROOT, 'queue.json');
  if (!existsSync(p)) {
    console.error('No queue.json at ' + p + '\nRun: node scripts/audit-a11-images.mjs && node scripts/generate-a11-prompts.mjs --round=' + ROUND);
    process.exit(1);
  }
  return JSON.parse(readFileSync(p, 'utf-8'));
}
const filePath = item => join(IMAGE_ROOT, 'batch-' + item.batch, item.idx + '.png');
const onDisk = item => existsSync(filePath(item));

async function keysInApp(keys) {
  const present = new Set();
  for (let i = 0; i < keys.length; i += 50) {
    const inFilter = keys.slice(i, i + 50).map(k => '"' + k.replace(/"/g, '\\"') + '"').join(',');
    const url = `${SUPABASE_URL}/rest/v1/vocab_images?word=in.(${encodeURIComponent(inFilter)})&select=word,image_base64`;
    const res = await fetch(url, { headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY } });
    if (!res.ok) continue;
    for (const row of await res.json().catch(() => [])) if (row.image_base64) present.add(row.word);
  }
  return present;
}

const cmd = process.argv[2];
const queue = loadQueue();

if (cmd === 'status' || cmd === 'next') {
  const inApp = await keysInApp([...new Set(queue.map(q => q.german.toLowerCase().trim()))]);
  const isInApp = q => inApp.has(q.german.toLowerCase().trim());
  const todo = queue.filter(q => !onDisk(q) && !isInApp(q));
  if (cmd === 'status') {
    const waitingUpload = queue.filter(q => onDisk(q) && !isInApp(q)).length;
    console.log('Round ' + ROUND + ': ' + queue.length + ' images in total');
    console.log('  in the app already : ' + queue.filter(isInApp).length);
    console.log('  made, not uploaded : ' + waitingUpload);
    console.log('  still to make      : ' + todo.length);
  } else {
    const limit = parseInt(arg('limit') || '35', 10);
    console.log(JSON.stringify({ remaining: todo.length, items: todo.slice(0, limit) }, null, 1));
  }
} else if (cmd === 'collect') {
  const idx = parseInt(process.argv[3], 10);
  const since = parseInt(arg('since') || '0', 10);
  const item = queue.find(q => q.idx === idx);
  if (!item) { console.error('idx ' + idx + ' is not in this round.'); process.exit(1); }
  if (!since) { console.error('Pass --since=<epoch ms taken just before sending the prompt>.'); process.exit(1); }

  const candidates = readdirSync(DOWNLOADS)
    .filter(f => /\.(png|webp|jpe?g)$/i.test(f))
    .map(f => ({ f, m: statSync(join(DOWNLOADS, f)).mtimeMs }))
    .filter(x => x.m >= since)
    .sort((a, b) => b.m - a.m);
  if (!candidates.length) {
    console.error('No image file in ' + DOWNLOADS + ' newer than --since. Did the download finish?');
    process.exit(2);
  }
  const src = join(DOWNLOADS, candidates[0].f);
  const buf = readFileSync(src);
  const md5 = createHash('md5').update(buf).digest('hex');
  const hashes = existsSync(HASHES) ? JSON.parse(readFileSync(HASHES, 'utf-8')) : {};
  if (hashes[md5] !== undefined && hashes[md5] !== idx) {
    console.error('DUPLICATE: ' + candidates[0].f + ' is byte-identical to the image already filed for idx ' +
      hashes[md5] + '. The previous picture was downloaded again — download the NEW image and retry.');
    process.exit(3);
  }
  const meta = await sharp(buf).metadata();
  if (!meta.width || meta.width < 256 || meta.height < 256) {
    console.error('Not a usable image (' + meta.width + 'x' + meta.height + '): ' + candidates[0].f);
    process.exit(4);
  }
  const out = filePath(item);
  mkdirSync(join(IMAGE_ROOT, 'batch-' + item.batch), { recursive: true });
  await sharp(buf)
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
    .png({ compressionLevel: 9 })
    .toFile(out);
  // Keep the full-size original out of Downloads so the next collect can't
  // pick it up again, and so a better crop can be redone later if needed.
  const origDir = join(IMAGE_ROOT, '_originals');
  mkdirSync(origDir, { recursive: true });
  const dest = join(origDir, idx + extname(src).toLowerCase());
  try { renameSync(src, dest); } catch { copyFileSync(src, dest); unlinkSync(src); }
  hashes[md5] = idx;
  writeFileSync(HASHES, JSON.stringify(hashes, null, 1));
  const o = await sharp(out).metadata();
  console.log('OK idx ' + idx + ' "' + item.german + '" ← ' + candidates[0].f +
    ' (' + meta.width + 'x' + meta.height + ' → ' + o.width + 'x' + o.height + ') → ' + out);
} else {
  console.error('Usage: a11-chatgpt-round.mjs status | next --limit=N | collect <idx> --since=<ms>   [--round=2026-12]');
  process.exit(1);
}
