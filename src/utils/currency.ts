/**
 * Shared currency precision and minor-unit conversion utilities.
 *
 * Centralizes currency decimal handling so services (payments, bookings, etc.)
 * do not hardcode precision inline. Stellar assets (XLM, USDC) use 7 decimals,
 * while Stripe/fiat currencies use 2 decimals.
 */

/** Default number of decimals used when a currency is not explicitly mapped. */
export const DEFAULT_CURRENCY_DECIMALS = 2;

/**
 * Map of currency code -> number of decimal places (minor-unit precision).
 *
 * Stellar assets: 7 decimals (stroops for XLM, 7-decimal USDC).
 * Fiat / Stripe currencies: 2 decimals.
 */
export const CURRENCY_DECIMALS: Readonly<Record<string, number>> = Object.freeze({
  // Stellar assets
  XLM: 7,
  USDC: 7,

  // Fiat / Stripe currencies
  USD: 2,
  EUR: 2,
  GBP: 2,
  CAD: 2,
  AUD: 2,
  JPY: 2,
  CHF: 2,
  NGN: 2,
  KES: 2,
  GHS: 2,
  ZAR: 2,
  INR: 2,
  BRL: 2,
  MXN: 2,
});

/**
 * Normalize a currency code to its canonical uppercase form.
 */
function normalizeCurrency(currency: string): string {
  if (typeof currency !== 'string' || currency.trim().length === 0) {
    throw new Error('Currency code must be a non-empty string');
  }
  return currency.trim().toUpperCase();
}

/**
 * Returns the number of decimal places for the given currency.
 *
 * Falls back to {@link DEFAULT_CURRENCY_DECIMALS} for unknown currencies.
 * Throws if the currency argument is invalid.
 */
export function getCurrencyDecimals(currency: string): number {
  const code = normalizeCurrency(currency);
  const decimals = CURRENCY_DECIMALS[code];
  return typeof decimals === 'number' ? decimals : DEFAULT_CURRENCY_DECIMALS;
}

/**
 * Returns true if the currency is a known currency in the precision map.
 */
export function isKnownCurrency(currency: string): boolean {
  try {
    const code = normalizeCurrency(currency);
    return Object.prototype.hasOwnProperty.call(CURRENCY_DECIMALS, code);
  } catch {
    return false;
  }
}

/**
 * Convert a decimal amount (number or numeric string) into integer minor units
 * for the given currency, avoiding floating-point drift.
 *
 * Examples:
 *   toMinorUnits(1.5, 'USD')  -> 150
 *   toMinorUnits('0.0000001', 'XLM') -> 1
 *
 * Returns a BigInt to preserve precision for large values.
 */
export function toMinorUnits(amount: number | string, currency: string): bigint {
  const decimals = getCurrencyDecimals(currency);
  const normalized = normalizeAmountString(amount);

  const negative = normalized.startsWith('-');
  const unsigned = negative ? normalized.slice(1) : normalized;

  const [intPartRaw, fracPartRaw = ''] = unsigned.split('.');
  const intPart = intPartRaw.length > 0 ? intPartRaw : '0';

  // Pad or truncate the fractional part to the currency's decimal places.
  // Truncation (rather than rounding) matches typical minor-unit conversion
  // semantics and avoids silently inflating amounts.
  const fracPart = fracPartRaw.padEnd(decimals, '0').slice(0, decimals);

  const combined = `${intPart}${fracPart}`.replace(/^0+(?=\d)/, '') || '0';
  const result = BigInt(combined);

  return negative ? -result : result;
}

/**
 * Convert integer minor units for the given currency back into a decimal
 * string representation, avoiding floating-point drift.
 *
 * Examples:
 *   fromMinorUnits(150, 'USD') -> '1.50'
 *   fromMinorUnits(1, 'XLM')   -> '0.0000001'
 */
export function fromMinorUnits(units: bigint | number | string, currency: string): string {
  const decimals = getCurrencyDecimals(currency);
  const value = toBigInt(units);

  const negative = value < 0n;
  const abs = negative ? -value : value;

  const digits = abs.toString();
  let intPart: string;
  let fracPart: string;

  if (decimals === 0) {
    intPart = digits;
    fracPart = '';
  } else if (digits.length <= decimals) {
    intPart = '0';
    fracPart = digits.padStart(decimals, '0');
  } else {
    const splitIndex = digits.length - decimals;
    intPart = digits.slice(0, splitIndex);
    fracPart = digits.slice(splitIndex);
  }

  const sign = negative ? '-' : '';
  return fracPart.length > 0 ? `${sign}${intPart}.${fracPart}` : `${sign}${intPart}`;
}

/**
 * Convert minor units to a JavaScript number. Prefer {@link fromMinorUnits}
 * when exact decimal representation matters.
 */
