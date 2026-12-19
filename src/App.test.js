import { render, screen, fireEvent, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router-dom';
import App, { routes } from './App';
import { emptyState } from './lib/store';

const mem = () => { const d = {}; return { getItem: (k) => d[k] ?? null, setItem: (k, v) => { d[k] = v; } }; };
const renderAt = (path, state = emptyState) =>
  render(<App initialState={state} storage={mem()} router={createMemoryRouter(routes, { initialEntries: [path] })} />);

test('first run shows the empty dashboard with a setup checklist', () => {
  renderAt('/');
  expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'No invoices yet' })).toBeInTheDocument();
  expect(screen.getByText('Add your company details')).toBeInTheDocument();
  expect(screen.getAllByText('R 0,00').length).toBeGreaterThan(0);
});

test('creating an invoice walks through four steps and validates each one', () => {
  const state = {
    ...emptyState,
    clients: [{ id: 'c1', name: 'Karoo Coffee Roasters', email: 'accounts@karoocoffee.example', phone: '', address: '', vatNumber: '' }],
  };
  renderAt('/invoices/new', state);
  fireEvent.click(screen.getByRole('button', { name: 'Next: Items' }));
  expect(screen.getByText('Choose a client, or add a new one')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('radio', { name: /Karoo Coffee Roasters/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Next: Items' }));
  expect(screen.getByRole('heading', { name: 'What are you billing for?' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Next: Terms' }));
  expect(screen.getByText('Add at least one line item')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Add line item/ }));
  fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Website design' } });
  fireEvent.change(screen.getByLabelText('Unit price (ZAR)'), { target: { value: '12000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Next: Terms' }));
  expect(screen.getByRole('heading', { name: 'Dates and terms' })).toBeInTheDocument();
  expect(screen.getByLabelText('Charge VAT')).not.toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: 'Next: Review' }));
  const review = screen.getByRole('heading', { name: 'Check and send' }).parentElement;
  expect(within(review).getAllByText('R 12 000,00').length).toBeGreaterThan(0);
  expect(within(review).getByText('Not charged')).toBeInTheDocument();
});

test('VAT number is only asked for when VAT is switched on', () => {
  renderAt('/settings');
  expect(screen.queryByLabelText('VAT number')).not.toBeInTheDocument();
  fireEvent.click(screen.getByLabelText('My company is VAT registered'));
  expect(screen.getByLabelText('VAT number')).toBeInTheDocument();
});

const sentState = () => ({
  ...emptyState,
  clients: [{ id: 'c1', name: 'Karoo Coffee Roasters', email: 'accounts@karoocoffee.example', phone: '', address: '', vatNumber: '' }],
  invoices: [{
    id: 'i1', number: 'INV-26-0001', clientId: 'c1', client: { name: 'Karoo Coffee Roasters', email: 'accounts@karoocoffee.example' },
    issueDate: '2026-12-01', termsDays: 15, dueDate: '2026-12-16', items: [{ id: 'a', description: 'Design', quantity: 1, unitPrice: 1000 }],
    vatEnabled: false, vatRate: 15, notes: '', status: 'sent', currency: 'ZAR', sentAt: '2026-12-01T08:00:00Z', reminders: [],
  }],
});

test('saving a sent invoice from the header still validates it', () => {
  renderAt('/invoices/i1/edit', sentState());
  fireEvent.click(screen.getByRole('button', { name: 'Remove Design' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(screen.getByText('Add at least one line item')).toBeInTheDocument();
});

test('an ambiguous price is flagged instead of saved', () => {
  renderAt('/invoices/i1/edit', sentState());
  fireEvent.change(screen.getByLabelText('Unit price (ZAR)'), { target: { value: '12,000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Next: Terms' }));
  expect(screen.getByRole('alert')).toHaveTextContent(/Did you mean/);
});

test('leaving the editor with unsaved changes asks first', async () => {
  renderAt('/invoices/i1/edit', sentState());
  fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Design and build' } });
  fireEvent.click(screen.getByRole('link', { name: 'Clients' }));
  expect(await screen.findByRole('heading', { name: 'Discard your changes?' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
  expect(screen.getByLabelText('Description')).toHaveValue('Design and build');
});

test('settings offers a backup and asks before leaving unsaved changes', async () => {
  renderAt('/settings');
  expect(screen.getByRole('button', { name: 'Download backup' })).toBeInTheDocument();
  expect(screen.getByText('Last backup: never')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Company name'), { target: { value: 'Xcellence Tech' } });
  fireEvent.click(screen.getByRole('link', { name: 'Invoices' }));
  expect(await screen.findByRole('heading', { name: 'Leave without saving?' })).toBeInTheDocument();
});

test('a full browser storage shows a warning instead of failing silently', () => {
  const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
  const full = { getItem: () => null, setItem: () => { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; } };
  render(<App initialState={emptyState} storage={full} router={createMemoryRouter(routes, { initialEntries: ['/'] })} />);
  expect(screen.getByRole('alert')).toHaveTextContent(/storage is full/);
  spy.mockRestore();
});

test('an incomplete draft offers "Finish invoice" instead of sending', () => {
  const state = { ...emptyState, invoices: [{ id: 'd1', number: 'INV-26-0002', clientId: null, client: null, issueDate: '2026-12-10', termsDays: 15, dueDate: '2026-12-25', items: [], vatEnabled: false, vatRate: 15, notes: '', status: 'draft', currency: 'ZAR', reminders: [] }] };
  renderAt('/invoices/d1', state);
  expect(screen.getByText(/isn’t ready to send yet: choose a client and add at least one line item/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Finish invoice' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Send invoice' })).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'No client yet' })).not.toBeInTheDocument();
});

test('table rows open with the keyboard', async () => {
  renderAt('/invoices', sentState());
  const row = screen.getByRole('row', { name: /INV-26-0001, Karoo Coffee Roasters/ });
  row.focus();
  fireEvent.keyDown(row, { key: 'Enter' });
  expect(await screen.findByRole('heading', { name: 'INV-26-0001' })).toBeInTheDocument();
});

test('settings dropdowns are named for screen readers', () => {
  renderAt('/settings');
  expect(screen.getByRole('combobox', { name: /Currency/ })).toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: /Payment terms/ })).toBeInTheDocument();
});

test('the dashboard lists amounts owed in other currencies', () => {
  const s = sentState();
  s.invoices.push({ ...s.invoices[0], id: 'u1', number: 'INV-25-0007', currency: 'USD', items: [{ id: 'b', description: 'Old work', quantity: 2, unitPrice: 250 }] });
  renderAt('/', s);
  expect(screen.getByText(/Also outstanding in other currencies/)).toHaveTextContent(/US\$\s?500,00 \(1 invoice\)/);
});

test('deleting a client asks first', () => {
  const s = sentState();
  s.clients.push({ id: 'c9', name: 'Spare Client', email: 'x@spare.example', phone: '', address: '', vatNumber: '' });
  renderAt('/clients/c9', s);
  fireEvent.click(screen.getByRole('button', { name: 'Delete client' }));
  const dialog = screen.getByRole('dialog');
  expect(within(dialog).getByText('Delete Spare Client?')).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  expect(screen.getByText('Spare Client', { selector: 'h1' })).toBeInTheDocument();
});

test('editing a paid invoice says it is already paid', () => {
  const s = sentState();
  s.invoices[0] = { ...s.invoices[0], status: 'paid', paidAt: '2026-12-10T08:00:00Z' };
  renderAt('/invoices/i1/edit', s);
  expect(screen.getByText(/This invoice is marked as paid/)).toBeInTheDocument();
});

test('recent items can be added on desktop', () => {
  const s = sentState();
  renderAt('/invoices/new?client=c1&step=1', s);
  fireEvent.click(screen.getByRole('button', { name: /^Design · R/ }));
  expect(screen.getByDisplayValue('Design')).toBeInTheDocument();
  expect(screen.getByDisplayValue('1000')).toBeInTheDocument();
});

test('an unknown address shows a not-found page', () => {
  renderAt('/no-such-page');
  expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Go to the dashboard' })).toHaveAttribute('href', '/');
});
