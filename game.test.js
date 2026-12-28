import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Game} from './game.js';
import {STEP_MS,Player} from './player.js';
import {Maze,DIRS} from './maze.js';

// Check the actual walls and every pickup order independently of the
// generator's route estimate. Each search state includes the keys held.
function shortestEscape(maze, {start, keys, exit}, blocked=new Set()) {
  const directions = [[0,-1], [1,0], [0,1], [-1,0]];
  const allKeys = (1 << keys.length) - 1;
  const cell = (x,y) => y * maze.cols + x;
  const keyAt = new Map(keys.map((p,i) => [cell(p.x,p.y), 1 << i]));
  const queue = [{...start, held: 0, moves: 0}];
  const visited = new Set();
  for (let i = 0; i < queue.length; i++) {
    const {x,y,held,moves} = queue[i];
    if (held === allKeys && x === exit.x && y === exit.y) return moves;
    const state = cell(x,y) * (allKeys + 1) + held;
    if (visited.has(state)) continue;
    visited.add(state);
    for (const [dir,[dx,dy]] of directions.entries()) {
      if (maze.cells[y][x].t[dir]) continue;
      const next = cell(x+dx,y+dy);
      if(blocked.has(next))continue;
      queue.push({x: x+dx, y: y+dy, held: held | (keyAt.get(next) ?? 0), moves: moves+1});
    }
  }
  assert.fail('No route collects all keys and reaches the exit');
}

test('open mazes have playable alternatives, distinct difficulty bands and 15% shorter Tough runs',t=>{
  let seed=12345;
  t.mock.method(Math,'random',()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32));
  for(const [count,size,min,max] of [[1,13,62,80],[2,16,132,156],[3,18,192,218]]){
    let total=0;
    for(let i=0;i<100;i++){
      const {maze,points,score}=Maze.create(count);
      assert.equal(maze.cols,size);
      assert.equal(maze.rows,size);
      const {start,keys,exit,forks}=points;
      assert.equal(keys.length,count);
      assert.ok(forks.length>=2);
      const index=p=>p.y*size+p.x;
      const occupied=[start,exit,...keys,...forks.flatMap(f=>[f.boost,f.enemy])].map(index);
      assert.equal(new Set(occupied).size,occupied.length);
      for(const {from,to,boost,enemy} of forks){
        for(const p of [from,to])for(const q of [boost,enemy]){
          const d=DIRS.findIndex(([dx,dy])=>p.x+dx===q.x&&p.y+dy===q.y);
          assert.equal(maze.cells[p.y][p.x].t[d],0);
          assert.equal(maze.cells[q.y][q.x].t[(d+2)%4],0);
        }
      }
      const moves=shortestEscape(maze,points);
      assert.equal(moves,score);
      assert.ok(moves>=min&&moves<=max);
      const safe=shortestEscape(maze,points,new Set(forks.map(f=>index(f.enemy))));
      assert.ok(safe<=score+3);
      assert.ok(safe*STEP_MS<40000);
      total+=moves;
    }
    if(count===3)assert.ok(Math.abs(total/100-240*.85)<4);
  }
});

test('degenerate random input still yields a winnable forked maze',t=>{
  t.mock.method(Math,'random',()=>0);
  for(const count of [1,2,3]){
    const {maze,points,score}=Maze.create(count);
    assert.equal(shortestEscape(maze,points),score);
    assert.ok(points.forks.length>=2);
  }
});

globalThis.ResizeObserver=class{observe(){} disconnect(){}};
globalThis.requestAnimationFrame=()=>1;
globalThis.cancelAnimationFrame=()=>{};

// Pass the hidden gate first, collect keys in reverse order, then come back.
function play(t,mode,items=false){
  let elapsed=0,hud,urgent;
  const results=[],sounds=[];
  t.mock.method(performance,'now',()=>1000+elapsed);
  t.mock.method(Maze,'create',count=>({
    maze:new Maze(count+2,1),
    points:{start:{x:0,y:0},exit:{x:1,y:0},
      keys:Array.from({length:count},(_,i)=>({x:count+1-i,y:0})),
      forks:items?[{boost:{x:1,y:0},enemy:{x:2,y:0}}]:[]}
  }));
  const game=new Game({canvas:{getContext:()=>null},onUpdate:u=>hud=u,onEnd:r=>results.push(r),
    audio:{play:name=>sounds.push(name),setUrgent:value=>urgent=value}});
  game.draw=()=>{};
  game.start('Tester','orb',mode);
  return {game,results,sounds,get hud(){return hud},get urgent(){return urgent},
    go:dx=>game.move(dx,0),frame(ms){elapsed+=ms;game.tick()}};
}

