/* ============================================================
   money.js — integer cents, always. No floating point, anywhere.

   WooCommerce stores prices as decimal STRINGS in postmeta
   ('_price' = "9.99"), and admins paste all sorts of things into
   those boxes: "$9.99", "1,299.00", "9,99", "", "Free", "39.5".
   Every one of those has to land as an exact integer or as null —
   never as 998.9999999999999 cents.
   ============================================================ */

export const CURRENCIES = {
  USD: { symbol: '$', minorUnits: 2, code: 'USD' },
  CAD: { symbol: '$', minorUnits: 2, code: 'CAD' },
  EUR: { symbol: '€', minorUnits: 2, code: 'EUR' },
  GBP: { symbol: '£', minorUnits: 2, code: 'GBP' },
  JPY: { symbol: '¥', minorUnits: 0, code: 'JPY' },
};

export const DEFAULT_CURRENCY = 'USD';

export function currencyInfo(code) {
  return CURRENCIES[String(code || DEFAULT_CURRENCY).toUpperCase()] || CURRENCIES.USD;
}

/** Symbols/codes we strip before parsing. */
const CURRENCY_JUNK = /[$€£¥₹\s  ]|usd|cad|eur|gbp|jpy/gi;

/**
 * Parse any Woo-ish price string into integer minor units.
 *
 * @param {string|number|null|undefined} input
 * @param {object} [opts]
 * @param {string} [opts.currency='USD']
 * @param {'auto'|'.'|','} [opts.decimal='auto'] force a decimal separator
 * @param {number|null} [opts.fallback=null] value returned for unparseable input
 * @returns {number|null} integer cents, or `fallback`
 *
 *   parseMoneyToCents('9.99')      -> 999
 *   parseMoneyToCents('$1,299.00') -> 129900
 *   parseMoneyToCents('39.5')      -> 3950
 *   parseMoneyToCents('9,99', {decimal:','}) -> 999
 *   parseMoneyToCents('')          -> null   (empty is "no price", not "free")
 *   parseMoneyToCents('0')         -> 0      (zero is a real price)
 */
export function parseMoneyToCents(input, opts = {}) {
  const { currency = DEFAULT_CURRENCY, decimal = 'auto', fallback = null } = opts;
  const minor = currencyInfo(currency).minorUnits;

  if (input === null || input === undefined) return fallback;
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return fallback;
    // Route through a fixed-precision string so 19.99*100 never becomes 1998.9999
    return parseMoneyToCents(input.toFixed(minor + 2), { currency, decimal: '.', fallback });
  }

  let s = String(input).trim();
  if (!s) return fallback;

  // Parenthesised negatives: "(9.99)" is accounting for -9.99
  let negative = false;
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }

  s = s.replace(CURRENCY_JUNK, '');
  s = s.replace(/[−–—]/g, '-');       // unicode minus / dashes
  if (s.startsWith('-')) { negative = !negative; s = s.slice(1); }
  s = s.replace(/[+]/g, '').trim();
  if (!s) return fallback;
  if (!/[0-9]/.test(s)) return fallback;             // "Free", "TBD", "n/a"

  // Work out which separator is decimal and which is thousands.
  let sep = decimal;
  if (sep === 'auto') {
    const lastDot = s.lastIndexOf('.');
    const lastComma = s.lastIndexOf(',');
    if (lastDot >= 0 && lastComma >= 0) sep = lastDot > lastComma ? '.' : ',';
    else if (lastComma >= 0) {
      const tail = s.length - lastComma - 1;
      // "1,299" -> thousands ; "9,99" -> decimal ; "1,2345" -> thousands-ish junk
      sep = tail === 2 && (s.match(/,/g) || []).length === 1 ? ',' : '.';
    } else sep = '.';
  }

  const thousands = sep === '.' ? ',' : '.';
  s = s.split(thousands).join('');
  const parts = s.split(sep);
  if (parts.length > 2) return fallback;

  const intPart = (parts[0] || '0').replace(/[^0-9]/g, '');
  let fracRaw = (parts[1] || '').replace(/[^0-9]/g, '');
  if (!intPart && !fracRaw) return fallback;

  // Round half-up on the digit past the currency's precision — string math only.
  let frac = fracRaw.slice(0, minor).padEnd(minor, '0');
  const nextDigit = fracRaw.charCodeAt(minor);
  let cents = BigInt(intPart || '0') * BigInt(10 ** minor) + BigInt(frac || '0');
  if (nextDigit >= 53 /* '5' */) cents += 1n;

  const out = Number(negative ? -cents : cents);
  if (!Number.isSafeInteger(out)) return fallback;
  return out;
}

/** Cents -> plain decimal string, no symbol: 129900 -> "1299.00" */
export function centsToDecimalString(cents, currency = DEFAULT_CURRENCY) {
  const minor = currencyInfo(currency).minorUnits;
  if (cents === null || cents === undefined) return '';
  const neg = cents < 0;
  const abs = BigInt(Math.abs(Math.trunc(cents)));
  const div = BigInt(10 ** minor);
  const whole = abs / div;
  const frac = (abs % div).toString().padStart(minor, '0');
  return `${neg ? '-' : ''}${whole}${minor ? `.${frac}` : ''}`;
}

/** Display form: 129900 -> "$1,299.00" */
export function formatCents(cents, currency = DEFAULT_CURRENCY, { symbol = true, grouping = true } = {}) {
  if (cents === null || cents === undefined) return '—';
  const info = currencyInfo(currency);
  let s = centsToDecimalString(Math.abs(cents), currency);
  if (grouping) {
    const [w, f] = s.split('.');
    s = w.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (f ? `.${f}` : '');
  }
  return `${cents < 0 ? '-' : ''}${symbol ? info.symbol : ''}${s}${symbol ? '' : ` ${info.code}`}`;
}

export function sumCents(values) {
  let total = 0;
  for (const v of values || []) {
    const n = typeof v === 'number' ? v : parseMoneyToCents(v);
    if (n !== null) total += n;
  }
  return total;
}

/** Multiply a unit price by a quantity without float drift. */
export function multiplyCents(cents, qty) {
  if (cents === null || cents === undefined) return null;
  const q = Number(qty);
  if (!Number.isFinite(q)) return null;
  if (Number.isInteger(q)) return cents * q;
  // Fractional quantity (Woo allows it): scale by 1e6 and round half-up.
  const scaled = BigInt(Math.round(cents * 1e6 * q));
  const half = 500000n;
  return Number((scaled + (scaled < 0n ? -half : half)) / 1000000n);
}

/**
 * Net paid after refunds. Woo stores refunds as NEGATIVE order rows, so
 * `refundedCents` arrives as a positive magnitude here.
 */
export function netCents(totalCents, refundedCents = 0) {
  return Math.max(0, (totalCents || 0) - Math.abs(refundedCents || 0));
}

/**
 * Refund state of an order, used to decide whether an entitlement survives.
 * A fully refunded purchase must NOT grant access on the new platform.
 * @returns {'none'|'partial'|'full'}
 */
export function refundState(totalCents, refundedCents) {
  const r = Math.abs(refundedCents || 0);
  if (!r) return 'none';
  if (r >= (totalCents || 0)) return 'full';
  return 'partial';
}

/** True when the value is a usable integer amount (0 counts, null does not). */
export function isCents(v) {
  return typeof v === 'number' && Number.isSafeInteger(v);
}
