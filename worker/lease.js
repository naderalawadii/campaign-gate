// Two workers must never open the same WhatsApp session, even while a new release replaces the old one.
import { randomUUID } from 'node:crypto';

export function workerLease(db,{ ttl=45000,now=Date.now }={}) {
  const owner = randomUUID();
  let until = 0;
  return {
    held:()=>now()<until,
    async renew() {
      const asked = now();
      const row = await db.one(`insert into cg_worker_lease(id,owner,until) values(1,$1,now()+$2*interval '1 millisecond')
        on conflict(id) do update set owner=excluded.owner,until=excluded.until
        where cg_worker_lease.owner=excluded.owner or cg_worker_lease.until<now() returning owner`,[owner,ttl]);
      // Count from before the query, so this worker always stops before the database frees the lease.
      until = row ? asked+ttl-5000 : 0;
      return !!row;
    },
    async release() {
      until = 0;
      await db.query('delete from cg_worker_lease where owner=$1',[owner]);
    }
  };
}
