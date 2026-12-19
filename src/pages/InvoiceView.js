import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams, Link as RouterLink } from 'react-router-dom';
import { Box, Typography, Stack, Button, IconButton, Menu, MenuItem, ListItemIcon, Link } from '@mui/material';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import CheckRounded from '@mui/icons-material/CheckRounded';
import SendOutlined from '@mui/icons-material/SendOutlined';
import MoreHorizRounded from '@mui/icons-material/MoreHorizRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import UndoRounded from '@mui/icons-material/UndoRounded';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import NotificationsNoneRounded from '@mui/icons-material/NotificationsNoneRounded';
import { addDays } from 'date-fns';
import { tokens } from '../theme';
import { useStore } from '../lib/store';
import { formatMoney, formatDate, formatDateTime, toDate, plural } from '../lib/format';
import { totals, displayStatus, daysOverdue, daysUntilDue, sendProblems, joinList } from '../lib/invoice';
import { Card, StatusChip, Banner, useIsDesktop } from '../components/ui';
import { PdfPreview, PrintInvoice, usePdfExport } from '../components/InvoicePDF';
import SendDialog from '../components/SendDialog';
import ConfirmDelete from '../components/ConfirmDelete';
import { useNotify } from '../components/Notify';

function ActivityRow({ icon: Icon, title, sub, tone }) {
  return (
    <Stack direction="row" spacing={1.5} alignItems="center">
      <Box sx={{ width: 32, height: 32, borderRadius: 999, bgcolor: tone ? tokens.status[tone].bg : tokens.canvas, color: tone ? tokens.status[tone].fg : tokens.ink700, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
        <Icon sx={{ fontSize: 16 }} />
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontSize: 14, fontWeight: 500, overflowWrap: 'anywhere' }}>{title}</Typography>
        <Typography variant="caption" color="text.secondary">{sub}</Typography>
      </Box>
    </Stack>
  );
}

