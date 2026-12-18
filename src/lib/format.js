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

export function parseAmount(input) {
  if (typeof input === 'number') return input;
  if (!input) return 0;
  // Accept "1 234,50", "1234.50", "R 1 234,50".
  const cleaned = String(input).replace(/[^\d,.-]/g, '');
  const normalised = cleaned.includes(',') && !cleaned.includes('.') ? cleaned.replace(',', '.') : cleaned.replace(/,/g, '');
  const n = parseFloat(normalised);
  return Number.isFinite(n) ? n : 0;
}

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
