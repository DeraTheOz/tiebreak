import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Read the application tokens so palette changes are covered by these checks.
const css = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8");
const tokens = new Map(
  Array.from(css.matchAll(/--([\w-]+):\s*(#[\da-f]{6});/gi), ([, name, hex]) => [name, hex]),
);

/** WCAG relative luminance for six-digit sRGB colors. */
function luminance(name: string) {
  const hex = tokens.get(name);
  if (!hex) throw new Error(`Missing color token: ${name}`);
  const channels = [1, 3, 5].map((offset) => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

/** Contrast ratio is independent of foreground/background ordering. */
function contrast(first: string, second: string) {
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

describe("foundation color contrast", () => {
  it.each(["background", "surface", "surface-elevated"])(
    "keeps body and supporting text readable on %s",
    (surface) => {
      expect(contrast("foreground", surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast("muted", surface)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(["brand", "brand-hover", "danger", "highlight", "success"])(
    "supports dark normal-size text on %s",
    (accent) => expect(contrast("on-accent", accent)).toBeGreaterThanOrEqual(4.5),
  );

  it.each(["background", "surface", "surface-elevated"])(
    "keeps focus and control boundaries visible on %s",
    (surface) => {
      expect(contrast("focus", surface)).toBeGreaterThanOrEqual(3);
      expect(contrast("control-border", surface)).toBeGreaterThanOrEqual(3);
    },
  );
});
