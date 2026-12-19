import React, { useEffect, useRef, useState } from 'react';
import { Box, Typography, Stack, Button, Switch, MenuItem, Dialog } from '@mui/material';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import RestoreRounded from '@mui/icons-material/RestoreRounded';
import { format } from 'date-fns';
import { tokens, fonts } from '../theme';
import { useStore, makeBackup, readBackup } from '../lib/store';
import { CURRENCIES, currencyLabel, initials, formatDate, formatDateTime, plural } from '../lib/format';
import { TERM_OPTIONS, VALIDITY_OPTIONS, nextInvoiceNumber, isEmail, isPhone, paymentLinkError } from '../lib/invoice';
import { Card, Field, Banner, useIsDesktop, PageTitle } from '../components/ui';
import { useNotify } from '../components/Notify';
import { useLeaveGuard } from '../components/LeaveGuard';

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

const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(window.navigator.userAgent) && !/crios|fxios/i.test(window.navigator.userAgent);

// Offers to install XcelPay as an app: a button where the browser allows it, otherwise the steps.
function InstallApp() {
  const [offer, setOffer] = useState(() => window.xcelpayInstall || null);
  const [done, setDone] = useState(isStandalone);
  useEffect(() => {
    const ready = () => setOffer(window.xcelpayInstall || null);
    const installed = () => { setDone(true); setOffer(null); };
    window.addEventListener('xcelpay-installable', ready);
    window.addEventListener('appinstalled', installed);
    return () => { window.removeEventListener('xcelpay-installable', ready); window.removeEventListener('appinstalled', installed); };
  }, []);
  const install = async () => {
    if (!offer) return;
    offer.prompt();
    const choice = await offer.userChoice.catch(() => null);
    if (choice?.outcome === 'accepted') setDone(true);
    window.xcelpayInstall = null;
    setOffer(null);
  };
  return (
    <Section title="Use as an app" caption="Install XcelPay on this device to open it like an app. It also works without an internet connection.">
      {done ? (
        <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>XcelPay is installed on this device.</Typography>
      ) : offer ? (
        <Button variant="outlined" onClick={install} sx={{ alignSelf: 'flex-start' }}>Install XcelPay</Button>
      ) : (
        <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
          {isIos()
            ? 'In Safari, tap the Share button, then “Add to Home Screen”.'
            : 'Use your browser’s menu and choose “Install XcelPay” or “Add to Home screen”.'}
        </Typography>
      )}
    </Section>
  );
}

