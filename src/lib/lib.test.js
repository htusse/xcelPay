import { formatMoney, parseAmount } from './format';
import { totals, displayStatus, nextInvoiceNumber, summarise, dueDateFor, validateClient } from './invoice';
import { migrateLegacy, loadState, STORAGE_KEY } from './store';

const inv = (o = {}) => ({
  id: 'i', number: 'INV-26-0001', currency: 'ZAR', status: 'sent', vatEnabled: false, vatRate: 15,
  issueDate: '2026-12-01', dueDate: '2026-12-16', items: [{ id: 'a', description: 'Design', quantity: 2, unitPrice: 1000.5 }], ...o,
});

test('formats rand the South African way', () => {
  const plain = (s) => s.replace(/\u00A0/g, ' ');
  expect(plain(formatMoney(18400, 'ZAR'))).toBe('R 18 400,00');
  expect(plain(formatMoney(0, 'ZAR'))).toBe('R 0,00');
  expect(formatMoney(18400, 'ZAR')).not.toMatch(/ /);
});

test('parses typed amounts in either decimal style', () => {
  expect(parseAmount('1 234,50')).toBe(1234.5);
  expect(parseAmount('1234.50')).toBe(1234.5);
  expect(parseAmount('R 400')).toBe(400);
});

test('VAT is only added when switched on', () => {
  expect(totals(inv())).toMatchObject({ subtotal: 2001, vat: 0, total: 2001 });
  expect(totals(inv({ vatEnabled: true }))).toMatchObject({ subtotal: 2001, vat: 300.15, total: 2301.15 });
});

test('overdue is derived from the due date', () => {
  const today = new Date('2026-12-17T10:00:00');
  expect(displayStatus(inv(), today)).toBe('overdue');
  expect(displayStatus(inv({ dueDate: '2026-12-17' }), today)).toBe('sent');
  expect(displayStatus(inv({ status: 'paid' }), today)).toBe('paid');
  expect(displayStatus(inv({ status: 'draft' }), today)).toBe('draft');
});

test('numbers invoices per year', () => {
  const d = new Date('2026-05-01');
  expect(nextInvoiceNumber([], 'INV', d)).toBe('INV-26-0001');
  expect(nextInvoiceNumber([{ number: 'INV-26-0041' }, { number: 'INV-25-0099' }], 'INV', d)).toBe('INV-26-0042');
});

test('due date follows terms', () => {
  expect(dueDateFor('2026-12-14', 15)).toBe('2026-12-29');
  expect(dueDateFor('2026-12-14', 0)).toBe('2026-12-14');
});

test('summary counts only the chosen currency', () => {
  const today = new Date('2026-12-17T10:00:00');
  const s = summarise([inv(), inv({ id: 'j', currency: 'USD' }), inv({ id: 'k', status: 'paid', paidAt: '2026-12-05T10:00:00Z' })], 'ZAR', today);
  expect(s.outstanding).toEqual({ amount: 2001, count: 1 });
  expect(s.overdue.count).toBe(1);
  expect(s.paidThisMonth).toEqual({ amount: 2001, count: 1 });
  expect(s.otherCurrencies).toBe(1);
});

test('client VAT number is optional; email is checked', () => {
  expect(validateClient({ name: 'A', email: 'a@b.co.za' })).toEqual({});
  expect(validateClient({ name: '', email: 'nope' })).toHaveProperty('email');
});

test('migrates invoices saved by the old app without losing data', () => {
  const legacy = [{
    invoiceNumber: 'INV-25-0001', date: '2025-06-01', dueDate: '2025-07-01', paymentTerms: 'net30', taxRate: 0.1,
    clientName: 'Acme', clientEmail: 'a@acme.com', clientPhone: '', clientAddress: '1 Road', clientTaxId: 'ABC12345',
    items: [{ description: 'Work', quantity: 3, price: 100 }], notes: 'Thanks', terms: 'Net 30',
    companyInfo: { companyName: 'Xcellence Tech', taxId: 'X1234567', address: 'Pretoria', phone: '0123', email: 'h@x.co', bankAccount: '123' },
  }];
  const s = migrateLegacy(legacy);
  expect(s.clients).toHaveLength(1);
  const i = s.invoices[0];
  expect(i.currency).toBe('USD');
  expect(i.items[0]).toMatchObject({ quantity: 3, unitPrice: 100 });
  expect(i.vatEnabled).toBe(true);
  expect(i.vatRate).toBe(10);
  expect(i.notes).toBe('Thanks\n\nNet 30');
  expect(s.settings.company.name).toBe('Xcellence Tech');
  expect(s.settings.vatRegistered).toBe(false);
});

