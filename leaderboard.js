const KEY='escape60.pixel.records.v1';
export class Leaderboard{
 constructor(){this.url=window.ESCAPE60_SUPABASE_URL||'';this.anon=window.ESCAPE60_SUPABASE_ANON_KEY||'';this.remote=!!(this.url&&this.anon);}
 async getTop(){if(this.remote){try{const r=await fetch(`${this.url}/rest/v1/runs?select=nickname,character,elapsed_ms,moves&completed=eq.true&order=elapsed_ms.asc,moves.asc&limit=10`,{headers:{apikey:this.anon,Authorization:`Bearer ${this.anon}`}});if(!r.ok)throw Error('Leaderboard unavailable');return await r.json()}catch(e){console.warn(e)}}return this.local().slice(0,10)}
 local(){try{return JSON.parse(localStorage.getItem(KEY)||'[]')}catch{return []}}
 async submit(run){if(this.remote){try{const r=await fetch(`${this.url}/functions/v1/submit-run`,{method:'POST',headers:{apikey:this.anon,Authorization:`Bearer ${this.anon}`,'Content-Type':'application/json'},body:JSON.stringify({nickname:run.nickname,character:run.character,elapsed_ms:Math.round(run.elapsedMs),moves:run.moves})});if(!r.ok)throw Error('Remote score submission failed');return 'global'}catch(e){console.warn(e)}}const records=this.local();records.push({nickname:run.nickname,character:run.character,elapsed_ms:run.elapsedMs,moves:run.moves,completed:true,created_at:new Date().toISOString()});records.sort((a,b)=>a.elapsed_ms-b.elapsed_ms||a.moves-b.moves);localStorage.setItem(KEY,JSON.stringify(records.slice(0,100)));return 'local'}
 async rank(run){const list=await this.getTop();const idx=list.findIndex(r=>r.nickname===run.nickname&&r.elapsed_ms===run.elapsedMs&&r.moves===run.moves);return idx<0?null:idx+1}
 mode(){return this.remote?'SUPABASE CONFIGURED':'LOCAL DEMO'}
 localAdminRecords(){return this.local()}
 deleteLocal(index){const rows=this.local();if(index<0||index>=rows.length)return false;rows.splice(index,1);localStorage.setItem(KEY,JSON.stringify(rows));return true}
 clearLocal(){localStorage.removeItem(KEY)}
 exportLocal(){return this.local()}
}
