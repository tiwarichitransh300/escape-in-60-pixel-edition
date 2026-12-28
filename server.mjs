// Local event host. Only explicit game assets are served. PIN checks and
// signing run here so the browser never receives the private signing key.
import http from 'node:http';
import {readFile,writeFile,rename,unlink} from 'node:fs/promises';
import {extname} from 'node:path';
import {promisify} from 'node:util';
import {createCipheriv,createDecipheriv,randomBytes,scrypt} from 'node:crypto';
import {createSigner,restorePlacements,updatePlacements} from './organiser.js';

const files=new Set(['index.html','style.css','main.js','game.js','maze.js','player.js',
  'audio.js','leaderboard.js','organiser.js','sounds/theme.wav','sounds/pickup.wav','sounds/escape.wav']);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.wav':'audio/wav'};
const derive=(pin,salt)=>promisify(scrypt)(pin,salt,32,{N:65536,maxmem:96*1024*1024});
const isPin=pin=>typeof pin==='string'&&/^[0-9]{6}$/.test(pin);

export async function sealKey(bytes,pin){
  if(!isPin(pin))throw Error('Expected six digits');
  const salt=randomBytes(16),iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',await derive(pin,salt),iv);
  const body=Buffer.concat([cipher.update(bytes),cipher.final()]);
  return Buffer.concat([salt,iv,cipher.getAuthTag(),body]);
}

async function openKey(vault,pin){
  const secret=await derive(pin,vault.subarray(0,16));
  const decipher=createDecipheriv('aes-256-gcm',secret,vault.subarray(16,28));
  decipher.setAuthTag(vault.subarray(28,44));
  return Buffer.concat([decipher.update(vault.subarray(44)),decipher.final()]);
}

export function createGameServer(vault,{signer=createSigner,storeVault}={}){
  let session=null,expiry,failures=0,retryAt=0,checking=false;
  const lock=()=>{clearTimeout(expiry);session=null};
  const server=http.createServer(async(req,res)=>{
    const host='127.0.0.1:'+server.address().port;
    const path=req.url.split('?')[0];
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    const send=(status,body={})=>{
      res.writeHead(status,{'Content-Type':'application/json'});
      res.end(JSON.stringify(body));
    };
    if(req.headers.host!==host)return send(403);
    const file=path.slice(1)||'index.html';
    if(['GET','HEAD'].includes(req.method)&&files.has(file)){
      try{
        const bytes=await readFile(new URL(file,import.meta.url));
        res.writeHead(200,{'Content-Type':types[extname(file)]});
        return res.end(bytes);
      }catch{return send(404)}
    }
    if(req.method!=='POST'||!path.startsWith('/organiser/'))return send(404);
    if(req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')return send(403);
    if(!vault)return send(503);
    try{
      let raw='';
      for await(const chunk of req){
        raw+=chunk;
        if(raw.length>16384)return send(413);
      }
      const body=JSON.parse(raw);
      if(path==='/organiser/unlock'||path==='/organiser/change-pin'){
        const changing=path==='/organiser/change-pin';
        if(checking||Date.now()<retryAt)return send(429);
        if(!isPin(body.pin))return send(400);
        if(changing&&(!isPin(body.nextPin)||body.nextPin===body.pin))return send(400);
        if(changing&&!storeVault)return send(503);
        checking=true;
        try{
          let bytes,sign;
          try{
            bytes=await openKey(vault,body.pin);
            sign=await signer(bytes);
          }catch{
            if(++failures>=5){failures=0;retryAt=Date.now()+30000}
            return send(retryAt>Date.now()?429:401);
          }
          failures=0;
          if(changing){
            const updated=await sealKey(bytes,body.nextPin);
            await storeVault(updated);
            vault=updated;
            lock();
            return send(200);
          }
          lock();
          session={sign,token:randomBytes(32).toString('hex'),until:Date.now()+90000};
          expiry=setTimeout(lock,90000);
          return send(200,{token:session.token});
        }catch{return send(500)}finally{checking=false}
      }
      if(!session||Date.now()>=session.until||req.headers.authorization!=='Bearer '+session.token)return send(401);
      if(path==='/organiser/lock'){lock();return send(200)}
      if(path!=='/organiser/save')return send(404);
      if(!Array.isArray(body.entries)||body.entries.length>40)return send(400);
      const entries=restorePlacements(body.entries);
      const signed=await session.sign(updatePlacements(entries,body.change));
      return send(200,signed);
    }catch{return send(400)}
  });
  server.on('close',lock);
  return server;
}

export async function openGameServer(file,signer=createSigner){
  const vault=await readFile(file).catch(()=>null);
  if(!vault)console.warn('Organiser controls unavailable. No local vault configured.');
  // Replace the encrypted file only after writing the complete new version.
  const storeVault=async data=>{
    const pending=new URL('./'+randomBytes(16).toString('hex')+'.vault',file);
    try{
      await writeFile(pending,data,{flag:'wx',mode:0o600,flush:true});
      await rename(pending,file);
    }catch(error){
      await unlink(pending).catch(()=>{});
      throw error;
    }
  };
  return createGameServer(vault,{signer,storeVault});
}

if(import.meta.main){
  const server=await openGameServer(new URL('../MLSC-Organiser.vault',import.meta.url));
  server.listen(8060,'127.0.0.1',()=>console.log('Game ready at http://127.0.0.1:8060/'));
}
