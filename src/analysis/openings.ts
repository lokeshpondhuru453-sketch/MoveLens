import { Chess } from 'chess.js';
export interface Opening { eco: string; name: string; }
const cache = new Map<string, Opening>();
let loaded: Promise<void> | null = null;
const keyOf = (fen: string) => fen.split(' ').slice(0,4).join(' ');
export async function loadOpeningDatabase(signal?: AbortSignal): Promise<void> {
  if (!loaded) loaded = (async () => {
    const response = await fetch('/openings/lichess-openings.tsv', { signal });
    if (!response.ok) throw new Error('Opening database could not be loaded.');
    const text = await response.text();
    for (const row of text.split(/\r?\n/).slice(1)) {
      const [eco,name,pgn] = row.split('\t');
      if (!eco || !name || !pgn) continue;
      try { const chess = new Chess(); chess.loadPgn(pgn); cache.set(keyOf(chess.fen()), {eco,name}); }
      catch { /* Ignore a malformed line; remaining catalogue entries are still usable. */ }
    }
  })().catch(error => { loaded = null; throw error; });
  await loaded;
}
export function findOpening(fen: string): Opening | undefined { return cache.get(keyOf(fen)); }
