// Indexed by number of keys. Even with every bonus, each mode requires
// a faster pace than the previous one. Side depths are one-way distances.
const ROUTES={
  1:{minMoves:72, maxMoves:94, minSide:0, maxSide:0},
  2:{minMoves:196,maxMoves:222,minSide:18,maxSide:22},
  3:{minMoves:284,maxMoves:322,minSide:21,maxSide:27}
};

export class Maze {
  constructor(cols=19,rows=19,random=Math.random){this.cols=cols;this.rows=rows;this.cells=[];this.generate(random)}
  generate(random=Math.random){const {cols,rows}=this;this.cells=Array.from({length:rows},()=>Array.from({length:cols},()=>({t:[1,1,1,1],v:false})));const dirs=[[0,-1,0,2],[1,0,1,3],[0,1,2,0],[-1,0,3,1]];const stack=[[0,0]];this.cells[0][0].v=true;while(stack.length){const [x,y]=stack[stack.length-1],opts=[];for(const [dx,dy,d,opp] of dirs){const nx=x+dx,ny=y+dy;if(nx>=0&&ny>=0&&nx<cols&&ny<rows&&!this.cells[ny][nx].v)opts.push([nx,ny,d,opp])}if(!opts.length){stack.pop();continue}const [nx,ny,d,opp]=opts[Math.floor(random()*opts.length)];this.cells[y][x].t[d]=0;this.cells[ny][nx].t[opp]=0;this.cells[ny][nx].v=true;stack.push([nx,ny])}this.cells.forEach(row=>row.forEach(c=>delete c.v));}
  distances(start){const dist=Array.from({length:this.rows},()=>Array(this.cols).fill(-1)),q=[start];dist[start.y][start.x]=0;const dirs=[[0,-1,0],[1,0,1],[0,1,2],[-1,0,3]];for(let i=0;i<q.length;i++){const p=q[i],c=this.cells[p.y][p.x];for(const [dx,dy,d] of dirs){const x=p.x+dx,y=p.y+dy;if(x>=0&&y>=0&&x<this.cols&&y<this.rows&&!c.t[d]&&dist[y][x]<0){dist[y][x]=dist[p.y][p.x]+1;q.push({x,y})}}}return dist}
  choosePoints(keyCount=1,direct=false){
    if(!Number.isInteger(keyCount)||!ROUTES[keyCount])throw new RangeError('Expected 1, 2 or 3 keys');
    const profile=ROUTES[keyCount];
    const {minMoves,maxMoves}=profile;
    const {minSide,maxSide}=profile;
    const detours=direct?0:keyCount-1;
    const start={x:0,y:0},dist=this.distances(start),all=[];
    for(let y=0;y<this.rows;y++)for(let x=0;x<this.cols;x++)all.push({x,y,d:dist[y][x]});
    const pick=items=>items[Math.floor(Math.random()*items.length)];

    // The maze is a tree. Visiting a side passage adds its depth twice,
    // once to reach the key and once to rejoin the path to the exit.
    const exits=all.filter(p=>p.d>=minMoves-2*detours*minSide&&p.d<=maxMoves-2*detours*maxSide);
    if(!exits.length)return null;
    const exit=pick(exits);
    const fromExit=this.distances(exit);
    const depth=p=>(p.d+fromExit[p.y][p.x]-exit.d)/2;
    const junction=p=>p.d-depth(p);
    const middle=all.filter(p=>junction(p)>=24&&exit.d-junction(p)>=24);
    const path=middle.filter(p=>depth(p)===0);
    const keys=[];
    const branches=middle.filter(p=>depth(p)>=minSide&&depth(p)<=maxSide);
    // Separate junctions ensure detours never overlap. One key stays on the
    // main path, and every other key needs a different out-and-back trip.
    while(keys.length<keyCount){
      const pool=keys.length<detours?branches:path;
      const choices=pool.filter(p=>keys.every(k=>Math.abs(junction(p)-junction(k))>=18));
      if(!choices.length)return null;
      keys.push(pick(choices));
    }
    keys.sort((a,b)=>junction(a)-junction(b));
    const score=exit.d+2*keys.reduce((sum,key)=>sum+depth(key),0);
    return {start,key:keys[0],keys,exit,score,distStartKey:keys[0].d,
      distKeyExit:fromExit[keys.at(-1).y][keys.at(-1).x]};
  }

  static create(keyCount=1){
    const size=keyCount===3?21:19;
    for(let attempt=0;attempt<36;attempt++){
      const maze=new Maze(size,size);
      const points=maze.choosePoints(keyCount);
      if(points)return {maze,points,score:points.score};
    }
    // Always taking the first open direction carves a continuous full-grid
    // path, so even after repeated misses we can place a route in the band.
    const maze=new Maze(size,size,()=>0);
    const points=maze.choosePoints(keyCount,true);
    return {maze,points,score:points.score};
  }
}
