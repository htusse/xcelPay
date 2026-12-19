import React, { createContext, useContext, useEffect, useMemo, useReducer, useState } from 'react';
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

// Fills in anything missing so older saves, backups and partial data all load safely.
export function normaliseState(parsed) {
  return {
    ...emptyState,
    ...parsed,
    invoices: Array.isArray(parsed?.invoices) ? parsed.invoices : [],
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
    case 'redate':
      return {
        ...state,
        invoices: state.invoices.map((i) =>
          i.id === action.id ? { ...i, issueDate: action.issueDate, dueDate: dueDateFor(action.issueDate, i.termsDays), updatedAt: now } : i
        ),
      };
    case 'backedUp':
      return { ...state, meta: { ...(state.meta || {}), lastBackupAt: now } };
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
  const store = storage || window.localStorage;
  const [state, dispatch] = useReducer(reducer, undefined, () => initialState || loadState(store));
  const [saveError, setSaveError] = useState(null);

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
