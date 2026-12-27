import { resolve, join } from 'node:path';
import { homedir } from 'node:os';
import { createHash } from 'node:crypto';

// whatsapp-web.js leaves some errors uncaught when WhatsApp Web reloads during startup.
// Contain only those. Anything else still stops the process.
export function containBrowserError(error) {
  const known = ['auth timeout','ready timeout'].includes(error) ||
    /[\\/]node_modules[\\/](whatsapp-web\.js|puppeteer(-core)?)[\\/]/.test(String(error?.stack));
  if (!known) throw error;
  console.error('WhatsApp Web page reloaded or closed.');
}

const MAX_WINDOWS_ROOT = 80;
// Chrome cannot store a profile under a long Windows path, and WhatsApp Web then logs out before showing a QR.
export function sessionRoot({ dir=process.env.LINKED_DIR, cwd=process.cwd(), platform=process.platform, home=homedir() }={}) {
  if (dir) return resolve(dir);
  const local = join(cwd,'.wwebjs_auth');
  if (platform!=='win32' || local.length<=MAX_WINDOWS_ROOT) return local;
  return join(home,'.campaign-gate',createHash('sha256').update(cwd.toLowerCase()).digest('hex').slice(0,8));
}

// Explain a browser that cannot open. The sandbox is never turned off to work around it.
export async function checkBrowser(launch) {
  try { await (await launch()).close(); return true; }
  catch (error) {
    const sandbox = /sandbox|namespace|zygote/i.test(String(error?.message));
    console.error(sandbox ? 'Chrome cannot start its security sandbox on this host. QR linking will not work here.'
      : 'Chrome did not start. Check CHROME_PATH and memory.');
    return false;
  }
}
