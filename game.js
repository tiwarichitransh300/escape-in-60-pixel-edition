import {Maze} from './maze.js';import {Player} from './player.js';
const EMOJI={orb:'🟣',basket:'🏀',football:'⚽',smiley:'😎',robot:'🤖',ufo:'🛸',custom:'🔮'};

// One bonus per required key, applied in pickup order.
export const DIFFICULTIES={
  easy:   {label:'Easy',   bonuses:[0]},
  medium: {label:'Medium', bonuses:[8,0]},
  tough:  {label:'Tough',  bonuses:[8,5,3]}
};

export class Game{
 constructor({canvas,onUpdate,onEnd,audio}){this.canvas=canvas;this.ctx=canvas.getContext('2d');this.onUpdate=onUpdate;this.onEnd=onEnd;this.audio=audio;this.active=false;this.lastMove=0;this.raf=0;this.resizeObserver=null;this.bindResize()}
 bindResize(){this.resizeObserver=new ResizeObserver(()=>this.draw());this.resizeObserver.observe(this.canvas)}
 start(nickname,character,difficulty='easy'){
   cancelAnimationFrame(this.raf);
   this.difficulty=Object.hasOwn(DIFFICULTIES,difficulty)?difficulty:'easy';
   this.bonuses=DIFFICULTIES[this.difficulty].bonuses;
   const generated=Maze.create(this.bonuses.length);
   this.maze=generated.maze;
   this.points=generated.points;
   this.player=new Player(this.points.start);
   this.nickname=nickname;
   this.character=character;
   this.startedAt=performance.now();
   this.endsAt=this.startedAt+60000;
   this.lastMove=-Infinity;
   this.active=true;
   this.runId=Math.floor(Math.random()*900+100);
   this.audio.play('start');
   this.update(this.startedAt);
   this.draw();
   this.raf=requestAnimationFrame(this.tick);
 }

 get unlocked(){return this.player.collectedKeys.size===this.bonuses.length}

 progress(){
   return {
     difficulty:this.difficulty,
     keysCollected:this.player.collectedKeys.size,
     requiredKeys:this.bonuses.length,
     moves:this.player.moves
   };
 }

 update(now,bonusSeconds=0){
   this.onUpdate({
     ...this.progress(),time:Math.max(0,this.endsAt-now)/1000,
     unlocked:this.unlocked,bonusSeconds
   });
 }

 tick=()=>{
   if(!this.active)return;
   const now=performance.now();
   this.update(now);
   if(now>=this.endsAt)return this.finish(false,now);
   this.draw();
   this.raf=requestAnimationFrame(this.tick);
 }

 move(dx,dy){
   if(!this.active)return;
   const now=performance.now();
   // A key or exit reached between frames cannot rescue an expired run.
   if(now>=this.endsAt)return this.finish(false,now);
   if(now-this.lastMove<95)return;
   this.lastMove=now;
   const p=this.player;
   const result=p.move(dx,dy,this.maze);
   if(result==='wall'){this.audio.play('wall');return}
   if(!result)return;

   const atPlayer=point=>p.x===point.x&&p.y===point.y;
   const key=this.points.keys.find(atPlayer);
   if(key&&!p.collectedKeys.has(key)){
     const bonusSeconds=this.bonuses[p.collectedKeys.size];
     p.collectedKeys.add(key);
     this.endsAt+=bonusSeconds*1000;
     this.audio.play('key');
     this.update(now,bonusSeconds);
   }
   if(this.unlocked&&atPlayer(this.points.exit))return this.finish(true,now);
   this.draw();
 }

 finish(won,now=performance.now()){
   if(!this.active)return;
   this.active=false;
   cancelAnimationFrame(this.raf);
   this.audio.stopMusic?.();
   this.audio.play(won?'win':'lose');
   this.onEnd({
     ...this.progress(),won,nickname:this.nickname,character:this.character,
     elapsedMs:Math.max(0,Math.min(now,this.endsAt)-this.startedAt),
     remainingMs:Math.max(0,this.endsAt-now)
   });
 }

