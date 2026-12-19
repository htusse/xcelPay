import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Typography, Stack, ButtonBase, IconButton, Menu, MenuItem, ListItemIcon } from '@mui/material';
import MoreHorizRounded from '@mui/icons-material/MoreHorizRounded';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import CheckRounded from '@mui/icons-material/CheckRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import ArrowUpwardRounded from '@mui/icons-material/ArrowUpwardRounded';
import ArrowDownwardRounded from '@mui/icons-material/ArrowDownwardRounded';
import { tokens } from '../theme';
import { StatusChip, useIsWide } from './ui';
import { formatMoney, formatDate } from '../lib/format';
import { displayStatus, dueText, totals, STATUS_LABEL, kindOf, copyAsDraft, listOf } from '../lib/invoice';
import { useStore } from '../lib/store';
import { useNotify } from './Notify';
import ConfirmDelete from './ConfirmDelete';

// Readable by screen readers, invisible on screen.
const visuallyHidden = { border: 0, clip: 'rect(0 0 0 0)', height: '1px', margin: '-1px', overflow: 'hidden', padding: 0, position: 'absolute', whiteSpace: 'nowrap', width: '1px' };

const subColor = (s) => (s === 'overdue' ? tokens.status.overdue.fg : tokens.ink500);

function subline(inv) {
  const s = displayStatus(inv);
  if (inv.kind === 'quote') return s === 'sent' ? `Valid until ${formatDate(inv.dueDate, 'd MMM')}` : dueText(inv);
  const t = totals(inv);
  if (s !== 'paid' && t.paid > 0) return `Part paid · ${formatMoney(t.balance, inv.currency)} left`;
  if (s === 'paid') return `Paid ${formatDate(inv.paidAt, 'd MMM')}`;
  if (s === 'sent') return `Due ${formatDate(inv.dueDate, 'd MMM')}`;
  return dueText(inv);
}

// Sorting for the invoice and quote tables. Ties fall back to newest first.
const SORTERS = {
  number: (d) => d.number || '',
  client: (d) => (d.client?.name || '').toLowerCase(),
  issued: (d) => d.issueDate || '',
  due: (d) => d.dueDate || '',
  status: (d) => STATUS_LABEL[displayStatus(d)],
  amount: (d) => totals(d).total,
};
export function sortDocs(list, key, dir = 'asc') {
  const get = SORTERS[key];
  if (!get) return list;
  const sign = dir === 'desc' ? -1 : 1;
  return [...list].sort((a, b) => {
    const x = get(a); const y = get(b);
    const c = typeof x === 'number' ? x - y : String(x).localeCompare(String(y));
    return c * sign || (b.issueDate || '').localeCompare(a.issueDate || '') || (b.number || '').localeCompare(a.number || '');
  });
}

export function InvoiceCard({ invoice }) {
  const navigate = useNavigate();
  const s = displayStatus(invoice);
  return (
    <ButtonBase
      onClick={() => navigate(`${kindOf(invoice).base}/${invoice.id}`)}
      sx={{
        width: '100%', textAlign: 'left', fontFamily: 'inherit', display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 1.25,
        p: 2, borderRadius: 4, bgcolor: '#fff', border: `1px solid ${tokens.line}`,
      }}
    >
      <Stack direction="row" justifyContent="space-between" spacing={1.5}>
        <Typography noWrap sx={{ fontSize: 15, fontWeight: 600 }}>{invoice.client?.name || 'No client yet'}</Typography>
        <Typography sx={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap' }}>{formatMoney(totals(invoice).total, invoice.currency)}</Typography>
      </Stack>
      <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1.5}>
        <Typography noWrap sx={{ fontSize: 13, lineHeight: '18px', color: subColor(s) }}>
          {invoice.number || 'No number'} · {subline(invoice)}
        </Typography>
        <StatusChip status={s} />
      </Stack>
    </ButtonBase>
  );
}

export function InvoiceCards({ invoices }) {
  return (
    <Stack spacing={1.5}>
      {invoices.map((i) => <InvoiceCard key={i.id} invoice={i} />)}
    </Stack>
  );
}

