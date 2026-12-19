import React, { useEffect, useState } from 'react';
import { Box, Button, Switch, Typography, FormControlLabel } from '@mui/material';
import SendOutlined from '@mui/icons-material/SendOutlined';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import { tokens } from '../theme';
import { Sheet, Field, Banner, useDialogMode } from './ui';
import { useStore } from '../lib/store';
import { formatMoney, formatDate, isoDate } from '../lib/format';
import { totals, daysOverdue, displayStatus, isEmail, sendProblems, joinList, paymentLinkFor, listOf, withIssueDate, kindOf } from '../lib/invoice';
import { useNotify } from './Notify';

export function draftEmail(mode, invoice, settings) {
  const t = totals(invoice);
  const amount = formatMoney(t.total, invoice.currency);
  const owed = formatMoney(t.balance, invoice.currency);
  const from = settings.company.name || 'us';
  const first = invoice.client?.name ? `Hi ${invoice.client.name},` : 'Hi,';
  const link = paymentLinkFor(settings, invoice);
  const pay = link ? `\n\nYou can pay online here: ${link}` : '';
  if (invoice.kind === 'quote') {
    if (mode === 'remind') {
      return {
        subject: `Following up on quote ${invoice.number}`,
        body: `${first}\n\nI’m following up on quote ${invoice.number} for ${amount}. It’s valid until ${formatDate(invoice.dueDate)}. Let me know if you have any questions, or reply to accept it.\n\nThank you,\n${from}`,
      };
    }
    return {
      subject: `Quote ${invoice.number} from ${from}`,
      body: `${first}\n\nPlease find quote ${invoice.number} for ${amount} attached. It’s valid until ${formatDate(invoice.dueDate)}. Reply to this email to accept it, or with any questions.\n\nThank you,\n${from}`,
    };
  }
  if (mode === 'remind') {
    const part = t.paid > 0 ? ` Thank you for the ${formatMoney(t.paid, invoice.currency)} received so far; ${owed} is still outstanding.` : '';
    return {
      subject: `Reminder: invoice ${invoice.number} is ${displayStatus(invoice) === 'overdue' ? 'overdue' : 'due soon'}`,
      body: `${first}\n\nA friendly reminder that invoice ${invoice.number} for ${amount} was due on ${formatDate(invoice.dueDate)}.${part} Please let me know if anything is holding it up.${pay}\n\nThank you,\n${from}`,
    };
  }
  if (mode === 'receipt') {
    return {
      subject: `Payment received for invoice ${invoice.number}`,
      body: `${first}\n\nThank you, we received your payment of ${amount} for invoice ${invoice.number} on ${formatDate(invoice.paidAt)}.\n\nKind regards,\n${from}`,
    };
  }
  return {
    subject: `Invoice ${invoice.number} from ${from}`,
    body: `${first}\n\nPlease find invoice ${invoice.number} for ${amount} attached. Payment is due by ${formatDate(invoice.dueDate)}.${pay}\n\nThank you,\n${from}`,
  };
}

const titleFor = (mode, invoice) => ({ send: `Send ${kindOf(invoice).noun}`, remind: invoice.kind === 'quote' ? 'Follow up' : 'Send reminder', receipt: 'Send receipt' }[mode]);

