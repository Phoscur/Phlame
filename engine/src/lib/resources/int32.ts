export const LARGEST_INT32 = 2 ** 31 - 1;
const SMALLEST_INT32 = -(2 ** 31);

/** cuts off the fraction, and stops at both ends where `| 0` alone would wrap around (ADR 0003) */
export function int32(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.min(LARGEST_INT32, Math.max(SMALLEST_INT32, amount)) | 0;
}
