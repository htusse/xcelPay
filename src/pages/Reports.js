import React, { useMemo } from 'react';
import { useSearchParams, Link as RouterLink } from 'react-router-dom';
import { Box, Typography, Stack, Button, Link } from '@mui/material';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import InsertChartOutlined from '@mui/icons-material/InsertChartOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import PaymentsOutlined from '@mui/icons-material/PaymentsOutlined';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import {
  startOfMonth, endOfMonth, subMonths, startOfQuarter, endOfQuarter, startOfYear, endOfYear, subYears, format, eachMonthOfInterval, isWithinInterval,
} from 'date-fns';
import { tokens } from '../theme';
import { useStore } from '../lib/store';
import { formatMoney, toDate, plural } from '../lib/format';
import { totals, displayStatus, paymentsOf, summarise } from '../lib/invoice';
import { downloadCsv } from '../lib/csv';
import { Card, Pill, Stat, EmptyState, PageTitle, useIsDesktop, useIsWide } from '../components/ui';
import { Table } from '../components/InvoiceList';

const PERIODS = [
  { key: 'month', label: 'This month', range: (d) => [startOfMonth(d), endOfMonth(d)] },
  { key: 'lastmonth', label: 'Last month', range: (d) => [startOfMonth(subMonths(d, 1)), endOfMonth(subMonths(d, 1))] },
  { key: 'quarter', label: 'This quarter', range: (d) => [startOfQuarter(d), endOfQuarter(d)] },
  { key: 'year', label: 'This year', range: (d) => [startOfYear(d), endOfYear(d)] },
  { key: 'lastyear', label: 'Last year', range: (d) => [startOfYear(subYears(d, 1)), endOfYear(subYears(d, 1))] },
  { key: 'all', label: 'All time', range: null },
];

const r2 = (n) => Math.round(n * 100) / 100;

// Everything the report shows, for invoices in the main currency.
export function buildReport(state, periodKey, today = new Date()) {
  const cur = state.settings.currency;
  const period = PERIODS.find((p) => p.key === periodKey) || PERIODS[0];
  const all = state.invoices.filter((i) => (i.currency || cur) === cur);
  const dates = all.map((i) => toDate(i.issueDate)).filter(Boolean);
  const [from, to] = period.range ? period.range(today) : [dates.length ? startOfMonth(new Date(Math.min(...dates))) : startOfMonth(today), endOfMonth(today)];
  const inRange = (d) => { const x = toDate(d); return Boolean(x) && isWithinInterval(x, { start: from, end: to }); };

  const issued = all.filter((i) => i.status !== 'draft' && inRange(i.issueDate));
  const payments = all.flatMap((i) => paymentsOf(i).filter((p) => inRange(p.date)).map((p) => ({ ...p, invoice: i })));
  const sum = (list, f) => r2(list.reduce((s, x) => s + f(x), 0));

  const months = eachMonthOfInterval({ start: from, end: to }).slice(-24).map((m) => {
    const key = format(m, 'yyyy-MM');
    return {
      key,
      label: format(m, 'MMM yyyy'),
      invoiced: sum(issued.filter((i) => i.issueDate.startsWith(key)), (i) => totals(i).total),
      received: sum(payments.filter((p) => String(p.date).startsWith(key)), (p) => Number(p.amount) || 0),
    };
  });

  const clients = new Map();
  const add = (inv, k, v) => {
    const id = inv.clientId || inv.client?.name || 'none';
    const c = clients.get(id) || { id, name: inv.client?.name || 'No client', clientId: inv.clientId, invoiced: 0, received: 0, outstanding: 0 };
    c[k] = r2(c[k] + v);
    clients.set(id, c);
  };
  issued.forEach((i) => add(i, 'invoiced', totals(i).total));
  payments.forEach((p) => add(p.invoice, 'received', Number(p.amount) || 0));
  all.filter((i) => ['sent', 'overdue'].includes(displayStatus(i, today))).forEach((i) => add(i, 'outstanding', totals(i).balance));
  const byClient = [...clients.values()].filter((c) => c.invoiced || c.received || c.outstanding).sort((a, b) => b.invoiced - a.invoiced || b.received - a.received);

  const quotes = (state.quotes || []).filter((q) => (q.currency || cur) === cur && q.status !== 'draft' && inRange(q.sentAt || q.issueDate));
  const accepted = quotes.filter((q) => q.status === 'accepted');
  const decided = quotes.filter((q) => ['accepted', 'declined'].includes(q.status));

  const now = summarise(state.invoices, cur, today);
  return {
    cur, period, from, to,
    invoiced: { amount: sum(issued, (i) => totals(i).total), count: issued.length },
    received: { amount: sum(payments, (p) => Number(p.amount) || 0), count: payments.length },
    vat: sum(issued, (i) => totals(i).vat),
    discounts: sum(issued, (i) => totals(i).discount),
    outstanding: now.outstanding,
    overdue: now.overdue,
    months,
    byClient,
    quotes: { sent: quotes.length, accepted: accepted.length, value: sum(accepted, (q) => totals(q).total), rate: decided.length ? Math.round((accepted.length / decided.length) * 100) : null },
    otherCurrencies: state.invoices.length - all.length,
  };
}

