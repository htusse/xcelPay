import { format } from 'date-fns';

// A cell starting with = + - @ (or a tab/return) runs as a formula in Excel or Sheets, so prefix it with '.
export function csvCell(c) {
  const v = String(c ?? '');
  return `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
}

export function toCsv(rows) {
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
}

// The byte-order mark tells Excel the file is UTF-8, so names like "Söhne" show correctly.
export function downloadCsv(rows, name) {
  const url = URL.createObjectURL(new Blob(['\uFEFF', toCsv(rows)], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}-${format(new Date(), 'yyyy-MM-dd')}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
