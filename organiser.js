// The browser stores signed placements and has only the public verification key.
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

export function updatePlacements(entries,{board,rank,nickname,target}){
  if(!boards.includes(board)||!Number.isInteger(rank)||rank<1||rank>10)throw Error('Invalid board or rank');
  if(nickname!==null&&(typeof nickname!=='string'||!/^[a-zA-Z0-9_-]{3,16}$/.test(nickname)))throw Error('Invalid nickname');
  const next=entries.filter(entry=>entry.board!==board||(
    entry.rank!==rank&&entry.nickname.toLowerCase()!==nickname?.toLowerCase()
  ));
  if(nickname!==null){
    const placement={board,rank,nickname};
    if(target){
      const {elapsed_ms,moves,difficulty}=target;
      const limit={easy:60000,medium:68000,tough:76000}[difficulty];
      if(!Number.isInteger(limit)||(board!=='overall'&&board!==difficulty)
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

async function request(action,body,token){
  const headers={'Content-Type':'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  const response=await fetch('/organiser/'+action,{
    method:'POST',mode:'same-origin',redirect:'error',headers,
    body:JSON.stringify(body),keepalive:action==='lock'
  });
  if(response.status===429)throw Error('Please wait 30 seconds and try again.');
  if(response.status===401)throw Error(token?'Session expired. Unlock again.':'Incorrect PIN. Try again.');
  if(response.status===500&&action==='change-pin')throw Error('Could not save the new PIN. Your current PIN still works.');
  if(!response.ok)throw Error('Organiser service unavailable.');
  return response.json();
}

export function changePin(pin,nextPin){
  return request('change-pin',{pin,nextPin});
}

export async function unlockOrganiser(pin){
  const {token}=await request('unlock',{pin});
  return {
    lock:()=>request('lock',{},token).catch(()=>{}),
    async save(change){
      const entries=await readPlacements();
      const signed=await request('save',{entries,change},token);
      if(!await verified(decode(signed.signature),payload(signed.entries)))throw Error('Invalid placement');
      localStorage.setItem(storageKey,JSON.stringify(signed));
      return signed.entries;
    }
  };
}

export function clearPlacements(){
  localStorage.removeItem(storageKey);
}