test('loadState prefers the new key and falls back to the old one', () => {
  const mem = (data) => ({ getItem: (k) => data[k] ?? null, setItem() {} });
  expect(loadState(mem({})).invoices).toEqual([]);
  expect(loadState(mem({ invoices: JSON.stringify([{ invoiceNumber: 'INV-25-0001', items: [], companyInfo: {} }]) })).invoices).toHaveLength(1);
  expect(loadState(mem({ [STORAGE_KEY]: JSON.stringify({ invoices: [{ id: 'x' }], clients: [] }) })).settings.currency).toBe('ZAR');
});

// ---- Reliability fixes ----
import { readAmount } from './format';
import { amountError, validateItem as vItem } from './invoice';
import { isLegacyXcelPay, makeBackup, readBackup, normaliseState, emptyState as empty } from './store';

test('amounts in a clear format are read correctly', () => {
  expect(readAmount('12 000,50').value).toBe(12000.5);
  expect(readAmount('12000.50').value).toBe(12000.5);
  expect(readAmount('12,000.50').value).toBe(12000.5);
  expect(readAmount('1.234,50').value).toBe(1234.5);
  expect(readAmount('1,234,567').value).toBe(1234567);
  expect(readAmount('R 400').value).toBe(400);
  expect(readAmount('0,500').value).toBe(0.5);
  expect(readAmount('12,5').value).toBe(12.5);
});

test('amounts that could mean two things are flagged, not guessed', () => {
  expect(readAmount('12,000').ambiguous).toBe(true);
  expect(readAmount('1.500').ambiguous).toBe(true);
  expect(amountError('12,000')).toMatch(/12\u00A0000,00 or R\u00A012,00/);
  expect(amountError('abc')).toMatch(/Enter a price/);
  expect(vItem({ description: 'x', quantity: 1, unitPrice: 0, unitPriceInput: '12,000' })).toHaveProperty('unitPrice');
  expect(vItem({ description: 'x', quantity: 1, unitPrice: 12000, unitPriceInput: '12 000' })).toEqual({});
});

test('only genuine old XcelPay data is imported from the shared "invoices" key', () => {
  expect(isLegacyXcelPay([{ invoiceNumber: 'INV-1', items: [], companyInfo: {} }])).toBe(true);
  expect(isLegacyXcelPay([{ id: 1, total: 5 }])).toBe(false);
  expect(isLegacyXcelPay('nope')).toBe(false);
  const mem = (data) => ({ getItem: (k) => data[k] ?? null, setItem() {} });
  expect(loadState(mem({ invoices: JSON.stringify([{ id: 1, amount: 9 }]) })).invoices).toEqual([]);
});

test('a backup round-trips and bad files are refused with a clear message', () => {
  const state = normaliseState({ ...empty, invoices: [{ id: 'i1' }], clients: [{ id: 'c1' }] });
  const { state: back } = readBackup(JSON.stringify(makeBackup(state)));
  expect(back.invoices).toHaveLength(1);
  expect(back.clients).toHaveLength(1);
  expect(back.settings.currency).toBe('ZAR');
  expect(() => readBackup('not json')).toThrow(/isn’t an XcelPay backup/);
  expect(() => readBackup(JSON.stringify({ invoices: [] }))).toThrow(/isn’t an XcelPay backup/);
});

// ---- Layout and sending fixes ----
import { formatQty } from './format';
import { sendProblems } from './invoice';
import { paginate } from '../components/InvoicePDF';

test('quantities use a decimal comma', () => {
  expect(formatQty(1.5)).toBe('1,5');
  expect(formatQty(16)).toBe('16');
});

test('an incomplete draft lists what stops it being sent', () => {
  const draft = { id: 'd', number: 'INV-26-0009', clientId: null, items: [], issueDate: '2026-12-01', status: 'draft' };
  const p = sendProblems(draft, []);
  expect(p.step).toBe(0);
  expect(p.items).toEqual(['choose a client', 'add at least one line item']);
  expect(sendProblems({ ...draft, clientId: 'c', items: [{ description: 'x', quantity: 1, unitPrice: 5 }] }, [])).toBeNull();
});

