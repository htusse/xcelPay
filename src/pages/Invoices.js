import React, { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Box, Typography, Stack, Button, InputBase } from '@mui/material';
import SearchRounded from '@mui/icons-material/SearchRounded';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import AddRounded from '@mui/icons-material/AddRounded';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import CheckRounded from '@mui/icons-material/CheckRounded';
import SendOutlined from '@mui/icons-material/SendOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import { format } from 'date-fns';
import { tokens } from '../theme';
import { useStore } from '../lib/store';
import { formatMoney, plural, toDate } from '../lib/format';
import { displayStatus, summarise, totals, STATUS_LABEL } from '../lib/invoice';
import { Card, Pill, EmptyState, useIsDesktop, PageTitle } from '../components/ui';
import { InvoiceCards, InvoiceTable } from '../components/InvoiceList';

const FILTERS = ['all', 'draft', 'sent', 'paid', 'overdue'];

const EMPTY = {
  draft: { icon: EditOutlined, title: 'No drafts', body: 'Every invoice you started has been sent.', tone: 'draft' },
  sent: { icon: SendOutlined, title: 'Nothing waiting', body: 'No sent invoices are waiting for payment right now.', tone: 'sent' },
  paid: { icon: CheckRounded, title: 'No paid invoices yet', body: 'Invoices show up here once you mark them as paid.', tone: 'paid' },
  overdue: { icon: CheckRounded, title: 'Nothing overdue', body: 'Every invoice you have sent is paid or still within its terms.', tone: 'paid' },
  search: { icon: SearchRounded, title: 'No matches', body: 'No invoice matches that search. Try a client name or an invoice number.' },
};

function exportCsv(list) {
  const rows = [['Invoice', 'Client', 'Email', 'Issued', 'Due', 'Status', 'Currency', 'Subtotal', 'VAT', 'Total']];
  list.forEach((i) => {
    const t = totals(i);
    rows.push([i.number, i.client?.name || '', i.client?.email || '', i.issueDate, i.dueDate, STATUS_LABEL[displayStatus(i)], i.currency, t.subtotal.toFixed(2), t.vat.toFixed(2), t.total.toFixed(2)]);
  });
  // A cell starting with = + - @ (or a tab/return) runs as a formula in Excel or Sheets, so prefix it with '.
  const cell = (c) => {
    const v = String(c ?? '');
    return `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  };
  const csv = rows.map((r) => r.map(cell).join(',')).join('\r\n');
  // The byte-order mark tells Excel the file is UTF-8, so names like "Söhne" show correctly.
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `xcelpay-invoices-${format(new Date(), 'yyyy-MM-dd')}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Invoices() {
  const { state } = useStore();
  const { invoices, settings } = state;
  const desktop = useIsDesktop();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const status = FILTERS.includes(params.get('status')) ? params.get('status') : 'all';
  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v && v !== 'all') next.set(k, v); else next.delete(k);
    setParams(next, { replace: true });
  };

  const sorted = useMemo(
    () => [...invoices].sort((a, b) => (b.issueDate || '').localeCompare(a.issueDate || '') || (b.number || '').localeCompare(a.number || '')),
    [invoices]
  );
  const filtered = sorted.filter((i) => {
    if (status !== 'all' && displayStatus(i) !== status) return false;
    if (!q.trim()) return true;
    const n = q.trim().toLowerCase();
    return [i.number, i.client?.name, i.client?.email].some((v) => (v || '').toLowerCase().includes(n));
  });
  const sum = summarise(invoices, settings.currency);

  const search = (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, height: 48, px: 1.75, borderRadius: 3, bgcolor: '#fff', border: `1px solid ${tokens.line}`, width: desktop ? 360 : '100%', flexShrink: 0 }}>
      <SearchRounded sx={{ fontSize: 18, color: tokens.ink500 }} />
      <InputBase
        value={q}
        onChange={(e) => setParam('q', e.target.value)}
        placeholder="Search client or invoice number"
        inputProps={{ 'aria-label': 'Search client or invoice number', type: 'search' }}
        sx={{ flex: 1, fontSize: 15 }}
      />
    </Box>
  );
  const pills = (
    <Stack direction="row" spacing={1} sx={{ overflowX: 'auto', pb: desktop ? 0 : 0.5, scrollbarWidth: 'none' }} role="group" aria-label="Filter by status">
      {FILTERS.map((f) => (
        <Pill key={f} selected={status === f} onClick={() => setParam('status', f)}>{f === 'all' ? 'All' : STATUS_LABEL[f]}</Pill>
      ))}
    </Stack>
  );

  if (!invoices.length) {
    return (
      <Stack spacing={2}>
        <Typography variant={desktop ? 'display' : 'h1'}>Invoices</Typography>
        <Card pad={desktop ? 5 : 2}>
          <EmptyState
            icon={DescriptionOutlined}
            title="No invoices yet"
            body="Create your first invoice in four short steps."
            action={<Button variant="contained" startIcon={<AddRounded />} onClick={() => navigate('/invoices/new')}>New invoice</Button>}
          />
        </Card>
      </Stack>
    );
  }

  const emptyCfg = q.trim() ? EMPTY.search : EMPTY[status];
  const empty = emptyCfg && (
    <Card pad={desktop ? 5 : 2}>
      <EmptyState
        icon={emptyCfg.icon}
        tone={emptyCfg.tone}
        title={emptyCfg.title}
        body={emptyCfg.body}
        action={<Button variant="text" onClick={() => setParams({}, { replace: true })}>Show all invoices</Button>}
      />
    </Card>
  );

  // Mobile groups cards by month, as in the Figma list.
  const groups = [];
  filtered.forEach((i) => {
    const d = toDate(i.issueDate);
    const key = d ? format(d, 'MMMM yyyy') : 'No date';
    const g = groups.find((x) => x.key === key);
    if (g) g.items.push(i); else groups.push({ key, items: [i] });
  });

  return (
    <Stack spacing={desktop ? 3 : 2}>
      {desktop ? (
        <PageTitle
          title={<Typography variant="display">Invoices</Typography>}
          sub={`${plural(invoices.length, 'invoice')} · ${formatMoney(sum.outstanding.amount, settings.currency)} outstanding`}
          actions={<Button variant="outlined" startIcon={<FileDownloadOutlined />} onClick={() => exportCsv(filtered)}>Export CSV</Button>}
        />
      ) : (
        <Stack direction="row" alignItems="center" justifyContent="space-between">
          <Typography variant="h1">Invoices</Typography>
          {invoices.length > 0 && (
            <Button variant="text" size="small" startIcon={<FileDownloadOutlined />} onClick={() => exportCsv(filtered)}>Export CSV</Button>
          )}
        </Stack>
      )}
      {desktop ? <Stack direction="row" spacing={2} alignItems="center">{search}{pills}</Stack> : <>{search}{pills}</>}
      {!filtered.length ? empty : desktop ? (
        <InvoiceTable invoices={filtered} footer={`Showing ${filtered.length} of ${invoices.length} invoices`} />
      ) : (
        <Stack spacing={2.5}>
          {groups.map((g) => (
            <Stack key={g.key} spacing={1.5}>
              <Typography variant="overline" color="text.secondary">{g.key} · {plural(g.items.length, 'invoice')}</Typography>
              <InvoiceCards invoices={g.items} />
            </Stack>
          ))}
        </Stack>
      )}
    </Stack>
  );
}
