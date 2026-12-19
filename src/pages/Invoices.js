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
import { displayStatus, summarise, totals, STATUS_LABEL, KIND, listOf, QUOTE_STATUSES } from '../lib/invoice';
import { downloadCsv } from '../lib/csv';
import { Card, Pill, EmptyState, useIsDesktop, PageTitle } from '../components/ui';
import { InvoiceCards, InvoiceTable, sortDocs } from '../components/InvoiceList';

const FILTERS = { invoice: ['all', 'draft', 'sent', 'paid', 'overdue'], quote: ['all', ...QUOTE_STATUSES] };
const SORT_KEYS = ['number', 'client', 'issued', 'due', 'status', 'amount'];

const EMPTY = {
  draft: { icon: EditOutlined, title: 'No drafts', body: 'Every invoice you started has been sent.', tone: 'draft' },
  sent: { icon: SendOutlined, title: 'Nothing waiting', body: 'No sent invoices are waiting for payment right now.', tone: 'sent' },
  paid: { icon: CheckRounded, title: 'No paid invoices yet', body: 'Invoices show up here once you mark them as paid.', tone: 'paid' },
  overdue: { icon: CheckRounded, title: 'Nothing overdue', body: 'Every invoice you have sent is paid or still within its terms.', tone: 'paid' },
  search: { icon: SearchRounded, title: 'No matches', body: 'No invoice matches that search. Try a client name or an invoice number.' },
};

function exportCsv(list, K) {
  const rows = [[K.Noun, 'Client', 'Email', 'Issued', K.dueLabel, 'Status', 'Currency', 'Subtotal', 'Discount', 'VAT', 'Total', ...(K.kind === 'invoice' ? ['Paid', 'Balance'] : [])]];
  list.forEach((i) => {
    const t = totals(i);
    rows.push([
      i.number, i.client?.name || '', i.client?.email || '', i.issueDate, i.dueDate, STATUS_LABEL[displayStatus(i)], i.currency,
      t.subtotal.toFixed(2), t.discount.toFixed(2), t.vat.toFixed(2), t.total.toFixed(2),
      ...(K.kind === 'invoice' ? [t.paid.toFixed(2), t.balance.toFixed(2)] : []),
    ]);
  });
  downloadCsv(rows, `xcelpay-${K.plural}`);
}

const QUOTE_EMPTY = {
  draft: { icon: EditOutlined, title: 'No draft quotes', body: 'Every quote you started has been sent.', tone: 'draft' },
  sent: { icon: SendOutlined, title: 'No open quotes', body: 'No sent quotes are waiting for an answer.', tone: 'sent' },
  accepted: { icon: CheckRounded, title: 'No accepted quotes yet', body: 'Quotes show up here once you mark them as accepted.', tone: 'paid' },
  declined: { icon: CheckRounded, title: 'No declined quotes', body: 'No client has turned down a quote.', tone: 'paid' },
  expired: { icon: CheckRounded, title: 'Nothing expired', body: 'Every open quote is still valid.', tone: 'paid' },
  search: { icon: SearchRounded, title: 'No matches', body: 'No quote matches that search. Try a client name or a quote number.' },
};

// On phones and tablets, Invoices and Quotes share one tab, with this switch at the top.
export function KindSwitch({ kind }) {
  const navigate = useNavigate();
  return (
    <Stack direction="row" spacing={1} role="group" aria-label="Show invoices or quotes">
      {[['invoice', 'Invoices', '/invoices'], ['quote', 'Quotes', '/quotes']].map(([k, label, to]) => (
        <Pill key={k} selected={kind === k} onClick={() => navigate(to)}>{label}</Pill>
      ))}
    </Stack>
  );
}