test('PDF rows are never split, and totals get room on the last page', () => {
  const base = { first: 400, cont: 40, head: 35, foot: 30, bottom: 300 };
  expect(paginate({ ...base, rows: [50, 50] })).toEqual([[0, 1]]);
  const many = paginate({ ...base, rows: Array(40).fill(60) });
  expect(many.flat()).toEqual([...Array(40).keys()]);
  expect(many.length).toBeGreaterThan(2);
  // fits rows but not the totals block: totals move to their own page
  expect(paginate({ ...base, rows: Array(7).fill(60) }).slice(-1)[0]).toEqual([]);
});

// ---- Minor polish ----
import { otherCurrencyOutstanding } from './invoice';
import { fitSize } from '../components/ui';

test('unpaid invoices in other currencies are listed, not dropped', () => {
  const today = new Date('2026-12-17T10:00:00');
  const list = [inv(), inv({ id: 'u', currency: 'USD' }), inv({ id: 'p', currency: 'USD', status: 'paid' }), inv({ id: 'e', currency: 'EUR', status: 'draft' })];
  expect(otherCurrencyOutstanding(list, 'ZAR', today)).toEqual([{ currency: 'USD', amount: 2001, count: 1 }]);
  expect(otherCurrencyOutstanding(list, 'USD', today)).toEqual([{ currency: 'ZAR', amount: 2001, count: 1 }]);
});

test('long amounts get a smaller size', () => {
  const steps = [[13, 40], [16, 32], [99, 22]];
  expect(fitSize('R 76 150,00', steps)).toBe(40);
  expect(fitSize('R 123 520 939,99', steps)).toBe(32);
  expect(fitSize('R 12 345 678 901,99', steps)).toBe(22);
});

test('money uses South African separators whatever the browser formats', () => {
  const plain = (s) => s.replace(/\u00a0/g, ' ');
  const realFormat = Intl.NumberFormat;
  // Simulate a browser whose en-ZA data gives US-style separators.
  Intl.NumberFormat = function (loc, opts) { return realFormat.call(this, 'en-US', opts); };
  Intl.NumberFormat.prototype = realFormat.prototype;
  try {
    jest.isolateModules(() => {
      const f = require('./format');
      expect(plain(f.formatMoney(18400, 'ZAR'))).toBe('R 18 400,00');
      expect(plain(f.formatMoney(222243622.09, 'ZAR'))).toBe('R 222 243 622,09');
      expect(plain(f.formatQty(1234.5))).toBe('1 234,5');
    });
  } finally {
    Intl.NumberFormat = realFormat;
  }
  expect(plain(formatMoney(-12.5, 'ZAR'))).toBe('-R 12,50');
  expect(plain(formatMoney(-0.001, 'ZAR'))).toBe('R 0,00');
});

test('VAT and line totals round to the exact cent', () => {
  const { totals, lineTotal } = require('./invoice');
  const one = (unitPrice, quantity = 1) => ({ vatEnabled: true, vatRate: 15, items: [{ quantity, unitPrice }] });
  expect(totals(one(33.3))).toMatchObject({ subtotal: 33.3, vat: 5, total: 38.3 });
  expect(totals(one(1.9)).vat).toBe(0.29);
  expect(totals(one(6.7)).vat).toBe(1.01);
  expect(lineTotal({ quantity: 1.5, unitPrice: 0.19 })).toBe(0.29);
  expect(lineTotal({ quantity: 2.5, unitPrice: 0.41 })).toBe(1.03);
  expect(totals({ vatEnabled: true, vatRate: 15.5, items: [{ quantity: 1, unitPrice: 100 }] }).vat).toBe(15.5);
});

test('a backup from a newer version says so', () => {
  const { readBackup } = require('./store');
  expect(() => readBackup(JSON.stringify({ kind: 'xcelpay-backup', version: 3, data: {} }))).toThrow(/newer version/);
});

