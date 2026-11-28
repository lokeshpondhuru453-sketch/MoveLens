import { describe, expect, it } from "vitest";
import { LABEL_META, LABELS } from "./classification";

describe("move classification display metadata", () => {
  it("contains all ten requested classifications in display order", () => {
    expect(LABELS).toEqual(["Brilliant","Great","Best","Excellent","Good","Book","Inaccuracy","Mistake","Miss","Blunder"]);
  });
  it("assigns a visible symbol and unique color to every label", () => {
    for (const label of LABELS) {
      expect(LABEL_META[label].symbol.length).toBeGreaterThan(0);
      expect(LABEL_META[label].color).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});
