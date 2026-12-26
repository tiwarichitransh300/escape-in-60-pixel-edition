import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Leaderboard} from './leaderboard.js';

test('reset clears every local score, including those below the top ten, and preserves other data', async t => {
  const storage = new Map([['unrelated', 'keep']]);
  for (const [name, value] of Object.entries({
    window: {},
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
  const board = new Leaderboard();
  for (let i = 0; i < 12; i++) {
    await board.submit({nickname: 'player'+i, character: 'orb', elapsedMs: 20000+i, moves: 100});
  }
  assert.equal((await board.getTop()).length, 10);
  assert.equal(board.local().length, 12);
  board.clearLocal();
  assert.deepEqual(await new Leaderboard().getTop(), []);
  assert.deepEqual([...storage], [['unrelated', 'keep']]);
});
