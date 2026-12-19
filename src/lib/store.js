import React, { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { newId, dueDateFor, termsLabel, withIssueDate, applyPayments, totals, dueRecurring, addPeriod, KIND } from './invoice';
import { isoDate } from './format';

export const STORAGE_KEY = 'xcelpay.v2';
const LEGACY_KEY = 'invoices';

export const defaultSettings = {
  company: { name: '', email: '', phone: '', address: '', regNumber: '', logo: '' },
  currency: 'ZAR',
  vatRegistered: false,
  vatNumber: '',
  vatRate: 15,
  defaultTermsDays: 15,
  numberPrefix: 'INV',
  quotePrefix: 'QUO',
  defaultValidDays: 14,
  bank: { bank: '', holder: '', account: '', branch: '' },
  paymentLink: '',
  defaultNotes: 'Thank you for your business. Please use the invoice number as your payment reference.',
  defaultQuoteNotes: 'Prices are valid until the date shown. Reply to this email to accept the quote.',
};

export const emptyState = { version: 2, invoices: [], quotes: [], clients: [], settings: defaultSettings };

const LEGACY_TERMS = { immediate: 0, net15: 15, net30: 30, net45: 45, net60: 60 };

// Converts invoices saved by the original single-page app (localStorage "invoices").
// Old invoices were always shown in USD, so they keep currency "USD" rather than being
// silently relabelled as rand.
export function migrateLegacy(legacy) {
  const clients = [];
  const findOrAddClient = (inv) => {
    const name = (inv.clientName || '').trim() || 'Unnamed client';
    const email = (inv.clientEmail || '').trim();
    let c = clients.find((x) => (email && x.email.toLowerCase() === email.toLowerCase()) || x.name === name);
    if (!c) {
      c = {
        id: newId('cli'),
        name,
        email,
        phone: inv.clientPhone || '',
        address: inv.clientAddress || '',
        vatNumber: inv.clientTaxId || '',
        createdAt: new Date().toISOString(),
      };
      clients.push(c);
    }
    return c;
  };

  const invoices = (legacy || []).map((inv) => {
    const c = findOrAddClient(inv);
    const termsDays = LEGACY_TERMS[inv.paymentTerms] ?? 30;
    const rate = Number(inv.taxRate) || 0;
    return {
      id: newId('inv'),
      number: inv.invoiceNumber,
      clientId: c.id,
      client: { name: c.name, email: c.email, phone: c.phone, address: c.address, vatNumber: c.vatNumber },
      issueDate: inv.date || isoDate(),
      termsDays,
      dueDate: inv.dueDate || dueDateFor(inv.date, termsDays),
      items: (inv.items || []).map((it) => ({
        id: newId('item'),
        description: it.description || '',
        quantity: Number(it.quantity) || 0,
        unitPrice: Number(it.price) || 0,
      })),
      vatEnabled: rate > 0,
      vatRate: Math.round(rate * 100),
      notes: [inv.notes, inv.terms].filter(Boolean).join('\n\n'),
      status: 'sent',
      currency: 'USD',
      createdAt: inv.date ? `${inv.date}T09:00:00.000Z` : new Date().toISOString(),
      sentAt: inv.date ? `${inv.date}T09:00:00.000Z` : null,
      paidAt: null,
      reminders: [],
      migrated: true,
    };
  });

  const last = legacy && legacy.length ? legacy[legacy.length - 1].companyInfo || {} : {};
  const settings = {
    ...defaultSettings,
    company: {
      ...defaultSettings.company,
      name: last.companyName || '',
      email: last.email || '',
      phone: last.phone || '',
      address: last.address || '',
    },
    vatRegistered: false,
    vatNumber: last.taxId || '',
    bank: { ...defaultSettings.bank, account: last.bankAccount || '' },
  };
  return { version: 2, invoices, quotes: [], clients, settings };
}

// Fills in anything missing so older saves, backups and partial data all load safely.
export function normaliseState(parsed) {
  return {
    ...emptyState,
    ...parsed,
    invoices: Array.isArray(parsed?.invoices) ? parsed.invoices : [],
    quotes: Array.isArray(parsed?.quotes) ? parsed.quotes : [],
    clients: Array.isArray(parsed?.clients) ? parsed.clients : [],
    settings: {
      ...defaultSettings,
      ...(parsed?.settings || {}),
      company: { ...defaultSettings.company, ...(parsed?.settings?.company || {}) },
      bank: { ...defaultSettings.bank, ...(parsed?.settings?.bank || {}) },
    },
  };
}

// Every app published at htusse.github.io shares one localStorage, so only treat the
// generic "invoices" key as old XcelPay data when it has the old app's exact shape.
export function isLegacyXcelPay(list) {
  return (
    Array.isArray(list) &&
    list.length > 0 &&
    list.every((i) => i && typeof i === 'object' && typeof i.invoiceNumber === 'string' && Array.isArray(i.items) && i.companyInfo && typeof i.companyInfo === 'object')
  );
}

export function loadState(storage = window.localStorage) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw) return normaliseState(JSON.parse(raw));
    const legacy = storage.getItem(LEGACY_KEY);
    if (legacy) {
      const list = JSON.parse(legacy);
      if (isLegacyXcelPay(list)) return migrateLegacy(list);
    }
  } catch (e) {
    // Corrupt storage: start fresh rather than crash. The legacy key is left untouched.
    console.error('XcelPay: could not read saved data', e);
  }
  return emptyState;
}

