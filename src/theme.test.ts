import { describe, it } from "node:test";
import assert from "node:assert";
import {
  hexToRgb,
  getLuminance,
  getContrastRatio,
  isContrastCompliant,
  DEFAULT_THEME,
} from "./theme.ts";

describe("theme contrast utilities", () => {
  it("hexToRgb parses 3-digit and 6-digit hex values", () => {
    assert.deepStrictEqual(hexToRgb("#fff"), { r: 255, g: 255, b: 255 });
    assert.deepStrictEqual(hexToRgb("#000000"), { r: 0, g: 0, b: 0 });
    assert.deepStrictEqual(hexToRgb("#2563EB"), { r: 37, g: 99, b: 235 });
    assert.strictEqual(hexToRgb("invalid"), null);
  });

  it("getLuminance calculates correct relative luminance values", () => {
    // Pure black luminance is 0
    assert.strictEqual(getLuminance("#000000"), 0);
    // Pure white luminance is 1
    assert.strictEqual(Math.round(getLuminance("#ffffff")), 1);
  });

  it("getContrastRatio computes WCAG 2.1 contrast ratios", () => {
    // Black on white is 21:1
    assert.strictEqual(getContrastRatio("#000000", "#ffffff"), 21);
    // Identical colors is 1:1
    assert.strictEqual(getContrastRatio("#ffffff", "#ffffff"), 1);
    assert.strictEqual(getContrastRatio("#121212", "#121212"), 1);
  });

  it("isContrastCompliant evaluates WCAG AA 4.5:1 threshold correctly", () => {
    // Black text on white background: 21:1 >= 4.5
    assert.strictEqual(isContrastCompliant("#000000", "#ffffff"), true);
    // Light gray on white: low contrast, non-compliant
    assert.strictEqual(isContrastCompliant("#cccccc", "#ffffff"), false);
  });

  it("default Cubifit themes meet WCAG AA contrast standards for text", () => {
    // Light theme: text primary on background and surface
    const lightText = DEFAULT_THEME.light["--text-primary-color"];
    const lightBg = DEFAULT_THEME.light["--bg-color"];
    const lightSurface = DEFAULT_THEME.light["--surface-color"];

    assert.strictEqual(isContrastCompliant(lightText, lightBg), true);
    assert.strictEqual(isContrastCompliant(lightText, lightSurface), true);

    // Dark theme: text primary on background and surface
    const darkText = DEFAULT_THEME.dark["--text-primary-color"];
    const darkBg = DEFAULT_THEME.dark["--bg-color"];
    const darkSurface = DEFAULT_THEME.dark["--surface-color"];

    assert.strictEqual(isContrastCompliant(darkText, darkBg), true);
    assert.strictEqual(isContrastCompliant(darkText, darkSurface), true);
  });
});
