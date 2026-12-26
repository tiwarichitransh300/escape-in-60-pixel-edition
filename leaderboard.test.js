import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Leaderboard, topPlayers} from './leaderboard.js';

function setup(t,config={}) {
  const storage = new Map([['unrelated', 'keep']]);
  for (const [name, value] of Object.entries({
    window: config,
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, item) => storage.set(key, item),
      removeItem: key => storage.delete(key)
    }
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {value, configurable: true});
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else delete globalThis[name];
    });
  }
  return new Leaderboard();
}

test('reset clears every local score, including those below the top ten, and preserves other data', async t => {
  const board = setup(t);
  for (let i = 0; i < 12; i++) {
    await board.submit({won:true, difficulty:'easy', nickname: 'player'+i, character: 'orb', elapsedMs: 20000+i, moves: 100});
  }
  assert.equal((await board.getTop()).length, 10);
  assert.equal(board.local().length, 12);
  board.clearLocal();
  assert.deepEqual(await new Leaderboard().getTop(), []);
  assert.equal(localStorage.getItem('escape60.pixel.records.v1'),null);
  assert.equal(localStorage.getItem('unrelated'),'keep');
});

const win=(nickname,difficulty,elapsedMs,moves=100)=>({
  nickname, difficulty, elapsedMs, moves, won:true, character:'orb'
});

test('overall sorts by difficulty, then time, then moves and shows a player only once', async t=>{
  const board=setup(t);
  const runs=[
    win('Sky','easy',12000),
    win('Lee','medium',40000),
    win('Kai','tough',75000,295),
    win('Ray','tough',75000,302),
    win('Bob','tough',74000,400),
    win('SKY','medium',41000),
    win('sky','medium',39000),
    win('sky','medium',39000,110)
  ];
  for(const run of runs)await board.submit(run);
  const names=async mode=>(await board.getTop(mode)).map(row=>row.nickname);
  assert.deepEqual(await names('overall'),['Bob','Kai','Ray','sky','Lee']);
  assert.deepEqual(await names('tough'),['Bob','Kai','Ray']);
  assert.deepEqual(await names('medium'),['sky','Lee']);
  assert.deepEqual(await names('easy'),['Sky']);
  assert.equal((await board.getTop('medium'))[0].moves,100);
  assert.deepEqual(await board.ranks(runs[0],'local'),{overall:4,difficulty:1});
  assert.deepEqual(await new Leaderboard().getTop(),await board.getTop());
});

test('old scores are kept outside rankings and losses and invalid modes are rejected', async t=>{
  const board=setup(t);
  const legacy={completed:true,nickname:'Ace',elapsed_ms:13000,moves:80};
  localStorage.setItem('escape60.pixel.records.v1',JSON.stringify([legacy]));
  await board.submit({...win('Max','tough',20000),won:false});
  await board.submit(win('Sam','unknown',10000));
  await board.submit(win('Tim','easy',40000));
  assert.deepEqual(board.localAdminRecords()[1],legacy);
  assert.deepEqual((await board.getTop()).map(r=>r.nickname),['Tim']);
  assert.deepEqual(topPlayers([{...legacy,difficulty:'easy',completed:false}]),[]);
  assert.equal(board.exportLocal()[0].difficulty,'easy');
  board.deleteLocal(0);
  assert.deepEqual(board.local(),[legacy]);
  assert.deepEqual(await board.getTop(),[]);
});

test('the top ten uses distinct players and survives repeated attempts and retention', async t=>{
  const board=setup(t);
  const easy=win('Solo','easy',22000);
  await board.submit(easy);
  for(let i=0;i<12;i++)await board.submit(win('Pro'+i,'tough',65000+i));
  for(let i=0;i<110;i++)await board.submit(win('Pro0','tough',65010+i));
  assert.equal(board.local().length,100);
  assert.equal((await board.getTop()).length,10);
  assert.equal((await board.getTop())[9].nickname,'Pro9');
  assert.equal((await board.getTop())[0].elapsed_ms,65000);
  assert.deepEqual(await board.ranks(easy,'local'),{overall:null,difficulty:1});
  assert.deepEqual(await board.getTop('medium'),[]);
});

test('shared scores send difficulty and use the same rankings as local scores', async t=>{
  const board=setup(t,{ESCAPE60_SUPABASE_URL:'https://example.invalid',ESCAPE60_SUPABASE_ANON_KEY:'test'});
  const rows=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    if(options.method==='POST'){
      assert.ok(url.endsWith('/functions/v1/submit-run'));
      rows.push({...JSON.parse(options.body),completed:true});
      return {ok:true};
    }
    assert.ok(url.includes('/rest/v1/leaderboard_best?'));
    return {ok:true,json:async()=>rows};
  });
  const fast=win('Quick','easy',23000.4);
  const hard=win('Bold','tough',71400.9);
  assert.equal(await board.submit(fast),'global');
  assert.equal(await board.submit(hard),'global');
  assert.equal(rows[1].difficulty,'tough');
  assert.equal(rows[1].elapsed_ms,71401);
  assert.deepEqual(await board.ranks(fast,'global'),{overall:2,difficulty:1});
  assert.equal((await board.getTop())[0].nickname,'Bold');
  assert.deepEqual(board.local(),[]);
});
