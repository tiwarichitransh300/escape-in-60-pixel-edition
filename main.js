import {unlockOrganiser,readPlacements} from './organiser.js';
import {Game,EMOJI,DIFFICULTIES} from './game.js';import {AudioFX} from './audio.js';import {Leaderboard,topPlayers} from './leaderboard.js';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];const audio=new AudioFX(),leaderboard=new Leaderboard();let selected='orb',game=null,lastRun=null,toastTimer;
const characters=[['orb','NEON ORB'],['basket','BASKETBALL'],['football','FOOTBALL'],['smiley','SMILEY'],['robot','ROBOT'],['ufo','UFO'],['custom','GLOW ORB']];
function screen(id){$$('.screen').forEach(s=>s.classList.toggle('active',s.id===id));window.scrollTo({top:0,behavior:'smooth'})}
function toast(msg){const el=$('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2300)}
function renderCharacters(){const grid=$('#characterGrid');grid.innerHTML=characters.map(([id,name])=>`<button class="character-option ${id===selected?'selected':''}" data-character="${id}" aria-pressed="${id===selected}"><span class="avatar">${EMOJI[id]}</span><small>${name}</small></button>`).join('');grid.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{selected=b.dataset.character;renderCharacters();$('#selectedPreview').textContent=EMOJI[selected];$('#selectedName').textContent=characters.find(c=>c[0]===selected)[1]}))}
function startSetup(){audio.prepare();screen('setup');$('#nickname').focus()}
const selectedDifficulty=()=>$('input[name="difficulty"]:checked').value;
function showBonusHint(){
  const mode=selectedDifficulty();
  const {bonuses}=DIFFICULTIES[mode];
  $('#mazeSize').textContent=mode==='tough'?'21 × 21 MAZE':'19 × 19 MAZE';
  const rewards=bonuses.filter(seconds=>seconds>0);
  let hint='60 seconds to escape. No time bonuses.';
  if(rewards.length===1)hint=`Deep detour. +${rewards[0]}s on the first key only.`;
  if(rewards.length>1)hint='Low light. Two detours. '+rewards.map(s=>`+${s}s`).join(', ')+' in pickup order.';
  $('#bonusHint').textContent=hint;
}
$$('input[name="difficulty"]').forEach(input=>input.addEventListener('change',showBonusHint));
showBonusHint();

