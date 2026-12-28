// The route budget counts all pickups and the final trip to the gate.
export const ROUTES={
  1:{size:13,min:62, max:80, forks:3},
  2:{size:16,min:132,max:156,forks:5},
  3:{size:18,min:192,max:218,forks:7}
};
export const DIRS=[[0,-1],[1,0],[0,1],[-1,0]];
const id=p=>p.x+','+p.y;
function shuffle(items,random){
  for(let i=items.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [items[i],items[j]]=[items[j],items[i]];
  }
  return items;
}

export class Maze {
  constructor(cols=19,rows=19,random=Math.random){
    this.random=random;
    this.cols=cols;
    this.rows=rows;
    this.cells=Array.from({length:rows},(_,y)=>Array.from({length:cols},(_,x)=>({x,y,t:[1,1,1,1]})));
    this.generate(random);
  }

  passage(a,b,wall=0){
    const dir=a.x<b.x?1:a.x>b.x?3:a.y<b.y?2:0;
    this.cells[a.y][a.x].t[dir]=wall;
    this.cells[b.y][b.x].t[(dir+2)%4]=wall;
  }

  generate(random){
    const start=this.cells[0][0],visited=new Set([start]);
    const stack=[start];
    while(stack.length){
      const p=stack.at(-1),options=[];
      for(const [dx,dy] of DIRS){
        const cell=this.cells[p.y+dy]?.[p.x+dx];
        if(cell&&!visited.has(cell))options.push(cell);
      }
      if(!options.length){stack.pop();continue}
      const next=options[Math.floor(random()*options.length)];
      this.passage(p,next);
      stack.push(next);
      visited.add(next);
    }
  }

  distances(start){
    const dist=Array.from({length:this.rows},()=>Array(this.cols).fill(-1));
    const queue=[this.cells[start.y][start.x]];
    dist[start.y][start.x]=0;
    for(let i=0;i<queue.length;i++){
      const {x,y,t}=queue[i];
      for(let d=0;d<4;d++){
        if(t[d])continue;
        const nx=x+DIRS[d][0],ny=y+DIRS[d][1];
        if(dist[ny][nx]!==-1)continue;
        dist[ny][nx]=dist[y][x]+1;
        queue.push(this.cells[ny][nx]);
      }
    }
    return dist;
  }

  // Open up winding corridors without cutting across the entire maze.
  openLoops(){
    const dist=this.distances({x:0,y:0});
    for(const {x,y,t} of this.cells.flat()){
      for(const d of [1,2]){
        const other=this.cells[y+DIRS[d][1]]?.[x+DIRS[d][0]];
        if(!other||!t[d])continue;
        if(Math.abs(dist[y][x]-dist[other.y][other.x])<=3&&this.random()<.7){
          this.passage({x,y},other);
        }
      }
    }
  }

  // Measure the best of all pickup orders, including routes through loops.
  tour(start,keys,exit){
    const maps=new Map([...keys,exit].map(p=>[p,this.distances(p)]));
    let best=Infinity,order;
    function visit(p,left,cost,path){
      if(cost>=best)return;
      if(!left.length){
        const total=cost+maps.get(exit)[p.y][p.x];
        if(total<best){best=total;order=[...path,exit]}
        return;
      }
      for(const k of left)visit(k,left.filter(q=>q!==k),cost+maps.get(k)[p.y][p.x],[...path,k]);
    }
    visit(start,keys,0,[]);
    return {score:best,order,maps};
  }

