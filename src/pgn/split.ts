const TAG_LINE = /^\[[A-Za-z0-9_]+\s+".*"\]$/;

/** Splits PGN text that may contain several games into one string per game. */
export function splitGames(text: string): string[] {
  const games: string[] = [];
  let lines: string[] = [];
  let hasMoves = false;
  let inComment = false;

  const flush = () => {
    const game = lines.join("\n").trim();
    if (game) games.push(game);
    lines = [];
    hasMoves = false;
  };

  for (const raw of text.replace(/^﻿/, "").split(/\r?\n/)) {
    const line = raw.trim();
    const isTag = !inComment && TAG_LINE.test(line);
    if (isTag && hasMoves) flush();
    lines.push(line);
    if (isTag || !line) continue;

    hasMoves = true;
    for (const ch of line) {
      if (inComment) inComment = ch !== "}";
      else if (ch === "{") inComment = true;
      else if (ch === ";") break;
    }
    // A result token ends a game, which also separates games without tags.
    if (!inComment && /(^|\s)(1-0|0-1|1\/2-1\/2|\*)$/.test(line)) flush();
  }
  flush();
  return games;
}
