import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import {
  Box, Typography, Paper, TextField, Dialog, Drawer, IconButton, Stack, useMediaQuery, ButtonBase,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import EditOutlined from '@mui/icons-material/EditOutlined';
import SendOutlined from '@mui/icons-material/SendOutlined';
import CheckRounded from '@mui/icons-material/CheckRounded';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import { tokens } from '../theme';
import { STATUS_LABEL } from '../lib/invoice';
import { initials as getInitials } from '../lib/format';

export const STATUS_ICON = { draft: EditOutlined, sent: SendOutlined, paid: CheckRounded, overdue: ErrorOutlineRounded, accepted: CheckRounded, declined: CloseRounded, expired: ScheduleRounded };

// Full desktop layout (sidebar, tables) from 1200px. Below that the phone layout is used,
// centred on tablets, because the sidebar plus tables don't fit in 900–1199px.
export function useIsDesktop() {
  const theme = useTheme();
  return useMediaQuery(theme.breakpoints.up('lg'), { noSsr: true });
}

// Side panels (summary, needs attention, client details) sit beside the main content only
// when there is room; otherwise they stack underneath.
export function useIsWide() {
  return useMediaQuery('(min-width:1360px)', { noSsr: true });
}

// Dialogs are centred from 600px; on phones they are bottom sheets.
export function useDialogMode() {
  const theme = useTheme();
  return useMediaQuery(theme.breakpoints.up('sm'), { noSsr: true });
}

// Colour + icon + label, so status never depends on colour alone.
export function StatusChip({ status, size = 'md' }) {
  const s = tokens.status[status] || tokens.status.draft;
  const Icon = STATUS_ICON[status] || EditOutlined;
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex', alignItems: 'center', gap: 0.5, flexShrink: 0,
        pl: 1, pr: 1.25, py: size === 'sm' ? 0.25 : 0.5, borderRadius: 999,
        bgcolor: s.bg, color: s.fg, fontSize: 12, lineHeight: '16px', fontWeight: 600,
      }}
    >
      <Icon sx={{ fontSize: 13 }} aria-hidden />
      {STATUS_LABEL[status]}
    </Box>
  );
}

export function Card({ children, sx, pad = 2, gap = 1.5, ...rest }) {
  return (
    <Paper
      variant="outlined"
      sx={{ p: pad, borderRadius: 4, borderColor: 'divider', display: 'flex', flexDirection: 'column', gap, ...sx }}
      {...rest}
    >
      {children}
    </Paper>
  );
}

// Label above the input, as in the Figma Input component.
export function Field({ label, help, error, sx, id: idProp, select, children, ...props }) {
  const autoId = useId();
  const id = idProp || autoId;
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, minWidth: 0, ...sx }}>
      {label && (
        <Typography component="label" htmlFor={id} id={`${id}-label`} sx={{ fontSize: 13, lineHeight: '18px', fontWeight: 500, color: 'text.primary', opacity: 0.85 }}>
          {label}
        </Typography>
      )}
      <TextField
        id={id}
        fullWidth
        select={select}
        SelectProps={select ? { labelId: label ? `${id}-label` : undefined, ...(props.SelectProps || {}) } : undefined}
        error={Boolean(error)}
        helperText={error || help || undefined}
        FormHelperTextProps={{ sx: { color: error ? tokens.status.overdue.fg : 'text.secondary' } }}
        {...props}
      >
        {children}
      </TextField>
    </Box>
  );
}

export function Avatar({ name, size = 40, dark = false }) {
  return (
    <Box
      aria-hidden
      sx={{
        width: size, height: size, borderRadius: size > 36 ? 3 : 2.5, flexShrink: 0,
        display: 'grid', placeItems: 'center',
        bgcolor: dark ? tokens.ink900 : tokens.brand100, color: dark ? tokens.lime : tokens.brand700,
        fontWeight: 600, fontSize: size > 36 ? 14 : 12,
      }}
    >
      {getInitials(name)}
    </Box>
  );
}

// Kept for callers that only need a rough size from the text length.
export function fitSize(text, steps) {
  const n = String(text).length;
  const hit = steps.find(([max]) => n <= max);
  return hit ? hit[1] : steps[steps.length - 1][1];
}

