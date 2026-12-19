import React, { useEffect, useState } from 'react';
import { Button, Typography } from '@mui/material';
import { useStore } from '../lib/store';
import { formatMoney, isoDate, readAmount } from '../lib/format';
import { totals, paymentError } from '../lib/invoice';
import { Field, Sheet } from './ui';
import { useNotify } from './Notify';

// Records money received against an invoice: the full balance, or part of it.
export default function PaymentDialog({ open, invoice, onClose }) {
  const { dispatch } = useStore();
  const notify = useNotify();
  const { balance, total } = totals(invoice);
  const [f, setF] = useState({ amount: '', date: isoDate(), note: '' });
  const [errors, setErrors] = useState({});
  useEffect(() => {
    if (open) {
      setF({ amount: balance.toFixed(2).replace('.', ','), date: isoDate(), note: '' });
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const save = () => {
    const e = {};
    const amountErr = paymentError(f.amount, invoice);
    if (amountErr) e.amount = amountErr;
    if (!f.date) e.date = 'Enter the date the money arrived';
    else if (f.date > isoDate()) e.date = 'Can’t be in the future';
    if (Object.keys(e).length) { setErrors(e); return; }
    const amount = readAmount(f.amount).value;
    dispatch({ type: 'addPayment', id: invoice.id, payment: { amount, date: f.date, note: f.note.trim() } });
    const left = Math.round((balance - amount) * 100) / 100;
    notify(left > 0 ? `Payment recorded. ${formatMoney(left, invoice.currency)} still owed` : `${invoice.number} is paid in full`);
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Record a payment"
      actions={[
        <Button key="c" variant="outlined" fullWidth onClick={onClose}>Cancel</Button>,
        <Button key="s" variant="contained" fullWidth onClick={save}>Record payment</Button>,
      ]}
    >
      <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
        {invoice.number}: {formatMoney(balance, invoice.currency)} still owed{balance < total ? ` of ${formatMoney(total, invoice.currency)}` : ''}.
      </Typography>
      <Field label={`Amount received (${invoice.currency})`} value={f.amount} error={errors.amount} inputProps={{ inputMode: 'decimal' }}
        onChange={(ev) => { setF({ ...f, amount: ev.target.value }); setErrors({ ...errors, amount: undefined }); }} autoFocus />
      <Field label="Date received" type="date" value={f.date} error={errors.date} inputProps={{ max: isoDate() }}
        onChange={(ev) => { setF({ ...f, date: ev.target.value }); setErrors({ ...errors, date: undefined }); }} />
      <Field label="Note (optional)" value={f.note} placeholder="EFT, cash, card…" onChange={(ev) => setF({ ...f, note: ev.target.value })} />
    </Sheet>
  );
}
