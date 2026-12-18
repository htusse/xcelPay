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

const formatters = new Map();

// South African number style for every currency: "R 18 400,00".
export function formatMoney(amount, currency = 'ZAR') {
  const key = currency;
  if (!formatters.has(key)) {
    formatters.set(
      key,
      new Intl.NumberFormat('en-ZA', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 })
    );
  }
  const value = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  // Non-breaking spaces throughout, so an amount never splits across two lines.
  return formatters.get(key).format(value).replace(/[\s\u202F]/g, '\u00A0');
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
  return new Intl.NumberFormat('en-ZA', { maximumFractionDigits: 2 }).format(n).replace(/[\s\u202F]/g, '\u00A0');
}

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
