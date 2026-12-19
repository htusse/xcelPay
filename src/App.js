import React, { useMemo } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import theme from './theme';
import { StoreProvider } from './lib/store';
import { NotifyProvider } from './components/Notify';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Invoices from './pages/Invoices';
import InvoiceEditor from './pages/InvoiceEditor';
import InvoiceView from './pages/InvoiceView';
import Clients from './pages/Clients';
import ClientDetail from './pages/ClientDetail';
import Settings from './pages/Settings';
import NotFound from './pages/NotFound';
import Reports from './pages/Reports';

// A data router is needed for the unsaved-changes guard (useBlocker).
export const routes = [
  {
    element: <Layout />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'invoices', element: <Invoices /> },
      { path: 'invoices/new', element: <InvoiceEditor /> },
      { path: 'invoices/:id', element: <InvoiceView /> },
      { path: 'invoices/:id/edit', element: <InvoiceEditor /> },
      { path: 'quotes', element: <Invoices key="quote" kind="quote" /> },
      { path: 'quotes/new', element: <InvoiceEditor key="quote" kind="quote" /> },
      { path: 'quotes/:id', element: <InvoiceView key="quote" kind="quote" /> },
      { path: 'quotes/:id/edit', element: <InvoiceEditor key="quote" kind="quote" /> },
      { path: 'reports', element: <Reports /> },
      { path: 'clients', element: <Clients /> },
      { path: 'clients/:id', element: <ClientDetail /> },
      { path: 'settings', element: <Settings /> },
      { path: '*', element: <NotFound /> },
    ],
  },
];

export default function App({ initialState, storage, router }) {
  // If the app is ever served from a sub-folder, PUBLIC_URL holds that prefix; at a site root it is empty.
  const appRouter = useMemo(
    () => router || createBrowserRouter(routes, { basename: process.env.PUBLIC_URL || undefined }),
    [router]
  );
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <StoreProvider initialState={initialState} storage={storage}>
        <NotifyProvider>
          <RouterProvider router={appRouter} />
        </NotifyProvider>
      </StoreProvider>
    </ThemeProvider>
  );
}
