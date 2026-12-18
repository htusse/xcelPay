import React, { useEffect, useState } from 'react';
import { Button, Stack } from '@mui/material';
import { Sheet, Field, Banner, useDialogMode } from './ui';
import { useStore } from '../lib/store';
import { newId, validateClient } from '../lib/invoice';
import { useNotify } from './Notify';

const blank = { name: '', email: '', phone: '', address: '', vatNumber: '' };

export default function ClientDialog({ open, onClose, client, onSaved }) {
  const desktop = useDialogMode();
  const { dispatch } = useStore();
  const notify = useNotify();
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  useEffect(() => {
    if (open) {
      setForm(client ? { ...blank, ...client } : blank);
      setErrors({});
    }
  }, [open, client]);
  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
  };
  const save = () => {
    const e = validateClient(form);
    if (Object.keys(e).length) {
      setErrors(e);
      return;
    }
    const saved = {
      ...form,
      id: form.id || newId('cli'),
      name: form.name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      address: form.address.trim(),
      vatNumber: form.vatNumber.trim(),
    };
    dispatch({ type: 'saveClient', client: saved });
    notify(client ? 'Client updated' : `${saved.name} added`);
    onClose();
    if (onSaved) onSaved(saved);
  };
  const count = Object.values(errors).filter(Boolean).length;
  const row = (a, b) => (desktop ? <Stack direction="row" spacing={2}>{a}{b}</Stack> : <>{a}{b}</>);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={client ? 'Edit client' : 'New client'}
      actions={[
        desktop && <Button key="c" variant="outlined" onClick={onClose}>Cancel</Button>,
        <Button key="s" variant="contained" onClick={save} fullWidth={!desktop}>Save client</Button>,
      ].filter(Boolean)}
    >
      {count > 0 && <Banner tone="overdue">Fix {count} {count === 1 ? 'field' : 'fields'} to save this client.</Banner>}
      <Field label="Client or company name" value={form.name} onChange={set('name')} error={errors.name} placeholder="Client or company name" autoFocus={desktop} />
      {row(
        <Field sx={{ flex: 1 }} label="Email" type="email" value={form.email} onChange={set('email')} error={errors.email} help="Invoices are sent here" placeholder="name@company.co.za" />,
        <Field sx={{ flex: 1 }} label="Phone (optional)" type="tel" value={form.phone} onChange={set('phone')} error={errors.phone} placeholder="+27 12 345 6789" />
      )}
      <Field label="Address (optional)" value={form.address} onChange={set('address')} placeholder="Street, city, postal code" multiline minRows={desktop ? 1 : 2} />
      <Field label="VAT number (optional)" value={form.vatNumber} onChange={set('vatNumber')} placeholder="10 digits" help="Only needed if your client asks for it on the invoice" />
    </Sheet>
  );
}
