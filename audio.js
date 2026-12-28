// Music and effects share a master mute. Only a live run can start the loop.
const normal={rate:1,volume:.14};
const urgent={rate:1.2,volume:.18};
const tones={
  start:{hz:420,length:.08},
  key:{hz:760,end:1178,length:.16},
  wall:{hz:115,length:.045,wave:'triangle',volume:.04},
  win:{hz:880,end:1364,length:.35},
  lose:{hz:160,end:80,length:.35,wave:'triangle'},
  boost:{hz:360,end:1480,length:.16,wave:'triangle',volume:.09},
  enemy:{hz:230,end:56,length:.18,wave:'sawtooth',volume:.055}
};

export class AudioFX {
  constructor(){
    this.enabled=true;
    this.musicEnabled=true;
    this.running=false;
    this.music=normal;
    this.buffers={};
  }

  prepare(){
    if(this.ctx){
      if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{});
      return;
    }
    try{
      this.ctx=new (window.AudioContext||window.webkitAudioContext)();
      this.master=this.ctx.createGain();
      this.master.gain.value=this.enabled?1:0;
      this.master.connect(this.ctx.destination);
      for(const name of ['theme','pickup','escape'])this.load(name);
    }catch{
      // An unavailable audio device must not block play.
      this.ctx=null;
    }
  }

  async load(name){
    try{
      const response=await fetch(new URL(`./sounds/${name}.wav`,import.meta.url));
      if(!response.ok)return;
      this.buffers[name]=await this.ctx.decodeAudioData(await response.arrayBuffer());
      if(name==='theme')this.syncMusic();
    }catch{
      // The built-in tones still work offline or during a failed download.
    }
  }

  setEnabled(value){
    this.enabled=value;
    if(value)this.prepare();
    if(this.master)this.master.gain.setTargetAtTime(value?1:0,this.ctx.currentTime,.01);
    this.syncMusic();
  }

  setMusicEnabled(value){
    this.musicEnabled=value;
    this.syncMusic();
  }

  setUrgent(value){
    const music=value?urgent:normal;
    if(this.music===music)return;
    this.music=music;
    if(!this.loop)return;
    // Accelerate the same loop in place so the beat continues through the change.
    const now=this.ctx.currentTime;
    this.loop.source.playbackRate.setTargetAtTime(music.rate,now,.18);
    this.loop.gain.gain.setTargetAtTime(music.volume,now,.18);
  }

  sample(name,volume,loop=false){
    const source=this.ctx.createBufferSource();
    const gain=this.ctx.createGain();
    source.buffer=this.buffers[name];
    source.loop=loop;
    if(loop)source.playbackRate.value=this.music.rate;
    gain.gain.value=volume;
    source.connect(gain);
    gain.connect(this.master);
    source.start();
    return {source,gain};
  }

  syncMusic(){
    if(this.enabled&&this.musicEnabled&&this.running&&this.buffers.theme){
      this.loop??=this.sample('theme',this.music.volume,true);
    }else if(this.loop){
      const now=this.ctx.currentTime;
      this.loop.gain.gain.setTargetAtTime(0,now,.015);
      this.loop.source.stop(now+.08);
      this.loop=null;
    }
  }

  stopMusic(){
    this.running=false;
    this.music=normal;
    this.syncMusic();
  }

  play(type){
    if(type==='start'){
      this.running=true;
      this.setUrgent(false);
    }
    if(!this.enabled)return;
    this.prepare();
    if(!this.ctx)return;
    if(type==='start')this.syncMusic();
    if(type==='key'&&this.buffers.pickup)return this.sample('pickup',.32);
    if(type==='win'&&this.buffers.escape)return this.sample('escape',.43);
    const now=this.ctx.currentTime;
    if(type==='wall'){
      if(now-this.lastWall<.28)return;
      this.lastWall=now;
    }
    const {hz,end,length,wave='sine',volume=.1}=tones[type]||tones.start;
    const osc=this.ctx.createOscillator(),gain=this.ctx.createGain();
    osc.type=wave;
    osc.frequency.setValueAtTime(hz,now);
    if(end)osc.frequency.exponentialRampToValueAtTime(end,now+length);
    gain.gain.setValueAtTime(.0001,now);
    gain.gain.exponentialRampToValueAtTime(volume,now+.008);
    if(type==='boost'||type==='enemy')gain.gain.setValueAtTime(volume,now+length*.55);
    gain.gain.exponentialRampToValueAtTime(.0001,now+length);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start();
    osc.stop(now+length+.02);
  }
}
