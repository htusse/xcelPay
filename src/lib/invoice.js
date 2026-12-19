import { addDays, differenceInCalendarDays, startOfDay, isSameMonth } from 'date-fns';
import { toDate, isoDate, readAmount, formatMoney } from './format';

export const TERM_OPTIONS = [
  { days: 0, label: 'On receipt' },
  { days: 15, label: '15 days' },
  { days: 30, label: '30 days' },
  { days: 45, label: '45 days' },
  { days: 60, label: '60 days' },
];

export const termsLabel = (days) =>
  Number(days) === 0 ? 'On receipt' : `${days} days`;

export const STATUSES = ['draft', 'sent', 'paid', 'overdue'];

export const STATUS_LABEL = { draft: 'Draft', sent: 'Sent', paid: 'Paid', overdue: 'Overdue' };

export const newId = (prefix) =>
  `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export function dueDateFor(issueDate, termsDays) {
  const d = toDate(issueDate) || new Date();
  return isoDate(addDays(d, Number(termsDays) || 0));
}

// Money is worked out in whole cents, with halves rounded up (R 4,995 -> R 5,00). Plain
// decimal maths can't do this reliably: 33.30 * 0.15 comes out as 4.99499999...
const cents = (n) => Math.round((Number(n) || 0) * 100);
const roundDiv = (num, den) => Math.sign(num) * Math.floor((Math.abs(num) + den / 2) / den);

function lineCents(item) {
  // Quantities and prices both have up to 2 decimals, so qty*100 x price-in-cents is a whole number.
  return roundDiv(cents(item.quantity) * cents(item.unitPrice), 100);
}

export function lineTotal(item) {
  return lineCents(item) / 100;
}

export function totals(invoice) {
  const subtotal = (invoice.items || []).reduce((s, i) => s + lineCents(i), 0);
  // VAT rate in hundredths of a percent, so 15 or 15.5 both stay whole numbers.
  const rate = invoice.vatEnabled ? Math.round((Number(invoice.vatRate) || 0) * 100) : 0;
  const vat = roundDiv(subtotal * rate, 10000);
  return { subtotal: subtotal / 100, vat: vat / 100, total: (subtotal + vat) / 100 };
}

// Stored status is draft | sent | paid. "Overdue" is derived: sent and past its due date.
export function displayStatus(invoice, today = new Date()) {
  if (invoice.status === 'paid') return 'paid';
  if (invoice.status === 'draft') return 'draft';
  const due = toDate(invoice.dueDate);
  if (due && differenceInCalendarDays(startOfDay(today), due) > 0) return 'overdue';
  return 'sent';
}

export function daysOverdue(invoice, today = new Date()) {
  const due = toDate(invoice.dueDate);
  return due ? Math.max(0, differenceInCalendarDays(startOfDay(today), due)) : 0;
}

export function daysUntilDue(invoice, today = new Date()) {
  const due = toDate(invoice.dueDate);
  return due ? differenceInCalendarDays(due, startOfDay(today)) : null;
}

export function dueText(invoice, today = new Date()) {
  const s = displayStatus(invoice, today);
  if (s === 'draft') return 'Not sent yet';
  if (s === 'paid') return 'Paid';
  if (s === 'overdue') {
    const d = daysOverdue(invoice, today);
    return `${d} ${d === 1 ? 'day' : 'days'} overdue`;
  }
  const d = daysUntilDue(invoice, today);
  if (d === 0) return 'Due today';
  if (d === 1) return 'Due tomorrow';
  return `Due in ${d} days`;
}

export function nextInvoiceNumber(invoices, prefix = 'INV', date = new Date()) {
  const yy = String(date.getFullYear()).slice(-2);
  const head = `${prefix}-${yy}-`;
  let max = 0;
  invoices.forEach((inv) => {
    if (inv.number && inv.number.startsWith(head)) {
      const n = parseInt(inv.number.slice(head.length), 10);
      if (Number.isFinite(n) && n > max) max = n;
    }
  });
  return `${head}${String(max + 1).padStart(4, '0')}`;
}

export function summarise(invoices, currency, today = new Date()) {
  const mine = invoices.filter((i) => (i.currency || currency) === currency);
  const unpaid = mine.filter((i) => ['sent', 'overdue'].includes(displayStatus(i, today)));
  const overdue = unpaid.filter((i) => displayStatus(i, today) === 'overdue');
  const paidThisMonth = mine.filter((i) => i.status === 'paid' && toDate(i.paidAt) && isSameMonth(toDate(i.paidAt), today));
  const sum = (list) => list.reduce((s, i) => s + totals(i).total, 0);
  return {
    outstanding: { amount: sum(unpaid), count: unpaid.length },
    overdue: { amount: sum(overdue), count: overdue.length },
    paidThisMonth: { amount: sum(paidThisMonth), count: paidThisMonth.length },
    otherCurrencies: invoices.length - mine.length,
  };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const isEmail = (v) => EMAIL.test(String(v || '').trim());
const PHONE = /^\+?[\d\s()-]{7,}$/;
export const isPhone = (v) => PHONE.test(String(v || '').trim());

export function validateClient(c) {
  const e = {};
  if (!c.name?.trim()) e.name = 'Enter the client or company name';
  if (!c.email?.trim()) e.email = 'Enter an email address so you can send invoices';
  else if (!isEmail(c.email)) e.email = 'Enter a full email address, like name@company.co.za';
  if (c.phone?.trim() && !isPhone(c.phone)) e.phone = 'Enter a phone number, like +27 12 345 6789';
  return e;
}

export function amountError(input, currency = 'ZAR') {
  const r = readAmount(input);
  if (r.empty) return 'Enter a price';
  if (r.ambiguous) {
    const [big, small] = r.options;
    return `Did you mean ${formatMoney(big, currency)} or ${formatMoney(small, currency)}? Use a space for thousands, like 12 000,50`;
  }
  if (r.invalid) return 'Enter a price, like 12 000,50';
  if (r.value < 0) return 'The price can’t be negative';
  return null;
}

export function validateItem(item, currency) {
  const e = {};
  if (!item.description?.trim()) e.description = 'Describe what you are billing for';
  if (!(Number(item.quantity) > 0)) e.quantity = 'Must be more than 0';
  const priceErr = item.unitPriceInput !== undefined
    ? amountError(item.unitPriceInput, currency)
    : (item.unitPrice === '' || item.unitPrice === null || !(Number(item.unitPrice) >= 0)) ? 'Enter a price' : null;
  if (priceErr) e.unitPrice = priceErr;
  return e;
}

export function validateStep(step, inv, invoices) {
  const e = {};
  if (step === 0 && !inv.clientId) e.client = 'Choose a client, or add a new one';
  if (step === 1) {
    if (!inv.items.length) e.items = 'Add at least one line item';
    inv.items.forEach((it, i) => {
      const ie = validateItem(it, inv.currency);
      if (Object.keys(ie).length) e[`item${i}`] = ie;
    });
  }
  if (step === 2) {
    if (!inv.number?.trim()) e.number = 'Enter an invoice number';
    else if (invoices.some((o) => o.id !== inv.id && o.number === inv.number.trim()))
      e.number = 'Another invoice already uses this number';
    if (!toDate(inv.issueDate)) e.issueDate = 'Enter the issue date';
    if (inv.vatEnabled && !(Number(inv.vatRate) >= 0)) e.vatRate = 'Enter a VAT rate';
  }
  return e;
}

// What stops a draft from being sent, in plain words, plus the editor step to fix it at.
export function sendProblems(inv, invoices) {
  const out = [];
  let step = null;
  const e0 = validateStep(0, inv, invoices);
  if (Object.keys(e0).length) { out.push('choose a client'); step = 0; }
  const e1 = validateStep(1, inv, invoices);
  if (e1.items) out.push('add at least one line item');
  else if (Object.keys(e1).length) out.push('fix a line item');
  if (Object.keys(e1).length && step === null) step = 1;
  const e2 = validateStep(2, inv, invoices);
  if (e2.number) out.push(e2.number === 'Enter an invoice number' ? 'add an invoice number' : 'change the invoice number (another invoice uses it)');
  if (e2.issueDate) out.push('add the issue date');
  if (Object.keys(e2).length && step === null) step = 2;
  return out.length ? { step, items: out } : null;
}

export function joinList(items) {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

// Unpaid amounts in currencies other than the main one, so a currency change never hides them.
export function otherCurrencyOutstanding(invoices, currency, today = new Date()) {
  const by = new Map();
  invoices.forEach((i) => {
    const c = i.currency || currency;
    if (c === currency || !['sent', 'overdue'].includes(displayStatus(i, today))) return;
    const cur = by.get(c) || { currency: c, amount: 0, count: 0 };
    cur.amount += totals(i).total;
    cur.count += 1;
    by.set(c, cur);
  });
  return [...by.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}