// The app has no mail server, so "Send" opens the person's email app with everything filled in.
// The PDF can't be attached through a mailto link, so it's downloaded alongside.
export default function SendDialog({ open, mode = 'send', invoice, onClose, onDownload, downloading }) {
  const desktop = useDialogMode();
  const { state, dispatch } = useStore();
  const notify = useNotify();
  const { settings } = state;
  const [form, setForm] = useState({ to: '', subject: '', body: '', copy: true });
  const [error, setError] = useState('');
  useEffect(() => {
    if (open && invoice) {
      const d = draftEmail(mode, invoice, settings);
      setForm({ to: invoice.client?.email || '', subject: d.subject, body: d.body, copy: Boolean(settings.company.email) });
      setError('');
    }
  }, [open, mode, invoice, settings]);
  if (!invoice) return null;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const problems = mode === 'send' && invoice.status === 'draft' ? sendProblems(invoice, listOf(state, invoice.kind)) : null;
  const send = () => {
    if (problems) return;
    if (!isEmail(form.to)) {
      setError('Enter a full email address, like name@company.co.za');
      return;
    }
    const params = new URLSearchParams({ subject: form.subject, body: form.body });
    if (form.copy && settings.company.email) params.set('bcc', settings.company.email);
    // "@" stays literal: some mail apps don't decode %40 and show a broken address.
    const href = `mailto:${encodeURIComponent(form.to.trim())}?${params.toString().replace(/\+/g, '%20')}`.replace(/%40/g, '@');
    window.location.href = href;
    if (mode === 'send') dispatch({ type: 'markSent', id: invoice.id });
    if (mode === 'remind') dispatch({ type: 'logReminder', id: invoice.id });
    notify(mode === 'send' ? `${invoice.number} marked as sent` : mode === 'remind' ? 'Reminder logged' : 'Receipt ready in your email app');
    onClose();
  };
  const overdue = displayStatus(invoice) === 'overdue';
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={titleFor(mode, invoice)}
      actions={[
        desktop && <Button key="c" variant="outlined" onClick={onClose}>Cancel</Button>,
        <Button key="s" variant="contained" startIcon={<SendOutlined />} onClick={send} fullWidth={!desktop} disabled={Boolean(problems)}>
          {titleFor(mode, invoice)}
        </Button>,
      ].filter(Boolean)}
    >
      {problems && <Banner tone="overdue">This draft isn’t ready to send yet: {joinList(problems.items)}.</Banner>}
      {mode === 'send' && invoice.status === 'draft' && invoice.issueDate < isoDate() && (
        <Banner
          tone="warning"
          action={
            <Button size="small" variant="outlined" onClick={() => dispatch({ type: 'redate', id: invoice.id, issueDate: isoDate() })} sx={{ flexShrink: 0 }}>
              Update dates
            </Button>
          }
        >
          This draft is dated {formatDate(invoice.issueDate)}. Date it today instead? It would then be {invoice.kind === 'quote' ? 'valid until' : 'due'} {formatDate(withIssueDate(invoice, isoDate()).dueDate)}.
        </Banner>
      )}
      {mode === 'remind' && overdue && (
        <Banner tone="overdue">{invoice.number} is {daysOverdue(invoice)} {daysOverdue(invoice) === 1 ? 'day' : 'days'} overdue.</Banner>
      )}
      <Field label="To" type="email" value={form.to} onChange={(e) => { set('to')(e); setError(''); }} error={error} />
      <Field label="Subject" value={form.subject} onChange={set('subject')} />
      <Field label="Message" value={form.body} onChange={set('body')} multiline minRows={4} maxRows={8} />
      {mode !== 'receipt' && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, px: 1.75, py: 1.25, borderRadius: 3, bgcolor: tokens.canvas }}>
          <DescriptionOutlined sx={{ fontSize: 18, color: tokens.ink700 }} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography noWrap sx={{ fontSize: 14, fontWeight: 500 }}>{invoice.number}.pdf</Typography>
            <Typography variant="caption" color="text.secondary">Download it, then attach it in your email app</Typography>
          </Box>
          <Button size="small" variant="outlined" startIcon={<FileDownloadOutlined />} onClick={onDownload} disabled={downloading}>
            {downloading ? 'Preparing…' : 'Download'}
          </Button>
        </Box>
      )}
      <FormControlLabel
        labelPlacement="start"
        disabled={!settings.company.email}
        control={<Switch checked={form.copy && Boolean(settings.company.email)} onChange={(e) => setForm((f) => ({ ...f, copy: e.target.checked }))} />}
        label={settings.company.email ? 'Send me a copy' : 'Send me a copy (add your email in Settings)'}
        sx={{ mx: 0, justifyContent: 'space-between', '& .MuiFormControlLabel-label': { fontSize: 15, fontWeight: 500 } }}
      />
      <Typography variant="caption" color="text.secondary">
        Your email app opens with this message ready to send.
        {mode === 'send' && ` The ${kindOf(invoice).noun} is marked as sent.`}
      </Typography>
    </Sheet>
  );
}