export default function Invoices({ kind = 'invoice' }) {
  const K = KIND[kind];
  const { state } = useStore();
  const { settings } = state;
  const invoices = listOf(state, kind);
  const filters = FILTERS[kind];
  const emptyText = kind === 'quote' ? QUOTE_EMPTY : EMPTY;
  const desktop = useIsDesktop();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const status = filters.includes(params.get('status')) ? params.get('status') : 'all';
  const sortKey = SORT_KEYS.includes(params.get('sort')) ? params.get('sort') : null;
  const sortDir = params.get('dir') === 'desc' ? 'desc' : 'asc';
  const onSort = (key) => {
    const next = new URLSearchParams(params);
    if (sortKey === key && sortDir === 'asc') next.set('dir', 'desc'); else next.delete('dir');
    if (sortKey === key && sortDir === 'desc') { next.delete('sort'); next.delete('dir'); } else next.set('sort', key);
    setParams(next, { replace: true });
  };
  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v && v !== 'all') next.set(k, v); else next.delete(k);
    setParams(next, { replace: true });
  };

  const sorted = useMemo(
    () => (desktop && sortKey ? sortDocs(invoices, sortKey, sortDir) : [...invoices].sort((a, b) => (b.issueDate || '').localeCompare(a.issueDate || '') || (b.number || '').localeCompare(a.number || ''))),
    [invoices, desktop, sortKey, sortDir]
  );
  const filtered = sorted.filter((i) => {
    if (status !== 'all' && displayStatus(i) !== status) return false;
    if (!q.trim()) return true;
    const n = q.trim().toLowerCase();
    return [i.number, i.client?.name, i.client?.email].some((v) => (v || '').toLowerCase().includes(n));
  });

  const search = (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, height: 48, px: 1.75, borderRadius: 3, bgcolor: '#fff', border: `1px solid ${tokens.line}`, width: desktop ? 360 : '100%', flexShrink: 0 }}>
      <SearchRounded sx={{ fontSize: 18, color: tokens.ink500 }} />
      <InputBase
        value={q}
        onChange={(e) => setParam('q', e.target.value)}
        placeholder={`Search client or ${K.noun} number`}
        inputProps={{ 'aria-label': `Search client or ${K.noun} number`, type: 'search' }}
        sx={{ flex: 1, fontSize: 15 }}
      />
    </Box>
  );
  const pills = (
    <Stack direction="row" spacing={1} sx={{ overflowX: 'auto', pb: desktop ? 0 : 0.5, scrollbarWidth: 'none' }} role="group" aria-label="Filter by status">
      {filters.map((f) => (
        <Pill key={f} selected={status === f} onClick={() => setParam('status', f)}>{f === 'all' ? 'All' : STATUS_LABEL[f]}</Pill>
      ))}
    </Stack>
  );

  const heading = desktop ? (
    <PageTitle
      title={<Typography variant="display">{K.Plural}</Typography>}
      sub={kind === 'quote'
        ? `${plural(invoices.length, 'quote')} · ${invoices.filter((x) => displayStatus(x) === 'sent').length} waiting for an answer`
        : `${plural(invoices.length, 'invoice')} · ${formatMoney(summarise(invoices, settings.currency).outstanding.amount, settings.currency)} outstanding`}
      actions={[
        invoices.length > 0 && <Button key="csv" variant="outlined" startIcon={<FileDownloadOutlined />} onClick={() => exportCsv(filtered, K)}>Export CSV</Button>,
        kind === 'quote' && <Button key="new" variant="contained" startIcon={<AddRounded />} onClick={() => navigate('/quotes/new')}>New quote</Button>,
      ].filter(Boolean)}
    />
  ) : (
    <Stack spacing={1.5}>
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Typography variant="h1">{K.Plural}</Typography>
        <Stack direction="row" spacing={0.5}>
          {invoices.length > 0 && (
            <Button variant="text" size="small" startIcon={<FileDownloadOutlined />} onClick={() => exportCsv(filtered, K)}>Export CSV</Button>
          )}
          {kind === 'quote' && <Button variant="contained" size="small" startIcon={<AddRounded />} onClick={() => navigate('/quotes/new')}>New quote</Button>}
        </Stack>
      </Stack>
      <KindSwitch kind={kind} />
    </Stack>
  );

  if (!invoices.length) {
    return (
      <Stack spacing={2}>
        {heading}
        <Card pad={desktop ? 5 : 2}>
          <EmptyState
            icon={DescriptionOutlined}
            title={`No ${K.plural} yet`}
            body={kind === 'quote' ? 'Send a quote first, then turn it into an invoice in one click when the client accepts.' : 'Create your first invoice in four short steps.'}
            action={<Button variant="contained" startIcon={<AddRounded />} onClick={() => navigate(`${K.base}/new`)}>New {K.noun}</Button>}
          />
        </Card>
      </Stack>
    );
  }

  const emptyCfg = q.trim() ? emptyText.search : emptyText[status];
  const empty = emptyCfg && (
    <Card pad={desktop ? 5 : 2}>
      <EmptyState
        icon={emptyCfg.icon}
        tone={emptyCfg.tone}
        title={emptyCfg.title}
        body={emptyCfg.body}
        action={<Button variant="text" onClick={() => setParams({}, { replace: true })}>Show all {K.plural}</Button>}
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
      {heading}
      {desktop ? <Stack direction="row" spacing={2} alignItems="center">{search}{pills}</Stack> : <>{search}{pills}</>}
      {!filtered.length ? empty : desktop ? (
        <InvoiceTable kind={kind} invoices={filtered} sort={sortKey ? { key: sortKey, dir: sortDir } : null} onSort={onSort} footer={`Showing ${filtered.length} of ${plural(invoices.length, K.noun)}`} />
      ) : (
        <Stack spacing={2.5}>
          {groups.map((g) => (
            <Stack key={g.key} spacing={1.5}>
              <Typography variant="overline" color="text.secondary">{g.key} · {plural(g.items.length, K.noun)}</Typography>
              <InvoiceCards invoices={g.items} />
            </Stack>
          ))}
        </Stack>
      )}
    </Stack>
  );
}
