import React, { forwardRef, useCallback, useEffect, useRef, useState } from 'react';
import { Box } from '@mui/material';
import generatePDF, { Margin, Resolution } from 'react-to-pdf';
import { tokens, fonts } from '../theme';
import { formatMoney, formatDate, initials } from '../lib/format';
import { totals, lineTotal, termsLabel, displayStatus } from '../lib/invoice';

// A4 at 96 dpi. Sizes follow the Figma "P01 Invoice PDF (A4)" frame (595 pt wide) × 1.334.
// Height is 1122, not 1123: react-to-pdf pages at 1122.5 px, and an extra half-pixel would
// produce an empty second page that jsPDF rejects.
export const A4 = { w: 794, h: 1122 };

const t = {
  label: { fontSize: 10.5, lineHeight: '13px', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: tokens.ink500 },
  body: { fontSize: 12.5, lineHeight: '19px', color: tokens.ink700 },
  strong: { fontSize: 14, lineHeight: '19px', fontWeight: 600, color: tokens.ink900 },
};

function Col({ title, lines }) {
  return (
    <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <Box sx={t.label}>{title}</Box>
      {lines.filter(Boolean).map((l, i) => (
        <Box key={i} sx={i === 0 ? t.strong : { ...t.body, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{l}</Box>
      ))}
    </Box>
  );
}

const InvoicePDF = forwardRef(function InvoicePDF({ invoice, settings }, ref) {
  const { company, bank } = settings;
  const cur = invoice.currency || settings.currency;
  const { subtotal, vat, total } = totals(invoice);
  const status = displayStatus(invoice);
  const paid = status === 'paid';
  const client = invoice.client || {};
  const hasBank = bank.bank || bank.holder || bank.account || bank.branch;
  const title = invoice.vatEnabled ? 'Tax invoice' : 'Invoice';
  const cell = (w, right) => ({ width: w, flexShrink: 0, textAlign: right ? 'right' : 'left' });

  return (
    <Box
      ref={ref}
      sx={{
        width: A4.w, minHeight: A4.h, bgcolor: '#fff', color: tokens.ink900, fontFamily: fonts.ui,
        display: 'flex', flexDirection: 'column', boxSizing: 'border-box',
      }}
    >
      <Box sx={{ height: 8, bgcolor: tokens.ink900 }} />
      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '32px', px: '64px', pt: '48px', pb: '36px' }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 3 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: 0 }}>
            {company.logo ? (
              <Box component="img" src={company.logo} alt="" sx={{ maxWidth: 120, maxHeight: 48, objectFit: 'contain' }} />
            ) : (
              <Box sx={{ width: 48, height: 48, borderRadius: '13px', bgcolor: tokens.ink900, color: tokens.lime, display: 'grid', placeItems: 'center', fontFamily: fonts.display, fontWeight: 700, fontSize: 18 }}>
                {initials(company.name || 'Company')}
              </Box>
            )}
            <Box sx={{ fontFamily: fonts.display, fontWeight: 700, fontSize: 21, lineHeight: '26px' }}>{company.name || 'Your company'}</Box>
          </Box>
          <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
            <Box sx={{ fontFamily: fonts.display, fontWeight: 700, fontSize: 35, lineHeight: '40px' }}>{title}</Box>
            <Box sx={{ ...t.body, fontSize: 14.5, fontWeight: 500, color: tokens.ink700 }}>{invoice.number || 'Draft'}</Box>
          </Box>
        </Box>

        <Box sx={{ display: 'flex', gap: '32px' }}>
          <Col
            title="From"
            lines={[
              company.name || 'Your company',
              company.address,
              company.email,
              company.phone,
              company.regNumber && `Reg. no. ${company.regNumber}`,
              invoice.vatEnabled && settings.vatNumber && `VAT no. ${settings.vatNumber}`,
            ]}
          />
          <Col
            title="Bill to"
            lines={[client.name || 'No client yet', client.address, client.email, client.vatNumber && `VAT no. ${client.vatNumber}`]}
          />
          <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <Box sx={t.label}>Details</Box>
            <Box sx={t.body}>Issued&nbsp;&nbsp;{formatDate(invoice.issueDate)}</Box>
            <Box sx={t.body}>Due&nbsp;&nbsp;{formatDate(invoice.dueDate)}</Box>
            <Box sx={t.body}>Terms&nbsp;&nbsp;{termsLabel(invoice.termsDays)}</Box>
          </Box>
        </Box>

        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', px: '21px', py: '18px', borderRadius: '13px', bgcolor: paid ? tokens.status.paid.bg : tokens.brand50 }}>
          <Box>
            <Box sx={t.label}>{paid ? 'Amount paid' : 'Amount due'}</Box>
            <Box sx={{ fontFamily: fonts.display, fontWeight: 700, fontSize: 29, lineHeight: '35px', color: tokens.brand700 }}>{formatMoney(total, cur)}</Box>
          </Box>
          <Box sx={{ ...t.strong, color: tokens.brand700 }}>
            {paid ? `Paid ${formatDate(invoice.paidAt)}` : `Due ${formatDate(invoice.dueDate)}`}
          </Box>
        </Box>

        <Box>
          <Box sx={{ display: 'flex', gap: 2, px: 2, py: '11px', bgcolor: tokens.canvas, borderRadius: '8px', ...t.label }}>
            <Box sx={{ flex: 1 }}>Description</Box>
            <Box sx={cell(56, true)}>Qty</Box>
            <Box sx={cell(120, true)}>Unit price</Box>
            <Box sx={cell(120, true)}>Amount</Box>
          </Box>
          {invoice.items.map((it) => (
            <Box key={it.id} sx={{ display: 'flex', gap: 2, px: 2, py: '14px', borderBottom: `1px solid ${tokens.line}`, alignItems: 'baseline' }}>
              <Box sx={{ flex: 1, minWidth: 0, ...t.body, color: tokens.ink900, fontSize: 13.5, overflowWrap: 'anywhere' }}>{it.description}</Box>
              <Box sx={{ ...cell(56, true), ...t.body }}>{it.quantity}</Box>
              <Box sx={{ ...cell(120, true), ...t.body }}>{formatMoney(it.unitPrice, cur)}</Box>
              <Box sx={{ ...cell(120, true), ...t.body, fontWeight: 600, color: tokens.ink900 }}>{formatMoney(lineTotal(it), cur)}</Box>
            </Box>
          ))}
        </Box>

        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Box sx={{ width: 300, display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', ...t.body }}>
              <span>Subtotal</span><Box component="span" sx={{ color: tokens.ink900 }}>{formatMoney(subtotal, cur)}</Box>
            </Box>
            {invoice.vatEnabled && (
              <Box sx={{ display: 'flex', justifyContent: 'space-between', ...t.body }}>
                <span>VAT ({invoice.vatRate}%)</span><Box component="span" sx={{ color: tokens.ink900 }}>{formatMoney(vat, cur)}</Box>
              </Box>
            )}
            <Box sx={{ height: '1px', bgcolor: tokens.ink900 }} />
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Box sx={{ ...t.strong, fontSize: 14.5 }}>Total ({cur})</Box>
              <Box sx={{ fontFamily: fonts.display, fontWeight: 700, fontSize: 21, lineHeight: '26px' }}>{formatMoney(total, cur)}</Box>
            </Box>
          </Box>
        </Box>

        <Box sx={{ flex: 1 }} />

        {(hasBank || invoice.notes) && (
          <Box sx={{ display: 'flex', gap: '32px', alignItems: 'flex-start' }}>
            {hasBank && (
              <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px', p: '18px', borderRadius: '13px', border: `1px solid ${tokens.line}` }}>
                <Box sx={t.label}>Payment details</Box>
                {bank.bank && <Box sx={t.body}>Bank: {bank.bank}</Box>}
                {bank.holder && <Box sx={t.body}>Account holder: {bank.holder}</Box>}
                {bank.account && <Box sx={t.body}>Account number: {bank.account}</Box>}
                {bank.branch && <Box sx={t.body}>Branch code: {bank.branch}</Box>}
                <Box sx={{ ...t.body, fontWeight: 600, color: tokens.ink900 }}>Reference: {invoice.number}</Box>
              </Box>
            )}
            {invoice.notes && (
              <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px', py: '18px' }}>
                <Box sx={t.label}>Notes</Box>
                <Box sx={{ ...t.body, whiteSpace: 'pre-line' }}>{invoice.notes}</Box>
              </Box>
            )}
          </Box>
        )}

        <Box sx={{ display: 'flex', justifyContent: 'space-between', pt: 2, borderTop: `1px solid ${tokens.line}`, fontSize: 11, color: tokens.ink500 }}>
          <span>{[company.name, company.address && company.address.split('\n')[0]].filter(Boolean).join(' · ')}</span>
          <span>{invoice.number}</span>
        </Box>
      </Box>
    </Box>
  );
});

export default InvoicePDF;

// Scaled, read-only preview that fits its container width.
export function PdfPreview({ invoice, settings, maxWidth }) {
  const boxRef = useRef(null);
  const [w, setW] = useState(maxWidth || 360);
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.min(e.contentRect.width, maxWidth || Infinity)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [maxWidth]);
  const scale = w / A4.w;
  return (
    <Box ref={boxRef} sx={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
      <Box
        role="img"
        aria-label={`Preview of invoice ${invoice.number || 'draft'}`}
        sx={{ width: w, height: A4.h * scale, overflow: 'hidden', borderRadius: 1, boxShadow: '0 2px 8px rgba(20,24,62,0.07)', bgcolor: '#fff' }}
      >
        <Box sx={{ transform: `scale(${scale})`, transformOrigin: 'top left', width: A4.w }}>
          <InvoicePDF invoice={invoice} settings={settings} />
        </Box>
      </Box>
    </Box>
  );
}

// Renders an unscaled copy off-screen and turns it into an A4 PDF download.
export function usePdfExport(invoice, settings) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const download = useCallback(async () => {
    if (!ref.current) return;
    setBusy(true);
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      await generatePDF(() => ref.current, {
        filename: `${invoice.number || 'invoice-draft'}.pdf`,
        method: 'save',
        resolution: Resolution.MEDIUM,
        page: { margin: Margin.NONE, format: 'A4', orientation: 'portrait' },
        canvas: { mimeType: 'image/jpeg', qualityRatio: 0.95, useCORS: true },
      });
    } finally {
      setBusy(false);
    }
  }, [invoice.number]);
  const node = (
    <Box aria-hidden sx={{ position: 'fixed', left: -10000, top: 0, pointerEvents: 'none' }}>
      <InvoicePDF ref={ref} invoice={invoice} settings={settings} />
    </Box>
  );
  return { download, busy, node };
}
