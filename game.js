import {Maze} from './maze.js';import {Player} from './player.js';
const EMOJI={orb:'🟣',basket:'🏀',football:'⚽',smiley:'😎',robot:'🤖',ufo:'🛸',custom:'🔮'};

export const DIFFICULTIES={
  easy:{label:'Easy',keys:1},
  medium:{label:'Medium',keys:2},
  tough:{label:'Tough',keys:3}
};

export class Game{
 constructor({canvas,onUpdate,onEnd,audio}){this.canvas=canvas;this.ctx=canvas.getContext('2d');this.onUpdate=onUpdate;this.onEnd=onEnd;this.audio=audio;this.active=false;this.raf=0;this.resizeObserver=null;this.bindResize()}
 bindResize(){this.resizeObserver=new ResizeObserver(()=>this.draw());this.resizeObserver.observe(this.canvas)}
 start(nickname,character,difficulty='easy'){
   cancelAnimationFrame(this.raf);
   this.difficulty=Object.hasOwn(DIFFICULTIES,difficulty)?difficulty:'easy';
   this.requiredKeys=DIFFICULTIES[this.difficulty].keys;
   const generated=Maze.create(this.requiredKeys);
   this.maze=generated.maze;
   this.points=generated.points;
   this.player=new Player(this.points.start);
   this.nickname=nickname;
   this.character=character;
   this.startedAt=performance.now();
   this.endsAt=this.startedAt+60000;
   this.items=new Map();
   for(const fork of this.points.forks){
     for(const type of ['boost','enemy']){
       const {x,y}=fork[type];
       this.items.set(y*this.maze.cols+x,{x,y,type});
     }
   }
   this.active=true;
   this.runId=Math.floor(Math.random()*900+100);
   this.audio.play('start');
   this.update(this.startedAt);
   this.draw();
   this.raf=requestAnimationFrame(this.tick);
 }

 get unlocked(){return this.player.collectedKeys.size===this.requiredKeys}

 progress(){
   return {
     difficulty:this.difficulty,
     keysCollected:this.player.collectedKeys.size,
     requiredKeys:this.requiredKeys,
     moves:this.player.moves
   };
 }

 update(now){
   const time=Math.max(0,this.endsAt-now)/1000;
   this.audio.setUrgent(time>0&&time<=20);
   const speed=this.player.speed(now);
   this.onUpdate({...this.progress(),time,unlocked:this.unlocked,speed,
     effect:this.player.effect,effectSeconds:Math.max(0,Math.ceil((this.player.effectUntil-now)/1000))});
 }

 advance(now){
   if(!this.active)return;
   if(now>=this.endsAt){
     this.update(this.endsAt);
     this.finish(false,this.endsAt);
     return;
   }
   this.player.advance(this.maze,now,this.visit);
 }

 tick=()=>{
   const now=performance.now();
   this.advance(now);
   if(!this.active)return;
   this.update(now);
   this.draw(now);
   this.raf=requestAnimationFrame(this.tick);
 }

 move(dx,dy){
   const now=performance.now();
   this.advance(now);
   if(!this.active)return;
   if(this.player.steer(dx,dy,this.maze,now)==='wall')this.audio.play('wall');
 }

