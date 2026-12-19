import { format, parseISO, isValid } from 'date-fns';

export const CURRENCIES = [
  { code: 'ZAR', name: 'South African Rand', symbol: 'R' },
  { code: 'USD', name: 'US Dollar', symbol: '$' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'GBP', name: 'British Pound', symbol: '£' },
  { code: 'BWP', name: 'Botswana Pula', symbol: 'P' },
  { code: 'NAD', name: 'Namibian Dollar', symbol: 'N$' },
  { code: 'KES', name: 'Kenyan Shilling', symbol: 'KSh' },
  { code: 'NGN', name: 'Nigerian Naira', symbol: '₦' },
];

// Browsers disagree on South African formatting (some give "R 18,400.00" or "ZAR 18,400.00"),
// so symbol, spacing and the decimal comma are all set here rather than by the browser.
// US$ rather than $ so it can't be confused with N$.
const symbolFor = (currency) => (currency === 'USD' ? 'US$' : (CURRENCIES.find((c) => c.code === currency) || {}).symbol || currency);

// Groups of three with non-breaking spaces, so an amount never splits across two lines.
const group = (digits) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');

// South African number style for every currency: "R 18 400,00".
export function formatMoney(amount, currency = 'ZAR') {
  const n = Number(amount);
  const value = Number.isFinite(n) ? n : 0;
  const [whole, cents] = Math.abs(value).toFixed(2).split('.');
  const negative = value < 0 && Number(whole) + Number(cents) > 0;
  return `${negative ? '-' : ''}${symbolFor(currency)}\u00A0${group(whole)},${cents}`;
}

export function currencyLabel(code) {
  const c = CURRENCIES.find((x) => x.code === code);
  return c ? `${c.code} · ${c.name} (${c.symbol})` : code;
}

export function toDate(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : parseISO(value);
  return isValid(d) ? d : null;
}

export function formatDate(value, pattern = 'd MMM yyyy') {
  const d = toDate(value);
  return d ? format(d, pattern) : '—';
}

export function formatDateTime(value) {
  return formatDate(value, "d MMM yyyy, HH:mm");
}

export function isoDate(d = new Date()) {
  return format(d, 'yyyy-MM-dd');
}

export function initials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

// Reads a typed amount. South Africa writes thousands with a space and cents with a comma
// ("12 000,50"), but people also type "12000.50" or "12,000.50". A single separator followed
// by exactly three digits ("12,000" or "1.500") could mean thousands or decimals, so it's
// reported as ambiguous rather than guessed.
export function readAmount(input) {
  if (typeof input === 'number') return { value: input, ambiguous: false, invalid: !Number.isFinite(input) };
  const raw = String(input ?? '').trim();
  if (!raw) return { value: 0, ambiguous: false, invalid: false, empty: true };
  const cleaned = raw.replace(/[\s\u00A0\u202F']/g, '').replace(/^[^\d,.-]+/, '');
  if (!/^-?[\d.,]+$/.test(cleaned)) return { value: NaN, ambiguous: false, invalid: true };
  const commas = (cleaned.match(/,/g) || []).length;
  const dots = (cleaned.match(/\./g) || []).length;
  let normalised = cleaned;
  if (commas && dots) {
    // The later separator is the decimal mark; the other groups thousands.
    const dec = cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.') ? ',' : '.';
    const thou = dec === ',' ? '.' : ',';
    if ((cleaned.match(new RegExp('\\' + dec, 'g')) || []).length > 1) return { value: NaN, ambiguous: false, invalid: true };
    normalised = cleaned.split(thou).join('').replace(dec, '.');
  } else if (commas || dots) {
    const sep = commas ? ',' : '.';
    const count = commas || dots;
    const parts = cleaned.split(sep);
    if (count > 1) {
      if (!parts.slice(1).every((p) => p.length === 3)) return { value: NaN, ambiguous: false, invalid: true };
      normalised = parts.join('');
    } else if (parts[1].length === 3 && parts[0].replace('-', '').length >= 1 && parts[0].replace('-', '') !== '0') {
      return { value: NaN, ambiguous: true, invalid: false, options: [Number(parts.join('')), Number(parts.join('.'))] };
    } else {
      normalised = parts.join('.');
    }
  }
  const n = Number(normalised);
  return Number.isFinite(n) ? { value: n, ambiguous: false, invalid: false } : { value: NaN, ambiguous: false, invalid: true };
}

export function parseAmount(input) {
  const r = readAmount(input);
  return Number.isFinite(r.value) ? r.value : 0;
}

export function formatQty(q) {
  const n = Number(q);
  if (!Number.isFinite(n)) return '';
  const [whole, frac] = Math.abs(Math.round(n * 100) / 100).toFixed(2).split('.');
  const decimals = frac.replace(/0+$/, '');
  return `${n < 0 && (Number(whole) || Number(frac)) ? '-' : ''}${group(whole)}${decimals ? `,${decimals}` : ''}`;
}

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
