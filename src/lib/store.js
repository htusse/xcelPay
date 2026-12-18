import React, { createContext, useContext, useEffect, useMemo, useReducer } from 'react';
import { newId, dueDateFor, termsLabel } from './invoice';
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
  bank: { bank: '', holder: '', account: '', branch: '' },
  defaultNotes: 'Thank you for your business. Please use the invoice number as your payment reference.',
};

export const emptyState = { version: 2, invoices: [], clients: [], settings: defaultSettings };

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
  return { version: 2, invoices, clients, settings };
}

export function loadState(storage = window.localStorage) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...emptyState,
        ...parsed,
        settings: {
          ...defaultSettings,
          ...parsed.settings,
          company: { ...defaultSettings.company, ...(parsed.settings?.company || {}) },
          bank: { ...defaultSettings.bank, ...(parsed.settings?.bank || {}) },
        },
      };
    }
    const legacy = storage.getItem(LEGACY_KEY);
    if (legacy) {
      const list = JSON.parse(legacy);
      if (Array.isArray(list) && list.length) return migrateLegacy(list);
    }
  } catch (e) {
    // Corrupt storage: start fresh rather than crash. The legacy key is left untouched.
    console.error('XcelPay: could not read saved data', e);
  }
  return emptyState;
}

function reducer(state, action) {
  const now = new Date().toISOString();
  switch (action.type) {
    case 'saveInvoice': {
      const inv = { ...action.invoice, updatedAt: now };
      const exists = state.invoices.some((i) => i.id === inv.id);
      return {
        ...state,
        invoices: exists ? state.invoices.map((i) => (i.id === inv.id ? inv : i)) : [...state.invoices, { ...inv, createdAt: now }],
      };
    }
    case 'deleteInvoice':
      return { ...state, invoices: state.invoices.filter((i) => i.id !== action.id) };
    case 'markSent':
      return {
        ...state,
        invoices: state.invoices.map((i) =>
          i.id === action.id ? { ...i, status: i.status === 'paid' ? 'paid' : 'sent', sentAt: i.sentAt || now, updatedAt: now } : i
        ),
      };
    case 'markPaid':
      return {
        ...state,
        invoices: state.invoices.map((i) => (i.id === action.id ? { ...i, status: 'paid', paidAt: action.date || now, updatedAt: now } : i)),
      };
    case 'markUnpaid':
      return {
        ...state,
        invoices: state.invoices.map((i) => (i.id === action.id ? { ...i, status: 'sent', paidAt: null, updatedAt: now } : i)),
      };
    case 'logReminder':
      return {
        ...state,
        invoices: state.invoices.map((i) => (i.id === action.id ? { ...i, reminders: [...(i.reminders || []), now], updatedAt: now } : i)),
      };
    case 'saveClient': {
      const c = action.client;
      const exists = state.clients.some((x) => x.id === c.id);
      const clients = exists ? state.clients.map((x) => (x.id === c.id ? c : x)) : [...state.clients, { ...c, createdAt: now }];
      // Keep unpaid invoices' client details in step with the client record; paid ones keep what was billed.
      const invoices = exists
        ? state.invoices.map((i) =>
            i.clientId === c.id && i.status !== 'paid'
              ? { ...i, client: { name: c.name, email: c.email, phone: c.phone, address: c.address, vatNumber: c.vatNumber } }
              : i
          )
        : state.invoices;
      return { ...state, clients, invoices };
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
  const [state, dispatch] = useReducer(reducer, undefined, () => initialState || loadState(storage));
  useEffect(() => {
    try {
      (storage || window.localStorage).setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.error('XcelPay: could not save', e);
    }
  }, [state, storage]);
  const value = useMemo(() => ({ state, dispatch }), [state]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}

export function newInvoice({ invoices, settings, clientId, clients }) {
  const today = isoDate();
  const termsDays = settings.defaultTermsDays;
  const client = clients.find((c) => c.id === clientId);
  return {
    id: newId('inv'),
    number: '',
    clientId: client ? client.id : null,
    client: client ? { name: client.name, email: client.email, phone: client.phone, address: client.address, vatNumber: client.vatNumber } : null,
    issueDate: today,
    termsDays,
    dueDate: dueDateFor(today, termsDays),
    items: [],
    vatEnabled: settings.vatRegistered,
    vatRate: settings.vatRate,
    notes: settings.defaultNotes,
    status: 'draft',
    currency: settings.currency,
    sentAt: null,
    paidAt: null,
    reminders: [],
  };
}

export { termsLabel };
