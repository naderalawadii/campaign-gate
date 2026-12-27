import {openDb} from '../src/db.js';
import {startWorker} from './service.js';
if (!process.env.DATABASE_URL) throw Error('Standalone worker requires PostgreSQL');
const db=await openDb();
const stop=await startWorker(db);
let stopping=false;
async function shutdown(){
  if(stopping) return;
  stopping=true;
  await stop();
  await db.close();
}
for(const name of ['SIGINT','SIGTERM']) process.once(name,shutdown);
