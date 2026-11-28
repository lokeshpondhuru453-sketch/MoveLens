import { describe, expect, it } from "vitest";
import { parsePgn } from "./parse";

const GAME = `[White "A"]
[Black "B"]
[Result "0-1"]

1. f3 e5 2. g4 Qh4# 0-1`;

describe("parsePgn", () => {
  it("reads players, result and moves", () => {
    const { games, errors } = parsePgn(GAME);
    expect(errors).toEqual([]);
    expect(games[0].white).toBe("A");
    expect(games[0].result).toBe("0-1");
    expect(games[0].moves.map((m) => m.san)).toEqual(["f3", "e5", "g4", "Qh4#"]);
  });

  it("reads several games", () => {
    expect(parsePgn(`${GAME}\n\n${GAME}`).games).toHaveLength(2);
  });

  it("reports an illegal move", () => {
    const { games, errors } = parsePgn("1. e4 e5 2. Ke3 *");
    expect(games).toHaveLength(0);
    expect(errors).toHaveLength(1);
  });

  it("reports empty input", () => {
    expect(parsePgn("  ").errors).toHaveLength(1);
  });
});