export default function Settings() {
  const { state, dispatch } = useStore();
  const desktop = useIsDesktop();
  const notify = useNotify();
  const [f, setF] = useState(state.settings);
  const [errors, setErrors] = useState({});
  const [logoError, setLogoError] = useState('');
  const [restore, setRestore] = useState(null); // { state, exportedAt }
  const [restoreError, setRestoreError] = useState('');
  const backupRef = useRef(null);
  const fileRef = useRef(null);
  useEffect(() => setF(state.settings), [state.settings]);
  const dirty = JSON.stringify(f) !== JSON.stringify(state.settings);
  const guard = useLeaveGuard(dirty, { title: 'Leave without saving?', body: 'Your changes to Settings haven’t been saved.' });

  const downloadBackup = () => {
    const blob = new Blob([JSON.stringify(makeBackup(state), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `xcelpay-backup-${format(new Date(), 'yyyy-MM-dd')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    dispatch({ type: 'backedUp' });
    notify('Backup downloaded');
  };
  const pickBackup = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        setRestore(readBackup(String(reader.result)));
        setRestoreError('');
      } catch (err) {
        setRestoreError(err.message);
      }
    };
    reader.readAsText(file);
  };
  const doRestore = () => {
    dispatch({ type: 'replace', state: { ...restore.state, meta: state.meta } });
    setRestore(null);
    notify('Backup restored');
  };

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
    if (!/^[A-Za-z0-9]{1,8}$/.test(f.quotePrefix || '')) e.quotePrefix = 'Use 1 to 8 letters or numbers';
    else if ((f.quotePrefix || '').toUpperCase() === f.numberPrefix.toUpperCase()) e.quotePrefix = 'Use a different prefix from invoices';
    const linkErr = paymentLinkError(f.paymentLink);
    if (linkErr) e.paymentLink = linkErr;
    if (Object.keys(e).length) { setErrors(e); return; }
    dispatch({ type: 'saveSettings', settings: { ...f, vatRate: Number(f.vatRate) || 0, numberPrefix: f.numberPrefix.toUpperCase(), quotePrefix: f.quotePrefix.toUpperCase(), paymentLink: (f.paymentLink || '').trim() } });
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
      <Field select label="Currency" value={f.currency} onChange={(e) => set('currency', e.target.value)} help="New invoices use this. Existing invoices keep their own currency, and the dashboard lists other currencies separately.">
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

  const quoteDefaults = (
    <Section title="Quote defaults">
      <Field select label="Quotes are valid for" value={f.defaultValidDays ?? 14} onChange={(e) => set('defaultValidDays', Number(e.target.value))}>
        {VALIDITY_OPTIONS.map((o) => <MenuItem key={o.days} value={o.days}>{o.label}</MenuItem>)}
      </Field>
      <Field label="Quote number prefix" value={f.quotePrefix || ''} onChange={(e) => set('quotePrefix', e.target.value)} error={errors.quotePrefix}
        help={`Next quote: ${nextInvoiceNumber(state.quotes || [], (f.quotePrefix || 'QUO').toUpperCase())}`} />
      <Field label="Default quote notes" value={f.defaultQuoteNotes || ''} onChange={(e) => set('defaultQuoteNotes', e.target.value)} multiline minRows={2} />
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
      <Field label="Payment link (optional)" value={f.paymentLink || ''} onChange={(e) => set('paymentLink', e.target.value)} error={errors.paymentLink}
        placeholder="https://payf.st/your-shop" inputProps={{ inputMode: 'url' }}
        help="From PayFast, Yoco, SnapScan or your bank. Added to invoices and emails as “Pay online”. {amount} and {number} are filled in for each invoice." />
    </Section>
  );

  const install = <InstallApp />;

  const backup = (
    <Section title="Backup" caption="Your invoices are stored only in this browser. Download a backup regularly and keep it somewhere safe.">
      <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
        Last backup: {state.meta?.lastBackupAt ? formatDateTime(state.meta.lastBackupAt) : 'never'}
      </Typography>
      {restoreError && <Banner tone="overdue">{restoreError}</Banner>}
      <Stack direction={desktop ? 'row' : 'column'} spacing={1.5}>
        <Button variant="contained" startIcon={<FileDownloadOutlined />} onClick={downloadBackup}>Download backup</Button>
        <Button variant="outlined" startIcon={<RestoreRounded />} onClick={() => backupRef.current?.click()}>Restore from backup</Button>
        <input ref={backupRef} type="file" accept="application/json,.json" hidden onChange={pickBackup} aria-label="Choose a backup file" />
      </Stack>
    </Section>
  );

  const restoreDialog = (
    <Dialog open={Boolean(restore)} onClose={() => setRestore(null)} aria-labelledby="restore-title" PaperProps={{ sx: { width: 460, maxWidth: 'calc(100% - 32px)', p: 3.5 } }}>
      {restore && (
        <>
          <Typography id="restore-title" variant="h1" component="h2" sx={{ mb: 1.5 }}>Restore this backup?</Typography>
          <Typography sx={{ fontSize: 15, lineHeight: '22px', color: tokens.ink700 }}>
            The backup{restore.exportedAt ? ` from ${formatDate(restore.exportedAt)}` : ''} has {plural(restore.state.invoices.length, 'invoice')}, {plural((restore.state.quotes || []).length, 'quote')} and {plural(restore.state.clients.length, 'client')}.
            It replaces everything in this browser now: {plural(state.invoices.length, 'invoice')}, {plural((state.quotes || []).length, 'quote')}, {plural(state.clients.length, 'client')} and your settings. You can’t undo this.
          </Typography>
          <Stack direction="row" spacing={1.5} justifyContent="flex-end" sx={{ mt: 3 }}>
            <Button variant="outlined" onClick={() => setRestore(null)}>Cancel</Button>
            <Button onClick={doRestore} sx={{ bgcolor: tokens.status.overdue.bg, color: tokens.status.overdue.fg, '&:hover': { bgcolor: '#F9D5D0' } }}>Replace everything</Button>
          </Stack>
        </>
      )}
    </Dialog>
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
          <Stack spacing={3} sx={{ flex: 1, minWidth: 0 }}>{company}{bank}{quoteDefaults}</Stack>
          <Stack spacing={3} sx={{ width: 440, flexShrink: 0 }}>{money}{defaults}{backup}{install}</Stack>
        </Stack>
      ) : (
        <>
          {company}{money}{defaults}{quoteDefaults}{bank}
          {saveBtn}
          {backup}
          {install}
        </>
      )}
      <Typography variant="caption" color="text.secondary">
        Everything is saved in this browser only. Clearing your browser data removes your invoices.
      </Typography>
      {restoreDialog}
      {guard.dialog}
    </Stack>
  );
}
