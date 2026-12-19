import React, { useState } from 'react';
import { useNavigate, useParams, Link as RouterLink } from 'react-router-dom';
import { Box, Typography, Stack, Button, IconButton, Link } from '@mui/material';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import AddRounded from '@mui/icons-material/AddRounded';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import { tokens } from '../theme';
import { useStore } from '../lib/store';
import { formatMoney, plural } from '../lib/format';
import { Card, Avatar, HeroStat, Stat, SectionHeader, KV, EmptyState, Sheet, useIsDesktop, useIsWide } from '../components/ui';
import { InvoiceCards, InvoiceTable } from '../components/InvoiceList';
import ClientDialog from '../components/ClientDialog';
import { dangerSx } from '../components/ConfirmDelete';
import { clientStats } from './Clients';
import { OtherCurrencies } from './Dashboard';
import { useNotify } from '../components/Notify';

export default function ClientDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const desktop = useIsDesktop();
  const wide = useIsWide();
  const notify = useNotify();
  const { state, dispatch } = useStore();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const client = state.clients.find((c) => c.id === id);
  if (!client) {
    return (
      <Stack spacing={2}>
        <Typography variant="h1">Client not found</Typography>
        <Button variant="contained" onClick={() => navigate('/clients')} sx={{ alignSelf: 'flex-start' }}>Back to clients</Button>
      </Stack>
    );
  }
  const cur = state.settings.currency;
  const st = clientStats(client.id, state.invoices, cur);
  const list = [...st.mine].sort((a, b) => (b.issueDate || '').localeCompare(a.issueDate || ''));
  const quotes = (state.quotes || []).filter((q) => q.clientId === client.id).sort((a, b) => (b.issueDate || '').localeCompare(a.issueDate || ''));
  const newInvoice = () => navigate(`/invoices/new?client=${client.id}`);
  const remove = () => {
    dispatch({ type: 'deleteClient', id: client.id });
    notify(`${client.name} deleted`);
    navigate('/clients');
  };

  const confirmDelete = (
    <Sheet
      open={confirming}
      onClose={() => setConfirming(false)}
      title={`Delete ${client.name}?`}
      actions={[
        <Button key="c" variant="outlined" fullWidth onClick={() => setConfirming(false)}>Cancel</Button>,
        <Button key="d" fullWidth onClick={remove} sx={dangerSx}>Delete client</Button>,
      ]}
    >
      <Typography sx={{ color: tokens.ink700 }}>Their contact details will be removed. This can’t be undone.</Typography>
    </Sheet>
  );

  const details = (
    <Card gap={1.75}>
      {desktop && <KV k="Email" v={client.email} wrap />}
      <KV k="Phone" v={client.phone || 'Not provided'} muted={!client.phone} />
      <KV k="Address" v={client.address || 'Not provided'} muted={!client.address} wrap />
      <KV k="VAT number" v={client.vatNumber || 'Not provided'} muted={!client.vatNumber} />
      {!st.mine.length && !quotes.length && (
        <Button variant="text" startIcon={<DeleteOutlineRounded />} onClick={() => setConfirming(true)} sx={{ alignSelf: 'flex-start', color: tokens.status.overdue.fg, px: 0 }}>
          Delete client
        </Button>
      )}
    </Card>
  );
  const invoicesBlock = list.length ? (
    desktop ? <InvoiceTable invoices={list} hideClient /> : <InvoiceCards invoices={list} />
  ) : (
    <Card>
      <EmptyState icon={DescriptionOutlined} title="No invoices yet" body={`Create the first invoice for ${client.name}.`} action={<Button variant="contained" startIcon={<AddRounded />} onClick={newInvoice}>New invoice</Button>} />
    </Card>
  );
  const quotesBlock = quotes.length > 0 && (
    <Stack spacing={1.5}>
      <SectionHeader title="Quotes" />
      {desktop ? <InvoiceTable kind="quote" invoices={quotes} hideClient /> : <InvoiceCards invoices={quotes} />}
    </Stack>
  );
  const outSub = st.overdue.length
    ? `${st.unpaid.length} unpaid · ${formatMoney(st.overdueAmount, cur)} overdue`
    : `${plural(st.unpaid.length, 'unpaid invoice')}`;

  if (desktop) {
    return (
      <Stack spacing={3}>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-end">
          <Stack spacing={1}>
            <Link component={RouterLink} to="/clients" underline="hover" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, fontSize: 14, fontWeight: 500, color: 'text.secondary' }}>
              <ChevronLeftRounded sx={{ fontSize: 18 }} /> Clients
            </Link>
            <Stack direction="row" spacing={2} alignItems="center">
              <Avatar name={client.name} size={56} />
              <Typography variant="display">{client.name}</Typography>
            </Stack>
          </Stack>
          <Stack direction="row" spacing={1.5}>
            <Button variant="outlined" startIcon={<EditOutlined />} onClick={() => setEditing(true)}>Edit client</Button>
            <Button variant="outlined" startIcon={<AddRounded />} onClick={() => navigate(`/quotes/new?client=${client.id}`)}>New quote</Button>
            <Button variant="contained" startIcon={<AddRounded />} onClick={newInvoice}>New invoice</Button>
          </Stack>
        </Stack>
        <Stack direction="row" spacing={2}>
          <HeroStat amount={formatMoney(st.outstanding, cur)} sub={outSub} />
          <Stat label="Overdue" amount={formatMoney(st.overdueAmount, cur)} sub={st.overdue.length ? plural(st.overdue.length, 'invoice') : 'Nothing overdue'} icon={ErrorOutlineRounded} tone={st.overdue.length ? 'overdue' : 'draft'} />
          <Stat label="Paid to date" amount={formatMoney(st.paidAmount, cur)} sub={st.paid.length ? plural(st.paid.length, 'invoice') : 'No payments yet'} icon={CheckRounded} tone={st.paid.length ? 'paid' : 'draft'} />
        </Stack>
        <OtherCurrencies invoices={st.mine} currency={cur} />
        <Stack direction={wide ? 'row' : 'column'} spacing={3} alignItems={wide ? 'flex-start' : 'stretch'}>
          <Stack spacing={1.5} sx={{ flex: 1, minWidth: 0 }}>
            <SectionHeader title="Invoices" />
            {invoicesBlock}
            {quotesBlock}
          </Stack>
          <Stack spacing={1.5} sx={{ width: wide ? 360 : 'auto', flexShrink: 0 }}>
            <SectionHeader title="Details" />
            {details}
          </Stack>
        </Stack>
        <ClientDialog open={editing} client={client} onClose={() => setEditing(false)} />
        {confirmDelete}
      </Stack>
    );
  }

  return (
    <Box sx={{ mx: -2.5, mt: -2.5 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: 1.5, py: 1 }}>
        <IconButton aria-label="Back to clients" onClick={() => navigate('/clients')}><ChevronLeftRounded /></IconButton>
        <Typography variant="h3" component="span">Client</Typography>
        <Button variant="text" size="small" onClick={() => setEditing(true)} sx={{ minHeight: 40 }}>Edit</Button>
      </Stack>
      <Stack spacing={2.5} sx={{ px: 2.5, pt: 1, pb: 3 }}>
        <Stack direction="row" spacing={1.75} alignItems="center">
          <Avatar name={client.name} size={56} />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h1">{client.name}</Typography>
            <Typography noWrap sx={{ fontSize: 14, color: 'text.secondary' }}>{client.email}</Typography>
          </Box>
        </Stack>
        <HeroStat large amount={formatMoney(st.outstanding, cur)} sub={outSub} />
        <OtherCurrencies invoices={st.mine} currency={cur} />
        <Stack spacing={1.5}><SectionHeader title="Invoices" />{invoicesBlock}</Stack>
        {quotesBlock}
        <Stack spacing={1.5}><SectionHeader title="Details" />{details}</Stack>
        <Stack spacing={1}>
          <Button variant="contained" startIcon={<AddRounded />} onClick={newInvoice} fullWidth>New invoice for this client</Button>
          <Button variant="outlined" startIcon={<AddRounded />} onClick={() => navigate(`/quotes/new?client=${client.id}`)} fullWidth>New quote for this client</Button>
        </Stack>
      </Stack>
      <ClientDialog open={editing} client={client} onClose={() => setEditing(false)} />
        {confirmDelete}
    </Box>
  );
}
