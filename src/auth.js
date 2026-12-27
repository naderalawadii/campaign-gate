// Team accounts and roles. Permissions are checked on the server for every request.
import { scryptSync, randomBytes, timingSafeEqual, createHash } from 'node:crypto';

export const ROLES = { owner: 'مالك', manager: 'مدير حملات', agent: 'موظف مبيعات', viewer: 'مشاهد' };

export function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return `${salt}:${scryptSync(String(password), salt, 32).toString('hex')}`;
}
export function checkPassword(password, stored) {
  const [salt] = String(stored).split(':');
  const a = Buffer.from(hashPassword(password, salt)), b = Buffer.from(String(stored));
  return a.length === b.length && timingSafeEqual(a, b);
}
export const newToken = () => randomBytes(32).toString('base64url');
export const tokenHash = t => createHash('sha256').update(String(t)).digest('hex');

const AGENT = [/^\/api\/messages\//, /^\/api\/conversations\//, /^\/api\/contacts$/, /^\/api\/contacts\/\d+\/opt-out$/];
const MANAGER = [...AGENT, /^\/api\/campaigns/, /^\/api\/contacts\/import$/, /^\/api\/numbers\/\d+\/pause$/, /^\/api\/knowledge\//, /^\/api\/llm\/preview$/, /^\/api\/settings$/, /^\/api\/sync\//, /^\/api\/lessons/];

export function allowed(role, method, path) {
  if (role === 'owner') return true;
  if (path === '/api/me' || path === '/api/me/password' || path === '/api/me/profile' || path === '/api/logout') return true;
  if (path === '/api/linked' || (method === 'POST' && (path === '/api/my-cloud' || /^\/api\/numbers\/\d+\/(auto|pause)$/.test(path))))
    return role === 'agent' || role === 'manager';
  if (path.startsWith('/api/signup')) return false;
  if (path.startsWith('/api/team') || path.startsWith('/api/integrations') || path.startsWith('/api/connect')) return false;
  if (path === '/api/export') return role === 'manager';
  if (method === 'GET') return true;
  return (role === 'agent' ? AGENT : role === 'manager' ? MANAGER : []).some(re => re.test(path));
}