export const BACKUP_KIND = 'xcelpay-backup';

export function makeBackup(state) {
  return { kind: BACKUP_KIND, version: 2, exportedAt: new Date().toISOString(), data: { ...state, meta: undefined } };
}

// Returns the state to restore, or throws an Error with a message fit to show the user.
export function readBackup(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    throw new Error('This file isn’t an XcelPay backup. Choose the .json file you downloaded from Settings.');
  }
  if (parsed && parsed.kind === BACKUP_KIND && Number(parsed.version) > 2) {
    throw new Error('This backup was made by a newer version of XcelPay. Reload the page to get the latest version, then try again.');
  }
  const data = parsed && parsed.kind === BACKUP_KIND ? parsed.data : null;
  if (!data || !Array.isArray(data.invoices) || !Array.isArray(data.clients) || typeof data.settings !== 'object') {
    throw new Error('This file isn’t an XcelPay backup. Choose the .json file you downloaded from Settings.');
  }
  return { state: normaliseState(data), exportedAt: parsed.exportedAt };
}

// Invoices and quotes live in separate lists; these helpers find a document in either.
const listKey = (doc) => (doc?.kind === 'quote' ? 'quotes' : 'invoices');
function findDoc(state, id) {
  return state.invoices.find((i) => i.id === id) || (state.quotes || []).find((q) => q.id === id) || null;
}
function updateDoc(state, id, fn) {
  const doc = findDoc(state, id);
  if (!doc) return state;
  const key = listKey(doc);
  return { ...state, [key]: (state[key] || []).map((d) => (d.id === id ? fn(d) : d)) };
}

function reducer(state, action) {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  switch (action.type) {
    case 'saveInvoice': {
      const inv = { ...action.invoice, updatedAt: now };
      const key = listKey(inv);
      const list = state[key] || [];
      const exists = list.some((i) => i.id === inv.id);
      return { ...state, [key]: exists ? list.map((i) => (i.id === inv.id ? inv : i)) : [...list, { ...inv, createdAt: now }] };
    }
    case 'deleteInvoice':
      return { ...state, invoices: state.invoices.filter((i) => i.id !== action.id), quotes: (state.quotes || []).filter((q) => q.id !== action.id) };
    case 'markSent':
      return updateDoc(state, action.id, (i) => ({ ...i, status: i.status === 'draft' ? 'sent' : i.status, sentAt: i.sentAt || now, updatedAt: now }));
    case 'redate':
      return updateDoc(state, action.id, (i) => ({ ...withIssueDate(i, action.issueDate), updatedAt: now }));
    case 'backedUp':
      return { ...state, meta: { ...(state.meta || {}), lastBackupAt: now } };
    case 'markPaid':
      // Records whatever is still owed as one payment.
      return updateDoc(state, action.id, (i) => {
        const { balance } = totals(i);
        const payments = [...(i.payments || [])];
        if (!payments.length && i.status === 'paid') return i;
        if (balance > 0) payments.push({ id: newId('pay'), date: action.date || today, amount: balance, note: '' });
        return { ...applyPayments(i, payments, now), updatedAt: now };
      });
    case 'addPayment':
      return updateDoc(state, action.id, (i) => ({ ...applyPayments(i, [...(i.payments || []), { id: newId('pay'), note: '', ...action.payment }], now), updatedAt: now }));
    case 'removePayment':
      return updateDoc(state, action.id, (i) => ({ ...applyPayments({ ...i, status: i.status === 'paid' ? 'sent' : i.status }, (i.payments || []).filter((p) => p.id !== action.paymentId), now), updatedAt: now }));
    case 'markUnpaid':
      return updateDoc(state, action.id, (i) => ({ ...i, status: 'sent', paidAt: null, payments: [], updatedAt: now }));
    case 'logReminder':
      return updateDoc(state, action.id, (i) => ({ ...i, reminders: [...(i.reminders || []), now], updatedAt: now }));
    case 'setQuoteStatus':
      return updateDoc(state, action.id, (q) => ({ ...q, status: action.status, decidedAt: ['accepted', 'declined'].includes(action.status) ? now : null, sentAt: q.sentAt || now, updatedAt: now }));
    case 'convertQuote': {
      const withInvoice = { ...state, invoices: [...state.invoices, { ...action.invoice, createdAt: now, updatedAt: now }] };
      return updateDoc(withInvoice, action.id, (q) => ({ ...q, status: 'accepted', decidedAt: q.decidedAt || now, sentAt: q.sentAt || now, convertedInvoiceId: action.invoice.id, updatedAt: now }));
    }
    case 'setRecurrence':
      return updateDoc(state, action.id, (i) => ({
        ...i,
        recurrence: action.every ? { every: action.every, next: action.next || addPeriod(i.issueDate, action.every), active: true } : null,
        updatedAt: now,
      }));
    case 'runRecurring': {
      if (!action.created.length && !action.updated.size) return state;
      const invoices = state.invoices.map((i) => action.updated.get(i.id) || i).concat(action.created.map((c) => ({ ...c, createdAt: now, updatedAt: now })));
      const notice = action.created.length ? { count: action.created.length, ids: action.created.map((c) => c.id), at: now } : state.meta?.recurringNotice;
      return { ...state, invoices, meta: { ...(state.meta || {}), recurringNotice: notice } };
    }
    case 'dismissNotice':
      return { ...state, meta: { ...(state.meta || {}), recurringNotice: null } };
    case 'saveClient': {
      const c = action.client;
      const exists = state.clients.some((x) => x.id === c.id);
      const clients = exists ? state.clients.map((x) => (x.id === c.id ? c : x)) : [...state.clients, { ...c, createdAt: now }];
      // Keep open documents' client details in step with the client record; paid invoices and decided quotes keep what was billed.
      const snap = { name: c.name, email: c.email, phone: c.phone, address: c.address, vatNumber: c.vatNumber };
      const sync = (list, keep) => (exists ? list.map((i) => (i.clientId === c.id && !keep(i) ? { ...i, client: snap } : i)) : list);
      return {
        ...state,
        clients,
        invoices: sync(state.invoices, (i) => i.status === 'paid'),
        quotes: sync(state.quotes || [], (q) => ['accepted', 'declined'].includes(q.status)),
      };
    }
    case 'deleteClient':
      return { ...state, clients: state.clients.filter((c) => c.id !== action.id) };
    case 'saveSettings':
      return { ...state, settings: action.settings };
    case 'replace':
      return action.state;
    default:
      return state;
  }
}