 draw(){if(!this.maze)return;const c=this.canvas,ctx=this.ctx,cols=this.maze.cols,rows=this.maze.rows,dpr=Math.min(window.devicePixelRatio||1,2),size=Math.max(280,Math.min(c.clientWidth||500,620));if(c.width!==Math.round(size*dpr)||c.height!==Math.round(size*dpr)){c.width=Math.round(size*dpr);c.height=Math.round(size*dpr)}ctx.setTransform(dpr,0,0,dpr,0,0);const s=size/cols;ctx.clearRect(0,0,size,size);ctx.fillStyle='#101a35';ctx.fillRect(0,0,size,size);
 // Pixel-grid floor and square maze walls (no rounded strokes).
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const cell=this.maze.cells[y][x],x0=x*s,y0=y*s;ctx.fillStyle=((x+y)%2)?'#142142':'#17284d';ctx.fillRect(x0,y0,s,s);ctx.fillStyle='#6682bd';const t=Math.max(2,Math.floor(s*.11));if(cell.t[0])ctx.fillRect(x0,y0,s,t);if(cell.t[1])ctx.fillRect(x0+s-t,y0,t,s);if(cell.t[2])ctx.fillRect(x0,y0+s-t,s,t);if(cell.t[3])ctx.fillRect(x0,y0,t,s)}
 const center=p=>({x:Math.floor((p.x+.5)*s),y:Math.floor((p.y+.5)*s)}),exit=center(this.points.exit),pl=center(this.player),unit=Math.max(2,Math.floor(s*.12));
 // A moving pool of light limits advance planning on Tough. Keep every
 // objective visible and leave a faint outline of the distant corridors.
 if(this.difficulty==='tough'){
   const light=ctx.createRadialGradient(pl.x,pl.y,3*s,pl.x,pl.y,6*s);
   light.addColorStop(0,'rgba(5,10,31,0)');
   light.addColorStop(1,'rgba(5,10,31,0.78)');
   ctx.fillStyle=light;
   ctx.fillRect(0,0,size,size);
 }
 // Key: chunky gold pixel key.
 for(const point of this.points.keys){
   if(this.player.collectedKeys.has(point))continue;
   const key=center(point);
   ctx.save();ctx.translate(key.x,key.y);
   ctx.fillStyle='#f7d85a';
   ctx.fillRect(-unit*2,-unit,unit*4,unit*2);
   ctx.fillRect(unit,-unit*3,unit*2,unit*2);
   ctx.fillRect(unit,unit,unit*2,unit*2);
   ctx.fillStyle='#8d6b24';ctx.fillRect(-unit*2,-unit,unit,unit*2);
   ctx.restore();
 }
 // Exit portal: square pixel frame, locked blue / unlocked mint.
 ctx.save();ctx.translate(exit.x,exit.y);const portal=this.unlocked?'#82e8d8':'#6e83bd';ctx.fillStyle=portal;ctx.fillRect(-unit*3,-unit*3,unit*6,unit);ctx.fillRect(-unit*3,unit*2,unit*6,unit);ctx.fillRect(-unit*3,-unit*2,unit,unit*4);ctx.fillRect(unit*2,-unit*2,unit,unit*4);ctx.fillStyle=this.unlocked?'#f7d85a':'#263b70';ctx.fillRect(-unit,-unit,unit*2,unit*2);ctx.restore();
 // Use the same glyph as setup, with a light rim for dark avatars.
 ctx.save();
 ctx.translate(pl.x,pl.y);
 ctx.fillStyle='#82e8d8';
 ctx.shadowColor='#82e8d8';
 ctx.shadowBlur=s*.28;
 ctx.beginPath();
 ctx.arc(0,0,s*.415,0,2*Math.PI);
 ctx.fill();
 ctx.shadowBlur=0;
 ctx.fillStyle='#101426';
 ctx.textAlign='center';
 ctx.textBaseline='middle';
 ctx.font=`${Math.floor(s*.69)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
 ctx.fillText(EMOJI[this.character]||EMOJI.orb,0,0,s*.8);
 ctx.restore();
 }
 destroy(){this.active=false;this.audio.stopMusic?.();cancelAnimationFrame(this.raf);this.resizeObserver?.disconnect()}
}
export {EMOJI};
