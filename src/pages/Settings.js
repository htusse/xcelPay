import React, { useEffect, useRef, useState } from 'react';
import { Box, Typography, Stack, Button, Switch, MenuItem } from '@mui/material';
import { tokens, fonts } from '../theme';
import { useStore } from '../lib/store';
import { CURRENCIES, currencyLabel, initials } from '../lib/format';
import { TERM_OPTIONS, nextInvoiceNumber, isEmail, isPhone } from '../lib/invoice';
import { Card, Field, Banner, useIsDesktop, PageTitle } from '../components/ui';
import { useNotify } from '../components/Notify';

function Section({ title, caption, children }) {
  return (
    <Stack spacing={1.5}>
      <Box>
        <Typography variant="h3" component="h2">{title}</Typography>
        {caption && <Typography sx={{ fontSize: 13, lineHeight: '18px', color: 'text.secondary' }}>{caption}</Typography>}
      </Box>
      <Card gap={2}>{children}</Card>
    </Stack>
  );
}

const MAX_LOGO = 300 * 1024;

export default function Settings() {
  const { state, dispatch } = useStore();
  const desktop = useIsDesktop();
  const notify = useNotify();
  const [f, setF] = useState(state.settings);
  const [errors, setErrors] = useState({});
  const [logoError, setLogoError] = useState('');
  const fileRef = useRef(null);
  useEffect(() => setF(state.settings), [state.settings]);
  const dirty = JSON.stringify(f) !== JSON.stringify(state.settings);

  const setCompany = (k) => (e) => { setF({ ...f, company: { ...f.company, [k]: e.target.value } }); setErrors({ ...errors, [k]: undefined }); };
  const setBank = (k) => (e) => setF({ ...f, bank: { ...f.bank, [k]: e.target.value } });
  const set = (k, v) => { setF({ ...f, [k]: v }); setErrors({ ...errors, [k]: undefined }); };

  const pickLogo = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|svg\+xml|webp)$/.test(file.type)) { setLogoError('Use a PNG, JPG, SVG or WebP image'); return; }
    if (file.size > MAX_LOGO) { setLogoError('Use an image under 300 KB'); return; }
    const reader = new FileReader();
    reader.onload = () => { setF((x) => ({ ...x, company: { ...x.company, logo: reader.result } })); setLogoError(''); };
    reader.readAsDataURL(file);
  };

  const save = () => {
    const e = {};
    if (!f.company.name.trim()) e.name = 'Enter your company name';
    if (f.company.email.trim() && !isEmail(f.company.email)) e.email = 'Enter a full email address';
    if (f.company.phone.trim() && !isPhone(f.company.phone)) e.phone = 'Enter a phone number, like +27 12 345 6789';
    if (f.vatRegistered && !f.vatNumber.trim()) e.vatNumber = 'Enter your VAT number, or switch VAT off';
    if (f.vatRegistered && !(Number(f.vatRate) >= 0)) e.vatRate = 'Enter a VAT rate';
    if (!/^[A-Za-z0-9]{1,8}$/.test(f.numberPrefix)) e.numberPrefix = 'Use 1 to 8 letters or numbers';
    if (Object.keys(e).length) { setErrors(e); return; }
    dispatch({ type: 'saveSettings', settings: { ...f, vatRate: Number(f.vatRate) || 0, numberPrefix: f.numberPrefix.toUpperCase() } });
    notify('Settings saved');
  };

  const pair = (a, b) => (desktop ? <Stack direction="row" spacing={2}>{a}{b}</Stack> : <>{a}{b}</>);
  const errCount = Object.values(errors).filter(Boolean).length;

  const company = (
    <Section title="Company" caption="Shown in the header of every invoice.">
      <Stack direction="row" spacing={1.75} alignItems="center">
        {f.company.logo ? (
          <Box component="img" src={f.company.logo} alt="Company logo" sx={{ width: 56, height: 56, borderRadius: 3.5, objectFit: 'contain', border: `1px solid ${tokens.line}`, bgcolor: '#fff' }} />
        ) : (
          <Box sx={{ width: 56, height: 56, borderRadius: 3.5, bgcolor: tokens.ink900, color: tokens.lime, display: 'grid', placeItems: 'center', fontFamily: fonts.display, fontWeight: 700, fontSize: 20 }}>
            {initials(f.company.name || 'Company')}
          </Box>
        )}
        <Box sx={{ flex: 1 }}>
          <Typography sx={{ fontSize: 15, fontWeight: 600 }}>Company logo</Typography>
          <Typography sx={{ fontSize: 13, color: logoError ? tokens.status.overdue.fg : 'text.secondary' }}>{logoError || 'PNG, JPG or SVG under 300 KB, shown on invoices'}</Typography>
        </Box>
        <Stack direction="row" spacing={0.5}>
          {f.company.logo && <Button variant="text" size="small" onClick={() => setF({ ...f, company: { ...f.company, logo: '' } })} sx={{ color: tokens.ink500 }}>Remove</Button>}
          <Button variant="text" size="small" onClick={() => fileRef.current?.click()}>{f.company.logo ? 'Change' : 'Upload'}</Button>
        </Stack>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" hidden onChange={pickLogo} aria-label="Upload company logo" />
      </Stack>
      <Field label="Company name" value={f.company.name} onChange={setCompany('name')} error={errors.name} placeholder="Xcellence Tech (Pty) Ltd" />
      {pair(
        <Field sx={{ flex: 1 }} label="Email" type="email" value={f.company.email} onChange={setCompany('email')} error={errors.email} placeholder="hello@company.co.za" />,
        <Field sx={{ flex: 1 }} label="Phone" type="tel" value={f.company.phone} onChange={setCompany('phone')} error={errors.phone} placeholder="+27 12 345 6789" />
      )}
      <Field label="Address" value={f.company.address} onChange={setCompany('address')} multiline minRows={2} placeholder="Street, city, postal code" />
      <Field label="Registration number (optional)" value={f.company.regNumber} onChange={setCompany('regNumber')} placeholder="2025/000000/07" />
    </Section>
  );

  const money = (
    <Section title="Money" caption="Used for new invoices and on PDFs.">
      <Field select label="Currency" value={f.currency} onChange={(e) => set('currency', e.target.value)} help="Existing invoices keep the currency they were made in.">
        {CURRENCIES.map((c) => <MenuItem key={c.code} value={c.code}>{currencyLabel(c.code)}</MenuItem>)}
      </Field>
      <Box sx={{ height: '1px', bgcolor: 'divider' }} />
      <Stack direction="row" spacing={1.5} alignItems="center">
        <Box sx={{ flex: 1 }}>
          <Typography component="label" htmlFor="vat-registered" sx={{ fontSize: 15, fontWeight: 600 }}>My company is VAT registered</Typography>
          <Typography sx={{ fontSize: 13, lineHeight: '18px', color: 'text.secondary' }}>
            {f.vatRegistered
              ? 'New invoices charge VAT and show your VAT number. You can switch VAT off per invoice.'
              : 'Off: no VAT number is asked for and invoices show no VAT line.'}
          </Typography>
        </Box>
        <Switch id="vat-registered" checked={f.vatRegistered} onChange={(e) => set('vatRegistered', e.target.checked)} />
      </Stack>
      {f.vatRegistered && (
        <>
          <Field label="VAT number" value={f.vatNumber} onChange={(e) => set('vatNumber', e.target.value)} error={errors.vatNumber} placeholder="4000000000" />
          <Field label="VAT rate (%)" value={f.vatRate} onChange={(e) => set('vatRate', e.target.value.replace(/[^\d.]/g, ''))} error={errors.vatRate}
            inputProps={{ inputMode: 'decimal' }} help="Applied to new invoices. South Africa’s standard rate is 15%; check it’s current." />
        </>
      )}
    </Section>
  );

  const defaults = (
    <Section title="Invoice defaults">
      <Field select label="Payment terms" value={f.defaultTermsDays} onChange={(e) => set('defaultTermsDays', Number(e.target.value))}>
        {TERM_OPTIONS.map((o) => <MenuItem key={o.days} value={o.days}>{o.label}</MenuItem>)}
      </Field>
      <Field label="Invoice number prefix" value={f.numberPrefix} onChange={(e) => set('numberPrefix', e.target.value)} error={errors.numberPrefix}
        help={`Next invoice: ${nextInvoiceNumber(state.invoices, (f.numberPrefix || 'INV').toUpperCase())}`} />
      <Field label="Default notes" value={f.defaultNotes} onChange={(e) => set('defaultNotes', e.target.value)} multiline minRows={2} />
    </Section>
  );

  const bank = (
    <Section title="Banking details" caption="Printed on invoices so clients know where to pay.">
      {pair(
        <Field sx={{ flex: 1 }} label="Bank" value={f.bank.bank} onChange={setBank('bank')} placeholder="Your bank" />,
        <Field sx={{ flex: 1 }} label="Account holder" value={f.bank.holder} onChange={setBank('holder')} placeholder="Company (Pty) Ltd" />
      )}
      {pair(
        <Field sx={{ flex: 1 }} label="Account number" value={f.bank.account} onChange={setBank('account')} placeholder="0000 000 000" inputProps={{ inputMode: 'numeric' }} />,
        <Field sx={{ flex: 1 }} label="Branch code" value={f.bank.branch} onChange={setBank('branch')} placeholder="000000" inputProps={{ inputMode: 'numeric' }} />
      )}
    </Section>
  );

  const saveBtn = <Button variant="contained" onClick={save} disabled={!dirty} fullWidth={!desktop}>{dirty ? 'Save changes' : 'Saved'}</Button>;

  return (
    <Stack spacing={3}>
      {desktop ? (
        <PageTitle title={<Typography variant="display">Settings</Typography>} sub="Company details, currency, VAT and invoice defaults" actions={saveBtn} />
      ) : (
        <Typography variant="h1">Settings</Typography>
      )}
      {errCount > 0 && <Banner tone="overdue">Fix {errCount} {errCount === 1 ? 'field' : 'fields'} to save your settings.</Banner>}
      {desktop ? (
        <Stack direction="row" spacing={3} alignItems="flex-start">
          <Stack spacing={3} sx={{ flex: 1, minWidth: 0 }}>{company}{bank}</Stack>
          <Stack spacing={3} sx={{ width: 440, flexShrink: 0 }}>{money}{defaults}</Stack>
        </Stack>
      ) : (
        <>
          {company}{money}{defaults}{bank}
          {saveBtn}
        </>
      )}
      <Typography variant="caption" color="text.secondary">
        Everything is saved in this browser only. Clearing your browser data removes your invoices.
      </Typography>
    </Stack>
  );
}
