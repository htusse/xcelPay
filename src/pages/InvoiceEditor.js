import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Box, Typography, Stack, Button, IconButton, ButtonBase, InputBase, Switch, Menu, MenuItem, ListItemIcon, Dialog, Link,
} from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import RemoveRounded from '@mui/icons-material/RemoveRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import MoreHorizRounded from '@mui/icons-material/MoreHorizRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import SendOutlined from '@mui/icons-material/SendOutlined';
import { tokens } from '../theme';
import { useStore, newInvoice } from '../lib/store';
import { formatMoney, formatDate, parseAmount, readAmount, plural, formatQty } from '../lib/format';
import {
  TERM_OPTIONS, VALIDITY_OPTIONS, CUSTOM, isCustomTerms, REPEAT_OPTIONS, repeatLabel, addPeriod, withIssueDate, discountLabel, KIND, listOf,
  dueDateFor, totals, lineTotal, nextInvoiceNumber, validateStep, validateItem, newId, termsLabel,
} from '../lib/invoice';
import { Card, Field, Avatar, Banner, Pill, DashedAdd, Sheet, KV, useIsDesktop, useIsWide, PageTitle } from '../components/ui';
import { PdfPreview } from '../components/InvoicePDF';
import ClientDialog from '../components/ClientDialog';
import { useNotify } from '../components/Notify';
import { useLeaveGuard, useSafeBack } from '../components/LeaveGuard';

const STEPS = ['Client', 'Items', 'Terms', 'Review'];

const cleanItems = (items) =>
  items.map(({ unitPriceInput, quantityInput, ...it }) => ({ ...it, quantity: Number(it.quantity) || 0, unitPrice: Number(it.unitPrice) || 0 }));

function MobileStepper({ step }) {
  return (
    <Stack direction="row" spacing={0.75} sx={{ px: 2.5, pt: 0.5, pb: 1.5 }} aria-label={`Step ${step + 1} of 4: ${STEPS[step]}`}>
      {STEPS.map((l, i) => (
        <Box key={l} sx={{ flex: 1 }}>
          <Box sx={{ height: 4, borderRadius: 999, bgcolor: i <= step ? tokens.brand600 : tokens.line, mb: 0.75 }} />
          <Typography sx={{ fontSize: 12, fontWeight: i === step ? 600 : 500, color: i === step ? tokens.ink900 : i < step ? tokens.brand700 : tokens.ink500 }}>
            {i + 1} {l}
          </Typography>
        </Box>
      ))}
    </Stack>
  );
}

function DesktopStepper({ step, onJump, maxReached }) {
  return (
    <Card pad={0} sx={{ px: 3, py: 2 }}>
      <Stack direction="row" alignItems="center" spacing={1.5} component="ol" sx={{ m: 0, p: 0, listStyle: 'none' }}>
        {STEPS.map((l, i) => (
          <React.Fragment key={l}>
            <Box component="li" sx={{ display: 'contents' }}>
              <ButtonBase
                onClick={() => onJump(i)}
                disabled={i > maxReached}
                aria-current={i === step ? 'step' : undefined}
                sx={{ gap: 1.25, borderRadius: 2, fontFamily: 'inherit', py: 0.5 }}
              >
                <Box sx={{
                  width: 28, height: 28, borderRadius: 999, display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 600,
                  bgcolor: i < step ? tokens.brand600 : i === step ? tokens.ink900 : '#fff', color: i <= step ? '#fff' : tokens.ink500,
                  border: i > step ? `1px solid ${tokens.line}` : 'none',
                }}>
                  {i < step ? <CheckRounded sx={{ fontSize: 15 }} /> : i + 1}
                </Box>
                <Typography sx={{ fontSize: 14, fontWeight: 600, color: i <= step ? tokens.ink900 : tokens.ink500 }}>{l}</Typography>
              </ButtonBase>
            </Box>
            {i < 3 && <Box aria-hidden sx={{ flex: 1, height: 2, borderRadius: 999, bgcolor: i < step ? tokens.brand600 : tokens.line }} />}
          </React.Fragment>
        ))}
      </Stack>
    </Card>
  );
}

