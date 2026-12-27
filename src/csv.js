export function parseCsv(text) {
  const src = String(text).replace(/^\uFEFF/, '');
  const delim = src.split('\n')[0].includes(';') ? ';' : ',';
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head = [], ...body] = rows.filter(r => r.some(c => c.trim()));
  const keys = head.map(h => h.trim().toLowerCase());
  return body.map(r => Object.fromEntries(keys.map((k, i) => [k, (r[i] || '').trim()])));
}

// Returns digits with country code, or null. defaultCc applies to local numbers starting with 0.
export function normalizePhone(raw, defaultCc = '20') {
  let s = String(raw || '').replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/[^\d+]/g, '');
  if (s.startsWith('+')) s = s.slice(1);
  else if (s.startsWith('00')) s = s.slice(2);
  else if (s.startsWith('0')) s = defaultCc + s.slice(1);
  else if (defaultCc === '20' && /^1[0125]\d{8}$/.test(s)) s = '20' + s;
  return /^[1-9]\d{9,14}$/.test(s) ? s : null;
}

// Neutralises spreadsheet formula injection on export.
export const toCsv = (rows, cols) => '\uFEFF' + [cols.join(','), ...rows.map(r => cols.map(c => {
  let v = String(r[c] ?? '');
  if (/^[=+\-@\t]/.test(v)) v = "'" + v;
  return `"${v.replace(/"/g, '""')}"`;
}).join(','))].join('\n');
