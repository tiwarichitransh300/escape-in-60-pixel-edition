import {test} from 'node:test';
import assert from 'node:assert/strict';
import {organiserMode,unlockOrganiser,changePin} from './organiser.js';

const game='https://tiwarichitransh300.github.io/escape-in-60-pixel-edition/';

test('organiser access selects only the official game and loopback preview',()=>{
  for(const url of [game,game+'index.html',game+'?v=1#home']){
    assert.equal(organiserMode(new URL(url)),'hosted');
  }
  assert.equal(organiserMode(new URL('http://127.0.0.1:8060/')),'local');
  for(const url of [game+'other/',game.replace('https:','http:'),
    game.replace('.github.io','.github.io.example.com'),new URL('../',game)]){
    assert.equal(organiserMode(new URL(url)),null);
  }
});

function mock(t,handler,url=game){
  for(const [key,value] of Object.entries({location:new URL(url),fetch:handler})){
    const original=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>original?Object.defineProperty(globalThis,key,original):delete globalThis[key]);
  }
}

test('hosted unlock, PIN rotation and lock use the verifier and refuse redirects',async t=>{
  const calls=[];
  mock(t,async(url,options)=>{
    const endpoint=new URL(url);
    assert.equal(endpoint.protocol,'https:');
    assert.equal(endpoint.search,'');
    assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'error');
    assert.equal(options.mode,'cors');
    calls.push([endpoint.pathname,JSON.parse(options.body)]);
    return Response.json({token:'temporary'});
  });
  const session=await unlockOrganiser('000123');
  await session.lock();
  await changePin('000123','123456');
  assert.deepEqual(calls,[
    ['/unlock',{pin:'000123'}],
    ['/lock',{token:'temporary'}],
    ['/change-pin',{pin:'000123',nextPin:'123456'}]
  ]);
});

test('the verifier only receives a digest of edits, and invalid signatures fail closed',async t=>{
  let sent;
  mock(t,async(url,options)=>{
    if(url.endsWith('/unlock'))return Response.json({token:'session'});
    sent=JSON.parse(options.body);
    return Response.json({signature:'AAAA'});
  });
  const session=await unlockOrganiser('000123');
  await assert.rejects(session.save({board:'medium',rank:1,nickname:'PrivateName',
    target:{difficulty:'medium',elapsed_ms:25000,moves:120}}),/Invalid placement/);
  assert.deepEqual(Object.keys(sent).sort(),['digest','token']);
  assert.match(sent.digest,/^[0-9a-f]{64}$/);
});

test('an unsupported page never sends a PIN',async t=>{
  let sent=false;
  mock(t,async()=>{sent=true},'https://example.org/');
  await assert.rejects(unlockOrganiser('000123'),/unavailable/);
  assert.equal(sent,false);
});