function Radio({ on }) {
  return on ? (
    <Box sx={{ width: 22, height: 22, borderRadius: 999, bgcolor: tokens.brand600, color: '#fff', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
      <CheckRounded sx={{ fontSize: 15 }} />
    </Box>
  ) : (
    <Box sx={{ width: 22, height: 22, borderRadius: 999, border: `2px solid ${tokens.ink300}`, bgcolor: '#fff', flexShrink: 0 }} />
  );
}

function StepClient({ inv, setClient, error, desktop, noun = 'invoice' }) {
  const { state } = useStore();
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const list = state.clients
    .filter((c) => !q.trim() || [c.name, c.email].some((v) => (v || '').toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Stack spacing={2}>
      <Typography variant="h2" component="h2">Who is this {noun} for?</Typography>
      {state.clients.length > 0 && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, height: 48, px: 1.75, borderRadius: 3, bgcolor: '#fff', border: `1px solid ${tokens.line}` }}>
          <SearchRounded sx={{ fontSize: 18, color: tokens.ink500 }} />
          <InputBase value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search clients" inputProps={{ 'aria-label': 'Search clients' }} sx={{ flex: 1, fontSize: 15 }} />
        </Box>
      )}
      {error && <Banner tone="overdue">{error}</Banner>}
      <Box role="radiogroup" aria-label="Client" sx={{ display: 'grid', gridTemplateColumns: desktop ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)', gap: 1.25 }}>
        {list.map((c) => {
          const on = inv.clientId === c.id;
          return (
            <ButtonBase
              key={c.id}
              role="radio"
              aria-checked={on}
              onClick={() => setClient(c)}
              sx={{
                justifyContent: 'flex-start', gap: 1.5, p: 1.75, borderRadius: 3.5, textAlign: 'left', fontFamily: 'inherit',
                bgcolor: on ? tokens.brand50 : '#fff', border: `${on ? 2 : 1}px solid ${on ? tokens.brand600 : tokens.line}`,
                m: on ? 0 : '1px',
              }}
            >
              <Avatar name={c.name} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography noWrap sx={{ fontSize: 15, fontWeight: 600 }}>{c.name}</Typography>
                <Typography noWrap sx={{ fontSize: 13, color: 'text.secondary' }}>{c.email}</Typography>
              </Box>
              <Radio on={on} />
            </ButtonBase>
          );
        })}
      </Box>
      {q && !list.length && <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>No client matches “{q}”.</Typography>}
      <DashedAdd height={desktop ? 48 : 56} onClick={() => setAdding(true)}>
        <AddRounded sx={{ fontSize: 18 }} /> Add a new client
      </DashedAdd>
      <ClientDialog open={adding} onClose={() => setAdding(false)} onSaved={setClient} />
    </Stack>
  );
}

function QtyStepper({ value, onChange, error, id }) {
  const n = Number(value) || 0;
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, flex: 1 }}>
      <Typography component="label" htmlFor={id} sx={{ fontSize: 13, fontWeight: 500, opacity: 0.85 }}>Quantity</Typography>
      <Box sx={{ display: 'flex', alignItems: 'center', height: 48, px: 0.5, borderRadius: 3, bgcolor: '#fff', border: `${error ? 2 : 1}px solid ${error ? tokens.status.overdue.fg : tokens.line}` }}>
        <IconButton aria-label="Decrease quantity" onClick={() => onChange(Math.max(0, +(n - 1).toFixed(2)))} sx={{ bgcolor: tokens.canvas, width: 40, height: 40 }}>
          <RemoveRounded />
        </IconButton>
        <InputBase
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ''))}
          inputProps={{ inputMode: 'decimal', style: { textAlign: 'center', fontWeight: 500 } }}
          sx={{ flex: 1 }}
        />
        <IconButton aria-label="Increase quantity" onClick={() => onChange(+(n + 1).toFixed(2))} sx={{ bgcolor: tokens.canvas, width: 40, height: 40 }}>
          <AddRounded />
        </IconButton>
      </Box>
      {error && <Typography sx={{ fontSize: 12, color: tokens.status.overdue.fg }}>{error}</Typography>}
    </Box>
  );
}

function LineItemSheet({ open, onClose, item, onSave, currency, recent }) {
  const blank = { description: '', quantity: 1, unitPriceInput: '' };
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState({});
  useEffect(() => {
    if (open) {
      setF(item ? { ...item, unitPriceInput: item.unitPriceInput ?? String(item.unitPrice ?? '') } : blank);
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item]);
  const unitPrice = parseAmount(f.unitPriceInput);
  const submit = (again) => {
    const candidate = { ...f, unitPrice };
    const e = validateItem(candidate, currency);
    if (Object.keys(e).length) { setErrors(e); return; }
    onSave({ id: f.id || newId('item'), description: f.description.trim(), quantity: Number(f.quantity), unitPrice, unitPriceInput: f.unitPriceInput });
    if (again) { setF(blank); setErrors({}); } else onClose();
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={item ? 'Edit line item' : 'Add line item'}
      actions={[
        !item && <Button key="a" variant="text" fullWidth onClick={() => submit(true)}>Save and add another</Button>,
        <Button key="s" variant="contained" fullWidth onClick={() => submit(false)}>{item ? 'Save item' : 'Add item'}</Button>,
      ].filter(Boolean)}
    >
      <Field
        label="Description"
        value={f.description}
        onChange={(e) => { setF({ ...f, description: e.target.value }); setErrors({ ...errors, description: undefined }); }}
        error={errors.description}
        placeholder="Description"
        autoFocus
      />
      {!item && recent.length > 0 && (
        <Stack spacing={1}>
          <Typography variant="overline" color="text.secondary">Recent items</Typography>
          <Stack direction="row" spacing={1} sx={{ overflowX: 'auto', pb: 0.5, scrollbarWidth: 'none' }}>
            {recent.map((r) => (
              <Pill key={r.description} onClick={() => setF({ ...f, description: r.description, unitPriceInput: String(r.unitPrice) })}>
                {r.description} · {formatMoney(r.unitPrice, currency)}
              </Pill>
            ))}
          </Stack>
        </Stack>
      )}
      <Stack direction="row" spacing={1.5} alignItems="flex-start">
        <QtyStepper id="item-qty" value={f.quantity} onChange={(v) => { setF({ ...f, quantity: v }); setErrors({ ...errors, quantity: undefined }); }} error={errors.quantity} />
        <Field
          sx={{ flex: 1 }}
          label={`Unit price (${currency})`}
          value={f.unitPriceInput}
          onChange={(e) => { setF({ ...f, unitPriceInput: e.target.value }); setErrors({ ...errors, unitPrice: undefined }); }}
          error={errors.unitPrice}
          placeholder="0,00"
          inputProps={{ inputMode: 'decimal' }}
        />
      </Stack>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 2, py: 1.5, borderRadius: 3, bgcolor: tokens.canvas }}>
        <Typography sx={{ fontSize: 14, color: tokens.ink700 }}>Line total</Typography>
        <Typography variant="h3" component="span">{formatMoney((Number(f.quantity) || 0) * unitPrice, currency)}</Typography>
      </Stack>
    </Sheet>
  );
}

