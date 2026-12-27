import {randomBytes} from 'node:crypto';
import {existsSync} from 'node:fs';
import {writeFile,access,statfs,constants} from 'node:fs/promises';
import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
import {createServer} from 'node:net';
import {spawnSync} from 'node:child_process';
import {openDb} from '../src/db.js';

process.umask(0o077);
const key=()=>randomBytes(32).toString('hex');
let hide=false;
const output=new Writable({write(chunk,_,cb){ if (!hide) process.stdout.write(chunk);cb(); }});
const rl=createInterface({input:process.stdin,output,terminal:true});
const ask=async (prompt,secret=false)=>{
  // readline wipes its own line when it starts, so the question goes on the line above.
  process.stdout.write('\n'+prompt+'\n> ');
  hide=secret;
  const result=await rl.question('');
  hide=false;
  if(secret) console.log();
  return result.trim();
};
try {
  console.log('Campaign Gate by Nader Al-Awadi');
  const en=(await ask('1 العربية   2 English')).startsWith('2');
  const t=(ar,enText)=>en?enText:ar;
  if (+process.versions.node.split('.')[0]<24) throw Error('Node.js 24+');
  if (existsSync('.env')) throw Error(t('ملف الإعداد موجود. شغّل npm start أو راجع دليل الترقية.','Existing .env preserved. Run npm start or follow the upgrade guide.'));
  await access('.',constants.W_OK);
  const fs=await statfs('.');
  if (fs.bsize*fs.bavail<300*1024*1024) throw Error(t('وفّر ٣٠٠ ميجا على الأقل','Free at least 300 MB'));
  const mode=(await ask(t('١ قاعدة محلية (الافتراضي)   ٢ Neon / Supabase / PostgreSQL  [1]','1 Local database (default)   2 Neon / Supabase / PostgreSQL  [1]'))||'1');
  if (!['1','2'].includes(mode)) throw Error('1 / 2');
  const url=mode==='2'?await ask('DATABASE_URL',true):'';
  if (mode==='2' && !/^postgres(ql)?:\/\/[^\s"'#]+$/.test(url)) throw Error('Use a URL-encoded PostgreSQL connection string');
  if (!url && existsSync('./data/PG_VERSION')) throw Error('Existing database. Restore your .env first.');
  const port=Number(await ask(t('البورت المحلي [3000]','Local port [3000]'))||3000);
  if (!Number.isInteger(port)||port<1||port>65535) throw Error('Invalid port');
  await new Promise((ok,fail)=>{
    const probe=createServer().once('error',()=>fail(Error(t('البورت مشغول، اختار رقم تاني','Port busy. Choose another port.'))));
    probe.listen(port,'127.0.0.1',()=>probe.close(ok));
  });
  let password='';
  for (let tries=1;!password;tries++) {
    const first=await ask(t('كلمة دخول المالك: 16 حرف على الأقل من الحروف الإنجليزية والأرقام و -_.!@ (مش هتظهر وانت بتكتب)','Owner password: 16+ characters using a-z A-Z 0-9 -_.!@ (hidden while you type)'),true);
    if (!/^[a-zA-Z0-9_.!@-]{16,128}$/.test(first)) console.log(t('كلمة الدخول قصيرة أو فيها حروف مش مسموحة','Password is too short or has unsupported characters'));
    else if (first!==await ask(t('أعد كتابة كلمة الدخول','Repeat password'),true)) console.log(t('الكلمتين مش زي بعض','Passwords do not match'));
    else password=first;
    if (!password && tries===5) throw Error(t('شغّل الإعداد تاني','Run setup again'));
  }
  const qr=await ask(t('خدمة QR غير رسمية وقد يتقيد الحساب. تحتاج Chrome وحزم npm إضافية. للتثبيت اكتب QR أو اضغط Enter للتخطي','Unofficial QR risks account restriction. Requires Chrome and extra npm packages. Type QR to install or Enter to skip'));
  let chrome='';
  if(qr.toUpperCase()==='QR') {
    const options=[
      process.env.CHROME_PATH,
      process.env.PROGRAMFILES && process.env.PROGRAMFILES + '\\Google\\Chrome\\Application\\chrome.exe',
      process.env['PROGRAMFILES(X86)'] && process.env['PROGRAMFILES(X86)'] + '\\Google\\Chrome\\Application\\chrome.exe',
      process.env.LOCALAPPDATA && process.env.LOCALAPPDATA + '\\Google\\Chrome\\Application\\chrome.exe',
      process.env.PROGRAMFILES && process.env.PROGRAMFILES + '\\Microsoft\\Edge\\Application\\msedge.exe',
      process.env['PROGRAMFILES(X86)'] && process.env['PROGRAMFILES(X86)'] + '\\Microsoft\\Edge\\Application\\msedge.exe',
      '/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    ].filter(Boolean);
    const detected=options.find(p=>existsSync(p));
    const prompt=detected
      ? t('تم اكتشاف Chrome/Edge: '+detected+'. اضغط Enter لاستخدامه أو اكتب مسار آخر.',
          'Detected Chrome/Edge: '+detected+'. Press Enter to use it or enter another path.')
      : t('لم نعثر على Chrome/Chromium. ثبّت Chrome ثم أدخل مساره.',
          'Chrome/Chromium not found. Install Chrome and enter its executable path.');
    chrome=(await ask(prompt))||detected||'';
    if (!chrome || chrome.includes('"')) throw Error('Chrome/Chromium path is required when QR is enabled');
    await access(chrome,constants.X_OK);
    const result=spawnSync('npm',['ci','--prefix','worker','--omit=optional','--ignore-scripts'],{stdio:'inherit',shell:process.platform==='win32'});
    if(result.status!==0) throw Error('Worker install failed; use Cloud API instead or retry QR setup');
  }
  if(url && await ask(t('استخدم قاعدة مخصصة وفارغة. اكتب YES لإنشاء الجداول','Use a dedicated empty database. Type YES to create tables'))!=='YES') throw Error('Cancelled');
  const dataKey=key();
  const env=`BACKUP_KEY=${key()}\nADMIN_TOKEN=${password}\nDATA_KEY=${dataKey}\nDATABASE_URL=${url}\nPORT=${port}\nNODEJS_HELPERS=0\n${chrome?'LINKED_KEY='+key()+'\nEMBED_WORKER=yes\nCHROME_PATH="'+chrome+'"\n':''}`;
  await writeFile('.env',env,{mode:0o600,flag:'wx'});
  try {
    const db=await openDb({url,dataDir:'./data',key:dataKey,freshOnly:true});
    await db.one('select 1');
    await db.close();
  } catch { throw Error(t('تعذّر فتح القاعدة. احتفظ بملف .env وراجع الاتصال والمفتاح قبل إعادة التشغيل','Database unavailable. Preserve .env and check URL, permissions and key before retrying.')); }
  console.log(t('احفظ نسخة من .env مشفّرة في مكان منفصل. شغّل npm start ثم افتح','Keep an encrypted copy of .env separately. Run npm start and open'),`http://127.0.0.1:${port}/#setup`);
} catch(e) {console.error(e.message);process.exitCode=1;}
finally {rl.close();}
