import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomBytes,randomInt} from 'node:crypto';
import {mkdtemp,writeFile,readFile,unlink,rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createGameServer,openGameServer,sealKey} from './server.mjs';

async function start(t,vault,signer,storeVault=async()=>{}){
  const server=vault instanceof URL?await openGameServer(vault,signer):createGameServer(vault,{signer,storeVault});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const post=(path,body={},token='',source=origin)=>fetch(origin+'/organiser/'+path,{
    method:'POST',headers:{'Content-Type':'application/json',Origin:source,Authorization:'Bearer '+token},
    body:JSON.stringify(body)
  });
  return {origin,post};
}

test('the game works without a vault and never serves private files',async t=>{
  const {origin,post}=await start(t);
  assert.equal((await fetch(origin+'/')).status,200);
  for(const path of ['MLSC-Organiser.vault','MLSC-Organiser.key','server.mjs','.git/config']){
    assert.equal((await fetch(origin+'/'+path)).status,404);
  }
  assert.equal((await post('unlock')).status,503);
  assert.equal((await post('unlock',{},'','https://example.org')).status,403);
});

test('PIN-gated edits validate data and stop working when the editor locks',async t=>{
  const bytes=randomBytes(32);
  const pin=String(randomInt(1000000)).padStart(6,'0');
  const vault=await sealKey(bytes,pin);
  const {post}=await start(t,vault,async decrypted=>{
    assert.deepEqual(decrypted,bytes);
    return entries=>({entries,signature:'test'});
  });
  const change={board:'tough',rank:1,nickname:'Goal',target:{difficulty:'tough',elapsed_ms:55250,moves:270}};
  const edit={entries:[],change};
  assert.equal((await post('save',edit)).status,401);
  assert.equal((await post('unlock',{pin:'12'})).status,400);
  const wrong=String((Number(pin)+1)%1000000).padStart(6,'0');
  assert.equal((await post('unlock',{pin:wrong})).status,401);
  const result=await post('unlock',{pin});
  assert.equal(result.status,200);
  const {token}=await result.json();
  assert.ok(token);
  assert.equal((await post('save',edit,'wrong')).status,401);
  assert.equal((await post('save',{entries:[],change:{...change,rank:11}},token)).status,400);
  assert.deepEqual((await (await post('save',edit,token)).json()).entries,[change]);
  assert.equal((await post('lock',{},token)).status,200);
  assert.equal((await post('save',edit,token)).status,401);
});

test('changing PIN requires the current PIN, invalidates sessions and survives restart',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'escape-test-'));
  const file=pathToFileURL(join(dir,'test.vault'));
  const bytes=randomBytes(32),pin='012345',nextPin='054321';
  const vault=await sealKey(bytes,pin);
  await writeFile(file,vault);
  t.after(async()=>{await unlink(file);await rmdir(dir)});
  const signer=async decrypted=>{
    assert.deepEqual(decrypted,bytes);
    return entries=>({entries});
  };
  const {post}=await start(t,file,signer);
  const {token}=await (await post('unlock',{pin})).json();
  assert.ok(token);
  assert.equal((await post('change-pin',{pin:'123123',nextPin})).status,401);
  assert.equal((await post('change-pin',{pin,nextPin:pin})).status,400);
  assert.equal((await post('change-pin',{pin,nextPin:'123'})).status,400);
  assert.deepEqual(await readFile(file),vault);
  assert.equal((await post('change-pin',{pin,nextPin})).status,200);
  assert.notDeepEqual(await readFile(file),vault);
  assert.equal((await post('lock',{},token)).status,401);
  assert.equal((await post('unlock',{pin})).status,401);
  assert.equal((await post('unlock',{pin:nextPin})).status,200);
  const restarted=await start(t,file,signer);
  assert.equal((await restarted.post('unlock',{pin})).status,401);
  assert.equal((await restarted.post('unlock',{pin:nextPin})).status,200);
});

test('a failed vault write keeps the current PIN usable',async t=>{
  const pin='234567',nextPin='345678';
  const vault=await sealKey(randomBytes(32),pin);
  const {post}=await start(t,vault,async()=>entries=>({entries}),async()=>{throw Error('Read-only')});
  assert.equal((await post('change-pin',{pin,nextPin})).status,500);
  assert.equal((await post('unlock',{pin:nextPin})).status,401);
  assert.equal((await post('unlock',{pin})).status,200);
});

test('five unsuccessful PIN checks trigger a cooldown',async t=>{
  const {post}=await start(t,randomBytes(80));
  for(let attempt=1;attempt<=6;attempt++){
    const response=await post(attempt%2?'unlock':'change-pin',{pin:'000000',nextPin:'111111'});
    assert.equal(response.status,attempt<5?401:429);
  }
});
