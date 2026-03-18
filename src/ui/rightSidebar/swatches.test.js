import { describe, expect, test } from "vitest";
import { SWATCHES } from "./swatches.js";

describe("SWATCHES", () => {
  test("contains 16 palette entries", () => {
    expect(SWATCHES).toHaveLength(16);
  });

  test("all entries are valid hex colors", () => {
    for (const color of SWATCHES) {
      expect(color).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });
});
