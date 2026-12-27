import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';

test('every setup question stays on screen and a mistyped password can be corrected',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'cg-setup-'));
  t.after(()=>rm(dir,{recursive:true,force:true,maxRetries:5}));
  const child=spawn(process.execPath,[fileURLToPath(new URL('../scripts/setup.js',import.meta.url))],{cwd:dir});
  t.after(()=>child.kill());
  const good='Setup-test-password-1', port=String(20000+process.pid%20000);
  const steps=[['English','2'],['Local database','1'],['Local port',port],['Owner password','short'],['too short',good],['Repeat password',good],['Type QR','']];
  let raw='', seen=0;
  child.stdout.on('data',chunk=>{
    raw+=chunk;
    while(steps.length){
      const at=raw.indexOf(steps[0][0],seen);
      if(at<0 || !raw.slice(at).includes('\n> ')) break;
      seen=raw.length;child.stdin.write(steps.shift()[1]+'\n');
    }
  });
  const code=await new Promise(r=>child.on('close',r));
  assert.equal(code,0,raw);
  // readline clears the current line: a question sharing it would vanish on a real terminal.
  for(const line of raw.split('\n')) if(line.includes('\x1b[0J')) assert.match(stripVTControlCharacters(line).trim(),/^>/);
  assert.ok(!raw.includes(good));
  assert.match(await readFile(join(dir,'.env'),'utf8'),new RegExp('^ADMIN_TOKEN='+good+'$','m'));
});
