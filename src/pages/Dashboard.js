import React, { useMemo, useState } from 'react';
import { useNavigate, Link as RouterLink } from 'react-router-dom';
import { Box, Typography, Stack, Button, Link, ButtonBase, InputBase } from '@mui/material';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { format } from 'date-fns';
import { tokens } from '../theme';
import { useStore } from '../lib/store';
import { formatMoney, plural, initials } from '../lib/format';
import { summarise, displayStatus, daysOverdue, daysUntilDue, otherCurrencyOutstanding } from '../lib/invoice';
import { Card, Stat, HeroStat, SectionHeader, EmptyState, useIsDesktop, useIsWide, Avatar, PageTitle, Banner } from '../components/ui';
import { InvoiceCards, InvoiceTable } from '../components/InvoiceList';
import SendDialog from '../components/SendDialog';
import { usePdfExport } from '../components/InvoicePDF';

const byRecent = (a, b) => (b.createdAt || '').localeCompare(a.createdAt || '');

export function OtherCurrencies({ invoices, currency }) {
  const others = otherCurrencyOutstanding(invoices, currency);
  if (!others.length) return null;
  return (
    <Typography variant="body2" sx={{ fontSize: 13, color: 'text.secondary' }}>
      Also outstanding in other currencies:{' '}
      {others.map((o, i) => (
        <React.Fragment key={o.currency}>
          {i > 0 && ', '}
          <Box component="span" sx={{ fontWeight: 600, color: 'text.primary', whiteSpace: 'nowrap' }}>{formatMoney(o.amount, o.currency)}</Box> ({plural(o.count, 'invoice')})
        </React.Fragment>
      ))}
      . The totals above are in {currency}.
    </Typography>
  );
}

function Checklist({ settings, clients, invoices }) {
  const navigate = useNavigate();
  const steps = [
    { done: Boolean(settings.company.name), title: 'Add your company details', sub: 'Shown on every invoice', to: '/settings' },
    { done: clients.length > 0, title: 'Add your first client', sub: 'Takes about a minute', to: '/clients?add=1' },
    { done: invoices.length > 0, title: 'Create your first invoice', sub: 'Four short steps', to: '/invoices/new' },
  ];
  return (
    <Card gap={0} pad={0}>
      {steps.map((s, i) => (
        <ButtonBase
          key={s.title}
          disabled={s.done}
          onClick={() => navigate(s.to)}
          sx={{ justifyContent: 'flex-start', gap: 1.5, px: 2, py: 1.75, textAlign: 'left', fontFamily: 'inherit', borderTop: i ? `1px solid ${tokens.line}` : 'none' }}
        >
          {s.done ? (
            <Box sx={{ width: 24, height: 24, borderRadius: 999, bgcolor: tokens.brand600, color: '#fff', display: 'grid', placeItems: 'center' }}>
              <CheckRounded sx={{ fontSize: 15 }} />
            </Box>
          ) : (
            <Box sx={{ width: 24, height: 24, borderRadius: 999, border: `2px solid ${tokens.ink300}` }} />
          )}
          <Box sx={{ flex: 1 }}>
            <Typography sx={{ fontSize: 15, fontWeight: 500, color: s.done ? 'text.secondary' : 'text.primary', textDecoration: s.done ? 'line-through' : 'none' }}>
              {s.title}
            </Typography>
            <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{s.done ? 'Done' : s.sub}</Typography>
          </Box>
          {!s.done && <ChevronRightRounded sx={{ color: tokens.ink300 }} />}
        </ButtonBase>
      ))}
    </Card>
  );
}

