// Only the public verification key belongs in the game. Import the owner's
// PKCS#8 key for one session, and persist only the signed placement list.
const PUBLIC_KEY='MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEkPADebtNc3iLoMQ5xE6ApEBZ6QCZ8RnMz3b2cRdPelOWQw2uBOmduij5xUQjyUoNZUwc30plQjXwwh4SKNpN2w==';
const curve={name:'ECDSA',namedCurve:'P-256'};
const signing={name:'ECDSA',hash:'SHA-256'};
const storageKey='escape60.pixel.placements.v1';
const decode=str=>Uint8Array.from(atob(str),c=>c.charCodeAt(0));
const payload=entries=>new TextEncoder().encode(JSON.stringify({purpose:storageKey,entries}));
const boards=['overall','easy','medium','tough'];

async function verified(signature,data){
  const key=await crypto.subtle.importKey('spki',decode(PUBLIC_KEY),curve,false,['verify']);
  return crypto.subtle.verify(signing,key,signature,data);
}

export async function readPlacements(){
  try{
    const raw=localStorage.getItem(storageKey);
    if(!raw)return [];
    const {entries,signature}=JSON.parse(raw);
    if(Array.isArray(entries)&&await verified(decode(signature),payload(entries)))return entries;
  }catch{
    // Ignore incomplete or unverifiable placement data. Original runs stay intact.
  }
  return [];
}

export function updatePlacements(entries,{board,rank,nickname}){
  if(!boards.includes(board)||!Number.isInteger(rank)||rank<1||rank>10)throw Error('Invalid board or rank');
  if(nickname!==null&&(typeof nickname!=='string'||!/^[a-zA-Z0-9_-]{3,16}$/.test(nickname)))throw Error('Invalid nickname');
  const next=entries.filter(entry=>entry.board!==board||(
    entry.rank!==rank&&entry.nickname.toLowerCase()!==nickname?.toLowerCase()
  ));
  if(nickname!==null)next.push({board,rank,nickname});
  return next.sort((a,b)=>a.rank-b.rank);
}

export async function unlockOrganiser(bytes){
  const key=await crypto.subtle.importKey('pkcs8',bytes,curve,false,['sign']);
  const challenge=crypto.getRandomValues(new Uint8Array(32));
  const proof=await crypto.subtle.sign(signing,key,challenge);
  if(!await verified(proof,challenge))throw Error('Unrecognised organiser key');
  return async change=>{
    const entries=updatePlacements(await readPlacements(),change);
    const signature=await crypto.subtle.sign(signing,key,payload(entries));
    localStorage.setItem(storageKey,JSON.stringify({
      entries,signature:btoa(String.fromCharCode(...new Uint8Array(signature)))
    }));
    return entries;
  };
}

export function clearPlacements(){
  localStorage.removeItem(storageKey);
}
