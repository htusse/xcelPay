import { createTheme } from '@mui/material/styles';

// Design tokens from the "XcelPay Redesign" Figma file (Foundations page).
// Names match the Figma variables: ink/*, surface/*, brand/*, status/*.
export const tokens = {
  ink900: '#14183E',
  ink700: '#3D4266',
  ink500: '#676C8A',
  ink300: '#A9ADC2',
  line: '#E3E6EF',
  canvas: '#F5F6FA',
  surface: '#FFFFFF',
  brand700: '#0A6247',
  brand600: '#0E7C5A',
  brand100: '#D5EFE4',
  brand50: '#EDF8F3',
  lime: '#C6F25C',
  status: {
    draft: { bg: '#ECEEF4', fg: '#3D4266' },
    sent: { bg: '#E1ECFB', fg: '#0F4F9E' },
    paid: { bg: '#DDF3E7', fg: '#0A6247' },
    overdue: { bg: '#FDE7E4', fg: '#B3261E' },
    warning: { bg: '#FFF1D1', fg: '#7A4F00' },
    accepted: { bg: '#DDF3E7', fg: '#0A6247' },
    declined: { bg: '#FDE7E4', fg: '#B3261E' },
    expired: { bg: '#FFF1D1', fg: '#7A4F00' },
  },
};

export const fonts = {
  display: '"Bricolage Grotesque", "Inter", system-ui, sans-serif',
  ui: '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
};

const display = (size, lineHeight, weight = 700) => ({
  fontFamily: fonts.display,
  fontSize: size,
  lineHeight: `${lineHeight}px`,
  fontWeight: weight,
  letterSpacing: 0,
});

const theme = createTheme({
  breakpoints: { values: { xs: 0, sm: 600, md: 900, lg: 1200, xl: 1536 } },
  palette: {
    primary: { main: tokens.brand600, dark: tokens.brand700, light: tokens.brand100, contrastText: '#FFFFFF' },
    secondary: { main: tokens.lime, contrastText: tokens.ink900 },
    error: { main: tokens.status.overdue.fg, light: tokens.status.overdue.bg },
    success: { main: tokens.status.paid.fg, light: tokens.status.paid.bg },
    info: { main: tokens.status.sent.fg, light: tokens.status.sent.bg },
    warning: { main: tokens.status.warning.fg, light: tokens.status.warning.bg },
    text: { primary: tokens.ink900, secondary: tokens.ink500, disabled: tokens.ink300 },
    divider: tokens.line,
    background: { default: tokens.canvas, paper: tokens.surface },
  },
  // Numeric radii in sx are multiples of 4px: 3 = 12px (radius/md), 4 = 16px (lg), 5 = 20px (xl).
  shape: { borderRadius: 4 },
  typography: {
    fontFamily: fonts.ui,
    display: display(32, 38),
    h1: display(24, 30),
    h2: display(20, 26, 600),
    h3: { fontFamily: fonts.ui, fontSize: 16, lineHeight: '22px', fontWeight: 600 },
    body1: { fontSize: 16, lineHeight: '24px' },
    body2: { fontSize: 14, lineHeight: '20px' },
    caption: { fontSize: 12, lineHeight: '16px' },
    overline: { fontSize: 11, lineHeight: '14px', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase' },
    amount: display(28, 34),
    amountL: display(40, 46),
    button: { textTransform: 'none', fontWeight: 600, fontSize: 15 },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: { backgroundColor: tokens.canvas, WebkitFontSmoothing: 'antialiased' },
        '*:focus-visible': { outline: `2px solid ${tokens.brand600}`, outlineOffset: 2 },
      },
    },
    MuiTypography: {
      defaultProps: {
        variantMapping: { display: 'h1', h1: 'h1', h2: 'h2', h3: 'h3', amount: 'p', amountL: 'p' },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 12, minHeight: 48, paddingInline: 20, whiteSpace: 'nowrap' },
        sizeSmall: { minHeight: 40, paddingInline: 14, fontSize: 14 },
        outlined: {
          borderColor: tokens.line,
          color: tokens.ink900,
          backgroundColor: tokens.surface,
          '&:hover': { borderColor: tokens.ink300, backgroundColor: tokens.surface },
        },
        text: { color: tokens.brand700 },
      },
    },
    MuiIconButton: { styleOverrides: { root: { borderRadius: 12 } } },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { root: { backgroundImage: 'none' } },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 12,
          backgroundColor: tokens.surface,
          '& .MuiOutlinedInput-notchedOutline': { borderColor: tokens.line },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: tokens.ink300 },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: tokens.brand600, borderWidth: 2 },
          '&.Mui-error .MuiOutlinedInput-notchedOutline': { borderColor: tokens.status.overdue.fg, borderWidth: 2 },
        },
        input: {
          paddingBlock: 12,
          paddingInline: 14,
          fontSize: 16,
          lineHeight: '24px',
          height: 'auto',
          '&::placeholder': { color: tokens.ink300, opacity: 1 },
        },
        multiline: { padding: 0 },
        inputMultiline: { paddingBlock: 12, paddingInline: 14 },
      },
    },
    MuiFormHelperText: { styleOverrides: { root: { marginInline: 0, marginTop: 6, fontSize: 12, lineHeight: '16px' } } },
    MuiDialog: { styleOverrides: { paper: { borderRadius: 20 } } },
    MuiMenu: { styleOverrides: { paper: { borderRadius: 12, border: `1px solid ${tokens.line}` } } },
    MuiSwitch: {
      styleOverrides: {
        root: { width: 46, height: 28, padding: 0 },
        switchBase: {
          padding: 3,
          '&.Mui-checked': { transform: 'translateX(18px)', color: '#fff' },
          '&.Mui-checked + .MuiSwitch-track': { backgroundColor: tokens.brand600, opacity: 1 },
        },
        thumb: { width: 22, height: 22, boxShadow: 'none' },
        track: { borderRadius: 999, backgroundColor: tokens.ink300, opacity: 1 },
      },
    },
    MuiSnackbarContent: { styleOverrides: { root: { borderRadius: 12, backgroundColor: tokens.ink900 } } },
  },
});

export default theme;