const StoreContext = createContext(null);

export function StoreProvider({ children, initialState, storage }) {
  const store = storage || window.localStorage;
  const [state, dispatch] = useReducer(reducer, undefined, () => initialState || loadState(store));
  const [saveError, setSaveError] = useState(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const json = JSON.stringify(state);
    try {
      // Skip identical writes: that also stops two open tabs echoing the same data back and forth.
      if (store.getItem(STORAGE_KEY) !== json) store.setItem(STORAGE_KEY, json);
      setSaveError(null);
    } catch (e) {
      console.error('XcelPay: could not save', e);
      setSaveError(e && (e.name === 'QuotaExceededError' || e.code === 22) ? 'full' : 'failed');
    }
  }, [state, store]);

  // Repeating invoices: when the app opens (and once an hour while it stays open), create the drafts that are due.
  const recurringKey = useMemo(
    () => state.invoices.filter((i) => i.recurrence?.every && i.recurrence.active !== false).map((i) => `${i.id}:${i.recurrence.next}`).join('|'),
    [state.invoices]
  );
  useEffect(() => {
    if (!recurringKey) return undefined;
    const run = () => {
      const { created, updated } = dueRecurring(stateRef.current.invoices, stateRef.current.settings.numberPrefix);
      if (created.length || updated.size) dispatch({ type: 'runRecurring', created, updated });
    };
    run();
    const t = setInterval(run, 60 * 60 * 1000);
    return () => clearInterval(t);
  }, [recurringKey]);

  // While changes can't be saved, closing or reloading the tab would lose them: ask first.
  useEffect(() => {
    if (!saveError) return undefined;
    const onLeave = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, [saveError]);

  // Another tab saved: take its data so this tab doesn't overwrite it on the next change.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== STORAGE_KEY || e.newValue == null) return;
      try {
        dispatch({ type: 'replace', state: normaliseState(JSON.parse(e.newValue)) });
      } catch (err) {
        console.error('XcelPay: could not read changes from another tab', err);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const value = useMemo(() => ({ state, dispatch, saveError }), [state, saveError]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}

export function newInvoice({ invoices, settings, clientId, clients, kind = 'invoice' }) {
  const today = isoDate();
  const quote = kind === 'quote';
  const termsDays = quote ? settings.defaultValidDays ?? 14 : settings.defaultTermsDays;
  const client = clients.find((c) => c.id === clientId);
  return {
    id: newId(quote ? 'quo' : 'inv'),
    kind: KIND[kind].kind,
    number: '',
    clientId: client ? client.id : null,
    client: client ? { name: client.name, email: client.email, phone: client.phone, address: client.address, vatNumber: client.vatNumber } : null,
    issueDate: today,
    termsDays,
    dueDate: dueDateFor(today, termsDays),
    items: [],
    discount: null,
    vatEnabled: settings.vatRegistered,
    vatRate: settings.vatRate,
    notes: quote ? settings.defaultQuoteNotes : settings.defaultNotes,
    status: 'draft',
    currency: settings.currency,
    sentAt: null,
    paidAt: null,
    payments: [],
    reminders: [],
    recurrence: null,
  };
}

export { termsLabel };