function ItemCard({ item, currency, onEdit, onRemove, error }) {
  const [anchor, setAnchor] = useState(null);
  return (
    <Box sx={{ position: 'relative' }}>
      <ButtonBase
        onClick={onEdit}
        sx={{
          width: '100%', textAlign: 'left', fontFamily: 'inherit', display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 1,
          p: 2, pr: 6, borderRadius: 4, bgcolor: '#fff', border: `${error ? 2 : 1}px solid ${error ? tokens.status.overdue.fg : tokens.line}`,
        }}
      >
        <Typography sx={{ fontSize: 15, fontWeight: 600 }}>{item.description || 'No description'}</Typography>
        <Stack direction="row" justifyContent="space-between">
          <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>{formatQty(item.quantity)} × {formatMoney(item.unitPrice, currency)}</Typography>
        </Stack>
      </ButtonBase>
      <IconButton aria-label={`Options for ${item.description || 'item'}`} onClick={(e) => setAnchor(e.currentTarget)} sx={{ position: 'absolute', top: 6, right: 6 }}>
        <MoreHorizRounded sx={{ color: tokens.ink500 }} />
      </IconButton>
      <Typography sx={{ position: 'absolute', right: 16, bottom: 16, fontSize: 15, fontWeight: 600, pointerEvents: 'none' }}>
        {formatMoney(lineTotal(item), currency)}
      </Typography>
      {error && (error.unitPrice || error.quantity) && (
        <Typography role="alert" sx={{ mt: 0.75, fontSize: 12, lineHeight: '16px', color: tokens.status.overdue.fg }}>{error.unitPrice || error.quantity}. Tap to fix.</Typography>
      )}
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
        <MenuItem onClick={() => { setAnchor(null); onEdit(); }}><ListItemIcon><EditOutlined fontSize="small" /></ListItemIcon>Edit</MenuItem>
        <MenuItem onClick={() => { setAnchor(null); onRemove(); }} sx={{ color: tokens.status.overdue.fg }}>
          <ListItemIcon><DeleteOutlineRounded fontSize="small" sx={{ color: tokens.status.overdue.fg }} /></ListItemIcon>Remove
        </MenuItem>
      </Menu>
    </Box>
  );
}

