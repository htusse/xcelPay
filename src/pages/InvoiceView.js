import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams, Link as RouterLink } from 'react-router-dom';
import { Box, Typography, Stack, Button, IconButton, Menu, MenuItem, ListItemIcon, Link } from '@mui/material';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import CheckRounded from '@mui/icons-material/CheckRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import SendOutlined from '@mui/icons-material/SendOutlined';
import MoreHorizRounded from '@mui/icons-material/MoreHorizRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import UndoRounded from '@mui/icons-material/UndoRounded';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import NotificationsNoneRounded from '@mui/icons-material/NotificationsNoneRounded';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import RepeatRounded from '@mui/icons-material/RepeatRounded';
import PaymentsOutlined from '@mui/icons-material/PaymentsOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import { addDays } from 'date-fns';
import { tokens } from '../theme';
import { useStore } from '../lib/store';
import { formatMoney, formatDate, formatDateTime, toDate, plural, isoDate } from '../lib/format';
import {
  totals, displayStatus, daysOverdue, daysUntilDue, sendProblems, joinList, KIND, listOf, copyAsDraft,
  repeatLabel, newId, dueDateFor,
} from '../lib/invoice';
import { Card, StatusChip, Banner, useIsDesktop } from '../components/ui';
import { PdfPreview, PrintInvoice, usePdfExport } from '../components/InvoicePDF';
import SendDialog from '../components/SendDialog';
import ConfirmDelete from '../components/ConfirmDelete';
import PaymentDialog from '../components/PaymentDialog';
import { useNotify } from '../components/Notify';