function RowMenu({ invoice }) {
  const [anchor, setAnchor] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const navigate = useNavigate();
  const { state, dispatch } = useStore();
  const notify = useNotify();
  const K = kindOf(invoice);
  const s = displayStatus(invoice);
  const close = () => setAnchor(null);
  const act = (fn) => () => { close(); fn(); };
  const duplicate = () => {
    const copy = copyAsDraft(invoice, listOf(state, K.kind), state.settings[K.prefixKey] || K.defaultPrefix);
    dispatch({ type: 'saveInvoice', invoice: copy });
    notify(`${copy.number} created as a copy of ${invoice.number}`);
    navigate(`${K.base}/${copy.id}/edit?step=1`);
  };
  const setQuote = (status) => { dispatch({ type: 'setQuoteStatus', id: invoice.id, status }); notify(`${invoice.number} marked as ${status}`); };
  return (
    <>
      <IconButton
        aria-label={`Actions for ${invoice.number || `draft ${K.noun}`}`}
        onClick={(e) => { e.stopPropagation(); setAnchor(e.currentTarget); }}
        size="small"
      >
        <MoreHorizRounded sx={{ color: tokens.ink500 }} />
      </IconButton>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={close} onClick={(e) => e.stopPropagation()}>
        <MenuItem onClick={act(() => navigate(`${K.base}/${invoice.id}`))}>
          <ListItemIcon><VisibilityOutlined fontSize="small" /></ListItemIcon>View
        </MenuItem>
        <MenuItem onClick={act(() => navigate(`${K.base}/${invoice.id}/edit`))}>
          <ListItemIcon><EditOutlined fontSize="small" /></ListItemIcon>Edit
        </MenuItem>
        {K.kind === 'invoice' && (s === 'sent' || s === 'overdue') && (
          <MenuItem onClick={act(() => { dispatch({ type: 'markPaid', id: invoice.id }); notify(`${invoice.number} marked as paid`); })}>
            <ListItemIcon><CheckRounded fontSize="small" /></ListItemIcon>Mark as paid
          </MenuItem>
        )}
        {K.kind === 'quote' && (s === 'sent' || s === 'expired') && [
          <MenuItem key="a" onClick={act(() => setQuote('accepted'))}><ListItemIcon><CheckRounded fontSize="small" /></ListItemIcon>Mark as accepted</MenuItem>,
          <MenuItem key="d" onClick={act(() => setQuote('declined'))}><ListItemIcon><CloseRounded fontSize="small" /></ListItemIcon>Mark as declined</MenuItem>,
        ]}
        <MenuItem onClick={act(duplicate)}>
          <ListItemIcon><ContentCopyRounded fontSize="small" /></ListItemIcon>Duplicate
        </MenuItem>
        <MenuItem onClick={act(() => setConfirm(true))} sx={{ color: tokens.status.overdue.fg }}>
          <ListItemIcon><DeleteOutlineRounded fontSize="small" sx={{ color: tokens.status.overdue.fg }} /></ListItemIcon>Delete
        </MenuItem>
      </Menu>
      <ConfirmDelete open={confirm} invoice={invoice} onClose={() => setConfirm(false)} />
    </>
  );
}

export function Table({ columns, rows, onRowClick, footer, ariaLabel, sort, onSort }) {
  const cellSx = (c) => ({
    width: c.width, flex: c.width ? '0 0 auto' : 1, minWidth: 0,
    display: 'flex', alignItems: 'center', justifyContent: c.align === 'right' ? 'flex-end' : 'flex-start',
  });
  return (
    <Box role="table" aria-label={ariaLabel} sx={{ border: `1px solid ${tokens.line}`, borderRadius: 4, bgcolor: '#fff', overflow: 'hidden' }}>
      <Box role="row" sx={{ display: 'flex', gap: 2, px: 2.5, py: 1.5, bgcolor: tokens.canvas, borderBottom: `1px solid ${tokens.line}` }}>
        {columns.map((c) => (
          <Box role="columnheader" key={c.key} sx={cellSx(c)}
            aria-sort={onSort && c.sortable ? (sort?.key === c.key ? (sort.dir === 'desc' ? 'descending' : 'ascending') : 'none') : undefined}>
            {c.label && onSort && c.sortable ? (
              <ButtonBase
                onClick={() => onSort(c.key)}
                sx={{ fontFamily: 'inherit', gap: 0.5, borderRadius: 1, px: 0.5, mx: -0.5, '&:focus-visible': { outline: `2px solid ${tokens.brand600}` } }}
              >
                <Typography variant="overline" sx={{ color: sort?.key === c.key ? tokens.ink900 : 'text.secondary' }}>{c.label}</Typography>
                {sort?.key === c.key && (sort.dir === 'desc'
                  ? <ArrowDownwardRounded sx={{ fontSize: 14 }} aria-hidden />
                  : <ArrowUpwardRounded sx={{ fontSize: 14 }} aria-hidden />)}
              </ButtonBase>
            ) : c.label ? (
              <Typography variant="overline" color="text.secondary">{c.label}</Typography>
            ) : (
              <Box component="span" sx={visuallyHidden}>{c.srLabel || 'Actions'}</Box>
            )}
          </Box>
        ))}
      </Box>
      {rows.map((r, i) => (
        <Box
          role="row"
          key={r.key}
          onClick={onRowClick ? () => onRowClick(r) : undefined}
          tabIndex={onRowClick ? 0 : undefined}
          aria-label={onRowClick ? r.label : undefined}
          onKeyDown={onRowClick ? (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); onRowClick(r); } } : undefined}
          sx={{
            '&:focus-visible': { outline: `2px solid ${tokens.brand600}`, outlineOffset: -2 },
            display: 'flex', gap: 2, px: 2.5, py: 1.75, alignItems: 'center',
            borderBottom: i < rows.length - 1 || footer ? `1px solid ${tokens.line}` : 'none',
            cursor: onRowClick ? 'pointer' : 'default', '&:hover': onRowClick ? { bgcolor: tokens.canvas } : undefined,
          }}
        >
          {columns.map((c) => (
            <Box role="cell" key={c.key} sx={cellSx(c)}>{r.cells[c.key]}</Box>
          ))}
        </Box>
      ))}
      {footer && <Box sx={{ px: 2.5, py: 1.5 }}><Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{footer}</Typography></Box>}
    </Box>
  );
}

