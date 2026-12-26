const KEY='escape60.pixel.records.v1';
const MODES=['tough','medium','easy'];
const playerId=row=>row.nickname.trim().toLowerCase();
const completed=row=>row.completed===true&&MODES.includes(row.difficulty);

function compareRuns(a,b){
  return MODES.indexOf(a.difficulty)-MODES.indexOf(b.difficulty)
    || a.elapsed_ms-b.elapsed_ms || a.moves-b.moves
    || (playerId(a)<playerId(b)?-1:playerId(a)>playerId(b)?1:0);
}

// Filter first so a player's Tough win never hides their Easy personal best.
export function topPlayers(records,board='overall'){
  const best=new Map();
  for(const row of records){
    if(!completed(row)||(board!=='overall'&&row.difficulty!==board))continue;
    const id=playerId(row);
    if(!best.has(id)||compareRuns(row,best.get(id))<0)best.set(id,row);
  }
  return [...best.values()].sort(compareRuns).slice(0,10);
}

function retainedScores(records){
  // Repeated attempts must not push other modes' winners out of local storage.
  // Keep earlier unclassified scores intact until the organiser clears them.
  const ranked=records.filter(completed);
  if(ranked.length<=100)return records;
  const keep=new Set(MODES.flatMap(mode=>topPlayers(ranked,mode)));
  for(const row of ranked){
    if(keep.size===100)break;
    keep.add(row);
  }
  return records.filter(row=>!completed(row)||keep.has(row));
}

export class Leaderboard {
  constructor(){
    this.url=window.ESCAPE60_SUPABASE_URL||'';
    this.anon=window.ESCAPE60_SUPABASE_ANON_KEY||'';
    this.remote=!!(this.url&&this.anon);
  }

  headers(){
    return {apikey:this.anon,Authorization:`Bearer ${this.anon}`};
  }

  async scores(source=this.remote?'global':'local'){
    if(source==='global'&&this.remote){
      try{
        // The view returns up to ten different players per mode. No player
        // below tenth in a mode can make the overall top ten with that run.
        const response=await fetch(`${this.url}/rest/v1/leaderboard_best?select=nickname,character,difficulty,elapsed_ms,moves,completed`,{headers:this.headers()});
        if(!response.ok)throw Error('Leaderboard unavailable');
        return {source:'global',records:await response.json()};
      }catch(error){console.warn(error)}
    }
    return {source:'local',records:this.local()};
  }

  async getTop(board='overall'){
    const {records}=await this.scores();
    return topPlayers(records,board);
  }

  local(){
    try{return JSON.parse(localStorage.getItem(KEY)||'[]')}catch{return []}
  }

  async submit(run){
    if(!run.won||!MODES.includes(run.difficulty))return null;
    const row={
      nickname:run.nickname.trim(),character:run.character,difficulty:run.difficulty,
      elapsed_ms:Math.round(run.elapsedMs),moves:run.moves
    };
    if(this.remote){
      try{
        const response=await fetch(`${this.url}/functions/v1/submit-run`,{
          method:'POST',headers:{...this.headers(),'Content-Type':'application/json'},
          body:JSON.stringify(row)
        });
        if(!response.ok)throw Error('Remote score submission failed');
        return 'global';
      }catch(error){console.warn(error)}
    }
    const saved={...row,completed:true,created_at:new Date().toISOString()};
    localStorage.setItem(KEY,JSON.stringify(retainedScores([saved,...this.local()])));
    return 'local';
  }

  async ranks(run,source){
    const scores=await this.scores(source);
    if(scores.source!==source)return null;
    const place=board=>{
      const rows=topPlayers(scores.records,board);
      const index=rows.findIndex(row=>playerId(row)===playerId(run));
      return index===-1?null:index+1;
    };
    return {overall:place('overall'),difficulty:place(run.difficulty)};
  }

  localAdminRecords(){return this.local()}
  deleteLocal(index){
    const rows=this.local();
    if(index<0||index>=rows.length)return false;
    rows.splice(index,1);
    localStorage.setItem(KEY,JSON.stringify(rows));
    return true;
  }
  clearLocal(){localStorage.removeItem(KEY)}
  exportLocal(){return this.local()}
}
