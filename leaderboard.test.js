import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Leaderboard, topPlayers} from './leaderboard.js';
import {updatePlacements, createSigner} from './organiser.js';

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

test('a faster escape takes first from a timed entry on each mode and Overall',async t=>{
  const board=setup(t);
  for(const difficulty of ['easy','medium','tough']){
    board.clearLocal();
    const target={difficulty,elapsed_ms:25000,moves:120};
    const placements=[difficulty,'overall'].map(board=>({board,rank:1,nickname:'Pace',target}));
    board.scores=async()=>({source:'local',records:board.local(),placements});
    const slower=win('Late',difficulty,25010);
    await board.submit(slower);
    assert.deepEqual(await board.ranks(slower,'local'),{overall:2,difficulty:2});
    const faster=win('Fast',difficulty,24990,180);
    await board.submit(faster);
    assert.deepEqual(await board.ranks(faster,'local'),{overall:1,difficulty:1});
    for(const tab of [difficulty,'overall']){
      const rows=await board.getTop(tab);
      assert.deepEqual(rows.map(r=>[r.nickname,r.rank]),[['Fast',1],['Pace',2],['Late',3]]);
      assert.equal(rows[1].slot,1);
    }
    assert.equal(board.local().length,2);
  }
});

test('Overall keeps a 25-second Tough entry ahead of a 24.99-second Easy escape',async t=>{
  const board=setup(t);
  await board.submit(win('Quick','easy',24990));
  const goal={board:'overall',rank:1,nickname:'Pace',target:{difficulty:'tough',elapsed_ms:25000,moves:200}};
  assert.deepEqual(topPlayers(board.local(),'overall',[goal]).map(r=>r.nickname),['Pace','Quick']);
});

test('timed entries follow difficulty, moves and real-win tie breaks and can leave the top ten',async t=>{
  const board=setup(t);
  const goal={board:'overall',rank:1,nickname:'Ace',target:{difficulty:'medium',elapsed_ms:55250,moves:120}};
  const second={...goal,rank:2,nickname:'Zen',target:{...goal.target,elapsed_ms:58000}};
  const names=()=>topPlayers(board.local(),'overall',[goal,second]).map(row=>row.nickname);
  for(const run of [win('Easy','easy',20000),win('Tough','tough',70000),
    win('Tie','medium',55250,120),win('More','medium',55250,125),win('Few','medium',55250,110)]){
    await board.submit(run);
  }
  assert.deepEqual(names(),['Tough','Few','Tie','Ace','More','Zen','Easy']);
  for(let i=0;i<10;i++)await board.submit(win('Fast'+i,'medium',50000+i));
  assert.equal(names().length,10);
  assert.ok(!names().includes('Ace')&&!names().includes('Zen'));
});

test('a challenge ranks separately from a real win with the same name',async t=>{
  const board=setup(t);
  const run=win('Kai','tough',72781);
  await board.submit(run);
  const records=board.local();
  const target={difficulty:'tough',elapsed_ms:55250,moves:270};
  const change={board:'tough',rank:1,nickname:'Kai',target};
  const entries=updatePlacements([],change);
  const [goal,real]=topPlayers(records,'tough',entries);
  assert.equal(goal.challenge,true);
  assert.equal(goal.completed,false);
  assert.equal(goal.elapsed_ms,55250);
  assert.equal(goal.moves,270);
  assert.equal(real.elapsed_ms,72781);
  assert.equal(real.rank,2);
  assert.deepEqual(topPlayers(records,'overall',entries),topPlayers(records));
  board.scores=async()=>({source:'local',records,placements:entries});
  assert.deepEqual(await board.ranks(run,'local'),{overall:1,difficulty:2});
  assert.deepEqual(updatePlacements(entries,{...change,nickname:null}),[]);
  assert.deepEqual(board.local(),records);
});