// One-line text that shrinks until it fits its container (e.g. R 222 243 622,09 on a 320px
// phone), between max and min font sizes. Re-measures when the container resizes.
export function FitText({ children, max, min = 14, variant, sx, ...rest }) {
  const ref = useRef(null);
  const [size, setSize] = useState(max);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const fit = () => {
      let s = max;
      el.style.fontSize = `${s}px`;
      while (s > min && el.scrollWidth > el.clientWidth + 0.5) {
        s -= 1;
        el.style.fontSize = `${s}px`;
      }
      setSize(s);
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(fit);
    ro.observe(el.parentElement || el);
    return () => ro.disconnect();
  }, [children, max, min]);
  return (
    <Typography ref={ref} variant={variant} sx={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'clip', lineHeight: 1.2, width: '100%', ...sx, fontSize: size }} {...rest}>
      {children}
    </Typography>
  );
}

export function Stat({ label, amount, sub, icon: Icon, tone = 'draft' }) {
  const s = tokens.status[tone];
  return (
    <Card gap={1} sx={{ flex: 1, minWidth: 0 }}>
      <Stack direction="row" spacing={1} alignItems="center">
        <Box sx={{ width: 28, height: 28, borderRadius: 2, bgcolor: s.bg, color: s.fg, display: 'grid', placeItems: 'center' }}>
          <Icon sx={{ fontSize: 16 }} aria-hidden />
        </Box>
        <Typography variant="body2" sx={{ fontSize: 13, color: tokens.ink700 }}>{label}</Typography>
      </Stack>
      <FitText variant="h2" max={20} min={13}>{amount}</FitText>
      <Typography variant="caption" color="text.secondary">{sub}</Typography>
    </Card>
  );
}

export function HeroStat({ label = 'Outstanding', amount, sub, large }) {
  return (
    <Box sx={{ p: 2.5, borderRadius: large ? 5 : 4, bgcolor: tokens.ink900, color: '#fff', display: 'flex', flexDirection: 'column', gap: 0.75, flex: 1, minWidth: 0 }}>
      <Typography variant="overline" sx={{ color: tokens.ink300 }}>{label}</Typography>
      <FitText variant={large ? 'amountL' : 'amount'} max={large ? 40 : 28} min={18}>{amount}</FitText>
      <Typography variant="body2" sx={{ color: tokens.ink300, fontSize: large ? 14 : 13 }}>{sub}</Typography>
    </Box>
  );
}

export function Banner({ tone = 'warning', icon: Icon = ErrorOutlineRounded, children, action }) {
  const s = tokens.status[tone];
  return (
    <Box role={tone === 'overdue' ? 'alert' : 'status'} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1.75, borderRadius: 3.5, bgcolor: s.bg, color: s.fg }}>
      <Icon sx={{ fontSize: 20, flexShrink: 0 }} aria-hidden />
      <Typography sx={{ fontSize: 13, lineHeight: '18px', fontWeight: 500, flex: 1 }}>{children}</Typography>
      {action}
    </Box>
  );
}

export function EmptyState({ icon: Icon, title, body, action, tone, headingComponent = 'h2' }) {
  const s = tone ? tokens.status[tone] : { bg: tokens.brand100, fg: tokens.brand700 };
  return (
    <Stack alignItems="center" spacing={2} sx={{ py: 5, px: 3, textAlign: 'center' }}>
      <Box sx={{ width: 72, height: 72, borderRadius: 999, bgcolor: s.bg, color: s.fg, display: 'grid', placeItems: 'center' }}>
        <Icon sx={{ fontSize: 32 }} aria-hidden />
      </Box>
      <Stack spacing={0.75} alignItems="center">
        <Typography variant="h2" component={headingComponent}>{title}</Typography>
        <Typography sx={{ fontSize: 15, lineHeight: '22px', color: tokens.ink700, maxWidth: 420 }}>{body}</Typography>
      </Stack>
      {action}
    </Stack>
  );
}

export function SectionHeader({ title, action }) {
  return (
    <Stack direction="row" justifyContent="space-between" alignItems="center">
      <Typography variant="h3" component="h2">{title}</Typography>
      {action}
    </Stack>
  );
}

