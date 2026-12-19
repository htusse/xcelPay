import React from 'react';
import { NavLink, Outlet, useLocation, useNavigate, matchPath, Link as RouterLink } from 'react-router-dom';
import { Box, Typography, ButtonBase, Button, Stack, Link } from '@mui/material';
import HomeOutlined from '@mui/icons-material/HomeOutlined';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import PeopleOutlineRounded from '@mui/icons-material/PeopleOutlineRounded';
import TuneRounded from '@mui/icons-material/TuneRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import RequestQuoteOutlined from '@mui/icons-material/RequestQuoteOutlined';
import InsertChartOutlined from '@mui/icons-material/InsertChartOutlined';
import { tokens } from '../theme';
import { useStore } from '../lib/store';
import { initials } from '../lib/format';
import { useIsDesktop, Banner } from './ui';

const NAV = [
  { to: '/', label: 'Dashboard', short: 'Home', icon: HomeOutlined, end: true },
  { to: '/invoices', label: 'Invoices', short: 'Invoices', icon: DescriptionOutlined, also: ['/quotes'] },
  { to: '/quotes', label: 'Quotes', short: 'Quotes', icon: RequestQuoteOutlined, desktopOnly: true },
  { to: '/clients', label: 'Clients', short: 'Clients', icon: PeopleOutlineRounded },
  { to: '/reports', label: 'Reports', short: 'Reports', icon: InsertChartOutlined, desktopOnly: true },
  { to: '/settings', label: 'Settings', short: 'Settings', icon: TuneRounded },
];
const TABS = NAV.filter((n) => !n.desktopOnly);

// Full-screen flows on mobile: the editor has its own app bar and footer, so no tab bar.
const FULL_SCREEN = ['/invoices/new', '/invoices/:id/edit', '/quotes/new', '/quotes/:id/edit'];

export function Logo({ dark }) {
  return (
    <Stack direction="row" spacing={1.25} alignItems="center">
      <Box sx={{ width: 32, height: 32, borderRadius: 2.5, bgcolor: tokens.lime, color: tokens.ink900, display: 'grid', placeItems: 'center', fontFamily: '"Bricolage Grotesque"', fontWeight: 700, fontSize: 20 }}>
        X
      </Box>
      <Typography variant="h2" component="span" sx={{ color: dark ? '#fff' : tokens.ink900 }}>XcelPay</Typography>
    </Stack>
  );
}

function Sidebar() {
  const { state } = useStore();
  const navigate = useNavigate();
  const { company } = state.settings;
  return (
    <Box
      component="nav"
      aria-label="Main"
      sx={{
        width: 264, flexShrink: 0, bgcolor: tokens.ink900, color: '#fff', position: 'sticky', top: 0, height: '100vh',
        display: 'flex', flexDirection: 'column', gap: 3.5, pt: 3.5, px: 2.5, pb: 2.5,
      }}
    >
      <Logo dark />
      <Button
        onClick={() => navigate('/invoices/new')}
        startIcon={<AddRounded />}
        sx={{ bgcolor: tokens.lime, color: tokens.ink900, '&:hover': { bgcolor: '#B6E64A' } }}
        fullWidth
      >
        New invoice
      </Button>
      <Stack spacing={0.5}>
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <ButtonBase
            key={to}
            component={NavLink}
            to={to}
            end={end}
            sx={{
              justifyContent: 'flex-start', gap: 1.5, height: 44, px: 1.75, borderRadius: 3, fontFamily: 'inherit',
              fontSize: 15, fontWeight: 500, color: tokens.ink300,
              '& svg': { fontSize: 20, color: tokens.ink300 },
              '&:hover': { bgcolor: 'rgba(255,255,255,0.05)' },
              '&.active': { bgcolor: 'rgba(255,255,255,0.1)', color: '#fff', '& svg': { color: tokens.lime } },
            }}
          >
            <Icon aria-hidden />
            {label}
          </ButtonBase>
        ))}
      </Stack>
      <Box sx={{ flex: 1 }} />
      <ButtonBase
        component={NavLink}
        to="/settings"
        sx={{ justifyContent: 'flex-start', gap: 1.5, p: 1.5, borderRadius: 3, bgcolor: 'rgba(255,255,255,0.06)', textAlign: 'left' }}
      >
        {company.logo ? (
          <Box component="img" src={company.logo} alt="" sx={{ width: 36, height: 36, borderRadius: 2.5, objectFit: 'cover', bgcolor: '#fff' }} />
        ) : (
          <Box sx={{ width: 36, height: 36, borderRadius: 2.5, bgcolor: tokens.brand600, color: '#fff', display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 600 }}>
            {initials(company.name || 'Your company')}
          </Box>
        )}
        <Box sx={{ minWidth: 0 }}>
          <Typography noWrap sx={{ fontSize: 14, fontWeight: 500, color: '#fff' }}>{company.name || 'Add company details'}</Typography>
          <Typography noWrap variant="caption" sx={{ color: tokens.ink300, display: 'block' }}>
            {state.settings.currency} · VAT {state.settings.vatRegistered ? 'on' : 'off'}
          </Typography>
        </Box>
      </ButtonBase>
    </Box>
  );
}

