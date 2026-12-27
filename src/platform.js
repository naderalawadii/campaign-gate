import { createApp } from './app.js';
import { timingSafeEqual } from 'node:crypto';
import { tokenHash } from './auth.js';
import { validSlug } from './db.js';

export function createPlatform({db,token,...options}) {
  const apps = new Map([['main',createApp({db,token,...options})]]);
  return async (req,res)=>{
    const reply = (status,data)=>{
      res.writeHead(status,{'content-type':'application/json','cache-control':'private, no-store'});
      res.end(JSON.stringify(data));
    };
    try {
      const path = new URL(req.url,'http://localhost').pathname;
      const scope = /^\/w\/([^/]+)(?=\/(?:api\/|webhook$))/.exec(path);
      const slug = scope?.[1] ?? 'main';
      const route = path.slice(scope?.[0].length || 0);
      if (route==='/api/workspaces' || route.startsWith('/api/workspaces/')) {
        const given = (req.headers.authorization||'').replace(/^Bearer /,'');
        if (!timingSafeEqual(Buffer.from(tokenHash(given)),Buffer.from(tokenHash(token))))
          return reply(403,{error:'Installation owner only'});
        if (route==='/api/workspaces' && req.method==='GET') return reply(200,await db.list());
        const name=route.split('/')[3];
        if (req.method!=='POST' || !validSlug(name) || route!=='/api/workspaces/'+name)
          return reply(400,{error:'Use a-z, digits and hyphens. Start with a letter. Max 32.'});
        if (!await db.create(name)) return reply(409,{error:'Workspace already exists'});
        return reply(201,{slug:name});
      }
      if (path.startsWith('/w/') && !scope) return reply(404,{error:'Unknown route'});
      if (scope) {
        if (!validSlug(slug) || !req.url.startsWith(scope[0]+'/')) return reply(404,{error:'Unknown workspace'});
        if (!apps.has(slug)) {
          const workspace = await db.workspace(slug);
          if (!workspace) return reply(404,{error:'Unknown workspace'});
          apps.set(slug,createApp({db:workspace,token,...options}));
        }
        req.url=req.url.slice(scope[0].length);
      }
      await apps.get(slug)(req,res);
    } catch {
      if (!res.headersSent) reply(503,{error:'Workspace unavailable'});
      else res.end();
    }
  };
}