export function KV({ k, v, strong, muted, wrap }) {
  return (
    <Stack direction="row" justifyContent="space-between" alignItems={wrap ? 'flex-start' : 'center'} spacing={1.5}>
      <Typography variant={strong ? 'h3' : 'body2'} component="span" sx={{ color: strong ? 'text.primary' : 'text.secondary', minWidth: 0, flexShrink: wrap ? 0 : 1 }}>{k}</Typography>
      <Typography
        variant={strong ? 'h2' : 'body2'}
        component="span"
        sx={{
          fontWeight: strong ? undefined : 500, color: muted ? 'text.secondary' : 'text.primary', textAlign: 'right',
          ...(wrap ? { minWidth: 0, overflowWrap: 'anywhere' } : { whiteSpace: 'nowrap', flexShrink: 0 }),
        }}
      >
        {v}
      </Typography>
    </Stack>
  );
}

export function Pill({ selected, children, ...props }) {
  return (
    <ButtonBase
      aria-pressed={selected}
      sx={{
        height: 36, px: 1.75, borderRadius: 999, fontSize: 13, fontWeight: 500, fontFamily: 'inherit', flexShrink: 0,
        bgcolor: selected ? tokens.ink900 : tokens.surface, color: selected ? '#fff' : tokens.ink700,
        border: `1px solid ${selected ? tokens.ink900 : tokens.line}`,
      }}
      {...props}
    >
      {children}
    </ButtonBase>
  );
}

export function DashedAdd({ children, height = 56, ...props }) {
  return (
    <ButtonBase
      sx={{
        height, width: '100%', borderRadius: 3.5, gap: 1, fontFamily: 'inherit', fontWeight: 600, fontSize: 15,
        bgcolor: tokens.brand50, color: tokens.brand700, border: `1.5px dashed ${tokens.brand600}`,
      }}
      {...props}
    >
      {children}
    </ButtonBase>
  );
}

// Bottom sheet on mobile, centred dialog on desktop (Figma M04/M06 vs D12).
export function Sheet({ open, onClose, title, children, actions, maxWidth = 520, labelledBy }) {
  const desktop = useDialogMode();
  const titleId = useId();
  const head = title ? (
    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
      <Typography id={titleId} variant={desktop ? 'h1' : 'h2'} component="h2">{title}</Typography>
      <IconButton onClick={onClose} aria-label="Close"><CloseRounded /></IconButton>
    </Stack>
  ) : null;
  const body = (
    <Stack spacing={2}>
      {children}
      {actions && (
        <Stack direction={desktop ? 'row' : 'column-reverse'} spacing={desktop ? 1.5 : 1} justifyContent="flex-end" sx={{ pt: 0.5 }}>
          {actions}
        </Stack>
      )}
    </Stack>
  );
  if (desktop) {
    return (
      <Dialog open={open} onClose={onClose} aria-labelledby={labelledBy || titleId} PaperProps={{ sx: { width: maxWidth, maxWidth: 'calc(100% - 32px)', p: 3.5 } }}>
        {head}
        {body}
      </Dialog>
    );
  }
  return (
    <Drawer
      anchor="bottom"
      open={open}
      onClose={onClose}
      PaperProps={{ role: 'dialog', 'aria-modal': true, 'aria-labelledby': labelledBy || titleId, sx: { borderTopLeftRadius: 24, borderTopRightRadius: 24, px: 2.5, pt: 1.25, pb: 3.5, maxHeight: '92vh' } }}
    >
      <Box sx={{ width: 40, height: 4, borderRadius: 999, bgcolor: tokens.ink300, mx: 'auto', mb: 2 }} />
      {head}
      {body}
    </Drawer>
  );
}

export function PageTitle({ overline, title, sub, actions, back }) {
  return (
    <Stack direction="row" justifyContent="space-between" alignItems={{ xs: 'center', md: 'center' }} spacing={2} sx={{ flexWrap: 'wrap', rowGap: 2 }}>
      <Stack spacing={0.5} sx={{ minWidth: 0 }}>
        {back}
        {overline && <Typography variant="overline" color="text.secondary">{overline}</Typography>}
        {title}
        {sub && <Typography sx={{ fontSize: 15, lineHeight: '22px', color: 'text.secondary' }}>{sub}</Typography>}
      </Stack>
      {actions && <Stack direction="row" spacing={1.5} alignItems="center">{actions}</Stack>}
    </Stack>
  );
}
