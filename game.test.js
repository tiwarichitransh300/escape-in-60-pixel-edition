import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Game} from './game.js';
import {Maze} from './maze.js';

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

for (const [mode, bonuses] of Object.entries({easy: [0], medium: [15, 0], tough: [15, 8, 5]})) {
  const count = bonuses.length;
  test(`${mode} generates ${count} distinct reachable key(s) away from spawn and exit`, () => {
    for (let i = 0; i < 50; i++) {
      const {maze, points: {start, keys, exit}} = Maze.create(count);
      assert.equal(keys.length, count);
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
  run.step(1, 73000); // Exactly at the extended deadline
  run.frame();
  assert.equal(run.results.length, 1);
  assert.equal(run.results[0].won, false);
  assert.equal(run.results[0].keysCollected, 1);
  assert.equal(run.results[0].elapsedMs, 75000);
  assert.equal(run.results[0].remainingMs, 0);
});

test('a player with all keys still loses when the extended timer expires', t => {
  const run = play(t, 'medium');
  run.step(1);
  run.step(1);
  run.step(1);
  run.frame(72000);
  assert.equal(run.hud.time, 0);
  assert.equal(run.results.length, 1);
  assert.equal(run.results[0].won, false);
  assert.equal(run.results[0].elapsedMs, 75000);
});