function ActivityRow({ icon: Icon, title, sub, tone, action }) {
  return (
    <Stack direction="row" spacing={1.5} alignItems="center">
      <Box sx={{ width: 32, height: 32, borderRadius: 999, bgcolor: tone ? tokens.status[tone].bg : tokens.canvas, color: tone ? tokens.status[tone].fg : tokens.ink700, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
        <Icon sx={{ fontSize: 16 }} />
      </Box>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography sx={{ fontSize: 14, fontWeight: 500, overflowWrap: 'anywhere' }}>{title}</Typography>
        <Typography variant="caption" color="text.secondary">{sub}</Typography>
      </Box>
      {action}
    </Stack>
  );
}

function activity(inv, removePayment) {
  const s = displayStatus(inv);
  const quote = inv.kind === 'quote';
  const rows = [{ icon: DescriptionOutlined, title: inv.fromRecurring ? 'Created from a repeating invoice' : inv.fromQuote ? 'Created from a quote' : 'Created', sub: formatDateTime(inv.createdAt), at: inv.createdAt }];
  if (inv.sentAt) rows.push({ icon: SendOutlined, title: `Sent to ${inv.client?.email || 'client'}`, sub: formatDateTime(inv.sentAt), at: inv.sentAt });
  (inv.reminders || []).forEach((r) => rows.push({ icon: NotificationsNoneRounded, title: 'Reminder sent', sub: formatDateTime(r), at: r }));
  if (quote) {
    if (s === 'accepted') rows.push({ icon: CheckRounded, title: 'Accepted', sub: formatDateTime(inv.decidedAt), at: inv.decidedAt, tone: 'paid' });
    if (s === 'declined') rows.push({ icon: CloseRounded, title: 'Declined', sub: formatDateTime(inv.decidedAt), at: inv.decidedAt, tone: 'overdue' });
    if (s === 'expired') rows.push({ icon: ScheduleRounded, title: 'Expired', sub: formatDate(addDays(toDate(inv.dueDate), 1)), at: addDays(toDate(inv.dueDate), 1).toISOString(), tone: 'warning' });
    if (s === 'sent' || s === 'draft') rows.push({ icon: ScheduleRounded, title: 'Valid until', sub: formatDate(inv.dueDate), at: inv.dueDate });
    return rows.sort((a, b) => String(a.at).localeCompare(String(b.at)));
  }
  if (s === 'overdue') {
    const d = addDays(toDate(inv.dueDate), 1);
    rows.push({ icon: ErrorOutlineRounded, title: 'Went overdue', sub: formatDate(d), at: d.toISOString(), tone: 'overdue' });
  }
  const pays = inv.payments || [];
  pays.forEach((p) => rows.push({
    icon: PaymentsOutlined,
    title: `Payment of ${formatMoney(p.amount, inv.currency)}${p.note ? ` · ${p.note}` : ''}`,
    sub: formatDate(p.date),
    at: `${p.date}T23:59:59`,
    tone: 'paid',
    action: removePayment && (
      <IconButton size="small" aria-label={`Remove payment of ${formatMoney(p.amount, inv.currency)}`} onClick={() => removePayment(p)}><CloseRounded fontSize="small" /></IconButton>
    ),
  }));
  if (s === 'paid') rows.push({ icon: CheckRounded, title: 'Paid in full', sub: formatDate(inv.paidAt), at: `${String(inv.paidAt).slice(0, 10)}T23:59:59.9`, tone: 'paid' });
  if (s === 'sent' || s === 'draft') rows.push({ icon: ScheduleRounded, title: 'Due', sub: formatDate(inv.dueDate), at: inv.dueDate });
  return rows.sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

export default function InvoiceView({ kind = 'invoice' }) {
  const K = KIND[kind];
  const quote = kind === 'quote';
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const desktop = useIsDesktop();
  const notify = useNotify();
  const { state, dispatch } = useStore();
  const docs = listOf(state, kind);
  const inv = docs.find((i) => i.id === id);
  const [send, setSend] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [paying, setPaying] = useState(false);
  const [menu, setMenu] = useState(null);
  const pdf = usePdfExport(inv || { items: [], client: {} }, state.settings);

  const problems = inv && inv.status === 'draft' ? sendProblems(inv, docs) : null;
  useEffect(() => {
    if (inv && params.get('send') === '1') {
      if (!problems) setSend('send');
      setParams({}, { replace: true });
    }
  }, [inv, params, setParams, problems]);

  if (!inv) {
    return (
      <Stack spacing={2}>
        <Typography variant="h1">{K.Noun} not found</Typography>
        <Typography color="text.secondary">It may have been deleted.</Typography>
        <Button variant="contained" onClick={() => navigate(K.base)} sx={{ alignSelf: 'flex-start' }}>Back to {K.plural}</Button>
      </Stack>
    );
  }

  const s = displayStatus(inv);
  const t = totals(inv);
  const partly = !quote && s !== 'paid' && t.paid > 0;
  const money = formatMoney(partly ? t.balance : t.total, inv.currency);
  const markPaid = () => { dispatch({ type: 'markPaid', id: inv.id }); notify(`${inv.number} marked as paid`); };
  const markUnpaid = () => { dispatch({ type: 'markUnpaid', id: inv.id }); notify(`${inv.number} marked as unpaid`); };
  const removePayment = (p) => { dispatch({ type: 'removePayment', id: inv.id, paymentId: p.id }); notify(`Payment of ${formatMoney(p.amount, inv.currency)} removed`); };
  const prefix = state.settings[K.prefixKey] || K.defaultPrefix;
  const duplicate = () => {
    const copy = copyAsDraft(inv, docs, prefix);
    dispatch({ type: 'saveInvoice', invoice: copy });
    notify(`${copy.number} created as a copy of ${inv.number}`);
    navigate(`${K.base}/${copy.id}/edit?step=1`);
  };
  const setQuoteStatus = (status) => { dispatch({ type: 'setQuoteStatus', id: inv.id, status }); notify(`${inv.number} marked as ${status}`); };
  const convert = () => {
    const today = isoDate();
    const termsDays = state.settings.defaultTermsDays;
    const invoice = {
      ...inv,
      id: newId('inv'),
      kind: 'invoice',
      number: '',
      status: 'draft',
      issueDate: today,
      termsDays,
      dueDate: dueDateFor(today, termsDays),
      notes: state.settings.defaultNotes,
      sentAt: null,
      decidedAt: undefined,
      convertedInvoiceId: undefined,
      payments: [],
      reminders: [],
      recurrence: null,
      fromQuote: inv.id,
      items: inv.items.map((it) => ({ ...it, id: newId('item') })),
    };
    invoice.number = copyAsDraft({ ...invoice }, state.invoices, state.settings.numberPrefix).number;
    dispatch({ type: 'convertQuote', id: inv.id, invoice });
    notify(`${invoice.number} created from ${inv.number}`);
    navigate(`/invoices/${invoice.id}/edit?step=3`);
  };
  const stopRepeating = () => { dispatch({ type: 'setRecurrence', id: inv.id, every: '' }); notify(`${inv.number} won’t repeat any more`); };

  const dueLine = quote
    ? {
        draft: `Valid until ${formatDate(inv.dueDate)} once sent`,
        sent: `Valid until ${formatDate(inv.dueDate)} · ${daysUntilDue(inv) === 0 ? 'today' : `${plural(daysUntilDue(inv), 'day')} left`}`,
        expired: `Expired on ${formatDate(inv.dueDate)}`,
        accepted: `Accepted${inv.decidedAt ? ` on ${formatDate(inv.decidedAt)}` : ''}`,
        declined: `Declined${inv.decidedAt ? ` on ${formatDate(inv.decidedAt)}` : ''}`,
      }[s]
    : {
        draft: `Due ${formatDate(inv.dueDate)} once sent`,
        sent: `Due ${formatDate(inv.dueDate)} · ${daysUntilDue(inv) === 0 ? 'today' : daysUntilDue(inv) === 1 ? 'tomorrow' : `in ${plural(daysUntilDue(inv), 'day')}`}`,
        overdue: `Was due ${formatDate(inv.dueDate)} · ${plural(daysOverdue(inv), 'day')} overdue`,
        paid: `Paid in full on ${formatDate(inv.paidAt)}`,
      }[s];

  const finish = () => navigate(`${K.base}/${inv.id}/edit?step=${problems ? problems.step : 1}`);
  const primary = quote
    ? {
        draft: problems ? { label: 'Finish quote', icon: <EditOutlined />, act: finish } : { label: 'Send quote', icon: <SendOutlined />, act: () => setSend('send') },
        sent: { label: desktop ? 'Mark as accepted' : 'Accepted', icon: <CheckRounded />, act: () => setQuoteStatus('accepted') },
        expired: { label: desktop ? 'Mark as accepted' : 'Accepted', icon: <CheckRounded />, act: () => setQuoteStatus('accepted') },
        accepted: inv.convertedInvoiceId ? null : { label: desktop ? 'Convert to invoice' : 'Invoice it', icon: <ReceiptLongOutlined />, act: convert },
        declined: null,
      }[s]
    : {
        draft: problems
          ? { label: 'Finish invoice', icon: <EditOutlined />, act: finish }
          : { label: 'Send invoice', icon: <SendOutlined />, act: () => setSend('send') },
        sent: { label: desktop ? 'Record payment' : 'Payment', icon: <PaymentsOutlined />, act: () => setPaying(true) },
        overdue: { label: desktop ? 'Record payment' : 'Payment', icon: <PaymentsOutlined />, act: () => setPaying(true) },
        paid: null,
      }[s];
  const secondary = quote
    ? { sent: { label: desktop ? 'Send reminder' : 'Remind', act: () => setSend('remind') } }[s] || null
    : {
        draft: null,
        sent: { label: desktop ? 'Send reminder' : 'Remind', act: () => setSend('remind') },
        overdue: { label: desktop ? 'Send reminder' : 'Remind', act: () => setSend('remind') },
        paid: { label: 'Send receipt', act: () => setSend('receipt') },
      }[s];

  const item = (key, icon, label, act, danger) => (
    <MenuItem key={key} onClick={() => { setMenu(null); act(); }} sx={danger ? { color: tokens.status.overdue.fg } : undefined}>
      <ListItemIcon>{React.cloneElement(icon, { fontSize: 'small', sx: danger ? { color: tokens.status.overdue.fg } : undefined })}</ListItemIcon>{label}
    </MenuItem>
  );
  const moreMenu = (
    <Menu anchorEl={menu} open={Boolean(menu)} onClose={() => setMenu(null)}>
      {[
        !desktop && item('edit', <EditOutlined />, 'Edit', () => navigate(`${K.base}/${inv.id}/edit`)),
        s !== 'draft' && !['accepted', 'declined'].includes(s) && item('resend', <SendOutlined />, `Resend ${K.noun}`, () => setSend('send')),
        !quote && ['sent', 'overdue'].includes(s) && item('paid', <CheckRounded />, 'Mark as paid in full', markPaid),
        !quote && (s === 'paid' || t.paid > 0) && item('unpaid', <UndoRounded />, 'Mark as unpaid', markUnpaid),
        quote && ['sent', 'expired'].includes(s) && item('decline', <CloseRounded />, 'Mark as declined', () => setQuoteStatus('declined')),
        quote && ['accepted', 'declined'].includes(s) && !inv.convertedInvoiceId && item('reopen', <UndoRounded />, 'Reopen quote', () => setQuoteStatus('sent')),
        quote && s === 'sent' && item('convert', <ReceiptLongOutlined />, 'Convert to invoice', convert),
        s === 'draft' && !problems && item('marksent', <CheckRounded />, 'Mark as sent without emailing', () => { dispatch({ type: 'markSent', id: inv.id }); notify(`${inv.number} marked as sent`); }),
        item('dup', <ContentCopyRounded />, 'Duplicate', duplicate),
        !quote && inv.recurrence?.every && item('stop', <RepeatRounded />, 'Stop repeating', stopRepeating),
        item('del', <DeleteOutlineRounded />, 'Delete', () => setConfirm(true), true),
      ].filter(Boolean)}
    </Menu>
  );

  const clientExists = inv.clientId && state.clients.some((c) => c.id === inv.clientId);
  const converted = quote && inv.convertedInvoiceId && state.invoices.find((i) => i.id === inv.convertedInvoiceId);
  const fromQuote = !quote && inv.fromQuote && (state.quotes || []).find((q) => q.id === inv.fromQuote);
  const summary = (
    <Card pad={desktop ? 2.5 : 2} gap={0.75}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
        {clientExists ? (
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
      {partly && (
        <Typography sx={{ fontSize: 14, fontWeight: 600, color: tokens.brand700 }}>
          Part paid: {formatMoney(t.paid, inv.currency)} of {formatMoney(t.total, inv.currency)} received
        </Typography>
      )}
      <Typography sx={{ fontSize: 14, color: s === 'overdue' ? tokens.status.overdue.fg : 'text.secondary' }}>{dueLine}</Typography>
      {inv.recurrence?.every && (
        <Typography sx={{ fontSize: 13, color: 'text.secondary', display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <RepeatRounded sx={{ fontSize: 16 }} aria-hidden /> Repeats {repeatLabel(inv.recurrence.every).toLowerCase()} · next copy {formatDate(inv.recurrence.next)}
        </Typography>
      )}
      {converted && (
        <Link component={RouterLink} to={`/invoices/${converted.id}`} sx={{ fontSize: 14, fontWeight: 600 }}>Invoiced as {converted.number}</Link>
      )}
      {fromQuote && (
        <Link component={RouterLink} to={`/quotes/${fromQuote.id}`} sx={{ fontSize: 14 }}>From quote {fromQuote.number}</Link>
      )}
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
      {activity(inv, !quote && (inv.payments || []).length ? removePayment : null).map((a, i) => <ActivityRow key={i} {...a} />)}
    </Card>
  );

  const banner = problems ? (
    <Banner tone="warning" action={<Button size="small" variant="outlined" onClick={finish} sx={{ flexShrink: 0 }}>Finish</Button>}>
      This draft isn’t ready to send yet: {joinList(problems.items)}.
    </Banner>
  ) : s === 'overdue' ? (
    <Banner tone="overdue">
      {desktop
        ? `This invoice is ${plural(daysOverdue(inv), 'day')} overdue. Send a reminder, or record the payment if the money has arrived.`
        : `${plural(daysOverdue(inv), 'day')} overdue. Send a reminder, or record the payment if it has arrived.`}
    </Banner>
  ) : s === 'expired' ? (
    <Banner tone="warning">This quote has expired. If the client still wants it, mark it as accepted or duplicate it with new dates.</Banner>
  ) : null;

  const dialogs = (
    <>
      <SendDialog open={Boolean(send)} mode={send || 'send'} invoice={inv} onClose={() => setSend(null)} onDownload={pdf.download} downloading={pdf.busy} />
      <ConfirmDelete open={confirm} invoice={inv} onClose={() => setConfirm(false)} afterDelete={K.base} />
      {!quote && <PaymentDialog open={paying} invoice={inv} onClose={() => setPaying(false)} />}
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
            <Link component={RouterLink} to={K.base} underline="hover" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, fontSize: 14, fontWeight: 500, color: 'text.secondary' }}>
              <ChevronLeftRounded sx={{ fontSize: 18 }} /> {K.Plural}
            </Link>
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Typography variant="display">{inv.number || 'Draft'}</Typography>
              <StatusChip status={s} />
            </Stack>
          </Stack>
          <Stack direction="row" spacing={1.5}>
            <Button variant="outlined" startIcon={<EditOutlined />} onClick={() => navigate(`${K.base}/${inv.id}/edit`)}>Edit</Button>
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
        <IconButton aria-label={`Back to ${K.plural}`} onClick={() => navigate(K.base)}><ChevronLeftRounded /></IconButton>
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
        {s === 'draft' && !problems && <Button variant="outlined" startIcon={<EditOutlined />} onClick={() => navigate(`${K.base}/${inv.id}/edit`)} sx={{ flex: 1, px: 1.5 }}>Edit</Button>}
        {secondary && <Button variant="outlined" startIcon={<SendOutlined />} onClick={secondary.act} sx={{ flex: 1, px: 1.5 }}>{secondary.label}</Button>}
        {primary && <Button variant="contained" startIcon={primary.icon} onClick={primary.act} sx={{ flex: 1, px: 1.5 }}>{primary.label}</Button>}
      </Stack>
      {dialogs}
    </Box>
  );
}

