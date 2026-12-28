import {EMOJI} from './game.js';

// The browser stores signed placements and has only the public verification key.
const PUBLIC_KEY='MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEkPADebtNc3iLoMQ5xE6ApEBZ6QCZ8RnMz3b2cRdPelOWQw2uBOmduij5xUQjyUoNZUwc30plQjXwwh4SKNpN2w==';
const curve={name:'ECDSA',namedCurve:'P-256'};
const signing={name:'ECDSA',hash:'SHA-256'};
const storageKey='escape60.pixel.placements.v1';
const decode=str=>Uint8Array.from(atob(str),c=>c.charCodeAt(0));
const payload=entries=>new TextEncoder().encode(JSON.stringify({purpose:storageKey,entries}));
const boards=['overall','easy','medium','tough'];

const HOSTED_KEY='MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE/R7et5DSa6stcQlRCa9+dWf5fMJNOOtppJDNlcqc4F9aMoDH3J/DlWEEfk6+IeZoWnszl/0YbSuziQBvgiAO/Q==';
const HOSTED_SERVICE='https://escape60-event-verifier.givingwoodpecker32.chatgpt.site/';
export function organiserMode(url){
  if(url.protocol==='http:'&&url.hostname==='127.0.0.1')return 'local';
  if(url.origin==='https://tiwarichitransh300.github.io'&&
    /^\/escape-in-60-pixel-edition\/(index\.html)?$/.test(url.pathname))return 'hosted';
  return null;
}

async function fingerprint(entries){
  const digest=await crypto.subtle.digest('SHA-256',payload(entries));
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}

async function validPlacements({entries,signature},mode){
  if(!Array.isArray(entries))return false;
  if(mode==='hosted'){
    const data=new TextEncoder().encode('escape60/placements/v1/'+await fingerprint(entries));
    return verified(decode(signature),data,HOSTED_KEY);
  }
  return verified(decode(signature),payload(entries));
}

async function verified(signature,data,publicKey=PUBLIC_KEY){
  const key=await crypto.subtle.importKey('spki',decode(publicKey),curve,false,['verify']);
  return crypto.subtle.verify(signing,key,signature,data);
}

export async function readPlacements(){
  try{
    const raw=localStorage.getItem(storageKey);
    if(!raw)return [];
    const {entries,signature}=JSON.parse(raw);
    if(await validPlacements({entries,signature},organiserMode(globalThis.location||{})))return entries;
  }catch{
    // Ignore incomplete or unverifiable placement data. Original runs stay intact.
  }
  return [];
}

export function updatePlacements(entries,change){
  return applyPlacement(entries,change,60000);
}

// Revalidate previously saved entries with the old limits when the local
// server re-signs a board. A new edit always uses the fixed 60-second limit.
export function restorePlacements(entries){
  const previousLimits={easy:60000,medium:68000,tough:76000};
  return entries.reduce((list,entry)=>applyPlacement(list,entry,
    previousLimits[entry.target?.difficulty]??60000),[]);
}

function applyPlacement(entries,{board,rank,nickname,character,target},limit){
  if(!boards.includes(board)||!Number.isInteger(rank)||rank<1||rank>10)throw Error('Invalid board or rank');
  if(nickname!==null&&(typeof nickname!=='string'||!/^[a-zA-Z0-9_-]{3,16}$/.test(nickname)))throw Error('Invalid nickname');
  const next=entries.filter(entry=>entry.board!==board||(
    entry.rank!==rank&&entry.nickname.toLowerCase()!==nickname?.toLowerCase()
  ));
  if(nickname!==null){
    const placement={board,rank,nickname};
    if(character!==undefined){
      if(typeof character!=='string'||!Object.hasOwn(EMOJI,character))throw Error('Invalid character');
      placement.character=character;
    }
    if(target){
      const {elapsed_ms,moves,difficulty}=target;
      if(!['easy','medium','tough'].includes(difficulty)||(board!=='overall'&&board!==difficulty)
        ||!Number.isInteger(elapsed_ms)||elapsed_ms<10||elapsed_ms>limit
        ||!Number.isInteger(moves)||moves<1||moves>500)throw Error('Invalid target');
      placement.target={difficulty,elapsed_ms,moves};
    }
    next.push(placement);
  }
  return next.sort((a,b)=>a.rank-b.rank);
}

// The local host calls this with the decrypted key after a successful PIN check.
export async function createSigner(bytes){
  const key=await crypto.subtle.importKey('pkcs8',bytes,curve,false,['sign']);
  const challenge=crypto.getRandomValues(new Uint8Array(32));
  const proof=await crypto.subtle.sign(signing,key,challenge);
  if(!await verified(proof,challenge))throw Error('Unrecognised organiser key');
  return async entries=>{
    const signature=await crypto.subtle.sign(signing,key,payload(entries));
    return {entries,signature:btoa(String.fromCharCode(...new Uint8Array(signature)))};
  };
}

async function request(mode,action,body,token){
  if(!mode)throw Error('Organiser access is unavailable here.');
  const hosted=mode==='hosted';
  const headers={'Content-Type':hosted?'text/plain':'application/json'};
  if(token&&!hosted)headers.Authorization='Bearer '+token;
  let response;
  try{
    response=await fetch((hosted?HOSTED_SERVICE:'/organiser/')+action,{
      method:'POST',mode:hosted?'cors':'same-origin',redirect:'error',headers,
      credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',
      body:JSON.stringify(hosted?{...body,token}:body),keepalive:action==='lock',
      signal:AbortSignal.timeout(15000)
    });
  }catch{
    throw Error('Cannot reach the organiser service. Check your connection and try again.');
  }
  if(response.status===429)throw Error('Please wait 30 seconds and try again.');
  if(response.status===401)throw Error(token?'Session expired. Unlock again.':'Incorrect PIN. Try again.');
  if(response.status===500&&action==='change-pin')throw Error('Could not save the new PIN. Your current PIN still works.');
  if(!response.ok)throw Error('Organiser service unavailable.');
  return response.json();
}

export function changePin(pin,nextPin){
  return request(organiserMode(location),'change-pin',{pin,nextPin});
}

export async function unlockOrganiser(pin){
  const mode=organiserMode(location);
  const {token}=await request(mode,'unlock',{pin});
  if(!token||typeof token!=='string')throw Error('Invalid organiser session.');
  return {
    lock:()=>request(mode,'lock',{},token).catch(()=>{}),
    async save(change){
      const entries=await readPlacements();
      const next=updatePlacements(entries,change);
      // The hosted service signs a digest. Player data stays in this browser.
      const signed=mode==='hosted'
        ?{entries:next,...await request(mode,'save',{digest:await fingerprint(next)},token)}
        :await request(mode,'save',{entries,change},token);
      if(!await validPlacements(signed,mode))throw Error('Invalid placement');
      localStorage.setItem(storageKey,JSON.stringify(signed));
      return signed.entries;
    }
  };
}

export function clearPlacements(){
  localStorage.removeItem(storageKey);
}
