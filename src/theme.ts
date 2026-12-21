export const DEFAULT_THEME = {
  light: {
    "--bg-color": "#F8FAFC",
    "--surface-color": "#FFFFFF",
    "--primary-color": "#2563EB",
    "--primary-fg": "#FFFFFF",
    "--secondary-color": "#15803D",
    "--accent-color": "#B45309",
    "--cta-color": "#DC2626",
    "--text-primary-color": "#0F172A",
    "--text-secondary-color": "#475569",
    "--border-color": "#CBD5E1",
    "--success-color": "#15803D",
    "--warning-color": "#B45309",
    "--error-color": "#DC2626",
    "--shadow-color": "#000000",
    "--shadow-blur": "12px",
    "--shadow-intensity": "0.12",
  },
  dark: {
    "--bg-color": "#121212",
    "--surface-color": "#1E1E1E",
    "--primary-color": "#F97316",
    "--primary-fg": "#0F172A",
    "--secondary-color": "#FB923C",
    "--accent-color": "#FBBF24",
    "--cta-color": "#EA580C",
    "--text-primary-color": "#F3F4F6",
    "--text-secondary-color": "#A1A1AA",
    "--border-color": "#3F3F46",
    "--success-color": "#22C55E",
    "--warning-color": "#FACC15",
    "--error-color": "#F87171",
    "--shadow-color": "#000000",
    "--shadow-blur": "20px",
    "--shadow-intensity": "0.45",
  },
};

export const COLOR_LABELS: Record<string, string> = {
  "--bg-color": "Background",
  "--surface-color": "Surface",
  "--primary-color": "Primary",
  "--secondary-color": "Secondary",
  "--accent-color": "Accent",
  "--cta-color": "CTA",
  "--text-primary-color": "Text Primary",
  "--text-secondary-color": "Text Secondary",
  "--border-color": "Border",
  "--success-color": "Success",
  "--warning-color": "Warning",
  "--error-color": "Error",
};

export const SHADOW_LABELS: Record<string, string> = {
  "--shadow-color": "Shadow Color",
  "--shadow-blur": "Shadow Blur",
  "--shadow-intensity": "Shadow Intensity",
};

/**
 * Parses a 3-character or 6-character hex string into RGB numbers.
 */
export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const cleanHex = hex.trim().replace(/^#/, "");
  if (cleanHex.length === 3) {
    const r = parseInt(cleanHex[0] + cleanHex[0], 16);
    const g = parseInt(cleanHex[1] + cleanHex[1], 16);
    const b = parseInt(cleanHex[2] + cleanHex[2], 16);
    if (isNaN(r) || isNaN(g) || isNaN(b)) return null;
    return { r, g, b };
  }
  if (cleanHex.length === 6) {
    const r = parseInt(cleanHex.substring(0, 2), 16);
    const g = parseInt(cleanHex.substring(2, 4), 16);
    const b = parseInt(cleanHex.substring(4, 6), 16);
    if (isNaN(r) || isNaN(g) || isNaN(b)) return null;
    return { r, g, b };
  }
  return null;
}

/**
 * Calculates WCAG 2.1 relative luminance of an sRGB color.
 */
export function getLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;

  const [r, g, b] = [rgb.r, rgb.g, rgb.b].map((val) => {
    const s = val / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Calculates the WCAG 2.1 contrast ratio between two hex colors (1:1 to 21:1).
 */
export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getLuminance(hexA);
  const lumB = getLuminance(hexB);
  const brightest = Math.max(lumA, lumB);
  const darkest = Math.min(lumA, lumB);
  const ratio = (brightest + 0.05) / (darkest + 0.05);
  return Math.round(ratio * 100) / 100;
}

/**
 * Checks if two colors meet WCAG AA standard for normal text (minimum 4.5:1).
 */
export function isContrastCompliant(colorA: string, colorB: string, minimumRatio = 4.5): boolean {
  return getContrastRatio(colorA, colorB) >= minimumRatio;
}