for(const [mode,count] of Object.entries({easy:1,medium:2,tough:3})){
  test(mode+' reveals the gate only after all keys and never adds time',t=>{
    const run=play(t,mode);
    assert.equal(run.hud.requiredKeys,count);
    assert.equal(run.hud.time,60);
    run.go(1);
    for(let i=0;i<=count;i++){
      run.frame(STEP_MS);
      assert.equal(run.hud.keysCollected,i);
      assert.equal(run.hud.unlocked,i===count);
      assert.equal(run.hud.time,60-(i+1)*STEP_MS/1000);
      assert.equal(run.game.endsAt,61000);
      assert.equal(run.results.length,0);
    }
    run.frame(59000-(2*count+1)*STEP_MS);
    run.go(-1);
    run.frame(count*STEP_MS);
    assert.equal(run.results.length,1);
    assert.equal(run.results[0].won,true);
    assert.equal(run.results[0].remainingMs,1000);
    assert.equal(run.sounds.filter(s=>s==='key').length,count);
  });
}

test('a single tap glides across tiles and stops at the last wall',t=>{
  const run=play(t,'medium');
  run.go(1);
  run.frame(STEP_MS/2);
  assert.equal(run.game.player.position(1000+STEP_MS/2).x,.5);
  run.frame(STEP_MS*4);
  assert.equal(run.hud.moves,3);
  assert.equal(run.game.player.direction,null);
  run.go(1);
  assert.equal(run.sounds.at(-1),'wall');
});

test('a queued turn takes priority over straight motion, then follows a forced corner',()=>{
  const maze=new Maze(3,2);
  for(const row of maze.cells)for(const cell of row)cell.t.fill(1);
  const [a,b,c]=maze.cells[0], [,d,e]=maze.cells[1];
  for(const [from,to] of [[a,b],[b,c],[b,d],[d,e]])maze.passage(from,to);
  const player=new Player(a);
  player.steer(1,0,maze,0);
  player.steer(0,1,maze,80);
  player.advance(maze,STEP_MS*3,()=>false);
  assert.deepEqual([player.x,player.y,player.moves],[2,1,3]);
});

test('boost and enemy change travel speed once, issue distinct cues, then wear off',t=>{
  const run=play(t,'tough',true);
  run.go(1);
  run.frame(STEP_MS);
  assert.equal(run.hud.speed,1.45);
  run.frame(115);
  assert.equal(run.hud.moves,2);
  assert.equal(run.hud.speed,.65);
  run.frame(STEP_MS);
  assert.equal(run.hud.moves,2);
  run.frame(1800);
  assert.equal(run.hud.speed,1);
  run.go(-1);
  run.frame(STEP_MS*3);
  assert.deepEqual(run.sounds.filter(s=>['boost','enemy'].includes(s)),['boost','enemy']);
  assert.equal(run.results[0].won,true);
});

test('the final 20 seconds trigger urgency and a fresh run clears speed, keys and music',t=>{
  const run=play(t,'tough',true);
  run.frame(39999);
  assert.equal(run.urgent,false);
  run.frame(1);
  assert.equal(run.urgent,true);
  run.go(1);
  run.frame(310);
  assert.equal(run.hud.effect,'enemy');
  run.game.start('Tester','orb');
  assert.equal(run.hud.time,60);
  assert.equal(run.hud.keysCollected,0);
  assert.equal(run.hud.requiredKeys,1);
  assert.equal(run.hud.speed,1);
  assert.equal(run.urgent,false);
});

test('a boost expires on the clock even while stopped, without stacking',()=>{
  const player=new Player({x:0,y:0});
  player.hit('boost',100);
  player.hit('boost',300);
  assert.equal(player.speed(3299),1.45);
  assert.equal(player.speed(3300),1);
  assert.equal(player.effect,null);
});

test('steering between animation frames cannot move after the deadline',t=>{
  const run=play(t,'easy');
  run.frame(59900);
  run.go(1);
  run.frame(100);
  run.go(1);
  assert.equal(run.game.player.moves,0);
  assert.equal(run.results.length,1);
  assert.equal(run.results[0].won,false);
});

test('expiry at exactly 60 seconds blocks further pickups and wins even with every key',t=>{
  const run=play(t,'medium');
  run.go(1);
  run.frame(1000);
  assert.equal(run.hud.unlocked,true);
  run.frame(59000);
  run.go(-1);
  run.frame(2000);
  assert.equal(run.results.length,1);
  assert.equal(run.results[0].won,false);
  assert.equal(run.results[0].elapsedMs,60000);
  assert.equal(run.results[0].remainingMs,0);
});
