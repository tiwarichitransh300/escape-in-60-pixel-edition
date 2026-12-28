import {DIRS} from './maze.js';

export const STEP_MS=165;
const EFFECTS={boost:{speed:1.45,duration:3000},enemy:{speed:.65,duration:1800}};

export class Player {
  constructor(start){
    this.x=start.x;
    this.y=start.y;
    this.moves=0;
    this.collectedKeys=new Set();
    this.direction=null;
    this.queued=null;
    this.effect=null;
    this.effectUntil=0;
  }

  hit(type,now){
    this.effect=type;
    this.effectUntil=now+EFFECTS[type].duration;
  }

  speed(now){
    if(now>=this.effectUntil)this.effect=null;
    return this.effect?EFFECTS[this.effect].speed:1;
  }

  steer(dx,dy,maze,now){
    const d=DIRS.findIndex(([x,y])=>x===dx&&y===dy);
    if(d<0)return;
    if(this.direction!==null){
      // An early turn may wait for the opening just beyond the next tile.
      this.queued={d,until:this.moves+2};
      return;
    }
    if(maze.cells[this.y][this.x].t[d])return 'wall';
    this.begin(d,now);
  }

  begin(direction,now){
    this.direction=direction;
    this.departed=now;
    this.arrival=now+STEP_MS/this.speed(now);
  }

  position(now){
    if(this.direction===null)return this;
    const fraction=Math.max(0,Math.min(1,(now-this.departed)/(this.arrival-this.departed)));
    const [dx,dy]=DIRS[this.direction];
    return {x:this.x+dx*fraction,y:this.y+dy*fraction};
  }

  // Resolve every tile crossed, even when a frame was delayed. Only turn
  // at a tile centre, so interpolation can never cut through a wall.
  advance(maze,now,visit){
    while(this.direction!==null&&this.arrival<=now){
      const at=this.arrival;
      const [dx,dy]=DIRS[this.direction];
      this.x+=dx;
      this.y+=dy;
      this.moves++;
      if(visit(at))return;
      const walls=maze.cells[this.y][this.x].t;
      let next=this.direction;
      if(this.queued&&!walls[this.queued.d]){
        next=this.queued.d;
        this.queued=null;
      }else if(walls[next]){
        // Follow a single bend. Stop for a choice or at a dead end.
        const exits=DIRS.map((_,i)=>i).filter(i=>!walls[i]&&i!==(next+2)%4);
        next=exits.length===1?exits[0]:null;
      }
      if(next===null||this.moves>=this.queued?.until)this.queued=null;
      if(next===null){this.direction=null;break}
      this.begin(next,at);
    }
  }
}