function Bars({ months, cur }) {
  const max = Math.max(1, ...months.flatMap((m) => [m.invoiced, m.received]));
  return (
    <Stack spacing={1.25}>
      {months.map((m) => (
        <Stack key={m.key} direction="row" spacing={1.5} alignItems="center">
          <Typography sx={{ width: 72, flexShrink: 0, fontSize: 13, color: 'text.secondary' }}>{m.label}</Typography>
          <Stack spacing={0.5} sx={{ flex: 1, minWidth: 0 }}>
            {[['invoiced', tokens.ink900], ['received', tokens.brand600]].map(([k, color]) => (
              <Stack key={k} direction="row" spacing={1} alignItems="center">
                <Box sx={{ height: 10, borderRadius: 999, bgcolor: color, width: `${Math.max(m[k] > 0 ? 2 : 0, (m[k] / max) * 100)}%` }} />
                <Typography sx={{ fontSize: 12, color: 'text.secondary', whiteSpace: 'nowrap' }}>{formatMoney(m[k], cur)}</Typography>
              </Stack>
            ))}
          </Stack>
        </Stack>
      ))}
      <Stack direction="row" spacing={2} sx={{ pt: 0.5 }}>
        {[['Invoiced', tokens.ink900], ['Received', tokens.brand600]].map(([l, c]) => (
          <Stack key={l} direction="row" spacing={0.75} alignItems="center">
            <Box sx={{ width: 10, height: 10, borderRadius: 999, bgcolor: c }} />
            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{l}</Typography>
          </Stack>
        ))}
      </Stack>
    </Stack>
  );
}

