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

function simulatedAudio(){
  const audio=new AudioFX();
  const parameter=()=>({
    value:1, ramps:[],
    setValueAtTime(value){this.value=value},
    exponentialRampToValueAtTime(...args){this.ramps.push(args)},
    setTargetAtTime(...args){this.ramps.push(args)}
  });
  audio.ctx={
    currentTime:40,
    createBufferSource:()=>({playbackRate:parameter(),connect(){},start(){},stop(){}}),
    createGain:()=>({gain:parameter(),connect(){}})
  };
  audio.running=true;
  return audio;
}

test('boost zips up and enemy crunches down, respecting master mute independently of music',()=>{
  const audio=simulatedAudio();
  const cues=[];
  audio.ctx.createOscillator=()=>({
    frequency:{setValueAtTime(value){this.initial=value},exponentialRampToValueAtTime(value){this.end=value}},
    connect(){},
    start(){cues.push(this)},
    stop(time){this.stopTime=time}
  });
  audio.setMusicEnabled(false);
  audio.play('boost');
  audio.play('enemy');
  const [boost,enemy]=cues;
  assert.ok(boost.frequency.initial<boost.frequency.end);
  assert.ok(enemy.frequency.initial>enemy.frequency.end);
  assert.ok(enemy.frequency.initial<boost.frequency.initial);
  assert.notEqual(boost.type,enemy.type);
  assert.ok(cues.every(c=>c.stopTime>40&&c.stopTime<40.25));
  audio.setEnabled(false);
  audio.play('boost');
  audio.play('enemy');
  assert.equal(cues.length,2);
});

test('urgency smoothly speeds up the existing theme once and leaves effects alone',()=>{
  const audio=simulatedAudio();
  audio.buffers={theme:{},pickup:{}};
  audio.syncMusic();
  const {source,gain}=audio.loop;
  assert.equal(source.playbackRate.value,1);
  audio.setUrgent(true);
  audio.setUrgent(true);
  assert.equal(audio.loop.source,source);
  assert.deepEqual(source.playbackRate.ramps,[[1.2,40,.18]]);
  assert.deepEqual(gain.gain.ramps,[[.18,40,.18]]);
  assert.equal(audio.play('key').source.playbackRate.value,1);
  audio.setUrgent(false);
  assert.equal(source.playbackRate.ramps.at(-1)[0],1);
});

test('late music and unmuting pick up the current pace, then a new run starts normally',()=>{
  const audio=simulatedAudio();
  audio.setMusicEnabled(false);
  audio.setUrgent(true);
  audio.buffers.theme={};
  audio.syncMusic();
  assert.ok(!audio.loop);
  audio.setMusicEnabled(true);
  assert.equal(audio.loop.source.playbackRate.value,1.2);
  audio.setEnabled(false);
  assert.ok(!audio.loop);
  audio.setEnabled(true);
  assert.equal(audio.loop.source.playbackRate.value,1.2);
  assert.equal(audio.loop.gain.gain.value,.18);
  audio.stopMusic();
  audio.setEnabled(false);
  audio.play('start');
  audio.setEnabled(true);
  assert.equal(audio.loop.source.playbackRate.value,1);
  assert.equal(audio.loop.gain.gain.value,.14);
});
