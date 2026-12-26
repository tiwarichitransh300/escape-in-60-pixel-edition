import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Game} from './game.js';
import {Maze} from './maze.js';

// Check the actual walls and every pickup order independently of the
// generator's route estimate. Each search state includes the keys held.
function shortestEscape(maze, {start, keys, exit}) {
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
      queue.push({x: x+dx, y: y+dy, held: held | (keyAt.get(next) ?? 0), moves: moves+1});
    }
  }
  assert.fail('No route collects all keys and reaches the exit');
}

test('route lengths stay distinct and average pace increases after bonuses', t => {
  let seed = 12345;
  t.mock.method(Math, 'random', () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2**32;
  });
  let previousMaxMoves = 0, previousPace = 0;
  const samples = 100;
  for (const [count,min,max,seconds] of [[1,72,94,60], [2,196,222,68], [3,226,257,76]]) {
    assert.ok(min > previousMaxMoves);
    previousMaxMoves = max;
    let totalMoves = 0;
    for (let i = 0; i < samples; i++) {
      const {maze,points,score} = Maze.create(count);
      const moves = shortestEscape(maze,points);
      totalMoves += moves;
      assert.equal(moves, score);
      assert.ok(moves >= min && moves <= max, `${count} keys took ${moves} moves`);
      const {start,exit} = points;
      const extra = moves - maze.distances(start)[exit.y][exit.x];
      if (count === 1) assert.equal(extra, 0);
      if (count === 2) assert.ok(extra >= 36 && extra <= 44);
      if (count === 3) assert.ok(extra >= 68 && extra <= 88);
    }
    const average = totalMoves / samples;
    assert.ok(average / seconds > previousPace);
    previousPace = average / seconds;
    // Tough previously averaged 300 moves. Allow small sampling variation.
    if (count === 3) assert.ok(Math.abs(average - 300 * 0.8) <= 4);
  }
});

test('a run of mazes without side passages still gives a playable route in range', t => {
  t.mock.method(Math, 'random', () => 0);
  for (const [count,min,max] of [[2,196,222], [3,226,257]]) {
    const {maze,points} = Maze.create(count);
    const moves = shortestEscape(maze,points);
    assert.ok(moves >= min && moves <= max);
  }
});

// A single corridor forces the player through the locked exit, then across
// keys in reverse array order. Only the order of pickup should affect time.
function corridor(count) {
  const start = {x: 0, y: 0}, exit = {x: 1, y: 0};
  const keys = Array.from({length: count}, (_, i) => ({x: count + 1 - i, y: 0}));
  return {maze: new Maze(count + 2, 1), points: {start, exit, keys, key: keys[0]}};
}

// Drive frames and movement explicitly without a browser or real delays.
globalThis.ResizeObserver = class { observe() {} };
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};

function play(t, mode) {
  let elapsed = 0, hud;
  const results = [];
  t.mock.method(performance, 'now', () => 1000 + elapsed);
  t.mock.method(Maze, 'create', corridor);
  const game = new Game({
    canvas: {getContext: () => null},
    audio: {play() {}},
    onUpdate: update => { hud = update; },
    onEnd: result => results.push(result)
  });
  game.draw = () => {};
  game.start('Tester', 'orb', mode);
  return {
    game, results,
    get hud() { return hud; },
    get seconds() { return elapsed / 1000; },
    step(dx, ms = 1000) { elapsed += ms; game.move(dx, 0); },
    frame(ms = 0) { elapsed += ms; game.tick(); }
  };
}

for (const [mode, bonuses] of Object.entries({easy: [0], medium: [8, 0], tough: [8, 5, 3]})) {
  const count = bonuses.length;
  test(`${mode} generates ${count} distinct reachable key(s) away from spawn and exit`, () => {
    for (let i = 0; i < 50; i++) {
      const {maze, points: {start, keys, exit}} = Maze.create(count);
      assert.equal(keys.length, count);
      assert.equal(maze.cols, count === 3 ? 21 : 19);
      assert.equal(maze.rows, maze.cols);
      const cells = [start, ...keys, exit].map(p => `${p.x},${p.y}`);
      assert.equal(new Set(cells).size, count + 2);
      const distances = maze.distances(start);
      for (const p of [...keys, exit]) assert.ok(distances[p.y][p.x] > 0);
    }
  });

  test(`${mode} awards time once per key and only wins at the unlocked exit`, t => {
    const run = play(t, mode);
    assert.equal(run.hud.difficulty, mode);
    assert.equal(run.hud.requiredKeys, count);
    assert.equal(run.hud.keysCollected, 0);
    assert.equal(run.hud.time, 60);
    run.step(1); // Exit before any keys
    assert.equal(run.results.length, 0);
    let budget = 60;
    for (let i = 1; i <= count; i++) {
      // Start each trip on the exit. Revisit all previously collected keys.
      for (let j = 1; j < i; j++) {
        run.step(1);
        run.frame();
        assert.equal(run.hud.keysCollected, i - 1);
        assert.equal(run.hud.time, budget - run.seconds);
      }
      run.step(1);
      budget += bonuses[i - 1];
      assert.equal(run.hud.bonusSeconds, bonuses[i - 1]);
      assert.equal(run.hud.time, budget - run.seconds);
      assert.equal(run.hud.keysCollected, i);
      assert.equal(run.hud.unlocked, i === count);
      assert.equal(run.results.length, 0);

      // Finish with one second left, beyond the original limit if time was earned.
      if (i === count) run.frame((budget - run.seconds - i - 1) * 1000);
      for (let j = 0; j < i; j++) run.step(-1);
      assert.equal(run.results.length, i === count ? 1 : 0);
    }
    const [result] = run.results;
    assert.equal(result.won, true);
    assert.equal(result.elapsedMs, (budget - 1) * 1000);
    assert.equal(result.remainingMs, 1000);
    assert.equal(result.keysCollected, count);
    assert.equal(result.difficulty, mode);
  });
}

test('a new run defaults to Easy and clears previous keys, unlock and time bonuses', t => {
  const run = play(t, 'tough');
  for (let i = 0; i < 4; i++) run.step(1);
  assert.equal(run.hud.unlocked, true);
  run.game.start('Tester', 'orb');
  assert.equal(run.hud.difficulty, 'easy');
  assert.equal(run.hud.requiredKeys, 1);
  assert.equal(run.hud.keysCollected, 0);
  assert.equal(run.hud.unlocked, false);
  assert.equal(run.hud.time, 60);
});

test('an expired run cannot collect another bonus between frames', t => {
  const run = play(t, 'tough');
  run.step(1);
  run.step(1);
  run.step(1, 66000); // Exactly at the extended deadline
  run.frame();
  assert.equal(run.results.length, 1);
  assert.equal(run.results[0].won, false);
  assert.equal(run.results[0].keysCollected, 1);
  assert.equal(run.results[0].elapsedMs, 68000);
  assert.equal(run.results[0].remainingMs, 0);
});

test('a player with all keys still loses when the extended timer expires', t => {
  const run = play(t, 'medium');
  run.step(1);
  run.step(1);
  run.step(1);
  run.frame(65000);
  assert.equal(run.hud.time, 0);
  assert.equal(run.results.length, 1);
  assert.equal(run.results[0].won, false);
  assert.equal(run.results[0].elapsedMs, 68000);
});
