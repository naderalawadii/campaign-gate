import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { openDb } from './db.js';
import { createApp } from './app.js';

try { process.loadEnvFile(); } catch { /* no .env file */ }
let token = process.env.ADMIN_TOKEN;
if (!token) { token = randomBytes(18).toString('base64url'); console.log(`كلمة الدخول المؤقتة (حطها في .env): ${token}`); }

const app = createApp({ db: await openDb(), token });
const port = Number(process.env.PORT) || 3000;
// Local by default. Set HOST=0.0.0.0 only behind HTTPS.
const host = process.env.HOST || '127.0.0.1';
createServer(app).listen(port, host, () => console.log(`لوحة التحكم: http://${host}:${port}`));
