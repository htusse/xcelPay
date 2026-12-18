import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from './App';
import { emptyState } from './lib/store';

const mem = () => { const d = {}; return { getItem: (k) => d[k] ?? null, setItem: (k, v) => { d[k] = v; } }; };
const renderAt = (path, state = emptyState) =>
  render(<App initialState={state} storage={mem()} Router={MemoryRouter} routerProps={{ initialEntries: [path] }} />);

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
