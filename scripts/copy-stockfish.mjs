import { copyFile, mkdir, access, stat, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const source = resolve('node_modules/stockfish/bin');
const engineTarget = resolve('public/engine');
const openingTarget = resolve('public/openings/lichess-openings.tsv');
await mkdir(engineTarget, { recursive: true });
await mkdir(resolve('public/openings'), { recursive: true });
for (const file of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) {
  const from = resolve(source, file);
  try { await access(from); await copyFile(from, resolve(engineTarget, file)); }
  catch { console.error(`Missing ${from}. Run npm install before starting MoveLens.`); process.exitCode = 1; }
}
// Lichess publishes the CC0 opening catalogue as five TSV files (A–E ECO volumes).
// Download them at setup time so the shipped browser app works locally/offline afterwards.
try {
  const info = await stat(openingTarget).catch(() => null);
  if (!info || info.size < 10_000) {
    const parts = [];
    for (const volume of ['a','b','c','d','e']) {
      const response = await fetch(`https://raw.githubusercontent.com/lichess-org/chess-openings/2026.10.28/${volume}.tsv`);
      if (!response.ok) throw new Error(`Opening data download failed (${response.status})`);
      const tsv = await response.text();
      parts.push(...tsv.trim().split(/\r?\n/).slice(1));
    }
    await writeFile(openingTarget, `eco\tname\tpgn\n${parts.join('\n')}\n`, 'utf8');
    console.log(`Bundled ${parts.length.toLocaleString()} Lichess opening lines.`);
  } else console.log('Lichess opening catalogue already present.');
} catch (error) {
  console.warn(`Could not refresh Lichess opening data; keeping the bundled starter catalogue. ${error instanceof Error ? error.message : error}`);
}
if (!process.exitCode) console.log('Stockfish 19 lite single-threaded engine copied to public/engine.');