 visit=at=>{
   const p=this.player;
   const here=point=>p.x===point.x&&p.y===point.y;
   const index=p.y*this.maze.cols+p.x;
   const item=this.items.get(index);
   if(item){
     this.items.delete(index);
     p.hit(item.type,at);
     this.audio.play(item.type);
   }
   const key=this.points.keys.find(here);
   if(key&&!p.collectedKeys.has(key)){
     p.collectedKeys.add(key);
     this.audio.play('key');
   }
   if(this.unlocked&&here(this.points.exit)){
     this.update(at);
     this.finish(true,at);
     return true;
   }
   return false;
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

 draw(now=performance.now()){
   if(!this.maze)return;
   const {canvas:c,ctx,maze}=this;
   const dpr=Math.min(window.devicePixelRatio||1,2);
   const size=Math.max(260,Math.min(c.clientWidth||500,800));
   const pixels=Math.round(size*dpr);
   if(c.width!==pixels||c.height!==pixels){c.width=pixels;c.height=pixels}
   ctx.setTransform(dpr,0,0,dpr,0,0);
   const s=size/maze.cols;
   const thickness=Math.max(1.5,Math.floor(s*.072));
   // Round shared edges so adjacent tiles leave no hairline gaps.
   for(const row of maze.cells)for(const {x,y,t} of row){
     const left=Math.round(x*s),top=Math.round(y*s);
     const right=Math.round((x+1)*s),bottom=Math.round((y+1)*s);
     ctx.fillStyle=(x+y)%2?'#142142':'#17284d';
     ctx.fillRect(left,top,right-left,bottom-top);
     ctx.fillStyle='#6682bd';
     if(t[0])ctx.fillRect(left,top,right-left,thickness);
     if(t[1])ctx.fillRect(right-thickness,top,thickness,bottom-top);
     if(t[2])ctx.fillRect(left,bottom-thickness,right-left,thickness);
     if(t[3])ctx.fillRect(left,top,thickness,bottom-top);
   }
   const center=p=>({x:Math.floor((p.x+.5)*s),y:Math.floor((p.y+.5)*s)}),pl=center(this.player.position(now));
   // A moving pool of light limits advance planning on Tough. Keep every
   // objective visible and leave a faint outline of the distant corridors.
   if(this.difficulty==='tough'){
     const light=ctx.createRadialGradient(pl.x,pl.y,3*s,pl.x,pl.y,6*s);
     light.addColorStop(0,'rgba(5,10,31,0)');
     light.addColorStop(1,'rgba(5,10,31,0.64)');
     ctx.fillStyle=light;
     ctx.fillRect(0,0,size,size);
   }
   // Each sprite has a distinct silhouette as well as a colour.
   const pixel=s/12;
   const sprite=(p,rows,palette)=>{
     const {x,y}=center(p);
     const left=x-rows[0].length*pixel/2,top=y-rows.length*pixel/2;
     for(let row=0;row<rows.length;row++){
       for(let col=0;col<rows[row].length;col++){
         const color=palette[rows[row][col]];
         if(!color)continue;
         ctx.fillStyle=color;
         ctx.fillRect(left+col*pixel,top+row*pixel,pixel+.25,pixel+.25);
       }
     }
   };
   for(const item of this.items.values()){
     if(item.type==='boost'){
       sprite(item,['....AAA.','...AAA..','..AAA...','.AAAAAA.','AAABBBB.','...AAA..','..AAA...','.AA.....','.A......'],{A:'#53ffce',B:'#e1fff8'});
     }else{
       sprite(item,['..A...A..','...AAA...','.AAAAAAA.','AWWWAWWWA','AAWBAWBAA','AAAAAAAAA','.A.A.A.A.','A.A...A.A'],{A:'#ff5878',W:'#fff6df',B:'#330f37'});
     }
   }
   // Gold key.
   for(const point of this.points.keys){
     if(this.player.collectedKeys.has(point))continue;
     sprite(point,['.AAA......','AAAAA.....','AA.AAAAAAA','AAAAAA.A.A','.AAA...A.A'],{A:'#ffda53'});
   }
   if(this.unlocked){
     const gate=center(this.points.exit);
     ctx.save();
     ctx.strokeStyle='#54f6ea';
     ctx.lineWidth=pixel;
     ctx.globalAlpha=.65+.3*Math.sin(now/170);
     ctx.strokeRect(gate.x-s/2,gate.y-s/2,s,s);
     ctx.restore();
     sprite(this.points.exit,['..AAAAA..','.ABBBBBA.','AB.....BA','AB..C..BA','AB..CC.BA','AB.CCCCBA','AB..CC.BA','AB..C..BA','AB.....BA','AABBBBBAA'],{A:'#54f6ea',B:'#aaf9ff',C:'#ffda53'});
   }
   // Use the same glyph as setup, with a light rim for dark avatars.
   ctx.save();
   ctx.translate(pl.x,pl.y);
   ctx.fillStyle=this.player.effect==='enemy'?'#ff5878':this.player.effect==='boost'?'#53ffce':'#82e8d8';
   ctx.shadowColor=ctx.fillStyle;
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
