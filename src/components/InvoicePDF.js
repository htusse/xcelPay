import React, { forwardRef, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Box } from '@mui/material';
import generatePDF, { Margin, Resolution } from 'react-to-pdf';
import { tokens, fonts } from '../theme';
import { formatMoney, formatDate, initials, formatQty } from '../lib/format';
import { totals, lineTotal, termsLabel, displayStatus, discountLabel, paymentLinkFor, isCustomTerms } from '../lib/invoice';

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

const PAD = { top: 48, side: 64, bottom: 36 };
const BAR = 8;
const GAP = 32;
const INNER_H = A4.h - BAR - PAD.top - PAD.bottom;

// Splits row heights into pages. Rows never split; the totals block goes on the last page,
// which gets a page of its own if it wouldn't fit under the last rows.
export function paginate({ rows, first, cont, head, foot, bottom }) {
  const budget = (top) => INNER_H - top - GAP - head - GAP - foot;
  const pages = [[]];
  let used = 0;
  let cap = budget(first);
  rows.forEach((h, i) => {
    if (pages[pages.length - 1].length && used + h > cap) {
      pages.push([]);
      used = 0;
      cap = budget(cont);
    }
    pages[pages.length - 1].push(i);
    used += h;
  });
  if (cap - used < bottom + GAP) pages.push([]);
  return pages;
}

