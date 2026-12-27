// Reads the text file WhatsApp produces with "Export chat" (Android and iPhone, Latin or Arabic digits).
const HEADER = /^\[?(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4})[,،]?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?|ص|م)?\]?\s*(?:[-–]\s+)?(.*)$/i;

export function parseChat(text) {
  const lines = String(text).replace(/[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/[\u00a0\u202f]/g, ' ').split(/\r?\n/);
  const latin = s => s.replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 1776);
  const found = [];
  let last = null;
  for (const line of lines) {
    const head = latin(line.slice(0, 40)) + line.slice(40);
    const m = head.match(HEADER);
    if (!m) { if (last) last.body += '\n' + line; continue; }
    const said = line.slice(line.length - m[8].length).match(/^([^:]{1,60}):\s?(.*)$/); // the text keeps its own digits
    last = said ? { d: [m[1], m[2], m[3]], h: Number(m[4]), min: Number(m[5]), sec: Number(m[6] || 0), half: (m[7] || '').toLowerCase(), sender: said[1].trim(), body: said[2] } : null; // a line with no sender is a system notice
    if (last) found.push(last);
  }
  // Day-first unless the file itself shows otherwise.
  const monthFirst = found.some(x => x.d[0].length < 4 && Number(x.d[1]) > 12) && !found.some(x => x.d[0].length < 4 && Number(x.d[0]) > 12);
  return found.map(x => {
    const [a, b, c] = x.d.map(Number);
    const [year, month, day] = x.d[0].length === 4 ? [a, b, c] : monthFirst ? [c, a, b] : [c, b, a];
    const pm = x.half.startsWith('p') || x.half === 'م';
    const hour = x.half ? (x.h % 12) + (pm ? 12 : 0) : x.h;
    return { sender: x.sender, body: x.body.trim().slice(0, 4000), local: Date.UTC(year < 100 ? 2000 + year : year, month - 1, day, hour, x.min, x.sec) };
  }).filter(x => x.body && Number.isFinite(x.local));
}

// The file has wall-clock times; this turns them into real instants in the business's timezone.
export function toInstant(local, timeZone) {
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  const p = Object.fromEntries(fmt.formatToParts(new Date(local)).map(x => [x.type, Number(x.value)]));
  return new Date(local - (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - local));
}
