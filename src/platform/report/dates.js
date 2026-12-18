// Date arithmetic on ISO days (YYYY-MM-DD) without time zones.
const ms = (iso) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));

/** Whole days from a to b (b − a), negative when b is earlier */
export const dayDiffISO = (a, b) => Math.round((ms(b) - ms(a)) / 864e5);

/** ISO day n days after `iso` */
export const plusDays = (iso, n) => new Date(ms(iso) + n * 864e5).toISOString().slice(0, 10);

/** Whole days between `from` and `to` counting only up to `to` (0 if to is before from) */
export const daysSince = (from, to) => Math.max(0, dayDiffISO(from, to));