let bonusTimer;
function startGame(){
  const name=$('#nickname').value.trim();
  if(!/^[a-zA-Z0-9_-]{3,16}$/.test(name)){
    toast('Use 3–16 letters, numbers, _ or -.');
    $('#nickname').focus();
    return;
  }
  const difficulty=selectedDifficulty();
  const {label,bonuses}=DIFFICULTIES[difficulty];
  $('#gameNickname').textContent=name.toUpperCase();
  $('#gameAvatar').textContent=EMOJI[selected];
  $('#legendRunner').textContent=EMOJI[selected];
  $('#gameDifficulty').textContent=label.toUpperCase();
  $('#keyObjective').textContent=bonuses.length===1?'Collect 1 key':`Collect all ${bonuses.length} keys`;
  clearTimeout(bonusTimer);
  $('#timeBonus').textContent='';
  screen('game');
  game?.destroy();
  game=new Game({canvas:$('#mazeCanvas'),audio,onUpdate:updateHud,onEnd:finishRun});
  game.start(name,selected,difficulty);
  $('#mazeSeed').textContent=`RUN - ${game.runId}`;
}
function updateHud({time,moves,keysCollected,requiredKeys,unlocked,bonusSeconds}){
  $('#timer').innerHTML=`${Math.max(0,time).toFixed(1)}<span>s</span>`;
  $('#timer').classList.toggle('danger',time<15);
  $('#moveCount').textContent=String(moves).padStart(3,'0');
  const progress=`${keysCollected}/${requiredKeys}`;
  if($('#keyStatus').textContent!==progress){
    $('#keyStatus').textContent=progress;
    $('#exitStatus').textContent=unlocked?'EXIT OPEN':'EXIT LOCKED';
    $('#exitStatus').className=unlocked?'status-open':'status-locked';
    $('#objective1').className=unlocked?'done':'active';
    $('#objective2').className=unlocked?'done':'';
    $('#objective3').className=unlocked?'active':'';
  }
  if(bonusSeconds){
    clearTimeout(bonusTimer);
    $('#timeBonus').textContent=`+${bonusSeconds}s`;
    bonusTimer=setTimeout(()=>$('#timeBonus').textContent='',1800);
  }
}
async function finishRun(run){
  lastRun=run;
  screen('result');
  const time=(run.elapsedMs/1000).toFixed(1);
  $('#resultEmblem').textContent=run.won?'✦':'⌛';
  $('#resultEyebrow').textContent=`${DIFFICULTIES[run.difficulty].label.toUpperCase()} · ${run.won?'MISSION COMPLETE':'TIME EXPIRED'}`;
  $('#resultTitle').innerHTML=run.won?'YOU<br><span>ESCAPED.</span>':'TIME<br><span>IS UP.</span>';
  $('#resultMessage').textContent=run.won?'The maze didn’t stand a chance.':'The exit was out there. Take another shot.';
  $('#resultTime').textContent=`${time}s`;
  $('#resultMoves').textContent=String(run.moves).padStart(3,'0');
  $('#resultScore').textContent=run.won?String(Math.round(run.remainingMs)):'-';
  if(!run.won){
    $('#rankNote').textContent='Only successful escapes qualify for the leaderboard.';
    return;
  }
  $('#rankNote').textContent='Saving your escape…';
  try{
    const source=await leaderboard.submit(run);
    const ranks=await leaderboard.ranks(run,source);
    if(lastRun!==run)return;
    const label=source==='global'?'GLOBAL':'LOCAL';
    const personal=[];
    if(ranks?.overall)personal.push(`Overall #${ranks.overall}`);
    if(ranks?.difficulty)personal.push(`${DIFFICULTIES[run.difficulty].label} #${ranks.difficulty}`);
    $('#rankNote').textContent=personal.length
      ? `${label} · Your best ranks · ${personal.join(' · ')}`
      : `Escape saved to the ${label.toLowerCase()} leaderboard.`;
  }catch{
    if(lastRun===run)$('#rankNote').textContent='Could not save your escape. Check browser storage.';
  }
}

let activeBoard='overall',boardRecords=[],boardPlacements=[],scoreRequest=0;
$('#resultBoard').addEventListener('click',renderLeaderboard);
$$('[data-board]').forEach(button=>button.addEventListener('click',()=>{
  activeBoard=button.dataset.board;
  drawScores();
}));

async function renderLeaderboard(){
  activeBoard='overall';
  screen('leaderboard');
  await refreshScores();
}

// Round integer milliseconds to the nearest 10 ms for display only.
const displayTime=ms=>(Math.round(ms/10)/100).toFixed(2)+'s';

window.addEventListener('storage',()=>{
  if($('#leaderboard').classList.contains('active'))refreshScores();
});

async function refreshScores(){
  const request=++scoreRequest;
  boardRecords=[];
  boardPlacements=[];
  drawScores();
  $('#leaderRows').innerHTML='<tr><td class="empty-row" colspan="5">Loading scores…</td></tr>';
  $('#resetLeaderboard').hidden=leaderboard.remote;
  $('#earlierScores').hidden=true;
  const {source,records,placements=[]}=await leaderboard.scores();
  if(request!==scoreRequest)return;
  boardRecords=records;
  boardPlacements=placements;
  $('#leaderMode').textContent=source==='global'?'GLOBAL RANKING':'LOCAL DEMO';
  $('#leaderDisclaimer').textContent=source==='global'?'Shared leaderboard · Top 10 players'
    : leaderboard.remote?'Shared ranking unavailable. Showing scores from this browser.'
    : 'Top 10 players · Saved in this browser only';
  const earlier=records.filter(r=>r.completed&&!r.difficulty);
  $('#earlierScores').hidden=!earlier.length;
  $('#earlierScores').open=false;
  $('#earlierRows').innerHTML=earlier.map(r=>
    `<li>${escapeHtml(r.nickname)} · ${displayTime(r.elapsed_ms)} · ${Number(r.moves)} moves</li>`
  ).join('');
  $('#resetLeaderboard').disabled=!records.length&&!placements.length;
  drawScores();
}