export default function Reports() {
  const { state } = useStore();
  const desktop = useIsDesktop();
  const wide = useIsWide();
  const [params, setParams] = useSearchParams();
  const periodKey = PERIODS.some((p) => p.key === params.get('period')) ? params.get('period') : 'year';
  const r = useMemo(() => buildReport(state, periodKey), [state, periodKey]);
  const m = (n) => formatMoney(n, r.cur);

  const exportCsv = () => {
    const rows = [
      [`XcelPay report: ${r.period.label}`, `${format(r.from, 'd MMM yyyy')} to ${format(r.to, 'd MMM yyyy')}`, r.cur],
      [],
      ['Invoiced', r.invoiced.amount.toFixed(2)], ['Received', r.received.amount.toFixed(2)], ['VAT charged', r.vat.toFixed(2)], ['Discounts given', r.discounts.toFixed(2)],
      ['Outstanding now', r.outstanding.amount.toFixed(2)], ['Overdue now', r.overdue.amount.toFixed(2)],
      [],
      ['Month', 'Invoiced', 'Received'], ...r.months.map((x) => [x.label, x.invoiced.toFixed(2), x.received.toFixed(2)]),
      [],
      ['Client', 'Invoiced', 'Received', 'Outstanding now'], ...r.byClient.map((c) => [c.name, c.invoiced.toFixed(2), c.received.toFixed(2), c.outstanding.toFixed(2)]),
    ];
    downloadCsv(rows, `xcelpay-report-${r.period.key}`);
  };

  const pills = (
    <Stack direction="row" spacing={1} sx={{ overflowX: 'auto', pb: desktop ? 0 : 0.5, scrollbarWidth: 'none' }} role="group" aria-label="Report period">
      {PERIODS.map((p) => (
        <Pill key={p.key} selected={periodKey === p.key} onClick={() => setParams(p.key === 'year' ? {} : { period: p.key }, { replace: true })}>{p.label}</Pill>
      ))}
    </Stack>
  );

  const title = desktop ? (
    <PageTitle
      title={<Typography variant="display">Reports</Typography>}
      sub={`${format(r.from, 'd MMM yyyy')} to ${format(r.to, 'd MMM yyyy')} · ${r.cur}`}
      actions={state.invoices.length ? <Button variant="outlined" startIcon={<FileDownloadOutlined />} onClick={exportCsv}>Export CSV</Button> : null}
    />
  ) : (
    <Stack spacing={0.5}>
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Typography variant="h1">Reports</Typography>
        {state.invoices.length > 0 && <Button variant="text" size="small" startIcon={<FileDownloadOutlined />} onClick={exportCsv}>Export CSV</Button>}
      </Stack>
      <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{format(r.from, 'd MMM yyyy')} to {format(r.to, 'd MMM yyyy')} · {r.cur}</Typography>
    </Stack>
  );

  if (!state.invoices.length) {
    return (
      <Stack spacing={2}>
        {title}
        <Card pad={desktop ? 5 : 2}>
          <EmptyState icon={InsertChartOutlined} title="Nothing to report yet" body="Once you send invoices and record payments, your totals by month and by client show up here." />
        </Card>
      </Stack>
    );
  }

  const grid = { display: 'grid', gridTemplateColumns: desktop ? 'repeat(4, minmax(0, 1fr))' : 'repeat(2, minmax(0, 1fr))', gap: desktop ? 2 : 1.5 };
  const clientCols = [
    { key: 'name', label: 'Client' },
    { key: 'invoiced', label: 'Invoiced', width: desktop ? 150 : 104, align: 'right' },
    { key: 'received', label: 'Received', width: desktop ? 150 : 104, align: 'right' },
    ...(desktop ? [{ key: 'outstanding', label: 'Outstanding now', width: 160, align: 'right' }] : []),
  ];
  const cell = (v, bold) => <Typography noWrap sx={{ fontSize: 14, fontWeight: bold ? 600 : 400 }}>{v}</Typography>;

  return (
    <Stack spacing={desktop ? 3 : 2}>
      {title}
      {pills}
      <Box sx={grid}>
        <Stat label="Invoiced" icon={ReceiptLongOutlined} amount={m(r.invoiced.amount)} sub={plural(r.invoiced.count, 'invoice')} />
        <Stat label="Received" icon={PaymentsOutlined} amount={m(r.received.amount)} sub={plural(r.received.count, 'payment')} tone="paid" />
        <Stat label="Outstanding now" icon={ScheduleRounded} amount={m(r.outstanding.amount)} sub={plural(r.outstanding.count, 'invoice')} tone="sent" />
        <Stat label="Overdue now" icon={ErrorOutlineRounded} amount={m(r.overdue.amount)} sub={plural(r.overdue.count, 'invoice')} tone={r.overdue.count ? 'overdue' : 'draft'} />
      </Box>
      <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
        VAT charged {m(r.vat)} · Discounts given {m(r.discounts)}
        {r.quotes.sent > 0 && ` · Quotes sent ${r.quotes.sent}, accepted ${r.quotes.accepted}${r.quotes.rate !== null ? ` (${r.quotes.rate}%)` : ''} worth ${m(r.quotes.value)}`}
        {r.otherCurrencies > 0 && ` · ${plural(r.otherCurrencies, 'invoice')} in other currencies not included`}
      </Typography>
      <Stack direction={wide ? 'row' : 'column'} spacing={desktop ? 3 : 2} alignItems="flex-start">
        <Card pad={desktop ? 2.5 : 2} gap={1.75} sx={{ flex: 1, width: '100%', minWidth: 0 }}>
          <Typography variant="overline" color="text.secondary">By month</Typography>
          <Bars months={r.months} cur={r.cur} />
        </Card>
        <Box sx={{ flex: 1.4, width: '100%', minWidth: 0 }}>
          <Typography variant="overline" color="text.secondary" component="h2" sx={{ display: 'block', mb: 1 }}>By client</Typography>
          {r.byClient.length ? (
            <Table
              ariaLabel="Totals by client"
              columns={clientCols}
              rows={r.byClient.map((c) => ({
                key: c.id,
                cells: {
                  name: c.clientId ? <Link component={RouterLink} to={`/clients/${c.clientId}`} underline="hover" sx={{ fontSize: 14, fontWeight: 600, color: 'text.primary', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</Link> : cell(c.name, true),
                  invoiced: cell(m(c.invoiced)),
                  received: cell(m(c.received)),
                  outstanding: cell(m(c.outstanding)),
                },
              }))}
            />
          ) : <Card><Typography sx={{ fontSize: 14, color: 'text.secondary' }}>No invoices or payments in this period.</Typography></Card>}
        </Box>
      </Stack>
    </Stack>
  );
}