function Attention({ items, onRemind }) {
  const navigate = useNavigate();
  if (!items.length) {
    return (
      <Card>
        <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>Nothing needs your attention right now.</Typography>
      </Card>
    );
  }
  return (
    <Card gap={0} pad={0}>
      {items.map(({ inv, kind }, i) => {
        const cfg = {
          overdue: { icon: ErrorOutlineRounded, tone: 'overdue', sub: `${inv.number} · ${plural(daysOverdue(inv), 'day')} overdue`, cta: 'Remind', act: () => onRemind(inv) },
          draft: { icon: EditOutlined, tone: 'draft', sub: `${inv.number || 'Draft'} · draft, not sent`, cta: 'Finish', act: () => navigate(`/invoices/${inv.id}/edit`) },
          quote: { icon: ScheduleRounded, tone: 'warning', sub: `${inv.number} · quote ${daysUntilDue(inv) === 0 ? 'expires today' : `expires in ${plural(daysUntilDue(inv), 'day')}`}`, cta: 'View', act: () => navigate(`/quotes/${inv.id}`) },
          soon: { icon: ScheduleRounded, tone: 'sent', sub: `${inv.number} · due ${daysUntilDue(inv) === 0 ? 'today' : daysUntilDue(inv) === 1 ? 'tomorrow' : `in ${plural(daysUntilDue(inv), 'day')}`}`, cta: 'View', act: () => navigate(`/invoices/${inv.id}`) },
        }[kind];
        const s = tokens.status[cfg.tone];
        return (
          <Stack key={inv.id} direction="row" spacing={1.5} alignItems="center" sx={{ px: 2, py: 1.75, borderTop: i ? `1px solid ${tokens.line}` : 'none' }}>
            <Box sx={{ width: 36, height: 36, borderRadius: 2.5, bgcolor: s.bg, color: s.fg, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
              <cfg.icon sx={{ fontSize: 18 }} />
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography noWrap sx={{ fontSize: 14, fontWeight: 600 }}>{inv.client?.name || 'No client yet'}</Typography>
              <Typography noWrap sx={{ fontSize: 13, color: 'text.secondary' }}>{cfg.sub}</Typography>
            </Box>
            <Button size="small" variant="text" onClick={cfg.act} sx={{ minHeight: 36, px: 1 }}>{cfg.cta}</Button>
          </Stack>
        );
      })}
    </Card>
  );
}

export default function Dashboard() {
  const { state, dispatch } = useStore();
  const { invoices, clients, settings } = state;
  const desktop = useIsDesktop();
  const wide = useIsWide();
  const navigate = useNavigate();
  const [remind, setRemind] = useState(null);
  const [q, setQ] = useState('');
  const cur = settings.currency;
  const sum = useMemo(() => summarise(invoices, cur), [invoices, cur]);
  const recent = useMemo(() => [...invoices].sort(byRecent), [invoices]);
  const overdue = recent.filter((i) => displayStatus(i) === 'overdue').sort((a, b) => daysOverdue(b) - daysOverdue(a));
  const attention = [
    ...overdue.map((inv) => ({ inv, kind: 'overdue' })),
    ...recent.filter((i) => i.status === 'draft').map((inv) => ({ inv, kind: 'draft' })),
    ...recent.filter((i) => displayStatus(i) === 'sent' && daysUntilDue(i) !== null && daysUntilDue(i) <= 3).map((inv) => ({ inv, kind: 'soon' })),
    ...(state.quotes || []).filter((q) => displayStatus(q) === 'sent' && daysUntilDue(q) !== null && daysUntilDue(q) <= 3).map((inv) => ({ inv, kind: 'quote' })),
  ].slice(0, 5);
  const notice = state.meta?.recurringNotice;
  const recurringBanner = notice && notice.count > 0 && (
    <Banner
      tone="sent"
      action={
        <Stack direction="row" spacing={0.5} sx={{ flexShrink: 0 }}>
          <Button size="small" variant="outlined" onClick={() => { dispatch({ type: 'dismissNotice' }); navigate('/invoices?status=draft'); }}>Review</Button>
          <Button size="small" variant="text" onClick={() => dispatch({ type: 'dismissNotice' })}>Dismiss</Button>
        </Stack>
      }
    >
      {notice.count === 1 ? 'A repeating invoice was created as a draft.' : `${notice.count} repeating invoices were created as drafts.`} Check them, then send.
    </Banner>
  );
  const pdf = usePdfExport(remind || { items: [], client: {} }, settings);
  const empty = invoices.length === 0;
  const companyName = settings.company.name || 'Your company';

  const title = desktop ? (
    <PageTitle
      title={<Typography variant="display">Dashboard</Typography>}
      sub={empty ? 'Welcome to XcelPay' : format(new Date(), 'EEEE, d MMMM yyyy')}
      actions={!empty && (
        <Box
          component="form"
          role="search"
          onSubmit={(e) => { e.preventDefault(); navigate(`/invoices?q=${encodeURIComponent(q)}`); }}
          sx={{ display: 'flex', alignItems: 'center', gap: 1.25, width: 320, height: 48, px: 1.75, borderRadius: 3, bgcolor: '#fff', border: `1px solid ${tokens.line}` }}
        >
          <SearchRounded sx={{ fontSize: 18, color: tokens.ink500 }} />
          <InputBase value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search invoices and clients" inputProps={{ 'aria-label': 'Search invoices and clients' }} sx={{ flex: 1, fontSize: 15 }} />
        </Box>
      )}
    />
  ) : (
    <Stack direction="row" justifyContent="space-between" alignItems="center">
      <Box>
        <Typography variant="overline" color="text.secondary">{companyName}</Typography>
        <Typography variant="h1">Dashboard</Typography>
      </Box>
      <ButtonBase onClick={() => navigate('/settings')} aria-label={`${initials(companyName)}, company settings`} sx={{ borderRadius: 3 }}>
        <Avatar name={companyName} dark />
      </ButtonBase>
    </Stack>
  );

  const outstandingSub = empty ? 'No invoices yet' : `${plural(sum.outstanding.count, 'unpaid invoice')} · ${cur}`;
  const stats = (
    <>
      <Stat label="Overdue" amount={formatMoney(sum.overdue.amount, cur)} sub={sum.overdue.count ? plural(sum.overdue.count, 'invoice') : 'Nothing overdue'} icon={ErrorOutlineRounded} tone={sum.overdue.count ? 'overdue' : 'draft'} />
      <Stat label="Paid this month" amount={formatMoney(sum.paidThisMonth.amount, cur)} sub={sum.paidThisMonth.count ? plural(sum.paidThisMonth.count, 'invoice') : 'No payments yet'} icon={CheckRounded} tone={sum.paidThisMonth.count ? 'paid' : 'draft'} />
    </>
  );

  return (
    <Stack spacing={desktop ? 3 : 2.5}>
      {title}
      {recurringBanner}
      {desktop ? (
        <Stack direction="row" spacing={2}>
          <HeroStat amount={formatMoney(sum.outstanding.amount, cur)} sub={outstandingSub} />
          {stats}
        </Stack>
      ) : (
        <>
          <HeroStat large amount={formatMoney(sum.outstanding.amount, cur)} sub={outstandingSub} />
          <Stack direction="row" spacing={1.5}>{stats}</Stack>
          {!empty && (
            <Link component={RouterLink} to="/reports" underline="hover" sx={{ fontSize: 14, fontWeight: 600, alignSelf: 'flex-start' }}>See reports by month and client</Link>
          )}
        </>
      )}
      <OtherCurrencies invoices={invoices} currency={cur} />

      {!desktop && overdue[0] && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1.75, borderRadius: 3.5, bgcolor: tokens.status.overdue.bg, color: tokens.status.overdue.fg }}>
          <ErrorOutlineRounded sx={{ fontSize: 20 }} />
          <Typography sx={{ flex: 1, fontSize: 13, lineHeight: '18px', fontWeight: 500 }}>
            {overdue[0].client?.name} is {plural(daysOverdue(overdue[0]), 'day')} overdue
          </Typography>
          <Link component="button" onClick={() => setRemind(overdue[0])} sx={{ fontSize: 13, fontWeight: 600, color: 'inherit' }}>Remind</Link>
        </Box>
      )}

      {empty ? (
        desktop ? (
          <Stack direction={wide ? 'row' : 'column'} spacing={3} alignItems={wide ? 'flex-start' : 'stretch'}>
            <Card sx={{ flex: 1 }}>
              <EmptyState
                icon={DescriptionOutlined}
                title="No invoices yet"
                body="Create your first invoice in four short steps. It will show up here with its status."
                action={<Button variant="contained" startIcon={<AddRounded />} onClick={() => navigate('/invoices/new')}>Create your first invoice</Button>}
              />
            </Card>
            <Stack spacing={1.5} sx={{ width: wide ? 360 : 'auto' }}>
              <SectionHeader title="Get set up" />
              <Checklist settings={settings} clients={clients} invoices={invoices} />
            </Stack>
          </Stack>
        ) : (
          <>
            <Stack spacing={1.5}>
              <SectionHeader title="Get set up" />
              <Checklist settings={settings} clients={clients} invoices={invoices} />
            </Stack>
            <Button variant="contained" startIcon={<AddRounded />} onClick={() => navigate('/invoices/new')} fullWidth>Create your first invoice</Button>
          </>
        )
      ) : desktop ? (
        <Stack direction={wide ? 'row' : 'column'} spacing={3} alignItems={wide ? 'flex-start' : 'stretch'}>
          <Stack spacing={1.5} sx={{ flex: 1, minWidth: 0 }}>
            <SectionHeader title="Recent invoices" action={<Link component={RouterLink} to="/invoices" underline="hover" sx={{ fontSize: 14, fontWeight: 600 }}>See all</Link>} />
            <InvoiceTable invoices={recent.slice(0, 5)} compact />
          </Stack>
          <Stack spacing={1.5} sx={{ width: wide ? 360 : 'auto', flexShrink: 0 }}>
            <SectionHeader title="Needs attention" />
            <Attention items={attention} onRemind={setRemind} />
          </Stack>
        </Stack>
      ) : (
        <Stack spacing={1.5}>
          <SectionHeader title="Recent invoices" action={<Link component={RouterLink} to="/invoices" underline="hover" sx={{ fontSize: 14, fontWeight: 600 }}>See all</Link>} />
          <InvoiceCards invoices={recent.slice(0, 4)} />
        </Stack>
      )}
      <SendDialog open={Boolean(remind)} mode="remind" invoice={remind} onClose={() => setRemind(null)} onDownload={pdf.download} downloading={pdf.busy} />
      {remind && pdf.node}
    </Stack>
  );
}