function ItemRow({ item, currency, onChange, onRemove, errors = {}, autoFocus }) {
  const rowError = errors.unitPrice || errors.quantity;
  return (
    <Stack spacing={0.75}>
      <Stack direction="row" spacing={1.5} alignItems="flex-start">
        <Field sx={{ flex: 1 }} label="Description" value={item.description} error={errors.description} autoFocus={autoFocus}
          onChange={(e) => onChange({ ...item, description: e.target.value })} placeholder="What are you billing for?" />
        <Field sx={{ width: 76 }} label="Qty" value={item.quantityInput ?? item.quantity} error={errors.quantity ? ' ' : undefined}
          FormHelperTextProps={{ sx: { display: 'none' } }} inputProps={{ inputMode: 'decimal' }}
          onChange={(e) => { const v = e.target.value.replace(/[^\d.]/g, ''); onChange({ ...item, quantityInput: v, quantity: Number(v) || 0 }); }} />
        <Field sx={{ width: 150 }} label={`Unit price (${currency})`} value={item.unitPriceInput ?? String(item.unitPrice)} error={errors.unitPrice ? ' ' : undefined}
          FormHelperTextProps={{ sx: { display: 'none' } }} inputProps={{ inputMode: 'decimal' }} placeholder="0,00"
          onChange={(e) => onChange({ ...item, unitPriceInput: e.target.value, unitPrice: parseAmount(e.target.value) })} />
        <Box sx={{ width: 120, height: 48, mt: '24.5px', display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
          <Typography sx={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap' }}>{formatMoney(lineTotal(item), currency)}</Typography>
        </Box>
        <IconButton aria-label={`Remove ${item.description || 'item'}`} onClick={onRemove} sx={{ mt: '24.5px', width: 48, height: 48, border: `1px solid ${tokens.line}`, bgcolor: '#fff' }}>
          <DeleteOutlineRounded sx={{ color: tokens.ink500 }} />
        </IconButton>
      </Stack>
      {rowError && <Typography role="alert" sx={{ fontSize: 12, lineHeight: '16px', color: tokens.status.overdue.fg }}>{[errors.quantity && `Quantity: ${errors.quantity}`, errors.unitPrice].filter(Boolean).join(' · ')}</Typography>}
    </Stack>
  );
}

function Totals({ inv }) {
  const t = totals(inv);
  return (
    <Card>
      <KV k="Subtotal" v={formatMoney(t.subtotal, inv.currency)} />
      {t.discount > 0 && <KV k={discountLabel(inv.discount)} v={`-${formatMoney(t.discount, inv.currency)}`} />}
      <KV k={inv.vatEnabled ? `VAT (${inv.vatRate}%)` : 'VAT'} v={inv.vatEnabled ? formatMoney(t.vat, inv.currency) : 'Not charged'} muted={!inv.vatEnabled} />
      <Box sx={{ height: '1px', bgcolor: 'divider' }} />
      <KV k="Total" v={formatMoney(t.total, inv.currency)} strong />
    </Card>
  );
}

function StepItems({ inv, setItems, errors, desktop, recent }) {
  const [sheet, setSheet] = useState(null); // {item} | 'new'
  const [focusId, setFocusId] = useState(null);
  const update = (it) => setItems(inv.items.map((x) => (x.id === it.id ? it : x)));
  const remove = (id) => setItems(inv.items.filter((x) => x.id !== id));
  const unused = recent.filter((r) => !inv.items.some((x) => x.description.trim() === r.description));
  return (
    <Stack spacing={2}>
      <Typography variant="h2" component="h2">What are you billing for?</Typography>
      {errors.items && <Banner tone="overdue">{errors.items}</Banner>}
      {desktop ? (
        <Stack spacing={2}>
          {inv.items.map((it, i) => (
            <ItemRow key={it.id} item={it} currency={inv.currency} errors={errors[`item${i}`]} autoFocus={focusId === it.id}
              onChange={update} onRemove={() => remove(it.id)} />
          ))}
          <DashedAdd height={48} onClick={() => { const it = { id: newId('item'), description: '', quantity: 1, unitPrice: 0, unitPriceInput: '' }; setFocusId(it.id); setItems([...inv.items, it]); }}>
            <AddRounded sx={{ fontSize: 18 }} /> Add line item
          </DashedAdd>
          {unused.length > 0 && (
            <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: 'wrap', rowGap: 1 }}>
              <Typography variant="overline" color="text.secondary" sx={{ mr: 0.5 }}>Add a recent item</Typography>
              {unused.map((r) => (
                <Pill key={r.description} onClick={() => {
                  const blankRow = inv.items.find((x) => !x.description.trim() && !x.unitPrice);
                  const it = { id: blankRow ? blankRow.id : newId('item'), description: r.description, quantity: 1, unitPrice: r.unitPrice, unitPriceInput: String(r.unitPrice) };
                  setItems(blankRow ? inv.items.map((x) => (x.id === blankRow.id ? it : x)) : [...inv.items, it]);
                }}>
                  {r.description} · {formatMoney(r.unitPrice, inv.currency)}
                </Pill>
              ))}
            </Stack>
          )}
        </Stack>
      ) : (
        <Stack spacing={1.25}>
          {inv.items.map((it, i) => (
            <ItemCard key={it.id} item={it} currency={inv.currency} error={errors[`item${i}`]} onEdit={() => setSheet({ item: it })} onRemove={() => remove(it.id)} />
          ))}
          <DashedAdd onClick={() => setSheet('new')}><AddRounded sx={{ fontSize: 18 }} /> Add line item</DashedAdd>
        </Stack>
      )}
      {!desktop && <Totals inv={inv} />}
      <LineItemSheet
        open={Boolean(sheet)}
        item={sheet && sheet !== 'new' ? sheet.item : null}
        currency={inv.currency}
        recent={recent}
        onClose={() => setSheet(null)}
        onSave={(it) => (inv.items.some((x) => x.id === it.id) ? update(it) : setItems((prev) => [...prev, it]))}
      />
    </Stack>
  );
}

function StepTerms({ inv, patch, errors, desktop, K }) {
  const { state } = useStore();
  const quote = K.kind === 'quote';
  const pair = (a, b) => (desktop ? <Stack direction="row" spacing={2}>{a}{b}</Stack> : <>{a}{b}</>);
  const options = [...(quote ? VALIDITY_OPTIONS : TERM_OPTIONS), { days: CUSTOM, label: 'Custom date' }];
  const custom = isCustomTerms(inv.termsDays);
  const d = inv.discount || null;
  const dType = d ? d.type : '';
  const setDiscount = (type, valueInput) => {
    if (!type) { patch({ discount: null }); return; }
    const v = valueInput ?? d?.valueInput ?? (d?.value != null ? String(d.value) : '');
    patch({ discount: { type, valueInput: v, value: readAmount(v).value || 0 } });
  };
  const t = totals(inv);
  const every = inv.recurrence?.every || '';
  return (
    <Stack spacing={desktop ? 2.5 : 2}>
      <Typography variant="h2" component="h2">Dates and terms</Typography>
      {pair(
        <Field sx={{ flex: 1 }} label={`${K.Noun} number`} value={inv.number} onChange={(e) => patch({ number: e.target.value })} error={errors.number} help="Numbered automatically. You can change it." />,
        <Field sx={{ flex: 1 }} label="Issue date" type="date" value={inv.issueDate} error={errors.issueDate}
          onChange={(e) => setInvDate(inv, e.target.value, patch)} help={desktop ? 'Today by default' : undefined} />
      )}
      <Stack spacing={1}>
        <Typography id="terms-label" sx={{ fontSize: 13, fontWeight: 500, opacity: 0.85 }}>{quote ? 'Valid for' : 'Payment terms'}</Typography>
        <Box role="group" aria-labelledby="terms-label" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          {options.map((o) => (
            <Pill key={o.days} selected={o.days === CUSTOM ? custom : !custom && Number(inv.termsDays) === o.days}
              onClick={() => patch(o.days === CUSTOM ? { termsDays: CUSTOM } : { termsDays: o.days, dueDate: dueDateFor(inv.issueDate, o.days) })}>{o.label}</Pill>
          ))}
        </Box>
      </Stack>
      {custom && (
        <Field label={quote ? 'Valid until' : 'Due date'} type="date" value={inv.dueDate} error={errors.dueDate}
          inputProps={{ min: inv.issueDate }} onChange={(e) => patch({ dueDate: e.target.value })} sx={{ maxWidth: desktop ? 320 : 'none' }} />
      )}
      <Stack direction="row" spacing={1.5} alignItems="center" sx={{ p: 1.75, borderRadius: 3.5, bgcolor: tokens.brand50 }}>
        <CalendarTodayOutlined sx={{ fontSize: 20, color: tokens.brand700 }} />
        <Box>
          <Typography sx={{ fontSize: 15, fontWeight: 600, color: tokens.brand700 }}>{K.dueLabel} {formatDate(inv.dueDate)}</Typography>
          <Typography variant="caption" sx={{ color: tokens.ink700 }}>
            {custom ? 'Date you chose' : Number(inv.termsDays) === 0 ? (quote ? 'Valid on the day only' : 'Due on receipt') : `${inv.termsDays} days after the issue date`}
          </Typography>
        </Box>
      </Stack>
      <Card>
        <Stack spacing={1}>
          <Typography id="discount-label" sx={{ fontSize: 15, fontWeight: 600 }}>Discount</Typography>
          <Box role="group" aria-labelledby="discount-label" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {[['', 'No discount'], ['percent', 'Percentage'], ['amount', 'Amount']].map(([k, label]) => (
              <Pill key={k || 'none'} selected={dType === k} onClick={() => setDiscount(k)}>{label}</Pill>
            ))}
          </Box>
          {dType && (
            <Stack direction="row" spacing={1.5} alignItems="flex-start">
              <Field label={dType === 'percent' ? 'Discount (%)' : `Discount (${inv.currency})`} value={d.valueInput ?? String(d.value ?? '')} error={errors.discount}
                inputProps={{ inputMode: 'decimal' }} onChange={(e) => setDiscount(dType, e.target.value)} sx={{ maxWidth: 200 }} />
              {t.discount > 0 && <Typography sx={{ pt: '34px', fontSize: 14, color: tokens.ink700 }}>-{formatMoney(t.discount, inv.currency)}</Typography>}
            </Stack>
          )}
        </Stack>
        <Box sx={{ height: '1px', bgcolor: 'divider', my: 1 }} />
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Box sx={{ flex: 1 }}>
            <Typography component="label" htmlFor="vat-toggle" sx={{ fontSize: 15, fontWeight: 600 }}>Charge VAT</Typography>
            <Typography sx={{ fontSize: 13, lineHeight: '18px', color: 'text.secondary' }}>
              {state.settings.vatRegistered
                ? 'On by default because your company is VAT registered.'
                : 'Off because your company is not VAT registered. Change the default in Settings.'}
            </Typography>
          </Box>
          <Switch id="vat-toggle" checked={inv.vatEnabled} onChange={(e) => patch({ vatEnabled: e.target.checked })} />
        </Stack>
        {inv.vatEnabled && (
          <Field label="VAT rate (%)" value={inv.vatRate} error={errors.vatRate} inputProps={{ inputMode: 'decimal' }}
            onChange={(e) => patch({ vatRate: e.target.value.replace(/[^\d.]/g, '') })} sx={{ maxWidth: 200 }} />
        )}
      </Card>
      {!quote && (
        <Stack spacing={1}>
          <Typography id="repeat-label" sx={{ fontSize: 13, fontWeight: 500, opacity: 0.85 }}>Repeat this invoice</Typography>
          <Box role="group" aria-labelledby="repeat-label" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {REPEAT_OPTIONS.map((o) => (
              <Pill key={o.every || 'none'} selected={every === o.every}
                onClick={() => patch({ recurrence: o.every ? { every: o.every, next: inv.recurrence?.every === o.every ? inv.recurrence.next : addPeriod(inv.issueDate, o.every), active: true } : null })}>{o.label}</Pill>
            ))}
          </Box>
          {every && (
            <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
              A new draft copy is created on {formatDate(inv.recurrence.next)}, then {repeatLabel(every).toLowerCase()}, when XcelPay is open. You check and send each one.
            </Typography>
          )}
        </Stack>
      )}
      <Field label={`Notes for your client (optional)`} value={inv.notes} onChange={(e) => patch({ notes: e.target.value })} multiline minRows={3} placeholder={quote ? 'What’s included, and how to accept.' : 'Thank you for your business.'} />
    </Stack>
  );
}

// A new issue date moves the due date with it (keeping a custom date's gap) and the first repeat date.
function setInvDate(inv, issueDate, patch) {
  const moved = withIssueDate(inv, issueDate);
  const p = { issueDate: moved.issueDate, dueDate: moved.dueDate };
  if (inv.recurrence?.every && !inv.sentAt) p.recurrence = { ...inv.recurrence, next: addPeriod(issueDate, inv.recurrence.every) };
  patch(p);
}

function ReviewBlock({ title, onEdit, children, last }) {
  return (
    <Stack spacing={1.25} sx={{ pb: last ? 0 : 2, borderBottom: last ? 'none' : `1px solid ${tokens.line}` }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="overline" color="text.secondary">{title}</Typography>
        <Link component="button" onClick={onEdit} underline="hover" sx={{ fontSize: 13, fontWeight: 600 }} aria-label={`Edit ${title.toLowerCase()}`}>Edit</Link>
      </Stack>
      {children}
    </Stack>
  );
}

function StepReview({ inv, jump, desktop, K }) {
  const t = totals(inv);
  const blocks = [
    <ReviewBlock key="c" title={K.kind === 'quote' ? 'Prepared for' : 'Bill to'} onEdit={() => jump(0)}>
      <Box>
        <Typography sx={{ fontSize: 15, fontWeight: 600 }}>{inv.client?.name}</Typography>
        <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{[inv.client?.email, desktop && inv.client?.address].filter(Boolean).join(' · ')}</Typography>
      </Box>
    </ReviewBlock>,
    <ReviewBlock key="i" title="Items" onEdit={() => jump(1)}>
      {inv.items.map((it) => (
        <KV key={it.id} k={<Box component="span" sx={{ color: 'text.primary' }}>{it.description}{Number(it.quantity) !== 1 ? ` × ${formatQty(it.quantity)}` : ''}</Box>} v={formatMoney(lineTotal(it), inv.currency)} />
      ))}
      {t.discount > 0 && <KV k={discountLabel(inv.discount)} v={`-${formatMoney(t.discount, inv.currency)}`} />}
      <KV k={inv.vatEnabled ? `VAT (${inv.vatRate}%)` : 'VAT'} v={inv.vatEnabled ? formatMoney(t.vat, inv.currency) : 'Not charged'} muted={!inv.vatEnabled} />
      <KV k="Total" v={formatMoney(t.total, inv.currency)} strong />
    </ReviewBlock>,
    <ReviewBlock key="t" title="Terms" onEdit={() => jump(2)} last>
      <KV k={`${K.Noun} number`} v={inv.number} />
      <KV k="Issued" v={formatDate(inv.issueDate)} />
      <KV k={K.dueLabel} v={isCustomTerms(inv.termsDays) ? formatDate(inv.dueDate) : `${formatDate(inv.dueDate)} (${termsLabel(inv.termsDays)})`} />
      {inv.recurrence?.every && <KV k="Repeats" v={`${repeatLabel(inv.recurrence.every)}, next ${formatDate(inv.recurrence.next)}`} />}
      {inv.notes?.trim() && <KV k="Notes" v={inv.notes.trim()} wrap />}
    </ReviewBlock>,
  ];
  return (
    <Stack spacing={2}>
      <Typography variant="h2" component="h2">Check and send</Typography>
      {desktop ? blocks : blocks.map((b) => <Card key={b.key}>{React.cloneElement(b, { last: true })}</Card>)}
    </Stack>
  );
}

export default function InvoiceEditor({ kind = 'invoice' }) {
  const K = KIND[kind];
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const desktop = useIsDesktop();
  const wide = useIsWide();
  const notify = useNotify();
  const { state, dispatch } = useStore();
  const docs = listOf(state, kind);
  const prefix = state.settings[K.prefixKey] || K.defaultPrefix;
  const existing = id ? docs.find((i) => i.id === id) : null;
  const editing = Boolean(existing);
  // Remembers that this invoice existed when the editor opened, to tell "deleted elsewhere" from "never existed".
  const wasFound = useRef(Boolean(existing));

  const [inv, setInv] = useState(() => {
    if (existing) return JSON.parse(JSON.stringify(existing));
    const fresh = newInvoice({ ...state, clientId: params.get('client'), kind });
    return { ...fresh, number: nextInvoiceNumber(docs, prefix) };
  });
  const startStep = params.has('step') ? Math.min(3, Math.max(0, Number(params.get('step')) || 0)) : null;
  const [step, setStep] = useState(() => (existing ? startStep ?? 1 : params.get('client') ? 1 : 0));
  const [maxReached, setMaxReached] = useState(existing ? 3 : params.get('client') ? 1 : 0);
  const [errors, setErrors] = useState({});
  const [preview, setPreview] = useState(false);
  const topRef = useRef(null);
  const initialJson = useRef(JSON.stringify(inv));
  const dirty = JSON.stringify(inv) !== initialJson.current;
  const guard = useLeaveGuard(dirty, {
    title: editing ? 'Discard your changes?' : `Leave this ${K.noun}?`,
    body: editing ? `Your changes to ${existing?.number} haven’t been saved.` : `This ${K.noun} hasn’t been saved. Save it as a draft to keep it.`,
  });
  const safeBack = useSafeBack();

  const recent = useMemo(() => {
    const seen = new Map();
    [...state.invoices, ...(state.quotes || [])].reverse().forEach((i) => i.items.forEach((it) => {
      if (it.description && !seen.has(it.description)) seen.set(it.description, { description: it.description, unitPrice: it.unitPrice });
    }));
    return [...seen.values()].slice(0, 4);
  }, [state.invoices, state.quotes]);

  if (id && !existing && wasFound.current) {
    // Deleted in another tab or window while this one was editing it.
    const saveCopy = () => {
      const taken = (n) => docs.some((o) => o.number === n);
      const n = inv.number.trim();
      const copy = {
        ...inv, id: newId(kind === 'quote' ? 'quo' : 'inv'), status: 'draft', sentAt: undefined, paidAt: undefined, reminders: [], payments: [],
        number: n && !taken(n) ? n : nextInvoiceNumber(docs, prefix),
      };
      dispatch({ type: 'saveInvoice', invoice: copy });
      guard.allow();
      notify(`Saved as draft ${copy.number}`);
      navigate(`${K.base}/${copy.id}`);
    };
    return (
      <Stack spacing={2} sx={{ p: desktop ? 0 : 2.5, maxWidth: 560 }}>
        <Typography variant="h1">This {K.noun} was deleted</Typography>
        <Typography sx={{ color: tokens.ink700 }}>
          It was deleted in another tab or window while you were editing it.
          {dirty ? ' Your unsaved changes are still here: save them as a new draft to keep them.' : ''}
        </Typography>
        <Stack direction="row" spacing={1.5}>
          {dirty && <Button variant="contained" onClick={saveCopy}>Save as a new draft</Button>}
          <Button variant={dirty ? 'outlined' : 'contained'} onClick={() => navigate(K.base)}>Back to {K.plural}</Button>
        </Stack>
        {guard.dialog}
      </Stack>
    );
  }

  if (id && !existing) {
    return (
      <Stack spacing={2} sx={{ p: desktop ? 0 : 2.5 }}>
        <Typography variant="h1">{K.Noun} not found</Typography>
        <Button variant="contained" onClick={() => navigate(K.base)} sx={{ alignSelf: 'flex-start' }}>Back to {K.plural}</Button>
      </Stack>
    );
  }

  const patch = (p) => {
    setInv((x) => ({ ...x, ...p }));
    const cleared = Object.keys(p).reduce((acc, k) => ({ ...acc, [k]: undefined }), {});
    setErrors((e) => ({ ...e, ...cleared }));
  };
  const setItems = (next) => {
    setInv((x) => ({ ...x, items: typeof next === 'function' ? next(x.items) : next }));
    setErrors({});
  };
  const setClient = (c) => {
    patch({ clientId: c.id, client: { name: c.name, email: c.email, phone: c.phone, address: c.address, vatNumber: c.vatNumber } });
    setErrors({});
  };
  const goto = (s) => {
    setStep(s);
    setMaxReached((m) => Math.max(m, s));
    setErrors({});
    window.scrollTo({ top: 0 });
  };
  const next = () => {
    const e = validateStep(step, inv, docs);
    if (Object.keys(e).length) { setErrors(e); return; }
    goto(step + 1);
  };
  const jump = (s) => {
    // Moving forward checks every step in between.
    for (let k = step; k < s; k += 1) {
      const e = validateStep(k, inv, docs);
      if (Object.keys(e).length) { setStep(k); setErrors(e); return; }
    }
    goto(s);
  };

  const persist = () => {
    const saved = {
      ...inv,
      number: inv.number.trim() || nextInvoiceNumber(docs, prefix),
      vatRate: Number(inv.vatRate) || 0,
      discount: inv.discount && Number(inv.discount.value) > 0 ? { type: inv.discount.type, value: Number(inv.discount.value) } : null,
      dueDate: isCustomTerms(inv.termsDays) ? inv.dueDate : dueDateFor(inv.issueDate, inv.termsDays),
      items: cleanItems(inv.items.filter((it) => it.description?.trim() || Number(it.unitPrice))),
    };
    dispatch({ type: 'saveInvoice', invoice: saved });
    return saved;
  };
  const firstProblem = (steps) => {
    for (const k of steps) {
      const e = validateStep(k, inv, docs);
      if (Object.keys(e).length) return { step: k, errors: e };
    }
    return null;
  };
  const showProblem = (p) => {
    setStep(p.step);
    setMaxReached((m) => Math.max(m, p.step));
    setErrors(p.errors);
    window.scrollTo({ top: 0 });
  };
  const leaveTo = (path) => {
    guard.allow();
    navigate(path);
  };
  const saveDraft = () => {
    if (editing && existing.status !== 'draft') {
      // A sent or paid document must stay complete and valid, whichever save button is used.
      const p = firstProblem([0, 1, 2]);
      if (p) { showProblem(p); notify('Fix the highlighted field before saving'); return; }
    } else {
      // Drafts may be unfinished, but never saved with an unclear amount or a duplicate number.
      const badAmount = inv.items.some((it) => it.unitPriceInput !== undefined && it.unitPriceInput !== '' && (readAmount(it.unitPriceInput).ambiguous || readAmount(it.unitPriceInput).invalid));
      if (badAmount) { showProblem({ step: 1, errors: validateStep(1, inv, docs) }); notify('Fix the highlighted price before saving'); return; }
      const n = inv.number.trim();
      if (n && docs.some((o) => o.id !== inv.id && o.number === n)) {
        showProblem({ step: 2, errors: { number: `Another ${K.noun} already uses this number` } });
        notify(`Change the ${K.noun} number before saving`);
        return;
      }
    }
    const saved = persist();
    notify(editing ? 'Changes saved' : `${saved.number} saved as draft`);
    leaveTo(`${K.base}/${saved.id}`);
  };
  const finish = (send) => {
    const p = firstProblem([0, 1, 2]);
    if (p) { showProblem(p); return; }
    const saved = persist();
    notify(editing ? 'Changes saved' : `${saved.number} saved`);
    leaveTo(`${K.base}/${saved.id}${send ? '?send=1' : ''}`);
  };
  const cancel = () => (editing ? navigate(`${K.base}/${existing.id}`) : safeBack(K.base));

  const sent = editing && existing.status !== 'draft';
  const title = editing ? `Edit ${existing.number}` : `New ${K.noun}`;
  const nextLabel = step < 3 ? `Next: ${STEPS[step + 1]}` : null;

  const stepBody = [
    <StepClient key={0} inv={inv} setClient={setClient} error={errors.client} desktop={desktop} noun={K.noun} />,
    <StepItems key={1} inv={inv} setItems={setItems} errors={errors} desktop={desktop} recent={recent} />,
    <StepTerms key={2} inv={inv} patch={patch} errors={errors} desktop={desktop} K={K} />,
    <StepReview key={3} inv={inv} jump={jump} desktop={desktop} K={K} />,
  ][step];

  const finishButtons = sent
    ? [
        <Button key="r" variant="outlined" startIcon={<SendOutlined />} onClick={() => finish(true)}>Save and resend</Button>,
        <Button key="s" variant="contained" onClick={() => finish(false)}>Save changes</Button>,
      ]
    : [
        <Button key="d" variant={desktop ? 'outlined' : 'text'} onClick={saveDraft}>Save as draft</Button>,
        <Button key="s" variant="contained" startIcon={<SendOutlined />} onClick={() => finish(true)}>Save and send</Button>,
      ];

  const paid = editing && existing.status === 'paid';
  const sentBanner = sent && (
    <Banner tone="warning">
      {kind === 'quote'
        ? `This quote was sent${existing.sentAt ? ` on ${formatDate(existing.sentAt, desktop ? undefined : 'd MMM')}` : ''}. Save your changes, then resend it so your client has the latest version.`
        : paid
        ? `This invoice is marked as paid${existing.paidAt ? ` (${formatDate(existing.paidAt, desktop ? undefined : 'd MMM')})` : ''}. Your changes won’t affect that payment. If the amount changes, tell your client and resend it.`
        : desktop
          ? `This invoice was sent${existing.sentAt ? ` on ${formatDate(existing.sentAt)}` : ''}. Save your changes, then resend it so your client has the latest version.`
          : `Already sent${existing.sentAt ? ` on ${formatDate(existing.sentAt, 'd MMM')}` : ''}. Save your changes, then resend it so your client has the latest version.`}
    </Banner>
  );

  const pdfDialog = (
    <Dialog fullScreen open={preview} onClose={() => setPreview(false)} PaperProps={{ sx: { bgcolor: tokens.canvas } }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: 1.5, py: 1, bgcolor: '#fff', borderBottom: `1px solid ${tokens.line}` }}>
        <IconButton aria-label="Close preview" onClick={() => setPreview(false)}><CloseRounded /></IconButton>
        <Typography variant="h3" component="h2">PDF preview</Typography>
        <Box sx={{ width: 40 }} />
      </Stack>
      <Box sx={{ p: 2 }}><PdfPreview invoice={inv} settings={state.settings} /></Box>
    </Dialog>
  );

  if (desktop) {
    const t = totals(inv);
    const aside = step === 3 ? (
      <Box sx={{ p: 2.5, borderRadius: 4, bgcolor: tokens.line }}>
        <Typography variant="overline" sx={{ display: 'block', textAlign: 'center', mb: 1.5, color: tokens.ink700 }}>PDF preview</Typography>
        <PdfPreview invoice={inv} settings={state.settings} />
      </Box>
    ) : (
      <Card pad={2.5}>
        <Typography variant="overline" color="text.secondary">Summary</Typography>
        {inv.client ? (
          <Stack direction="row" spacing={1.5} alignItems="center">
            <Avatar name={inv.client.name} />
            <Box sx={{ minWidth: 0 }}>
              <Typography noWrap sx={{ fontSize: 15, fontWeight: 600 }}>{inv.client.name}</Typography>
              <Typography noWrap sx={{ fontSize: 13, color: 'text.secondary' }}>{inv.client.email}</Typography>
            </Box>
          </Stack>
        ) : <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>No client chosen yet</Typography>}
        <Box sx={{ height: '1px', bgcolor: 'divider' }} />
        {inv.items.length ? (
          <>
            <KV k="Subtotal" v={formatMoney(t.subtotal, inv.currency)} />
            {t.discount > 0 && <KV k={discountLabel(inv.discount)} v={`-${formatMoney(t.discount, inv.currency)}`} />}
            <KV k={inv.vatEnabled ? `VAT (${inv.vatRate}%)` : 'VAT'} v={inv.vatEnabled ? formatMoney(t.vat, inv.currency) : 'Not charged'} muted={!inv.vatEnabled} />
            <Box sx={{ height: '1px', bgcolor: 'divider' }} />
            <KV k="Total" v={formatMoney(t.total, inv.currency)} strong />
          </>
        ) : <KV k="Items" v="Added in step 2" muted />}
        <KV k={K.dueLabel} v={maxReached >= 2 || editing ? formatDate(inv.dueDate) : 'Set in step 3'} muted={!(maxReached >= 2 || editing)} />
      </Card>
    );
    return (
      <Stack spacing={3} ref={topRef}>
        <PageTitle
          title={<Typography variant="display">{title}</Typography>}
          sub={editing ? (sent ? `Sent to ${existing.client?.name}${existing.sentAt ? ` on ${formatDate(existing.sentAt)}` : ''}` : 'Draft') : `${inv.number} · ${plural(inv.items.length, 'item')}`}
          actions={[
            <Button key="c" variant="text" onClick={cancel}>{editing ? 'Discard changes' : 'Cancel'}</Button>,
            <Button key="s" variant="outlined" onClick={saveDraft}>{editing ? 'Save changes' : 'Save draft'}</Button>,
          ]}
        />
        {sentBanner}
        {guard.dialog}
        <DesktopStepper step={step} onJump={jump} maxReached={maxReached} />
        <Stack direction={wide ? 'row' : 'column'} spacing={3} alignItems={wide ? 'flex-start' : 'stretch'}>
          <Stack spacing={2} sx={{ flex: 1, minWidth: 0 }}>
            <Card pad={3} gap={2}>{stepBody}</Card>
            <Stack direction="row" justifyContent="space-between">
              {step > 0 ? <Button variant="outlined" onClick={() => goto(step - 1)}>Back</Button> : <span />}
              {nextLabel ? <Button variant="contained" onClick={next}>{nextLabel}</Button> : <Stack direction="row" spacing={1.5}>{finishButtons}</Stack>}
            </Stack>
          </Stack>
          <Box sx={wide ? { width: step === 3 ? 400 : 320, flexShrink: 0, position: 'sticky', top: 24 } : { maxWidth: step === 3 ? 560 : 'none' }}>{aside}</Box>
        </Stack>
      </Stack>
    );
  }

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', bgcolor: tokens.canvas }}>
      <Box sx={{ position: 'sticky', top: 0, zIndex: 10, bgcolor: tokens.canvas }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: 1.5, pt: 1, pb: 1 }}>
          {step === 0 ? (
            <IconButton aria-label="Close" onClick={cancel}><CloseRounded /></IconButton>
          ) : (
            <IconButton aria-label="Back" onClick={() => goto(step - 1)}><ChevronLeftRounded /></IconButton>
          )}
          <Typography variant="h3" component="h1">{title}</Typography>
          <Button variant="text" size="small" onClick={saveDraft} sx={{ minHeight: 40 }}>{editing ? 'Save' : 'Save draft'}</Button>
        </Stack>
        <MobileStepper step={step} />
      </Box>
      <Stack spacing={2} sx={{ flex: 1, px: 2.5, pt: 1, pb: 3 }}>
        {sentBanner}
        {stepBody}
        {step === 3 && (
          <Button variant="outlined" startIcon={<VisibilityOutlined />} onClick={() => setPreview(true)} fullWidth>Preview PDF</Button>
        )}
      </Stack>
      <Box sx={{ position: 'sticky', bottom: 0, bgcolor: '#fff', borderTop: `1px solid ${tokens.line}`, px: 2.5, pt: 1.5, pb: 'calc(20px + env(safe-area-inset-bottom))' }}>
        {nextLabel ? (
          <Stack direction="row" spacing={1.5}>
            {step > 0 && <Button variant="outlined" onClick={() => goto(step - 1)}>Back</Button>}
            <Button variant="contained" onClick={next} sx={{ flex: 1 }}>{nextLabel}</Button>
          </Stack>
        ) : (
          <Stack spacing={0.5}>
            {[...finishButtons].reverse().map((b) => React.cloneElement(b, { fullWidth: true, variant: b.props.variant === 'outlined' && !sent ? 'text' : b.props.variant }))}
          </Stack>
        )}
      </Box>
      {pdfDialog}
      {guard.dialog}
    </Box>
  );
}
