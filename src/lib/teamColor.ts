import type { CSSProperties } from 'react';

const GOLD: [number, number, number] = [232, 179, 65];

function parseHex(hex?: string | null): [number, number, number] | null {
  if (!hex) return null;
  const m = hex.trim().replace('#', '').match(/^([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

function luminance([r, g, b]: [number, number, number]): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Lift very dark team colours (GT navy, KKR purple) so they still read on near-black ink. */
function lift(rgb: [number, number, number]): [number, number, number] {
  let out = rgb;
  for (let i = 0; i < 10 && luminance(out) < 0.14; i++) {
    out = out.map((c) => Math.round(c + (255 - c) * 0.14)) as [number, number, number];
  }
  return out;
}

/** "r g b" triple for the --team CSS variable. Falls back to gold. */
export function teamRgb(hex?: string | null): string {
  const rgb = parseHex(hex);
  return (rgb ? lift(rgb) : GOLD).join(' ');
}

/** Style that sets --team on an element, so children can use the `team` Tailwind colour. */
export function teamStyle(hex?: string | null): CSSProperties {
  return { ['--team' as string]: teamRgb(hex) } as CSSProperties;
}

/** Dark or light text, whichever reads better on the team colour. */
export function onTeamText(hex?: string | null): string {
  const rgb = parseHex(hex);
  return rgb && luminance(lift(rgb)) > 0.4 ? '#07080B' : '#F4F5F7';
}