function activity(inv) {
  const s = displayStatus(inv);
  const rows = [{ icon: DescriptionOutlined, title: 'Created', sub: formatDateTime(inv.createdAt), at: inv.createdAt }];
  if (inv.sentAt) rows.push({ icon: SendOutlined, title: `Sent to ${inv.client?.email || 'client'}`, sub: formatDateTime(inv.sentAt), at: inv.sentAt });
  (inv.reminders || []).forEach((r) => rows.push({ icon: NotificationsNoneRounded, title: 'Reminder sent', sub: formatDateTime(r), at: r }));
  if (s === 'overdue') {
    const d = addDays(toDate(inv.dueDate), 1);
    rows.push({ icon: ErrorOutlineRounded, title: 'Went overdue', sub: formatDate(d), at: d.toISOString(), tone: 'overdue' });
  }
  if (s === 'paid') rows.push({ icon: CheckRounded, title: 'Paid', sub: formatDate(inv.paidAt), at: inv.paidAt, tone: 'paid' });
  if (s === 'sent' || s === 'draft') rows.push({ icon: ScheduleRounded, title: 'Due', sub: formatDate(inv.dueDate), at: inv.dueDate });
  return rows.sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

export default function InvoiceView() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const desktop = useIsDesktop();
  const notify = useNotify();
  const { state, dispatch } = useStore();
  const inv = state.invoices.find((i) => i.id === id);
  const [send, setSend] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [menu, setMenu] = useState(null);
  const pdf = usePdfExport(inv || { items: [], client: {} }, state.settings);

  const problems = inv && inv.status === 'draft' ? sendProblems(inv, state.invoices) : null;
  useEffect(() => {
    if (inv && params.get('send') === '1') {
      if (!problems) setSend('send');
      setParams({}, { replace: true });
    }
  }, [inv, params, setParams, problems]);

  if (!inv) {
    return (
      <Stack spacing={2}>
        <Typography variant="h1">Invoice not found</Typography>
        <Typography color="text.secondary">It may have been deleted.</Typography>
        <Button variant="contained" onClick={() => navigate('/invoices')} sx={{ alignSelf: 'flex-start' }}>Back to invoices</Button>
      </Stack>
    );
  }

  const s = displayStatus(inv);
  const t = totals(inv);
  const money = formatMoney(t.total, inv.currency);
  const markPaid = () => { dispatch({ type: 'markPaid', id: inv.id }); notify(`${inv.number} marked as paid`); };
  const markUnpaid = () => { dispatch({ type: 'markUnpaid', id: inv.id }); notify(`${inv.number} marked as unpaid`); };
  const dueLine = {
    draft: `Due ${formatDate(inv.dueDate)} once sent`,
    sent: `Due ${formatDate(inv.dueDate)} · ${daysUntilDue(inv) === 0 ? 'today' : `in ${plural(daysUntilDue(inv), 'day')}`}`,
    overdue: `Was due ${formatDate(inv.dueDate)} · ${plural(daysOverdue(inv), 'day')} overdue`,
    paid: `Paid in full on ${formatDate(inv.paidAt)}`,
  }[s];

  const finish = () => navigate(`/invoices/${inv.id}/edit?step=${problems ? problems.step : 1}`);
  const primary = {
    draft: problems
      ? { label: 'Finish invoice', icon: <EditOutlined />, act: finish }
      : { label: 'Send invoice', icon: <SendOutlined />, act: () => setSend('send') },
    sent: { label: desktop ? 'Mark as paid' : 'Mark paid', icon: <CheckRounded />, act: markPaid },
    overdue: { label: desktop ? 'Mark as paid' : 'Mark paid', icon: <CheckRounded />, act: markPaid },
    paid: null,
  }[s];
  const secondary = {
    draft: null,
    sent: { label: desktop ? 'Send reminder' : 'Remind', act: () => setSend('remind') },
    overdue: { label: desktop ? 'Send reminder' : 'Remind', act: () => setSend('remind') },
    paid: { label: 'Send receipt', act: () => setSend('receipt') },
  }[s];

  const moreMenu = (
    <Menu anchorEl={menu} open={Boolean(menu)} onClose={() => setMenu(null)}>
      {!desktop && <MenuItem onClick={() => { setMenu(null); navigate(`/invoices/${inv.id}/edit`); }}><ListItemIcon><EditOutlined fontSize="small" /></ListItemIcon>Edit</MenuItem>}
      {s !== 'draft' && <MenuItem onClick={() => { setMenu(null); setSend('send'); }}><ListItemIcon><SendOutlined fontSize="small" /></ListItemIcon>Resend invoice</MenuItem>}
      {s === 'paid' && <MenuItem onClick={() => { setMenu(null); markUnpaid(); }}><ListItemIcon><UndoRounded fontSize="small" /></ListItemIcon>Mark as unpaid</MenuItem>}
      {s === 'draft' && !problems && <MenuItem onClick={() => { setMenu(null); dispatch({ type: 'markSent', id: inv.id }); notify(`${inv.number} marked as sent`); }}><ListItemIcon><CheckRounded fontSize="small" /></ListItemIcon>Mark as sent without emailing</MenuItem>}
      <MenuItem onClick={() => { setMenu(null); setConfirm(true); }} sx={{ color: tokens.status.overdue.fg }}>
        <ListItemIcon><DeleteOutlineRounded fontSize="small" sx={{ color: tokens.status.overdue.fg }} /></ListItemIcon>Delete
      </MenuItem>
    </Menu>
  );

  const summary = (
    <Card pad={desktop ? 2.5 : 2} gap={0.75}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
        {inv.clientId && state.clients.some((c) => c.id === inv.clientId) ? (
          <Link component={RouterLink} to={`/clients/${inv.clientId}`} underline="hover" sx={{ fontSize: 15, fontWeight: 600, color: 'text.primary' }}>
            {inv.client?.name}
          </Link>
        ) : (
          <Typography sx={{ fontSize: 15, fontWeight: 600, color: inv.client?.name ? 'text.primary' : 'text.secondary' }}>
            {inv.client?.name || 'No client yet'}
          </Typography>
        )}
        {!desktop && <StatusChip status={s} />}
      </Stack>
      <Typography variant="amount">{money}</Typography>
      <Typography sx={{ fontSize: 14, color: s === 'overdue' ? tokens.status.overdue.fg : 'text.secondary' }}>{dueLine}</Typography>
      {inv.migrated && (
        <Typography variant="caption" color="text.secondary" sx={{ pt: 0.5 }}>Imported from the previous version of XcelPay.</Typography>
      )}
      {desktop && secondary && (
        <Button variant="outlined" startIcon={<SendOutlined />} onClick={secondary.act} fullWidth sx={{ mt: 1 }}>{secondary.label}</Button>
      )}
    </Card>
  );

  const activityCard = (
    <Card pad={desktop ? 2.5 : 2} gap={1.75}>
      <Typography variant="overline" color="text.secondary">Activity</Typography>
      {activity(inv).map((a, i) => <ActivityRow key={i} {...a} />)}
    </Card>
  );

  const banner = problems ? (
    <Banner tone="warning" action={<Button size="small" variant="outlined" onClick={finish} sx={{ flexShrink: 0 }}>Finish</Button>}>
      This draft isn’t ready to send yet: {joinList(problems.items)}.
    </Banner>
  ) : s === 'overdue' && (
    <Banner tone="overdue">
      {desktop
        ? `This invoice is ${plural(daysOverdue(inv), 'day')} overdue. Send a reminder, or mark it as paid if the money has arrived.`
        : `${plural(daysOverdue(inv), 'day')} overdue. Send a reminder, or mark it paid if the money has arrived.`}
    </Banner>
  );

  const dialogs = (
    <>
      <SendDialog open={Boolean(send)} mode={send || 'send'} invoice={inv} onClose={() => setSend(null)} onDownload={pdf.download} downloading={pdf.busy} />
      <ConfirmDelete open={confirm} invoice={inv} onClose={() => setConfirm(false)} afterDelete="/invoices" />
      {moreMenu}
      {pdf.node}
    </>
  );

  const printCopy = <PrintInvoice invoice={inv} settings={state.settings} />;

  if (desktop) {
    return (
      <Stack spacing={3}>
        {printCopy}
        <Stack direction="row" justifyContent="space-between" alignItems="flex-end" spacing={2}>
          <Stack spacing={1}>
            <Link component={RouterLink} to="/invoices" underline="hover" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, fontSize: 14, fontWeight: 500, color: 'text.secondary' }}>
              <ChevronLeftRounded sx={{ fontSize: 18 }} /> Invoices
            </Link>
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Typography variant="display">{inv.number || 'Draft'}</Typography>
              <StatusChip status={s} />
            </Stack>
          </Stack>
          <Stack direction="row" spacing={1.5}>
            <Button variant="outlined" startIcon={<EditOutlined />} onClick={() => navigate(`/invoices/${inv.id}/edit`)}>Edit</Button>
            <Button variant="outlined" startIcon={<FileDownloadOutlined />} onClick={pdf.download} disabled={pdf.busy}>{pdf.busy ? 'Preparing…' : 'Download PDF'}</Button>
            {primary && <Button variant="contained" startIcon={primary.icon} onClick={primary.act}>{primary.label}</Button>}
            <IconButton aria-label="More actions" onClick={(e) => setMenu(e.currentTarget)} sx={{ border: `1px solid ${tokens.line}`, bgcolor: '#fff', width: 48, height: 48 }}>
              <MoreHorizRounded />
            </IconButton>
          </Stack>
        </Stack>
        {banner}
        <Stack direction="row" spacing={3} alignItems="flex-start">
          <Box sx={{ flex: 1, minWidth: 0, p: 4, borderRadius: 4, bgcolor: tokens.line }}>
            <PdfPreview invoice={inv} settings={state.settings} maxWidth={595} />
          </Box>
          <Stack spacing={2} sx={{ width: 360, flexShrink: 0 }}>
            {summary}
            {activityCard}
          </Stack>
        </Stack>
        {dialogs}
      </Stack>
    );
  }

  return (
    <Box sx={{ mx: -2.5, mt: -2.5 }}>
      {printCopy}
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: 1.5, py: 1, position: 'sticky', top: 0, zIndex: 5, bgcolor: tokens.canvas }}>
        <IconButton aria-label="Back to invoices" onClick={() => navigate('/invoices')}><ChevronLeftRounded /></IconButton>
        <Typography variant="h3" component="h1">{inv.number || 'Draft'}</Typography>
        <IconButton aria-label="More actions" onClick={(e) => setMenu(e.currentTarget)}><MoreHorizRounded /></IconButton>
      </Stack>
      <Stack spacing={2} sx={{ px: 2.5, pt: 1, pb: 3 }}>
        {banner}
        {summary}
        <Box sx={{ p: 1.5, borderRadius: 4, bgcolor: tokens.line }}>
          <PdfPreview invoice={inv} settings={state.settings} />
        </Box>
        {activityCard}
      </Stack>
      <Stack
        direction="row"
        spacing={1.5}
        sx={{ position: 'sticky', bottom: 'calc(84px + env(safe-area-inset-bottom))', bgcolor: '#fff', borderTop: `1px solid ${tokens.line}`, px: 2.5, py: 1.5 }}
      >
        <IconButton aria-label="Download PDF" onClick={pdf.download} disabled={pdf.busy} sx={{ width: 48, height: 48, border: `1px solid ${tokens.line}` }}>
          <FileDownloadOutlined />
        </IconButton>
        {s === 'draft' && !problems && <Button variant="outlined" startIcon={<EditOutlined />} onClick={() => navigate(`/invoices/${inv.id}/edit`)} sx={{ flex: 1, px: 1.5 }}>Edit</Button>}
        {secondary && <Button variant="outlined" startIcon={<SendOutlined />} onClick={secondary.act} sx={{ flex: 1, px: 1.5 }}>{secondary.label}</Button>}
        {primary && <Button variant="contained" startIcon={primary.icon} onClick={primary.act} sx={{ flex: 1, px: 1.5 }}>{primary.label}</Button>}
      </Stack>
      {dialogs}
    </Box>
  );
}
