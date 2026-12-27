import test from 'node:test';
import assert from 'node:assert/strict';
import { containBrowserError, sessionRoot } from '../worker/startup.js';

test('only WhatsApp Web page errors are contained',()=>{
  const error=Object.assign(Error('detached Frame'),{stack:'Error\n at C:\\app\\worker\\node_modules\\puppeteer-core\\lib\\x.js:1:1'});
  assert.doesNotThrow(()=>containBrowserError(error));
  assert.doesNotThrow(()=>containBrowserError('ready timeout'));
  assert.throws(()=>containBrowserError(Error('database lost')),/database lost/);
});

test('long Windows folders keep sessions in a short private folder',()=>{
  const at=(cwd,extra)=>sessionRoot({dir:'',cwd,platform:'win32',home:'H',...extra});
  const long='C:\\'+'x'.repeat(100);
  assert.match(at('C:\\cg'),/wwebjs_auth$/);
  assert.match(at(long),/^H.\.campaign-gate.[0-9a-f]{8}$/);
  assert.notEqual(at(long),at(long+'y'));
  assert.match(at(long,{platform:'linux'}),/wwebjs_auth$/);
  assert.match(at(long,{dir:'chosen'}),/chosen$/);
});
