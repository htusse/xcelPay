import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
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

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="invoices" element={<Invoices />} />
        <Route path="invoices/new" element={<InvoiceEditor />} />
        <Route path="invoices/:id" element={<InvoiceView />} />
        <Route path="invoices/:id/edit" element={<InvoiceEditor />} />
        <Route path="clients" element={<Clients />} />
        <Route path="clients/:id" element={<ClientDetail />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

// On GitHub Pages the app lives under /xcelPay, so routes need that prefix (PUBLIC_URL is "" locally).
const defaultRouterProps = { basename: process.env.PUBLIC_URL || undefined };

export default function App({ initialState, storage, Router = BrowserRouter, routerProps = defaultRouterProps }) {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <StoreProvider initialState={initialState} storage={storage}>
        <NotifyProvider>
          <Router {...routerProps}>
            <AppRoutes />
          </Router>
        </NotifyProvider>
      </StoreProvider>
    </ThemeProvider>
  );
}