describe('new invoicing features', () => {
  const inv = require('./invoice');
  const base = (o = {}) => ({ id: 'x', kind: 'invoice', status: 'sent', currency: 'ZAR', issueDate: '2026-12-01', termsDays: 15, dueDate: '2026-12-16', vatEnabled: true, vatRate: 15, items: [{ quantity: 1, unitPrice: 1000 }], ...o });

  test('discounts come off before VAT', () => {
    expect(inv.totals(base({ discount: { type: 'percent', value: 10 } }))).toMatchObject({ subtotal: 1000, discount: 100, taxable: 900, vat: 135, total: 1035 });
    expect(inv.totals(base({ discount: { type: 'amount', value: 250.5 } }))).toMatchObject({ discount: 250.5, vat: 112.43, total: 861.93 });
    expect(inv.totals(base({ discount: { type: 'amount', value: 5000 } })).discount).toBe(1000);
    expect(inv.validateStep(2, base({ number: 'A', discount: { type: 'percent', value: 120 } }), []).discount).toMatch(/100%/);
  });

  test('part-payments leave a balance and full payment marks paid', () => {
    const part = inv.applyPayments(base(), [{ id: 'p1', date: '2026-12-05', amount: 500 }]);
    expect(part.status).toBe('sent');
    expect(inv.totals(part)).toMatchObject({ total: 1150, paid: 500, balance: 650 });
    expect(inv.isPartlyPaid(part)).toBe(true);
    const full = inv.applyPayments(part, [...part.payments, { id: 'p2', date: '2026-12-09', amount: 650 }]);
    expect(full.status).toBe('paid');
    expect(full.paidAt).toBe('2026-12-09');
    expect(inv.paymentError('700', part)).toMatch(/more than/);
    expect(inv.paymentError('650', part)).toBeNull();
  });

  test('invoices marked paid before part-payments count as paid in full', () => {
    const old = base({ status: 'paid', paidAt: '2026-12-10T09:00:00Z' });
    expect(inv.totals(old)).toMatchObject({ paid: 1150, balance: 0 });
    const s = inv.summarise([old, inv.applyPayments(base({ id: 'y' }), [{ id: 'p', date: '2026-12-12', amount: 150 }])], 'ZAR', new Date(2026, 11, 19));
    expect(s.paidThisMonth.amount).toBe(1300);
    expect(s.outstanding.amount).toBe(1000);
  });

  test('a custom due date keeps its gap when the issue date moves', () => {
    const d = inv.withIssueDate(base({ termsDays: 'custom', dueDate: '2026-12-21' }), '2027-01-10');
    expect(d.dueDate).toBe('2027-01-30');
    expect(inv.validateStep(2, base({ number: 'A', termsDays: 'custom', dueDate: '2026-11-01' }), []).dueDate).toMatch(/before/);
  });

  test('repeating invoices create the drafts that are due, and catch up', () => {
    const tpl = base({ id: 't', number: 'INV-26-0001', recurrence: { every: 'month', next: '2027-01-01', active: true } });
    const { created, updated } = inv.dueRecurring([tpl], 'INV', new Date(2027, 2, 2));
    expect(created.map((c) => c.issueDate)).toEqual(['2027-01-01', '2027-02-01', '2027-03-01']);
    expect(created.map((c) => c.number)).toEqual(['INV-27-0001', 'INV-27-0002', 'INV-27-0003']);
    expect(created.every((c) => c.status === 'draft' && !c.recurrence && c.fromRecurring === 't')).toBe(true);
    expect(updated.get('t').recurrence.next).toBe('2027-04-01');
  });

  test('quotes expire after their valid-until date and stay out of money totals', () => {
    const q = base({ kind: 'quote', dueDate: '2026-12-10' });
    expect(inv.displayStatus(q, new Date(2026, 11, 19))).toBe('expired');
    expect(inv.displayStatus({ ...q, status: 'accepted' }, new Date(2026, 11, 19))).toBe('accepted');
    expect(inv.summarise([q], 'ZAR', new Date(2026, 11, 19)).outstanding.amount).toBe(0);
  });

  test('duplicating starts a clean draft with a new number', () => {
    const src = base({ number: 'INV-26-0005', status: 'paid', payments: [{ id: 'p', date: '2026-12-05', amount: 1150 }] });
    const c = inv.copyAsDraft(src, [src], 'INV', '2026-12-19');
    expect(c).toMatchObject({ status: 'draft', number: 'INV-26-0006', issueDate: '2026-12-19', dueDate: '2027-01-03', payments: [] });
    expect(c.id).not.toBe(src.id);
  });
});