function drawScores(){
  const rows=topPlayers(boardRecords,activeBoard,boardPlacements);
  for(const button of $$('[data-board]')){
    button.setAttribute('aria-pressed',String(button.dataset.board===activeBoard));
  }
  $('#rankingRule').textContent=activeBoard==='overall'
    ? 'Tough ranks above Medium, then Easy. Fastest time wins within each mode. Fewer moves break ties.'
    : `Best ${DIFFICULTIES[activeBoard].label} escape per player. Fastest time wins. Fewer moves break ties.`;
  $('#leaderRows').innerHTML=rows.length?rows.map(r=>`
    <tr>
      <td class="${r.rank<=3?'rank-medal':''}">${String(r.rank).padStart(2,'0')}</td>
      <td><span class="board-avatar">${EMOJI[r.character]||''}</span>${escapeHtml(r.nickname)}${r.manual?'<small class="manual-tag">Manual</small>':''}</td>
      <td><span class="board-mode ${r.difficulty}">${DIFFICULTIES[r.difficulty]?.label||'Overall'}</span></td>
      <td>${r.elapsed_ms==null?'-':displayTime(r.elapsed_ms)}</td>
      <td>${r.moves==null?'-':Number(r.moves)}</td>
    </tr>`).join(''):'<tr><td colspan="5" class="empty-row">No escapes yet. Be the first.</td></tr>';
}

const resetDialog=$('#resetDialog');
const resetDescription=$('#resetDescription').textContent;
$('#resetLeaderboard').addEventListener('click',()=>{
  $('#resetDescription').textContent=resetDescription+(boardPlacements.length?' Organiser key required for manual placements.':'');
  resetDialog.showModal();
});
$('#cancelReset').addEventListener('click',()=>resetDialog.close());
$('#confirmReset').addEventListener('click',async()=>{
  if(leaderboard.remote||!resetDialog.open)return;
  if(boardPlacements.length){
    const authorised=await requestKey();
    if(!authorised||!resetDialog.open)return;
  }
  try{
    leaderboard.clearLocal();
  }catch{
    resetDialog.close();
    $('#leaderDisclaimer').textContent='Could not clear scores. Check your browser storage settings.';
    return;
  }
  resetDialog.close();
  await refreshScores();
  $('#leaderDisclaimer').textContent='Leaderboard reset. All scores in this browser have been cleared.';
  $('#leaderPlay').focus();
});
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
$('#playBtn').addEventListener('click',startSetup);$('#howBtn').addEventListener('click',()=>$('#howModal').classList.add('open'));$('#closeHow').addEventListener('click',()=>$('#howModal').classList.remove('open'));$('#gotIt').addEventListener('click',()=>{$('#howModal').classList.remove('open');startSetup()});$('#leaderBtn').addEventListener('click',renderLeaderboard);$('#leaderPlay').addEventListener('click',startSetup);$('#startBtn').addEventListener('click',startGame);$('#nickname').addEventListener('keydown',e=>{if(e.key==='Enter')startGame()});$('#quitBtn').addEventListener('click',()=>{if(game){game.destroy();game=null}screen('home')});$('#againBtn').addEventListener('click',startSetup);$('#homeBtn').addEventListener('click',()=>screen('home'));$$('[data-screen]').forEach(b=>b.addEventListener('click',()=>screen(b.dataset.screen)));
$('#musicToggle').addEventListener('click',event=>{
  audio.setMusicEnabled(!audio.musicEnabled);
  event.currentTarget.textContent=audio.musicEnabled?'MUSIC ON':'MUSIC OFF';
  event.currentTarget.setAttribute('aria-pressed',String(audio.musicEnabled));
});
function toggleSound(){audio.setEnabled(!audio.enabled);const label=audio.enabled?'♫':'♪';$('#soundToggle').textContent=label;$('#gameSound').textContent=label;toast(audio.enabled?'Sound on':'Sound muted')}$('#soundToggle').addEventListener('click',toggleSound);$('#gameSound').addEventListener('click',toggleSound);
const directions={ArrowUp:[0,-1],w:[0,-1],W:[0,-1],ArrowDown:[0,1],s:[0,1],S:[0,1],ArrowLeft:[-1,0],a:[-1,0],A:[-1,0],ArrowRight:[1,0],d:[1,0],D:[1,0]};window.addEventListener('keydown',e=>{if(!game?.active)return;const dir=directions[e.key];if(dir){e.preventDefault();game.move(...dir)}});
renderCharacters();$('#selectedPreview').textContent=EMOJI[selected];

