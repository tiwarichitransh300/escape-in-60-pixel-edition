import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {AudioFX} from './audio.js';

test('game audio ships with a loop and two distinct, non-silent cues', () => {
  for (const [name, seconds] of [['theme',20], ['pickup',0.6], ['escape',1.9]]) {
    const wav = readFileSync(new URL('./sounds/'+name+'.wav', import.meta.url));
    assert.equal(wav.toString('ascii',0,4),'RIFF');
    assert.equal(wav.toString('ascii',8,12),'WAVE');
    assert.equal(wav.readUInt32LE(40) / wav.readUInt32LE(28), seconds);
    assert.ok(wav.subarray(44).some(byte=>byte!==0));
  }
});

test('muting and re-enabling music during a run never stacks loops', () => {
  const audio = new AudioFX();
  audio.ctx = {currentTime: 0};
  audio.buffers.theme = {};
  let playing = 0;
  audio.sample = (name, volume, loop) => {
    assert.equal(name, 'theme');
    assert.equal(loop, true);
    playing++;
    return {source:{stop(){playing--}}, gain:{gain:{setTargetAtTime(){}}}};
  };
  audio.running = true;
  audio.syncMusic();
  audio.syncMusic();
  assert.equal(playing, 1);
  audio.setMusicEnabled(false);
  assert.equal(playing, 0);
  assert.equal(audio.enabled, true);
  audio.setMusicEnabled(true);
  audio.setEnabled(false);
  assert.equal(playing, 0);
  audio.setEnabled(true);
  assert.equal(playing, 1);
  audio.stopMusic();
  audio.syncMusic(); // A late download must not start playback after the run.
  assert.equal(playing, 0);
});

test('a muted run stays silent and the music preference does not suppress effects', () => {
  const audio = new AudioFX();
  audio.ctx = {currentTime:0};
  audio.buffers = {theme:{}, pickup:{}, escape:{}};
  const events = [];
  audio.sample = name => events.push(name);
  audio.setEnabled(false);
  audio.play('start');
  audio.play('key');
  assert.deepEqual(events, []);
  audio.setMusicEnabled(false);
  audio.setEnabled(true);
  audio.play('key');
  audio.stopMusic();
  audio.play('win');
  assert.deepEqual(events, ['pickup','escape']);
});
