import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Box, Typography, Stack, Button, ButtonBase, InputBase } from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import PeopleOutlineRounded from '@mui/icons-material/PeopleOutlineRounded';
import { tokens } from '../theme';
import { useStore } from '../lib/store';
import { formatMoney, formatDate, plural } from '../lib/format';
import { totals, displayStatus } from '../lib/invoice';
import { Card, Avatar, EmptyState, useIsDesktop, PageTitle } from '../components/ui';
import { Table } from '../components/InvoiceList';
import ClientDialog from '../components/ClientDialog';

export function clientStats(clientId, invoices, currency) {
  const mine = invoices.filter((i) => i.clientId === clientId);
  const unpaid = mine.filter((i) => ['sent', 'overdue'].includes(displayStatus(i)));
  const overdue = unpaid.filter((i) => displayStatus(i) === 'overdue');
  const paid = mine.filter((i) => i.status === 'paid');
  const drafts = mine.filter((i) => i.status === 'draft');
  const inCur = (list) => list.filter((i) => (i.currency || currency) === currency);
  const sumOf = (list, k) => Math.round(inCur(list).reduce((s, i) => s + totals(i)[k], 0) * 100) / 100;
  const last = [...mine].sort((a, b) => (b.issueDate || '').localeCompare(a.issueDate || ''))[0];
  // Outstanding is what is still owed (after part-payments); paid to date counts every payment received.
  return { mine, unpaid, overdue, paid, drafts, outstanding: sumOf(unpaid, 'balance'), overdueAmount: sumOf(overdue, 'balance'), paidAmount: sumOf(mine, 'paid'), last };
}

function subline(st, currency) {
  if (!st.mine.length) return { text: 'No invoices yet' };
  if (st.drafts.length === st.mine.length) return { text: plural(st.drafts.length, 'draft') };
  if (st.overdue.length) return { text: `${plural(st.mine.length, 'invoice')} · ${st.overdue.length} overdue`, color: tokens.status.overdue.fg };
  if (st.unpaid.length) return { text: `${plural(st.mine.length, 'invoice')} · ${formatMoney(st.outstanding, currency)} outstanding` };
  return { text: `${plural(st.mine.length, 'invoice')} · all paid` };
}

export default function Clients() {
  const { state } = useStore();
  const { clients, invoices, settings } = state;
  const desktop = useIsDesktop();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    if (params.get('add') === '1') { setAdding(true); setParams({}, { replace: true }); }
  }, [params, setParams]);
  const cur = settings.currency;
  const list = clients
    .filter((c) => !q.trim() || [c.name, c.email].some((v) => (v || '').toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => a.name.localeCompare(b.name));

  const addBtn = <Button variant="contained" startIcon={<AddRounded />} onClick={() => setAdding(true)} size={desktop ? 'medium' : 'small'} aria-label="Add client">{desktop ? 'Add client' : 'Add'}</Button>;
  const dialog = <ClientDialog open={adding} onClose={() => setAdding(false)} onSaved={(c) => navigate(`/clients/${c.id}`)} />;

  if (!clients.length) {
    return (
      <Stack spacing={2}>
        {desktop ? <PageTitle title={<Typography variant="display">Clients</Typography>} sub="No clients yet" actions={addBtn} /> : <Typography variant="h1">Clients</Typography>}
        <Card pad={desktop ? 5 : 2}>
          <EmptyState
            icon={PeopleOutlineRounded}
            title="No clients yet"
            body="Add a client once and reuse their details on every invoice."
            action={<Button variant="contained" startIcon={<AddRounded />} onClick={() => setAdding(true)}>Add client</Button>}
          />
        </Card>
        {dialog}
      </Stack>
    );
  }

  const search = (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, height: 48, px: 1.75, borderRadius: 3, bgcolor: '#fff', border: `1px solid ${tokens.line}`, width: desktop ? 360 : '100%' }}>
      <SearchRounded sx={{ fontSize: 18, color: tokens.ink500 }} />
      <InputBase value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search clients" inputProps={{ 'aria-label': 'Search clients', type: 'search' }} sx={{ flex: 1, fontSize: 15 }} />
    </Box>
  );

  return (
    <Stack spacing={desktop ? 3 : 2}>
      {desktop ? (
        <PageTitle title={<Typography variant="display">Clients</Typography>} sub={plural(clients.length, 'client')} actions={addBtn} />
      ) : (
        <Stack direction="row" justifyContent="space-between" alignItems="center"><Typography variant="h1">Clients</Typography>{addBtn}</Stack>
      )}
      {search}
      {!list.length ? (
        <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>No client matches “{q}”.</Typography>
      ) : desktop ? (
        <Table
          ariaLabel="Clients"
          columns={[
            { key: 'client', label: 'Client' },
            { key: 'count', label: 'Invoices', width: 110 },
            { key: 'last', label: 'Last invoice', width: 150 },
            { key: 'out', label: 'Outstanding', width: 170, align: 'right' },
            { key: 'go', label: '', srLabel: 'Open', width: 24, align: 'right' },
          ]}
          rows={list.map((c) => {
            const st = clientStats(c.id, invoices, cur);
            return {
              key: c.id,
              id: c.id,
              label: `${c.name}, ${formatMoney(st.outstanding, cur)} outstanding`,
              cells: {
                client: (
                  <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
                    <Avatar name={c.name} size={36} />
                    <Box sx={{ minWidth: 0 }}>
                      <Typography noWrap sx={{ fontSize: 14, fontWeight: 600 }}>{c.name}</Typography>
                      <Typography noWrap sx={{ fontSize: 13, color: 'text.secondary' }}>{c.email}</Typography>
                    </Box>
                  </Stack>
                ),
                count: <Typography sx={{ fontSize: 14, color: tokens.ink700 }}>{st.drafts.length === st.mine.length && st.mine.length ? plural(st.drafts.length, 'draft') : st.mine.length}</Typography>,
                last: <Typography sx={{ fontSize: 14, color: tokens.ink700 }}>{st.last ? formatDate(st.last.issueDate) : '—'}</Typography>,
                out: (
                  <Typography sx={{ fontSize: 14, fontWeight: 600, color: st.overdue.length ? tokens.status.overdue.fg : st.outstanding ? 'text.primary' : 'text.secondary' }}>
                    {formatMoney(st.outstanding, cur)}
                  </Typography>
                ),
                go: <ChevronRightRounded sx={{ color: tokens.ink300 }} />,
              },
            };
          })}
          onRowClick={(r) => navigate(`/clients/${r.id}`)}
        />
      ) : (
        <Box sx={{ borderRadius: 4, bgcolor: '#fff', border: `1px solid ${tokens.line}`, overflow: 'hidden' }}>
          {list.map((c, i) => {
            const sub = subline(clientStats(c.id, invoices, cur), cur);
            return (
              <ButtonBase
                key={c.id}
                onClick={() => navigate(`/clients/${c.id}`)}
                sx={{ width: '100%', justifyContent: 'flex-start', gap: 1.5, px: 2, py: 1.75, textAlign: 'left', fontFamily: 'inherit', borderTop: i ? `1px solid ${tokens.line}` : 'none' }}
              >
                <Avatar name={c.name} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography noWrap sx={{ fontSize: 15, fontWeight: 600 }}>{c.name}</Typography>
                  <Typography noWrap sx={{ fontSize: 13, color: sub.color || 'text.secondary' }}>{sub.text}</Typography>
                </Box>
                <ChevronRightRounded sx={{ color: tokens.ink300 }} />
              </ButtonBase>
            );
          })}
        </Box>
      )}
      {dialog}
    </Stack>
  );
}