  // Pick well-spaced objectives. A distance map is reused for each candidate
  // so even a maze with many alternate paths has a known winning distance.
  choosePoints(count,target){
    const pick=items=>items[Math.floor(this.random()*items.length)];
    const start={x:0,y:0},dist=this.distances(start);
    const all=this.cells.flat().map(({x,y})=>({x,y}));
    const candidates=all.filter(p=>dist[p.y][p.x]>=12);
    const maps=new Map([[start,dist]]);
    const distance=(p,q)=>{
      if(!maps.has(p))maps.set(p,this.distances(p));
      return maps.get(p)[q.y][q.x];
    };
    const sample=shuffle(candidates,this.random).slice(0,26);
    const gap=count===1?15:24;
    for(let i=0;i<250;i++){
      const keys=[];
      for(let j=0;j<count;j++){
        const choices=sample.filter(p=>distance(start,p)>=gap&&keys.every(k=>distance(k,p)>=gap));
        if(!choices.length)break;
        keys.push(pick(choices));
      }
      if(keys.length!==count)continue;
      // Cost to finish collecting at each possible last key.
      const cost=(p,left)=>left.length
        ?Math.min(...left.map(k=>distance(p,k)+cost(k,left.filter(v=>v!==k))))
        :distance(start,p);
      const lengths=keys.map(k=>cost(k,keys.filter(v=>v!==k)));
      const exits=[];
      for(const exit of candidates){
        let score=Infinity;
        for(let j=0;j<count;j++){
          const d=distance(keys[j],exit);
          if(d<gap){score=0;break}
          score=Math.min(score,lengths[j]+d);
        }
        if(score>=target&&score<=target+2)exits.push({start,keys,exit,score});
      }
      if(exits.length)return pick(exits);
    }
    return null;
  }

  addForks(points,profile){
    const {start,keys,exit}=points;
    const {order,maps}=this.tour(start,keys,exit);
    const path=[start];
    for(const goal of order){
      const dist=maps.get(goal);
      let p=path.at(-1);
      while(dist[p.y][p.x]){
        const d=this.cells[p.y][p.x].t.findIndex((wall,d)=>!wall&&
          dist[p.y+DIRS[d][1]][p.x+DIRS[d][0]]===dist[p.y][p.x]-1);
        p={x:p.x+DIRS[d][0],y:p.y+DIRS[d][1]};
        path.push(p);
      }
    }
    // At a bend, open the other two sides of the square. Each pair has
    // an enemy-free crossing, including on the return trip.
    const onPath=new Set(path.map(id));
    const used=new Set([start,...keys,exit].map(id));
    const forks=[];
    const candidates=[];
    for(let i=2;i<path.length-2;i++){
      const a=path[i-1],b=path[i],c=path[i+1];
      if(a.x===c.x||a.y===c.y)continue;
      const other={x:a.x+c.x-b.x,y:a.y+c.y-b.y};
      if(!onPath.has(id(other)))candidates.push({a,b,c,other});
    }
    for(const {a,b,c,other} of shuffle(candidates,this.random)){
      if([a,b,c,other].some(p=>used.has(id(p))))continue;
      const closed=[a,c].filter(p=>{
        const d=DIRS.findIndex(([dx,dy])=>other.x+dx===p.x&&other.y+dy===p.y);
        return this.cells[other.y][other.x].t[d];
      });
      for(const p of closed)this.passage(other,p);
      const {score}=this.tour(start,keys,exit);
      if(score<profile.min||score<points.score-3){
        for(const p of closed)this.passage(other,p,1);
        continue;
      }
      const swap=this.random()<.5&&path.filter(p=>id(p)===id(b)).length===1;
      forks.push({from:a,boost:swap?other:b,enemy:swap?b:other,to:c});
      for(const p of [a,b,c,other])used.add(id(p));
      if(forks.length===profile.forks)break;
    }
    points.forks=forks;
    points.score=this.tour(start,keys,exit).score;
    points.key=keys[0];
    return forks.length>=2;
  }

  static create(count=1){
    const profile=ROUTES[count];
    if(!Number.isInteger(count)||!profile)throw new RangeError('Expected 1, 2 or 3 keys');
    // Use a tested seeded layout if a random source repeatedly gives an
    // unusable board. The same route and fork checks apply to both paths.
    let seed=12345;
    const seeded=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
    for(let attempt=0;attempt<9;attempt++){
      const random=attempt===8?seeded:Math.random;
      const target=profile.min+2+Math.floor(random()*(profile.max-profile.min-3));
      const maze=new Maze(profile.size,profile.size,random);
      maze.openLoops();
      const points=maze.choosePoints(count,target);
      if(points&&maze.addForks(points,profile))return {maze,points,score:points.score};
    }
    throw Error('No playable route');
  }
}
