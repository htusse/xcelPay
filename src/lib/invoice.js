import { addDays, addWeeks, addMonths, addYears, differenceInCalendarDays, startOfDay, isSameMonth } from 'date-fns';
import { toDate, isoDate, readAmount, formatMoney } from './format';

export const TERM_OPTIONS = [
  { days: 0, label: 'On receipt' },
  { days: 15, label: '15 days' },
  { days: 30, label: '30 days' },
  { days: 45, label: '45 days' },
  { days: 60, label: '60 days' },
];

export const CUSTOM = 'custom';
export const isCustomTerms = (days) => days === CUSTOM;

export const termsLabel = (days) =>
  isCustomTerms(days) ? 'Custom date' : Number(days) === 0 ? 'On receipt' : `${days} days`;

// Quotes are offered with their own "valid for" choices.
export const VALIDITY_OPTIONS = [
  { days: 7, label: '7 days' },
  { days: 14, label: '14 days' },
  { days: 30, label: '30 days' },
];

// Words that change between invoices and quotes.
export const KIND = {
  invoice: { kind: 'invoice', noun: 'invoice', Noun: 'Invoice', plural: 'invoices', Plural: 'Invoices', base: '/invoices', dueLabel: 'Due', prefixKey: 'numberPrefix', defaultPrefix: 'INV' },
  quote: { kind: 'quote', noun: 'quote', Noun: 'Quote', plural: 'quotes', Plural: 'Quotes', base: '/quotes', dueLabel: 'Valid until', prefixKey: 'quotePrefix', defaultPrefix: 'QUO' },
};
export const kindOf = (doc) => KIND[doc?.kind === 'quote' ? 'quote' : 'invoice'];
export const listOf = (state, kind) => (kind === 'quote' ? state.quotes || [] : state.invoices);

export const STATUSES = ['draft', 'sent', 'paid', 'overdue'];

export const STATUS_LABEL = {
  draft: 'Draft', sent: 'Sent', paid: 'Paid', overdue: 'Overdue',
  accepted: 'Accepted', declined: 'Declined', expired: 'Expired',
};
export const QUOTE_STATUSES = ['draft', 'sent', 'accepted', 'declined', 'expired'];