// Mobile hold-to-move and swipe navigation.
const mobileDirs={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
$$('.mobile-controls button').forEach(btn=>{
 let repeat=null;
 const dir=()=>mobileDirs[btn.dataset.dir];
 const stop=()=>{if(repeat)clearInterval(repeat);repeat=null};
 btn.addEventListener('pointerdown',e=>{e.preventDefault();btn.setPointerCapture?.(e.pointerId);if(game?.active){game.move(...dir());repeat=setInterval(()=>{if(game?.active)game.move(...dir());else stop()},145)}});
 ['pointerup','pointercancel','lostpointercapture'].forEach(ev=>btn.addEventListener(ev,stop));
});
let swipeStart=null;
$('#mazeCanvas').addEventListener('pointerdown',e=>{swipeStart={x:e.clientX,y:e.clientY};});
$('#mazeCanvas').addEventListener('pointerup',e=>{if(!swipeStart||!game?.active)return;const dx=e.clientX-swipeStart.x,dy=e.clientY-swipeStart.y;swipeStart=null;if(Math.max(Math.abs(dx),Math.abs(dy))<18)return;if(Math.abs(dx)>Math.abs(dy))game.move(dx>0?1:-1,0);else game.move(0,dy>0?1:-1)});

// A normal click has no effect. The gesture reveals a file chooser only.
const admin=$('#adminModal');
const fileInput=$('#ownerFile');
let savePlacement=null,expiry,presses=0,firstPress=0;

async function requestKey(){
  try{
    const file=await new Promise(resolve=>{
      fileInput.oncancel=()=>resolve(null);
      fileInput.onchange=()=>resolve(fileInput.files[0]);
      fileInput.click();
    });
    if(!file)return null;
    if(file.size>1024)throw Error();
    return await unlockOrganiser(await file.arrayBuffer());
  }catch{
    alert('This key cannot unlock the local leaderboard.');
    return null;
  }finally{
    fileInput.oncancel=null;
    fileInput.onchange=null;
    fileInput.value='';
  }
}

$('#editionMark').addEventListener('click',async()=>{
  if(game?.active||leaderboard.remote||admin.open)return;
  const now=performance.now();
  if(!presses||now-firstPress>2000){presses=0;firstPress=now}
  if(++presses<5)return;
  presses=0;
  const signer=await requestKey();
  if(!signer||game?.active||document.hidden)return;
  savePlacement=signer;
  $('#placementForm').reset();
  $('#placementBoard').value=$('#leaderboard').classList.contains('active')?activeBoard:'tough';
  $('#adminMessage').textContent='';
  $('#adminHistory').open=false;
  admin.showModal();
  expiry=setTimeout(()=>admin.close(),90000);
  renderAdmin();
});

$('#closeAdmin').addEventListener('click',()=>admin.close());
document.addEventListener('visibilitychange',()=>{if(document.hidden&&admin.open)admin.close()});
admin.addEventListener('close',()=>{
  savePlacement=null;
  clearTimeout(expiry);
  $('#placementForm').reset();
  $('#adminRecords').replaceChildren();
  $('#placementList').replaceChildren();
  if($('#leaderboard').classList.contains('active'))refreshScores();
});

let currentPlacements=[];
function describePlacement(){
  const board=$('#placementBoard').value,rank=$('#placementRank').valueAsNumber;
  const existing=currentPlacements.find(entry=>entry.board===board&&entry.rank===rank);
  $('#placementInfo').textContent=existing
    ? `Replaces ${existing.nickname} at #${rank}. Other results stay saved.`
    : 'Existing players move down a place. No score is deleted.';
}

async function renderAdmin(){
  currentPlacements=await readPlacements();
  if(!savePlacement||!admin.open)return;
  describePlacement();
  $('#placementList').innerHTML=currentPlacements.map((entry,i)=>`
    <div class="admin-record"><span>${entry.board.toUpperCase()} #${entry.rank} · ${escapeHtml(entry.nickname)}</span>
    <button data-remove="${i}" type="button">REMOVE</button></div>`).join('');
  const rows=leaderboard.localAdminRecords();
  $('#adminSummary').textContent=`Manage recorded runs (${rows.length})`;
  $('#adminRecords').innerHTML=rows.map((r,i)=>`
    <div class="admin-record"><span><b>${escapeHtml(r.nickname)}</b><br>
      ${displayTime(r.elapsed_ms)} · ${escapeHtml(r.difficulty||'Unclassified')} · ${Number(r.moves)} moves · ${escapeHtml(r.character||'orb')}</span>
      <button data-delete-record="${i}" type="button">DELETE</button></div>`).join('');
}

async function applyPlacement(change){
  if(!savePlacement||!admin.open)return;
  try{
    await savePlacement(change);
    $('#adminMessage').textContent=change.nickname?'Placement saved.':'Placement removed.';
    $('#placementName').value='';
    await renderAdmin();
  }catch{
    $('#adminMessage').textContent='Could not save the placement. Check the nickname, rank and browser storage.';
  }
}

$('#placementBoard').addEventListener('change',describePlacement);
$('#placementRank').addEventListener('input',describePlacement);
$('#placementForm').addEventListener('submit',event=>{
  event.preventDefault();
  applyPlacement({
    board:$('#placementBoard').value,
    rank:$('#placementRank').valueAsNumber,
    nickname:$('#placementName').value.trim()
  });
});
$('#placementList').addEventListener('click',event=>{
  const entry=currentPlacements[event.target.dataset.remove];
  if(entry)applyPlacement({...entry,nickname:null});
});
$('#adminRecords').addEventListener('click',event=>{
  const index=event.target.dataset.deleteRecord;
  if(savePlacement&&admin.open&&index!==undefined&&confirm('Delete this local score?')){
    leaderboard.deleteLocal(Number(index));
    renderAdmin();
  }
});
$('#resetRecords').addEventListener('click',()=>{
  if(savePlacement&&admin.open&&confirm('Clear all local scores and manual placements?')){
    leaderboard.clearLocal();
    $('#adminMessage').textContent='Local leaderboard cleared.';
    renderAdmin();
  }
});
$('#exportRecords').addEventListener('click',()=>{if(!savePlacement||!admin.open)return;const rows=leaderboard.exportLocal();const csv=['nickname,character,difficulty,elapsed_ms,moves,created_at',...rows.map(r=>[r.nickname,r.character,r.difficulty,r.elapsed_ms,r.moves,r.created_at].map(v=>`"${String(v??'').replaceAll('"','""')}"`).join(','))].join('\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));const a=document.createElement('a');a.href=url;a.download='escape-in-60-local-leaderboard.csv';a.click();URL.revokeObjectURL(url)});