test('new challenges use the same 60-second limit on each board and validate moves',()=>{
  const limit=60000;
  for(const board of ['easy','medium','tough']){
    const target={difficulty:board,elapsed_ms:limit,moves:100};
    const change={board,rank:1,nickname:'Pace',target};
    assert.deepEqual(updatePlacements([],change),[change]);
    assert.equal(updatePlacements([],{...change,board:'overall'})[0].target.difficulty,board);
    for(const invalid of [{elapsed_ms:limit+10},{elapsed_ms:0},{moves:0},{moves:1.5},{moves:501},
      {difficulty:board==='easy'?'tough':'easy'}]){
      assert.throws(()=>updatePlacements([],{...change,target:{...target,...invalid}}),/Invalid target/);
    }
  }
});

test('organiser avatars apply to targets and pinned rows without changing recorded runs',async t=>{
  const board=setup(t);
  await board.submit(win('Sky','medium',28000));
  const records=board.local();
  const pinned={board:'medium',rank:1,nickname:'Sky',character:'ufo'};
  const target={board:'medium',rank:2,nickname:'Ace',character:'robot',
    target:{difficulty:'medium',elapsed_ms:25000,moves:110}};
  const entries=updatePlacements(updatePlacements([],pinned),target);
  const rows=topPlayers(records,'medium',entries);
  assert.deepEqual(rows.map(r=>[r.nickname,r.character,r.elapsed_ms]),[['Sky','ufo',28000],['Ace','robot',25000]]);
  assert.equal(topPlayers(records,'overall',entries)[0].character,'orb');
  assert.equal(records[0].character,'orb');
  const noOverride=updatePlacements(entries,{...pinned,character:undefined});
  assert.equal(topPlayers(records,'medium',noOverride)[0].character,'orb');
  const removed=updatePlacements(entries,{...pinned,nickname:null});
  assert.deepEqual(topPlayers(records,'medium',removed).map(r=>r.character),['robot','orb']);
  assert.deepEqual(board.local(),records);
});

test('manual placements never replace recorded times or spill over to other boards', async t=>{
  const board=setup(t);
  await board.submit(win('Kai','tough',72781));
  await board.submit(win('Ray','tough',73333));
  const records=board.local();
  const automatic=topPlayers(records,'tough');
  const placement={board:'tough',rank:1,nickname:'Ray'};
  const first=updatePlacements([],placement);
  const adjusted=topPlayers(records,'tough',first);
  assert.deepEqual(adjusted.map(row=>row.nickname),['Ray','Kai']);
  assert.equal(adjusted[0].elapsed_ms,73333);
  assert.equal(adjusted[0].manual,true);
  assert.deepEqual(topPlayers(records,'overall',first),automatic);
  assert.deepEqual(topPlayers(records,'medium',first),[]);
  const replaced=updatePlacements(first,{...placement,nickname:'NewName'});
  const rows=topPlayers(records,'tough',replaced);
  assert.equal(rows[0].rank,1);
  assert.equal(rows[0].nickname,'NewName');
  assert.equal(rows[0].elapsed_ms,undefined);
  assert.equal(rows[0].moves,undefined);
  assert.deepEqual(rows.slice(1).map(row=>row.rank),[2,3]);
  const removed=updatePlacements(replaced,{...placement,nickname:null});
  assert.deepEqual(topPlayers(records,'tough',removed),automatic);
  assert.deepEqual(board.local(),records);
});

test('board placements validate input and move a nickname instead of duplicating it', ()=>{
  const placement={board:'easy',rank:1,nickname:'Ace'};
  const first=updatePlacements([],placement);
  const moved=updatePlacements(first,{...placement,nickname:'ACE',rank:5});
  assert.equal(moved.length,1);
  assert.equal(topPlayers([],'easy',moved)[0].rank,5);
  for(const bad of [{rank:0},{rank:11},{rank:1.5},{board:'bad'},{nickname:'<img>'}]){
    assert.throws(()=>updatePlacements([],{...placement,...bad}));
  }
});

test('an unrelated key cannot sign in and unsigned local overrides are ignored', async t=>{
  const board=setup(t);
  const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  await assert.rejects(createSigner(await crypto.subtle.exportKey('pkcs8',pair.privateKey)));
  const record={entries:[{board:'tough',rank:1,nickname:'Test'}],signature:'AAAA'};
  localStorage.setItem('escape60.pixel.placements.v1',JSON.stringify(record));
  assert.deepEqual(await board.getTop('tough'),[]);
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
