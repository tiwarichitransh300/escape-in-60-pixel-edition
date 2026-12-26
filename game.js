import {Maze} from './maze.js';import {Player} from './player.js';
const EMOJI={orb:'🟣',basket:'🏀',football:'⚽',smiley:'😎',robot:'🤖',ufo:'🛸',custom:'🔮'};
export class Game{
 constructor({canvas,onUpdate,onEnd,audio}){this.canvas=canvas;this.ctx=canvas.getContext('2d');this.onUpdate=onUpdate;this.onEnd=onEnd;this.audio=audio;this.active=false;this.lastMove=0;this.raf=0;this.resizeObserver=null;this.bindResize()}
 bindResize(){this.resizeObserver=new ResizeObserver(()=>this.draw());this.resizeObserver.observe(this.canvas)}
 start(nickname,character){cancelAnimationFrame(this.raf);const generated=Maze.create();this.maze=generated.maze;this.points=generated.points;this.player=new Player(this.points.start);this.nickname=nickname;this.character=character;this.startedAt=performance.now();this.endsAt=this.startedAt+60000;this.active=true;this.runId=Math.floor(Math.random()*900+100);this.audio.play('start');this.onUpdate({time:60,moves:0,key:false});this.draw();this.tick()}
 tick=()=>{if(!this.active)return;const now=performance.now(),remaining=Math.max(0,(this.endsAt-now)/1000);this.onUpdate({time:remaining,moves:this.player.moves,key:this.player.key});if(remaining<=0){this.finish(false);return}this.draw();this.raf=requestAnimationFrame(this.tick)}
 move(dx,dy){if(!this.active)return;const now=performance.now();if(now-this.lastMove<95)return;this.lastMove=now;const result=this.player.move(dx,dy,this.maze);if(result==='wall'){this.audio.play('wall');return}if(!result)return;const p=this.player;if(!p.key&&p.x===this.points.key.x&&p.y===this.points.key.y){p.key=true;this.audio.play('key');this.onUpdate({time:(this.endsAt-performance.now())/1000,moves:p.moves,key:true,unlocked:true})}if(p.key&&p.x===this.points.exit.x&&p.y===this.points.exit.y){this.audio.play('win');this.finish(true)}else this.draw()}
 finish(won){if(!this.active)return;this.active=false;cancelAnimationFrame(this.raf);const elapsedMs=Math.min(60000,Math.max(0,performance.now()-this.startedAt));if(!won)this.audio.play('lose');this.onEnd({won,nickname:this.nickname,character:this.character,elapsedMs,moves:this.player.moves,remainingMs:Math.max(0,60000-elapsedMs)})}
 draw(){if(!this.maze)return;const c=this.canvas,ctx=this.ctx,cols=this.maze.cols,rows=this.maze.rows,dpr=Math.min(window.devicePixelRatio||1,2),size=Math.max(280,Math.min(c.clientWidth||500,620));if(c.width!==Math.round(size*dpr)||c.height!==Math.round(size*dpr)){c.width=Math.round(size*dpr);c.height=Math.round(size*dpr)}ctx.setTransform(dpr,0,0,dpr,0,0);const s=size/cols;ctx.clearRect(0,0,size,size);ctx.fillStyle='#101a35';ctx.fillRect(0,0,size,size);
 // Pixel-grid floor and square maze walls (no rounded strokes).
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const cell=this.maze.cells[y][x],x0=x*s,y0=y*s;ctx.fillStyle=((x+y)%2)?'#142142':'#17284d';ctx.fillRect(x0,y0,s,s);ctx.fillStyle='#6682bd';const t=Math.max(2,Math.floor(s*.11));if(cell.t[0])ctx.fillRect(x0,y0,s,t);if(cell.t[1])ctx.fillRect(x0+s-t,y0,t,s);if(cell.t[2])ctx.fillRect(x0,y0+s-t,s,t);if(cell.t[3])ctx.fillRect(x0,y0,t,s)}
 const center=p=>({x:Math.floor((p.x+.5)*s),y:Math.floor((p.y+.5)*s)}),key=center(this.points.key),exit=center(this.points.exit),pl=center(this.player),unit=Math.max(3,Math.floor(s*.12));
 // Key: chunky gold pixel key.
 if(!this.player.key){ctx.save();ctx.translate(key.x,key.y);ctx.fillStyle='#f7d85a';ctx.fillRect(-unit*2,-unit,unit*4,unit*2);ctx.fillRect(unit,-unit*3,unit*2,unit*2);ctx.fillRect(unit,unit,unit*2,unit*2);ctx.fillStyle='#8d6b24';ctx.fillRect(-unit*2,-unit,unit,unit*2);ctx.restore()}
 // Exit portal: square pixel frame, locked blue / unlocked mint.
 ctx.save();ctx.translate(exit.x,exit.y);const portal=this.player.key?'#82e8d8':'#6e83bd';ctx.fillStyle=portal;ctx.fillRect(-unit*3,-unit*3,unit*6,unit);ctx.fillRect(-unit*3,unit*2,unit*6,unit);ctx.fillRect(-unit*3,-unit*2,unit,unit*4);ctx.fillRect(unit*2,-unit*2,unit,unit*4);ctx.fillStyle=this.player.key?'#f7d85a':'#263b70';ctx.fillRect(-unit,-unit,unit*2,unit*2);ctx.restore();
 // Player: square pixel sprite with a contrasting highlight.
 ctx.save();ctx.translate(pl.x,pl.y);ctx.fillStyle='#2854e8';ctx.fillRect(-unit*3,-unit*3,unit*6,unit*6);ctx.fillStyle='#82e8d8';ctx.fillRect(-unit*2,-unit*2,unit*4,unit*4);ctx.fillStyle='#101426';ctx.fillRect(-unit,-unit,unit,unit);ctx.fillRect(unit,-unit,unit,unit);ctx.restore();
 }
 destroy(){this.active=false;cancelAnimationFrame(this.raf);this.resizeObserver?.disconnect()}
}
export {EMOJI};
