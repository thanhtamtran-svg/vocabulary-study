// Generate Cowork prompt files for A1.1 missing-image batches.
//
// Reads scripts/a11-missing-words.json (produced by audit-a11-images.mjs),
// groups missing words into batches of 8 (preserving global A1.1 index as
// the filename target), and writes one batch-N.txt per batch into
// C:\Users\ASUS\Documents\Claude\Projects\Image Gen\a11-image-prompts\.
//
// The filename {idx}.png inside each batch refers to the GLOBAL A1.1 word
// index (mirrors the English flow). The upload script later maps
// {idx}.png → VOCAB_A11_DATA.words[idx][0] → lowercase German upload key.

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, unlinkSync } from 'fs';
import { join } from 'path';

// Each generation round gets its OWN prompt/image folder pair. Reusing one
// folder across rounds breaks Cowork's "is this batch already done?" check —
// leftover batch-1/ PNGs from a previous round read as finished work.
// Pass --round=<name> to target a different round.
const GEN_ROOT = 'C:/Users/ASUS/Documents/Claude/Projects/Image Gen';
const ROUND_ARG = process.argv.find(a => a.startsWith('--round='));
const ROUND = ROUND_ARG ? ROUND_ARG.split('=')[1] : '2026-09';
const PROMPT_ROOT = GEN_ROOT + '/a11-image-prompts-' + ROUND;
const IMAGE_ROOT_NAME = 'a11-images-' + ROUND;
const BATCH_ARG = process.argv.find(a => a.startsWith('--batch-size='));
const BATCH_SIZE = BATCH_ARG ? parseInt(BATCH_ARG.split('=')[1], 10) : 8;

// Scene descriptions for abstract words (weekday adverbs, pronouns, question
// words…) that the generic per-type hint can't illustrate. Keyed by the exact
// German entry; replaces the per-type hint when present.
const HINTS = existsSync('scripts/a11-prompt-hints.json')
  ? JSON.parse(readFileSync('scripts/a11-prompt-hints.json', 'utf-8'))
  : {};

// Skip word types that don't illustrate well. typeIdx: 0 Noun, 1 Verb,
// 2 Adjective, 3 Grammar, 4 Phrase/Expression, 5 Foundational.
// e.g. --skip-types=3,4 drops grammar words and phrases.
const SKIP_ARG = process.argv.find(a => a.startsWith('--skip-types='));
const SKIP_TYPES = new Set(
  SKIP_ARG ? SKIP_ARG.split('=')[1].split(',').map(s => parseInt(s.trim(), 10)) : []
);

