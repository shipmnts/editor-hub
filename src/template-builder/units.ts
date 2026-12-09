// Measures are stored in mm / pt (what the printed page and Word use) and shown in CSS px (96 per inch).
export const PX_PER = { mm: 96 / 25.4, pt: 96 / 72 } as const;
export type StoredUnit = keyof typeof PX_PER;
export const toPx = (value: number, unit: StoredUnit) => Math.round(value * PX_PER[unit]);

const STEP = 0.25;

// The stored value for a px: a whole mm / pt when that is the same px (12 mm shows 45 px and 45 px is 12 mm), else the nearest quarter.
export function fromPx(px: number, unit: StoredUnit): number {
  const exact = px / PX_PER[unit];
  const whole = Math.round(exact);
  if (whole >= 2 && toPx(whole, unit) === px) return whole;
  return Math.round(exact / STEP) * STEP;
}