export const newId = (prefix) =>
  `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export function dueDateFor(issueDate, termsDays) {
  const d = toDate(issueDate) || new Date();
  return isoDate(addDays(d, isCustomTerms(termsDays) ? 0 : Number(termsDays) || 0));
}

// New issue date for a document. A custom due date keeps the same gap after the issue date.
export function withIssueDate(doc, issueDate) {
  if (isCustomTerms(doc.termsDays)) {
    const from = toDate(doc.issueDate);
    const due = toDate(doc.dueDate);
    const gap = from && due ? Math.max(0, differenceInCalendarDays(due, from)) : 0;
    return { ...doc, issueDate, dueDate: isoDate(addDays(toDate(issueDate) || new Date(), gap)) };
  }
  return { ...doc, issueDate, dueDate: dueDateFor(issueDate, doc.termsDays) };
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

function discountCents(subtotal, discount) {
  if (!discount || !(Number(discount.value) > 0)) return 0;
  if (discount.type === 'percent') {
    const pct = Math.min(100, Number(discount.value));
    return roundDiv(subtotal * Math.round(pct * 100), 10000);
  }
  return Math.min(subtotal, cents(discount.value));
}

// Cents received so far. Invoices marked paid before part-payments existed have no payment
// list, so they count as paid in full.
function paidCents(invoice, total) {
  const list = invoice.payments || [];
  if (list.length) return list.reduce((s, p) => s + cents(p.amount), 0);
  return invoice.status === 'paid' ? total : 0;
}

export function totals(invoice) {
  const subtotal = (invoice.items || []).reduce((s, i) => s + lineCents(i), 0);
  const discount = discountCents(subtotal, invoice.discount);
  const taxable = subtotal - discount;
  // VAT rate in hundredths of a percent, so 15 or 15.5 both stay whole numbers. VAT is on the discounted amount.
  const rate = invoice.vatEnabled ? Math.round((Number(invoice.vatRate) || 0) * 100) : 0;
  const vat = roundDiv(taxable * rate, 10000);
  const total = taxable + vat;
  const paid = invoice.kind === 'quote' ? 0 : Math.min(paidCents(invoice, total), total);
  return { subtotal: subtotal / 100, discount: discount / 100, taxable: taxable / 100, vat: vat / 100, total: total / 100, paid: paid / 100, balance: (total - paid) / 100 };
}

export const isPartlyPaid = (invoice) => {
  const t = totals(invoice);
  return invoice.status !== 'paid' && t.paid > 0 && t.balance > 0;
};

export function discountLabel(discount) {
  if (!discount || !(Number(discount.value) > 0)) return null;
  return discount.type === 'percent' ? `Discount (${Number(discount.value)}%)` : 'Discount';
}

// Payments to record, with the status they lead to.
export function applyPayments(invoice, payments, now = new Date().toISOString()) {
  const next = { ...invoice, payments };
  const t = totals({ ...next, status: 'sent' });
  if (payments.length && t.balance <= 0) {
    const last = [...payments].sort((a, b) => String(a.date).localeCompare(String(b.date))).pop();
    return { ...next, status: 'paid', paidAt: last.date || now, sentAt: invoice.sentAt || now };
  }
  return { ...next, status: invoice.status === 'draft' && !payments.length ? 'draft' : 'sent', paidAt: null, sentAt: invoice.sentAt || (payments.length ? now : invoice.sentAt) };
}

export function paymentError(input, invoice) {
  const r = readAmount(input);
  if (r.empty) return 'Enter the amount received';
  if (r.ambiguous || r.invalid) return 'Enter an amount, like 1 500,00';
  if (!(r.value > 0)) return 'Enter an amount more than 0';
  const { balance } = totals(invoice);
  if (r.value - balance > 0.004) return `That’s more than the ${formatMoney(balance, invoice.currency)} still owed`;
  return null;
}

// --- Recurring invoices --------------------------------------------------------------
export const REPEAT_OPTIONS = [
  { every: '', label: 'Doesn’t repeat' },
  { every: 'week', label: 'Weekly' },
  { every: 'month', label: 'Monthly' },
  { every: 'quarter', label: 'Every 3 months' },
  { every: 'year', label: 'Yearly' },
];
export const repeatLabel = (every) => (REPEAT_OPTIONS.find((o) => o.every === every) || REPEAT_OPTIONS[0]).label;

export function addPeriod(dateStr, every) {
  const d = toDate(dateStr) || new Date();
  if (every === 'week') return isoDate(addWeeks(d, 1));
  if (every === 'quarter') return isoDate(addMonths(d, 3));
  if (every === 'year') return isoDate(addYears(d, 1));
  return isoDate(addMonths(d, 1));
}

// A fresh draft based on an existing document: same client, items and terms, new number and dates.
export function copyAsDraft(doc, allDocs, prefix, issueDate = isoDate()) {
  const base = withIssueDate(doc, issueDate);
  return {
    ...base,
    id: newId(doc.kind === 'quote' ? 'quo' : 'inv'),
    number: nextInvoiceNumber(allDocs, prefix, toDate(issueDate) || new Date()),
    status: 'draft',
    sentAt: null,
    paidAt: null,
    payments: [],
    reminders: [],
    recurrence: null,
    fromRecurring: undefined,
    fromQuote: undefined,
    convertedInvoiceId: undefined,
    createdAt: undefined,
    updatedAt: undefined,
    items: (doc.items || []).map((it) => ({ ...it, id: newId('item') })),
  };
}

// Drafts due from repeating invoices up to today. Returns the new drafts and the updated templates.
export function dueRecurring(invoices, prefix, today = new Date()) {
  const todayIso = isoDate(today);
  const created = [];
  const updated = new Map();
  let all = invoices;
  invoices.forEach((tpl) => {
    const r = tpl.recurrence;
    if (!r || !r.every || r.active === false || !r.next) return;
    let next = r.next;
    let guard = 0;
    while (next <= todayIso && guard < 24) {
      const draft = { ...copyAsDraft(tpl, all, prefix, next), fromRecurring: tpl.id };
      created.push(draft);
      all = [...all, draft];
      next = addPeriod(next, r.every);
      guard += 1;
    }
    if (next !== r.next) updated.set(tpl.id, { ...tpl, recurrence: { ...r, next } });
  });
  return { created, updated };
}

// Stored status is draft | sent | paid (quotes: draft | sent | accepted | declined).
// "Overdue" (invoices) and "expired" (quotes) are derived from the date.
export function displayStatus(invoice, today = new Date()) {
  if (invoice.kind === 'quote') {
    if (['draft', 'accepted', 'declined'].includes(invoice.status)) return invoice.status;
    const until = toDate(invoice.dueDate);
    return until && differenceInCalendarDays(startOfDay(today), until) > 0 ? 'expired' : 'sent';
  }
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
  if (invoice.kind === 'quote') {
    if (s === 'draft') return 'Not sent yet';
    if (s === 'accepted') return 'Accepted';
    if (s === 'declined') return 'Declined';
    if (s === 'expired') return 'Expired';
    const q = daysUntilDue(invoice, today);
    return q === 0 ? 'Valid until today' : `Valid for ${q} more ${q === 1 ? 'day' : 'days'}`;
  }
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

// Money received in a period, by payment date. Invoices paid before part-payments existed
// count as one payment of the full total on their paid date.
export function paymentsOf(invoice) {
  if (invoice.payments && invoice.payments.length) return invoice.payments;
  if (invoice.status === 'paid' && invoice.paidAt) return [{ id: 'paid', date: invoice.paidAt, amount: totals({ ...invoice, payments: [] }).total }];
  return [];
}

export function summarise(invoices, currency, today = new Date()) {
  const mine = invoices.filter((i) => i.kind !== 'quote' && (i.currency || currency) === currency);
  const unpaid = mine.filter((i) => ['sent', 'overdue'].includes(displayStatus(i, today)));
  const overdue = unpaid.filter((i) => displayStatus(i, today) === 'overdue');
  const owed = (list) => list.reduce((s, i) => s + totals(i).balance, 0);
  let received = 0;
  const paidInvoices = new Set();
  mine.forEach((i) => paymentsOf(i).forEach((p) => {
    const d = toDate(p.date);
    if (d && isSameMonth(d, today)) { received += Number(p.amount) || 0; paidInvoices.add(i.id); }
  }));
  return {
    outstanding: { amount: owed(unpaid), count: unpaid.length },
    overdue: { amount: owed(overdue), count: overdue.length },
    paidThisMonth: { amount: Math.round(received * 100) / 100, count: paidInvoices.size },
    otherCurrencies: invoices.filter((i) => i.kind !== 'quote').length - mine.length,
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
    if (!inv.number?.trim()) e.number = `Enter a${inv.kind === 'quote' ? ' quote' : 'n invoice'} number`;
    else if (invoices.some((o) => o.id !== inv.id && o.number === inv.number.trim()))
      e.number = `Another ${kindOf(inv).noun} already uses this number`;
    if (!toDate(inv.issueDate)) e.issueDate = 'Enter the issue date';
    if (isCustomTerms(inv.termsDays)) {
      if (!toDate(inv.dueDate)) e.dueDate = `Enter the ${inv.kind === 'quote' ? 'valid-until' : 'due'} date`;
      else if (toDate(inv.issueDate) && inv.dueDate < inv.issueDate) e.dueDate = `Can’t be before the issue date`;
    }
    if (inv.vatEnabled && !(Number(inv.vatRate) >= 0)) e.vatRate = 'Enter a VAT rate';
    const d = inv.discount;
    if (d && String(d.value ?? '') !== '' && Number(d.value) !== 0) {
      if (!(Number(d.value) > 0)) e.discount = 'Enter a discount more than 0';
      else if (d.type === 'percent' && Number(d.value) > 100) e.discount = 'A percentage discount can’t be more than 100%';
      else if (d.type !== 'percent' && Number(d.value) > totals({ ...inv, discount: null }).subtotal) e.discount = 'The discount can’t be more than the subtotal';
    }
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
  const noun = kindOf(inv).noun;
  if (e2.number) out.push(e2.number.startsWith('Enter') ? `add a${noun === 'quote' ? '' : 'n'} ${noun} number` : `change the ${noun} number (another ${noun} uses it)`);
  if (e2.issueDate) out.push('add the issue date');
  if (e2.dueDate) out.push(noun === 'quote' ? 'fix the valid-until date' : 'fix the due date');
  if (e2.discount) out.push('fix the discount');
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
    if (i.kind === 'quote' || c === currency || !['sent', 'overdue'].includes(displayStatus(i, today))) return;
    const cur = by.get(c) || { currency: c, amount: 0, count: 0 };
    cur.amount += totals(i).balance;
    cur.count += 1;
    by.set(c, cur);
  });
  return [...by.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}

// The owner's own payment link (PayFast, Yoco, SnapScan, bank...). {amount} and {number}
// are filled in, so a link like https://pay.example/?amount={amount}&ref={number} works.
export function paymentLinkFor(settings, invoice) {
  const link = String(settings?.paymentLink || '').trim();
  if (!link || invoice?.kind === 'quote') return '';
  const { balance } = totals(invoice);
  return link.replace(/\{amount\}/gi, balance.toFixed(2)).replace(/\{number\}/gi, encodeURIComponent(invoice.number || ''));
}

export function paymentLinkError(v) {
  const s = String(v || '').trim();
  if (!s) return null;
  try {
    const u = new URL(s.replace(/\{(amount|number)\}/gi, '1'));
    if (u.protocol !== 'https:') return 'Use a secure link that starts with https://';
  } catch (e) {
    return 'Enter a full link, like https://payf.st/your-shop';
  }
  return null;
}