const InvoicePDF = forwardRef(function InvoicePDF({ invoice, settings, gap = 0, onPages }, ref) {
  const { company, bank } = settings;
  const cur = invoice.currency || settings.currency;
  const { subtotal, discount, vat, total, paid: received, balance } = totals(invoice);
  const quote = invoice.kind === 'quote';
  const status = displayStatus(invoice);
  const paid = !quote && status === 'paid';
  const partly = !quote && !paid && received > 0;
  const client = invoice.client || {};
  const payLink = paymentLinkFor(settings, invoice);
  const hasBank = !quote && (bank.bank || bank.holder || bank.account || bank.branch || payLink);
  const title = quote ? 'Quote' : invoice.vatEnabled ? 'Tax invoice' : 'Invoice';
  const dueWord = quote ? 'Valid until' : 'Due';
  const cell = (w, right) => ({ width: w, flexShrink: 0, textAlign: right ? 'right' : 'left' });
  const items = invoice.items || [];

  const firstTop = (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: `${GAP}px` }}>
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
        <Col title={quote ? 'Prepared for' : 'Bill to'} lines={[client.name || 'No client yet', client.address, client.email, client.vatNumber && `VAT no. ${client.vatNumber}`]} />
        <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <Box sx={t.label}>Details</Box>
          <Box sx={t.body}>Issued&nbsp;&nbsp;{formatDate(invoice.issueDate)}</Box>
          <Box sx={t.body}>{dueWord}&nbsp;&nbsp;{formatDate(invoice.dueDate)}</Box>
          {!quote && !isCustomTerms(invoice.termsDays) && <Box sx={t.body}>Terms&nbsp;&nbsp;{termsLabel(invoice.termsDays)}</Box>}
        </Box>
      </Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', px: '21px', py: '18px', borderRadius: '13px', bgcolor: paid ? tokens.status.paid.bg : tokens.brand50 }}>
        <Box>
          <Box sx={{ ...t.label, color: tokens.ink700 }}>{quote ? 'Quote total' : paid ? 'Amount paid' : partly ? 'Balance due' : 'Amount due'}</Box>
          <Box sx={{ fontFamily: fonts.display, fontWeight: 700, fontSize: 29, lineHeight: '35px', color: tokens.brand700 }}>{formatMoney(partly ? balance : total, cur)}</Box>
        </Box>
        <Box sx={{ ...t.strong, color: tokens.brand700 }}>{paid ? `Paid ${formatDate(invoice.paidAt)}` : `${dueWord} ${formatDate(invoice.dueDate)}`}</Box>
      </Box>
    </Box>
  );

  const contTop = (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', pb: '14px', borderBottom: `1px solid ${tokens.line}` }}>
      <Box sx={{ fontFamily: fonts.display, fontWeight: 700, fontSize: 16, lineHeight: '20px' }}>{company.name || 'Your company'}</Box>
      <Box sx={{ ...t.body, color: tokens.ink500 }}>{title} {invoice.number} (continued)</Box>
    </Box>
  );

  const tableHead = (
    <Box sx={{ display: 'flex', gap: 2, px: 2, py: '11px', bgcolor: tokens.canvas, borderRadius: '8px', ...t.label }}>
      <Box sx={{ flex: 1 }}>Description</Box>
      <Box sx={cell(56, true)}>Qty</Box>
      <Box sx={cell(120, true)}>Unit price</Box>
      <Box sx={cell(120, true)}>Amount</Box>
    </Box>
  );

  const row = (it) => (
    <Box key={it.id} sx={{ display: 'flex', gap: 2, px: 2, py: '14px', borderBottom: `1px solid ${tokens.line}`, alignItems: 'baseline' }}>
      <Box sx={{ flex: 1, minWidth: 0, ...t.body, color: tokens.ink900, fontSize: 13.5, overflowWrap: 'anywhere' }}>{it.description}</Box>
      <Box sx={{ ...cell(56, true), ...t.body }}>{formatQty(it.quantity)}</Box>
      <Box sx={{ ...cell(120, true), ...t.body }}>{formatMoney(it.unitPrice, cur)}</Box>
      <Box sx={{ ...cell(120, true), ...t.body, fontWeight: 600, color: tokens.ink900 }}>{formatMoney(lineTotal(it), cur)}</Box>
    </Box>
  );

  const bottom = (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: `${GAP}px` }}>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
        <Box sx={{ width: 300, display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', ...t.body }}>
            <span>Subtotal</span><Box component="span" sx={{ color: tokens.ink900 }}>{formatMoney(subtotal, cur)}</Box>
          </Box>
          {discount > 0 && (
            <Box sx={{ display: 'flex', justifyContent: 'space-between', ...t.body }}>
              <span>{discountLabel(invoice.discount)}</span><Box component="span" sx={{ color: tokens.ink900 }}>-{formatMoney(discount, cur)}</Box>
            </Box>
          )}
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
          {(partly || (paid && (invoice.payments || []).length > 1)) && (
            <>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', ...t.body }}>
                <span>Paid</span><Box component="span" sx={{ color: tokens.ink900 }}>-{formatMoney(received, cur)}</Box>
              </Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', ...t.strong }}>
                <span>Balance due</span><span>{formatMoney(balance, cur)}</span>
              </Box>
            </>
          )}
        </Box>
      </Box>
      {(hasBank || invoice.notes) && (
        <Box sx={{ display: 'flex', gap: '32px', alignItems: 'flex-start' }}>
          {hasBank && (
            <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px', p: '18px', borderRadius: '13px', border: `1px solid ${tokens.line}` }}>
              <Box sx={t.label}>Payment details</Box>
              {bank.bank && <Box sx={t.body}>Bank: {bank.bank}</Box>}
              {bank.holder && <Box sx={t.body}>Account holder: {bank.holder}</Box>}
              {bank.account && <Box sx={t.body}>Account number: {bank.account}</Box>}
              {bank.branch && <Box sx={t.body}>Branch code: {bank.branch}</Box>}
              {(bank.bank || bank.account) && <Box sx={{ ...t.body, fontWeight: 600, color: tokens.ink900 }}>Reference: {invoice.number}</Box>}
              {payLink && !paid && <Box sx={{ ...t.body, color: tokens.ink900, overflowWrap: 'anywhere' }}>Pay online: <Box component="span" sx={{ fontWeight: 600, color: tokens.brand700 }}>{payLink}</Box></Box>}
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
    </Box>
  );

  const footer = (n, of) => (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', pt: 2, borderTop: `1px solid ${tokens.line}`, fontSize: 11, lineHeight: '14px', color: tokens.ink500 }}>
      <span>{[company.name, company.address && company.address.split('\n')[0]].filter(Boolean).join(' · ')}</span>
      <span>{invoice.number}{of > 1 ? ` · Page ${n} of ${of}` : ''}</span>
    </Box>
  );

  // Measure once with the real widths and fonts, then lay out real pages.
  const measureRef = useRef(null);
  const [pages, setPages] = useState(null);
  const signature = JSON.stringify([invoice, settings]);
  useLayoutEffect(() => {
    const el = measureRef.current;
    if (!el) return;
    const h = (name) => {
      const n = el.querySelector(`[data-m="${name}"]`);
      return n ? n.offsetHeight : 0;
    };
    // offsetHeight is the unscaled layout size, so the scaled preview paginates like the PDF.
    const rows = [...el.querySelectorAll('[data-m="rows"] > *')].map((n) => n.offsetHeight);
    const next = paginate({ rows, first: h('first'), cont: h('cont'), head: h('head'), foot: h('foot'), bottom: h('bottom') });
    setPages(next);
    if (onPages) onPages(next.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  const measure = (
    <Box ref={measureRef} aria-hidden sx={{ position: 'absolute', left: 0, top: 0, width: A4.w - PAD.side * 2, visibility: 'hidden', pointerEvents: 'none' }}>
      <Box data-m="first">{firstTop}</Box>
      <Box data-m="cont">{contTop}</Box>
      <Box data-m="head">{tableHead}</Box>
      <Box data-m="rows">{items.map(row)}</Box>
      <Box data-m="bottom">{bottom}</Box>
      <Box data-m="foot">{footer(1, 2)}</Box>
    </Box>
  );

  const layout = pages || [items.map((_, i) => i)];
  return (
    <Box ref={ref} sx={{ width: A4.w, position: 'relative', display: 'flex', flexDirection: 'column', gap: `${gap}px`, fontFamily: fonts.ui, color: tokens.ink900 }}>
      {measure}
      {layout.map((idx, p) => {
        const last = p === layout.length - 1;
        return (
          <Box key={p} data-page={p + 1} sx={{ width: A4.w, height: A4.h, bgcolor: '#fff', display: 'flex', flexDirection: 'column', overflow: 'hidden', flexShrink: 0 }}>
            <Box sx={{ height: BAR, bgcolor: tokens.ink900, flexShrink: 0 }} />
            <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: `${GAP}px`, px: `${PAD.side}px`, pt: `${PAD.top}px`, pb: `${PAD.bottom}px` }}>
              {p === 0 ? firstTop : contTop}
              {idx.length > 0 && (
                <Box>
                  {tableHead}
                  {idx.map((i) => row(items[i]))}
                </Box>
              )}
              {last && bottom}
              <Box sx={{ flex: 1 }} />
              {footer(p + 1, layout.length)}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
});

export default InvoicePDF;

// Scaled, read-only preview that fits its container width; pages are stacked with a gap.
// Full-size copy used only when printing (Ctrl+P): index.css hides the app and shows this
// as real A4 pages. It stays laid out off-screen so pages are measured like the PDF.
export function PrintInvoice({ invoice, settings }) {
  return createPortal(
    <div className="xp-print-root" aria-hidden="true">
      <InvoicePDF invoice={invoice} settings={settings} gap={0} />
    </div>,
    document.body
  );
}

export function PdfPreview({ invoice, settings, maxWidth }) {
  const boxRef = useRef(null);
  const [w, setW] = useState(maxWidth || 360);
  const [count, setCount] = useState(1);
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.min(e.contentRect.width, maxWidth || Infinity)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [maxWidth]);
  const scale = w / A4.w;
  const GAP_PX = 24;
  return (
    <Box ref={boxRef} sx={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
      <Box
        role="img"
        aria-label={`Preview of ${invoice.kind === 'quote' ? 'quote' : 'invoice'} ${invoice.number || 'draft'}${count > 1 ? `, ${count} pages` : ''}`}
        sx={{ width: w, height: (A4.h * count + GAP_PX * (count - 1)) * scale, overflow: 'hidden', position: 'relative' }}
      >
        <Box sx={{ transform: `scale(${scale})`, transformOrigin: 'top left', width: A4.w, '& [data-page]': { boxShadow: '0 2px 8px rgba(20,24,62,0.07)', borderRadius: '6px' } }}>
          <InvoicePDF invoice={invoice} settings={settings} gap={GAP_PX} onPages={setCount} />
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