export function fromMinorUnitsToNumber(units: bigint | number | string, currency: string): number {
  return Number(fromMinorUnits(units, currency));
}

/**
 * Format an amount to the correct number of decimal places for the given
 * currency. Returns a plain decimal string (no thousands separators or
 * currency symbols) suitable for display or persistence.
 *
 * Examples:
 *   formatCurrencyAmount(1.5, 'USD') -> '1.50'
 *   formatCurrencyAmount('0.1', 'XLM') -> '0.1000000'
 */
export function formatCurrencyAmount(amount: number | string, currency: string): string {
  const decimals = getCurrencyDecimals(currency);
  const normalized = normalizeAmountString(amount);

  const negative = normalized.startsWith('-');
  const unsigned = negative ? normalized.slice(1) : normalized;

  const [intPartRaw, fracPartRaw = ''] = unsigned.split('.');
  const intPart = intPartRaw.length > 0 ? intPartRaw : '0';
  const fracPart = fracPartRaw.padEnd(decimals, '0').slice(0, decimals);

  const sign = negative ? '-' : '';
  return decimals > 0 ? `${sign}${intPart}.${fracPart}` : `${sign}${intPart}`;
}

/**
 * Compute session amount from hourly rate and duration using exact integer
 * minor-unit (BigInt) arithmetic to avoid IEEE-754 floating-point drift.
 */
export function calculateDurationAmount(
  hourlyRate: number | string,
  durationMinutes: number,
  currency: string,
): string {
  const rateMinor = toMinorUnits(hourlyRate, currency);
  const totalMinor = (rateMinor * BigInt(Math.round(durationMinutes))) / 60n;
  return fromMinorUnits(totalMinor, currency);
}

/**
 * Compute a percentage of an amount using exact integer minor-unit (BigInt)
 * arithmetic to avoid IEEE-754 floating-point drift.
 */
export function calculatePercentageAmount(
  amount: number | string,
  percentage: number,
  currency: string,
): string {
  const amountMinor = toMinorUnits(amount, currency);
  const pctMinor = (amountMinor * BigInt(Math.round(percentage))) / 100n;
  return fromMinorUnits(pctMinor, currency);
}

/**
 * Validate and normalize an amount into a plain decimal string.
 * Accepts numbers or numeric strings; rejects NaN, Infinity, and malformed input.
 */
function normalizeAmountString(amount: number | string): string {
  let raw: string;

  if (typeof amount === 'number') {
    if (!Number.isFinite(amount)) {
      throw new Error(`Invalid amount: ${amount}`);
    }
    // Use a string representation that avoids scientific notation for small
    // values where possible.
    raw = numberToPlainString(amount);
  } else if (typeof amount === 'string') {
    raw = amount.trim();
  } else {
    throw new Error('Amount must be a number or numeric string');
  }

  if (!/^-?\d+(\.\d+)?$/.test(raw)) {
    throw new Error(`Invalid amount: ${amount}`);
  }

  return raw;
}

/**
 * Convert a finite number to a plain decimal string without scientific
 * notation (e.g. 1e-7 -> '0.0000001').
 */
function numberToPlainString(value: number): string {
  const str = value.toString();
  if (!/e/i.test(str)) {
    return str;
  }

  const negative = str.startsWith('-');
  const unsigned = negative ? str.slice(1) : str;
  const [mantissa, expPart] = unsigned.toLowerCase().split('e');
  const exponent = parseInt(expPart, 10);

  const [intPart, fracPart = ''] = mantissa.split('.');
  const digits = `${intPart}${fracPart}`;
  const decimalIndex = intPart.length + exponent;

  let result: string;
  if (decimalIndex <= 0) {
    result = `0.${'0'.repeat(-decimalIndex)}${digits}`;
  } else if (decimalIndex >= digits.length) {
    result = `${digits}${'0'.repeat(decimalIndex - digits.length)}`;
  } else {
    result = `${digits.slice(0, decimalIndex)}.${digits.slice(decimalIndex)}`;
  }

  return negative ? `-${result}` : result;
}

/**
 * Coerce a bigint | number | string into a BigInt, rejecting non-integers.
 */
function toBigInt(value: bigint | number | string): bigint {
  if (typeof value === 'bigint') {
    return value;
  }
  if (typeof value === 'number') {
    if (!Number.isInteger(value)) {
      throw new Error(`Minor units must be an integer, received: ${value}`);
    }
    return BigInt(value);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^-?\d+$/.test(trimmed)) {
      throw new Error(`Minor units must be an integer string, received: ${value}`);
    }
    return BigInt(trimmed);
  }
  throw new Error('Minor units must be a bigint, integer number, or integer string');
}