const text = (v, sx) => <Typography noWrap sx={{ fontSize: 14, ...sx }}>{v}</Typography>;

export function InvoiceTable({ invoices, compact, footer, hideClient, sort, onSort, kind = 'invoice' }) {
  const navigate = useNavigate();
  const wide = useIsWide();
  const quote = kind === 'quote';
  const columns = compact
    ? [
        { key: 'client', label: 'Client' },
        { key: 'due', label: 'Due', width: 120 },
        { key: 'status', label: 'Status', width: 120 },
        { key: 'amount', label: 'Amount', width: 130, align: 'right' },
      ]
    : [
        { key: 'number', label: quote ? 'Quote' : 'Invoice', width: 130, sortable: true },
        ...(hideClient ? [] : [{ key: 'client', label: 'Client', sortable: true }]),
        ...(wide || hideClient ? [{ key: 'issued', label: 'Issued', width: hideClient ? undefined : 120, sortable: true }] : []),
        { key: 'due', label: quote ? 'Valid until' : 'Due', width: 120, sortable: true },
        { key: 'status', label: 'Status', width: 120, sortable: true },
        { key: 'amount', label: 'Amount', width: 140, align: 'right', sortable: true },
        { key: 'menu', label: '', width: 32, align: 'right' },
      ];
  const rows = invoices.map((inv) => {
    const s = displayStatus(inv);
    const t = totals(inv);
    const part = !quote && s !== 'paid' && t.paid > 0;
    return {
      key: inv.id,
      id: inv.id,
      base: kindOf(inv).base,
      label: `${inv.number || 'Draft'}, ${inv.client?.name || 'no client'}, ${formatMoney(t.total, inv.currency)}${part ? `, ${formatMoney(t.balance, inv.currency)} left` : ''}, ${STATUS_LABEL[s]}`,
      cells: {
        number: text(inv.number || 'Draft', { fontWeight: 500 }),
        client: compact ? (
          <Box sx={{ minWidth: 0 }}>
            {text(inv.client?.name || 'No client yet', { fontWeight: 600 })}
            <Typography noWrap sx={{ fontSize: 13, lineHeight: '18px', color: 'text.secondary' }}>{inv.number || 'Draft'}</Typography>
          </Box>
        ) : text(inv.client?.name || 'No client yet', { fontWeight: 600 }),
        issued: text(formatDate(inv.issueDate), { color: tokens.ink700 }),
        due: text(s === 'draft' ? '—' : formatDate(inv.dueDate), { color: s === 'overdue' ? tokens.status.overdue.fg : tokens.ink700 }),
        status: <StatusChip status={s} />,
        amount: part ? (
          <Box sx={{ textAlign: 'right', minWidth: 0 }}>
            {text(formatMoney(t.total, inv.currency), { fontWeight: 600 })}
            <Typography noWrap sx={{ fontSize: 12, lineHeight: '16px', color: tokens.brand700 }}>{formatMoney(t.balance, inv.currency)} left</Typography>
          </Box>
        ) : text(formatMoney(t.total, inv.currency), { fontWeight: 600 }),
        menu: <RowMenu invoice={inv} />,
      },
    };
  });
  return <Table ariaLabel={quote ? 'Quotes' : 'Invoices'} columns={columns} rows={rows} footer={footer} sort={sort} onSort={onSort} onRowClick={(r) => navigate(`${r.base}/${r.id}`)} />;
}