// Load A1.1 words (need global index)
function loadA11Words() {
  const src = readFileSync('src/vocab-a11-data.ts', 'utf-8');
  const wordsStart = src.indexOf('words: [');
  const wordsEnd = src.indexOf('],\n  // Batches');
  const wordsBlock = src.substring(wordsStart, wordsEnd);
  const words = [];
  for (const line of wordsBlock.split('\n')) {
    const m = line.match(/^\s*\["((?:[^"\\]|\\.)*)","((?:[^"\\]|\\.)*)",(\d+),(\d+)\]/);
    if (m) words.push({
      german: m[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\'),
      english: m[2].replace(/\\"/g, '"').replace(/\\\\/g, '\\'),
      catIdx: parseInt(m[3]),
      typeIdx: parseInt(m[4]),
    });
  }
  return words;
}

const TYPE_LABELS = ['Noun', 'Verb', 'Adjective', 'Grammar word', 'Phrase/Expression', 'Foundational word'];

// Per-type hint to nudge the model toward a more concrete illustration
function styleHint(typeIdx) {
  switch (typeIdx) {
    case 0: return 'Show the object or thing being described.';
    case 1: return 'Show a character performing the action.';
    case 2: return 'Show a character or object embodying the quality (e.g. contrast big vs small).';
    case 3: return 'Show a simple visual metaphor for this grammar concept.';
    case 4: return 'Depict a scene where someone would naturally say this phrase.';
    case 5: return 'Show a simple visual that captures the concept.';
    default: return '';
  }
}

function buildPrompt(word) {
  const hint = HINTS[word.german] || styleHint(word.typeIdx);
  // Same house style as the generate-image edge function, plus two things the
  // chat image tools need spelled out: the wide format (existing A1 images are
  // landscape) and "just draw it" (otherwise they sometimes ask a question).
  const base =
    'Generate a simple cartoon illustration for the German word "' + word.german +
    '" (meaning: ' + word.english + '). ' +
    'Style requirements: simple cartoon scene on a clean pure white background, ' +
    'colorful comic style like an educational vocabulary flashcard, bold clean ' +
    'outlines and flat bright colors, exaggerated funny and memorable, one clear ' +
    'idea — the image should help a learner understand and remember the word. ' +
    'Wide landscape format (3:2). ' +
    'ABSOLUTELY NO TEXT no labels no letters no words no numbers anywhere in the image. ' +
    'Create the image right away without asking questions.';
  return hint ? base + ' ' + hint : base;
}

const allWords = loadA11Words();
const missing = JSON.parse(readFileSync('scripts/a11-missing-words.json', 'utf-8'));

// Re-derive global indices for the missing words by matching german+english pairs.
// (The audit script wrote the word objects without indices.)
const indexByPair = new Map();
allWords.forEach((w, i) => {
  indexByPair.set(w.german + '|' + w.english, i);
});
const missingWithIdx = missing.map(w => {
  const idx = indexByPair.get(w.german + '|' + w.english);
  return { ...w, globalIdx: idx };
}).filter(w => w.globalIdx !== undefined);

console.log('Missing entries with resolved global index: ' + missingWithIdx.length);

const kept = missingWithIdx.filter(w => !SKIP_TYPES.has(w.typeIdx));
if (SKIP_TYPES.size) {
  const dropped = missingWithIdx.length - kept.length;
  console.log('Skipping types [' + [...SKIP_TYPES].join(',') + ']: ' + dropped + ' entries dropped, ' + kept.length + ' to generate.');
}
missingWithIdx.length = 0;
missingWithIdx.push(...kept);

// Group into batches of 8 by SOURCE ORDER (so a batch is a contiguous slice of the
// missing list — keeps batches manageable, doesn't try to align with main batches).
if (!existsSync(PROMPT_ROOT)) mkdirSync(PROMPT_ROOT, { recursive: true });

// Clear stale batch files. Regenerating a round with fewer entries would
// otherwise leave batch-37.txt..batch-50.txt behind, and Cowork would work
// through them as if they were real.
for (const f of readdirSync(PROMPT_ROOT)) {
  if (/^batch-\d+\.txt$/.test(f)) unlinkSync(join(PROMPT_ROOT, f));
}

const batches = [];
for (let i = 0; i < missingWithIdx.length; i += BATCH_SIZE) {
  batches.push(missingWithIdx.slice(i, i + BATCH_SIZE));
}
console.log('Producing ' + batches.length + ' batch files...');

for (let b = 0; b < batches.length; b++) {
  const batchNum = b + 1;
  const items = batches[b];
  const lines = [];
  lines.push('Batch ' + batchNum + ' - Save images to: ' + IMAGE_ROOT_NAME + '/batch-' + batchNum + '/');
  lines.push('');
  for (const item of items) {
    lines.push('--- Image ' + item.globalIdx + '.png ---');
    lines.push('German: ' + item.german);
    lines.push('English: ' + item.english);
    lines.push('Type: ' + (TYPE_LABELS[item.typeIdx] || 'Word'));
    lines.push('Prompt: ' + buildPrompt(item));
    lines.push('');
  }
  const outPath = join(PROMPT_ROOT, 'batch-' + batchNum + '.txt');
  writeFileSync(outPath, lines.join('\n'));
}

// Manifest: the filename {idx}.png means "word at index idx" AS OF NOW. Word
// indices shift whenever vocab is added or removed, so a stale folder of PNGs
// would silently upload the wrong picture for the wrong word. The uploader
// verifies this manifest before touching anything.
const manifest = {
  round: ROUND,
  generatedAt: new Date().toISOString(),
  imageRoot: IMAGE_ROOT_NAME,
  totalWordsAtGeneration: allWords.length,
  images: Object.fromEntries(missingWithIdx.map(w => [w.globalIdx, w.german])),
};
writeFileSync(join(PROMPT_ROOT, 'manifest.json'), JSON.stringify(manifest, null, 1));

// Machine-readable work list for a11-chatgpt-round.mjs (one entry per image,
// in batch order) so an automated run never has to parse the batch-N.txt files.
const queue = [];
batches.forEach((items, b) => {
  for (const item of items) {
    queue.push({
      idx: item.globalIdx, batch: b + 1, german: item.german, english: item.english,
      type: TYPE_LABELS[item.typeIdx] || 'Word', prompt: buildPrompt(item),
    });
  }
});
writeFileSync(join(PROMPT_ROOT, 'queue.json'), JSON.stringify(queue, null, 1));

console.log('Done. Prompt files written to:');
console.log('  ' + PROMPT_ROOT);
console.log('Cowork saves images to:');
console.log('  ' + GEN_ROOT + '/' + IMAGE_ROOT_NAME + '/batch-{N}/{idx}.png');
console.log('Total: ' + batches.length + ' files, ' + missingWithIdx.length + ' images.');
console.log('Wrote manifest.json (' + missingWithIdx.length + ' index->word entries).');
