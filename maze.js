export class Maze {
  constructor(cols=19,rows=19){this.cols=cols;this.rows=rows;this.cells=[];this.generate()}
  generate(){const {cols,rows}=this;this.cells=Array.from({length:rows},()=>Array.from({length:cols},()=>({t:[1,1,1,1],v:false})));const dirs=[[0,-1,0,2],[1,0,1,3],[0,1,2,0],[-1,0,3,1]];const stack=[[0,0]];this.cells[0][0].v=true;while(stack.length){const [x,y]=stack[stack.length-1],opts=[];for(const [dx,dy,d,opp] of dirs){const nx=x+dx,ny=y+dy;if(nx>=0&&ny>=0&&nx<cols&&ny<rows&&!this.cells[ny][nx].v)opts.push([nx,ny,d,opp])}if(!opts.length){stack.pop();continue}const [nx,ny,d,opp]=opts[Math.floor(Math.random()*opts.length)];this.cells[y][x].t[d]=0;this.cells[ny][nx].t[opp]=0;this.cells[ny][nx].v=true;stack.push([nx,ny])}this.cells.forEach(row=>row.forEach(c=>delete c.v));}
  distances(start){const dist=Array.from({length:this.rows},()=>Array(this.cols).fill(-1)),q=[start];dist[start.y][start.x]=0;const dirs=[[0,-1,0],[1,0,1],[0,1,2],[-1,0,3]];for(let i=0;i<q.length;i++){const p=q[i],c=this.cells[p.y][p.x];for(const [dx,dy,d] of dirs){const x=p.x+dx,y=p.y+dy;if(x>=0&&y>=0&&x<this.cols&&y<this.rows&&!c.t[d]&&dist[y][x]<0){dist[y][x]=dist[p.y][p.x]+1;q.push({x,y})}}}return dist}
  choosePoints(keyCount=1){
    if(!Number.isInteger(keyCount)||keyCount<1)throw new RangeError('Expected a positive key count');
    const start={x:0,y:0},dist=this.distances(start),all=[];
    for(let y=0;y<this.rows;y++)for(let x=0;x<this.cols;x++)all.push({x,y,d:dist[y][x]});
    const pick=items=>items[Math.floor(Math.random()*items.length)];
    const size=this.cols*this.rows;
    const exits=all.filter(p=>p.d>=Math.floor(size*.28)&&p.d<=Math.floor(size*.72));
    const exit=pick(exits)||all.reduce((a,b)=>a.d>b.d?a:b);
    const fromExit=this.distances(exit);
    let candidates=all.filter(p=>p.d>0&&p!==exit&&p.d>=Math.floor(size*.12)&&p.d<=Math.floor(size*.42)
      &&fromExit[p.y][p.x]>=Math.floor(size*.10)&&fromExit[p.y][p.x]<=Math.floor(size*.42));
    if(candidates.length<keyCount)candidates=all.filter(p=>p.d>8&&fromExit[p.y][p.x]>8);
    if(candidates.length<keyCount)candidates=all.filter(p=>p.d>0&&p!==exit);
    if(candidates.length<keyCount)throw new RangeError('Not enough cells for the requested keys');

    // Prefer separated keys, even when a passage doubles back on itself.
    const keys=[];
    while(keys.length<keyCount){
      const spaced=candidates.filter(p=>keys.every(k=>Math.abs(k.d-p.d)>=12));
      const key=pick(spaced.length?spaced:candidates);
      keys.push(key);
      candidates.splice(candidates.indexOf(key),1);
    }
    keys.sort((a,b)=>a.d-b.d);
    const key=keys[0],last=keys[keys.length-1];
    return {start,key,keys,exit,distStartKey:key.d,distKeyExit:fromExit[last.y][last.x]};
  }

  static create(keyCount=1){
    let best;
    for(let i=0;i<36;i++){
      const maze=new Maze(19,19),points=maze.choosePoints(keyCount);
      // Measure a complete route, including any backtracking between keys.
      // Players can still collect them in any order.
      let score=points.distStartKey+points.distKeyExit;
      for(let j=1;j<keyCount;j++){
        const next=points.keys[j];
        score+=maze.distances(points.keys[j-1])[next.y][next.x];
      }
      if(!best||score<best.score)best={maze,points,score};
      if(score>=70&&score<=145+30*(keyCount-1))break;
    }
    return best;
  }
}
