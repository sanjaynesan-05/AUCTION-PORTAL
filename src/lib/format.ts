/** All money in the UI is in lakhs (100 L = ₹1 Cr). One formatter so every screen reads the same. */
export function formatMoney(lakhs: number | null | undefined, opts: { short?: boolean } = {}): string {
  const value = Number(lakhs) || 0;
  if (Math.abs(value) >= 100) {
    const cr = value / 100;
    const text = Number.isInteger(cr) ? String(cr) : cr.toFixed(2).replace(/0$/, '');
    return opts.short ? `${text} Cr` : `₹${text} Cr`;
  }
  return opts.short ? `${value} L` : `₹${value} L`;
}

/** Split for display: the figure and the unit can be styled separately ("12.5" + "Cr"). */
export function moneyParts(lakhs: number | null | undefined): { figure: string; unit: 'Cr' | 'L' } {
  const [figure, unit] = formatMoney(lakhs, { short: true }).split(' ');
  return { figure, unit: unit as 'Cr' | 'L' };
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