function TabItem({ to, label, icon: Icon, end, also = [] }) {
  const { pathname } = useLocation();
  // The Invoices tab also covers Quotes, which NavLink can't know, so mark it current by hand there.
  const alsoActive = also.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const linkProps = alsoActive
    ? { component: RouterLink, to, className: 'active', 'aria-current': 'page' }
    : { component: NavLink, to, end };
  return (
    <ButtonBase
      {...linkProps}
      sx={{
        flex: 1, flexDirection: 'column', gap: 0.5, py: 1, fontFamily: 'inherit', fontSize: 11, lineHeight: '14px', fontWeight: 500,
        color: tokens.ink500,
        '& .pill': { px: 2, py: 0.5, borderRadius: 999, display: 'grid', placeItems: 'center' },
        '& svg': { fontSize: 22 },
        '&.active': { color: tokens.brand700, fontWeight: 600, '& .pill': { bgcolor: tokens.brand100 } },
      }}
    >
      <span className="pill"><Icon aria-hidden /></span>
      {label}
    </ButtonBase>
  );
}

function BottomTabs() {
  const navigate = useNavigate();
  return (
    <Box
      component="nav"
      aria-label="Main"
      sx={{
        position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 1100, bgcolor: '#fff', borderTop: `1px solid ${tokens.line}`,
        pt: 0.75, pb: 'calc(10px + env(safe-area-inset-bottom))',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', px: 1, maxWidth: 720, mx: 'auto' }}>
      <TabItem {...TABS[0]} label="Home" />
      <TabItem {...TABS[1]} />
      <ButtonBase
        onClick={() => navigate('/invoices/new')}
        aria-label="New invoice"
        sx={{ width: 56, height: 56, borderRadius: 999, bgcolor: tokens.brand600, color: '#fff', mx: 0.5, boxShadow: '0 2px 8px rgba(20,24,62,0.16)' }}
      >
        <AddRounded sx={{ fontSize: 28 }} />
      </ButtonBase>
      <TabItem {...TABS[2]} />
      <TabItem {...TABS[3]} />
      </Box>
    </Box>
  );
}

function SaveProblem() {
  const { saveError } = useStore();
  if (!saveError) return null;
  return (
    <Box sx={{ mb: 2.5 }}>
      <Banner tone="overdue" action={<Link component={RouterLink} to="/settings" sx={{ fontSize: 13, fontWeight: 600, color: 'inherit', whiteSpace: 'nowrap' }}>Go to Settings</Link>}>
        {saveError === 'full'
          ? 'Your latest changes aren’t saved: this browser’s storage is full. Download a backup in Settings now, then remove the company logo or delete old drafts.'
          : 'Your latest changes aren’t saved: this browser isn’t letting XcelPay store data (private browsing can do this). Download a backup in Settings so nothing is lost.'}
      </Banner>
    </Box>
  );
}

export default function Layout() {
  const desktop = useIsDesktop();
  const { pathname } = useLocation();
  const fullScreen = FULL_SCREEN.some((p) => matchPath(p, pathname));
  if (desktop) {
    return (
      <Box sx={{ display: 'flex', minHeight: '100vh' }}>
        <Box sx={{ bgcolor: tokens.ink900, flexShrink: 0 }}>
          <Sidebar />
        </Box>
        <Box component="main" sx={{ flex: 1, minWidth: 0, px: 5, pt: 4, pb: 5 }}>
          <Box sx={{ maxWidth: 1136, mx: 'auto' }}>
            <SaveProblem />
            <Outlet />
          </Box>
        </Box>
      </Box>
    );
  }
  return (
    <Box sx={{ minHeight: '100vh' }}>
      <Box component="main" sx={{ maxWidth: 720, mx: 'auto', px: fullScreen ? 0 : 2.5, pt: fullScreen ? 0 : 2.5, pb: fullScreen ? 0 : 'calc(110px + env(safe-area-inset-bottom))' }}>
        {fullScreen ? <Box sx={{ px: 2.5, pt: 2 }}><SaveProblem /></Box> : <SaveProblem />}
        <Outlet />
      </Box>
      {!fullScreen && <BottomTabs />}
    </Box>
  );
}
