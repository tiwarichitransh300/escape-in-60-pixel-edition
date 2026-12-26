// Music and effects share a master mute. Only a live run can start the loop.
export class AudioFX {
  constructor(){
    this.enabled=true;
    this.musicEnabled=true;
    this.running=false;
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

  sample(name,volume,loop=false){
    const source=this.ctx.createBufferSource();
    const gain=this.ctx.createGain();
    source.buffer=this.buffers[name];
    source.loop=loop;
    gain.gain.value=volume;
    source.connect(gain);
    gain.connect(this.master);
    source.start();
    return {source,gain};
  }

  syncMusic(){
    if(this.enabled&&this.musicEnabled&&this.running&&this.buffers.theme){
      this.loop??=this.sample('theme',.14,true);
    }else if(this.loop){
      const now=this.ctx.currentTime;
      this.loop.gain.gain.setTargetAtTime(0,now,.015);
      this.loop.source.stop(now+.08);
      this.loop=null;
    }
  }

  stopMusic(){
    this.running=false;
    this.syncMusic();
  }

  play(type){
    if(type==='start')this.running=true;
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
    const tones={start:[420,.08],key:[760,.16],wall:[115,.045],win:[880,.35],lose:[160,.35]};
    const [freq,length]=tones[type]||tones.start;
    const osc=this.ctx.createOscillator(),gain=this.ctx.createGain();
    osc.type=type==='wall'||type==='lose'?'triangle':'sine';
    osc.frequency.value=freq;
    if(type==='key'||type==='win')osc.frequency.exponentialRampToValueAtTime(freq*1.55,now+length);
    if(type==='lose')osc.frequency.exponentialRampToValueAtTime(80,now+length);
    gain.gain.setValueAtTime(.0001,now);
    gain.gain.exponentialRampToValueAtTime(type==='wall' ? .04 : .1,now+.008);
    gain.gain.exponentialRampToValueAtTime(.0001,now+length);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start();
    osc.stop(now+length+.02);
  }
}
