import { describe, expect, test } from "bun:test";
import { parseMaxInput } from "./padSliderMax";

describe("pad slider max override input", () => {
  test("accepts numbers above the minimum, with comma decimals", () => {
    expect(parseMaxInput("500", 0)).toBe(500);
    expect(parseMaxInput(" 2,5 ", 0)).toBe(2.5);
  });
  test("empty, invalid or not above min means back to default", () => {
    expect(parseMaxInput("", 0)).toBeNull();
    expect(parseMaxInput("abc", 0)).toBeNull();
    expect(parseMaxInput("0", 0)).toBeNull();
  });
});
