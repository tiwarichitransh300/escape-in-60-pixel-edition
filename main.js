import {changePin,unlockOrganiser,readPlacements,organiserMode} from './organiser.js';
import {ROUTES} from './maze.js';
import {Game,EMOJI,DIFFICULTIES} from './game.js';import {AudioFX} from './audio.js';import {Leaderboard,topPlayers} from './leaderboard.js';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];const audio=new AudioFX(),leaderboard=new Leaderboard();let selected='orb',game=null,lastRun=null,toastTimer;
const characters=[['orb','NEON ORB'],['basket','BASKETBALL'],['football','FOOTBALL'],['smiley','SMILEY'],['robot','ROBOT'],['ufo','UFO'],['custom','GLOW ORB']];
function screen(id){$$('.screen').forEach(s=>s.classList.toggle('active',s.id===id));window.scrollTo({top:0,behavior:'smooth'})}
function toast(msg){const el=$('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2300)}
function renderCharacters(){const grid=$('#characterGrid');grid.innerHTML=characters.map(([id,name])=>`<button class="character-option ${id===selected?'selected':''}" data-character="${id}" aria-pressed="${id===selected}"><span class="avatar">${EMOJI[id]}</span><small>${name}</small></button>`).join('');grid.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{selected=b.dataset.character;renderCharacters();$('#selectedPreview').textContent=EMOJI[selected];$('#selectedName').textContent=characters.find(c=>c[0]===selected)[1]}))}
function startSetup(){audio.prepare();screen('setup');$('#nickname').focus()}
const selectedDifficulty=()=>$('input[name="difficulty"]:checked').value;
function showDifficulty(){
  const mode=selectedDifficulty();
  const {size}=ROUTES[DIFFICULTIES[mode].keys];
  $('#mazeSize').textContent=`${size} × ${size} MAZE`;
  const hint={
    easy:'One key. Follow the green bolts to speed up.',
    medium:'Two keys. Dodge red enemies to stay fast.',
    tough:'Three keys. Steer through dim corridors.'
  };
  $('#modeHint').textContent=hint[mode]+' 60 seconds.';
}
$$('input[name="difficulty"]').forEach(input=>input.addEventListener('change',showDifficulty));
showDifficulty();

function startGame(){
  const name=$('#nickname').value.trim();
  if(!/^[a-zA-Z0-9_-]{3,16}$/.test(name)){
    toast('Use 3–16 letters, numbers, _ or -.');
    $('#nickname').focus();
    return;
  }
  const difficulty=selectedDifficulty();
  const {label,keys}=DIFFICULTIES[difficulty];
  $('#gameNickname').textContent=name.toUpperCase();
  $('#gameAvatar').textContent=EMOJI[selected];
  $('#legendRunner').textContent=EMOJI[selected];
  $('#gameDifficulty').textContent=label.toUpperCase();
  $('#keyObjective').textContent=keys===1?'Collect 1 key':`Collect all ${keys} keys`;

  screen('game');
  game?.destroy();
  game=new Game({canvas:$('#mazeCanvas'),audio,onUpdate:updateHud,onEnd:finishRun});
  game.start(name,selected,difficulty);
  $('#mazeSeed').textContent=`RUN - ${game.runId}`;
}
function updateHud({time,moves,keysCollected,requiredKeys,unlocked,effect,speed,effectSeconds}){
  const seconds=time.toFixed(1);
  if($('#timer').firstChild.nodeValue!==seconds)$('#timer').firstChild.nodeValue=seconds;
  $('#timer').classList.toggle('danger',time<=20);
  const steps=String(moves).padStart(3,'0');
  if($('#moveCount').textContent!==steps)$('#moveCount').textContent=steps;
  const progress=`${keysCollected}/${requiredKeys}`;
  if($('#keyStatus').textContent!==progress){
    $('#keyStatus').textContent=progress;
    $('#exitStatus').textContent=unlocked?'GATE OPEN':'GATE HIDDEN';
    $('#exitStatus').className=unlocked?'status-open':'status-locked';
    $('#objective1').className=unlocked?'done':'active';
    $('#objective2').className=unlocked?'done':'';
    $('#objective3').className=unlocked?'active':'';
  }
  const status=$('#speedStatus');
  const message=effect?`${effect==='boost'?'BOOST':'SLOW'} ${speed}× · ${effectSeconds}s`:'SPEED 1×';
  if(status.textContent!==message){
    status.textContent=message;
    status.className=effect||'';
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
  $('#resetLeaderboard').disabled=true;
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
      <td><span class="board-avatar">${EMOJI[r.character]||''}</span>${escapeHtml(r.nickname)}${r.manual&&!r.challenge?'<small class="manual-tag">Manual</small>':''}</td>
      <td><span class="board-mode ${r.difficulty}">${DIFFICULTIES[r.difficulty]?.label||'Overall'}</span></td>
      <td>${r.elapsed_ms==null?'-':displayTime(r.elapsed_ms)}</td>
      <td>${r.moves==null?'-':Number(r.moves)}</td>
    </tr>`).join(''):'<tr><td colspan="5" class="empty-row">No escapes yet. Be the first.</td></tr>';
}

const resetDialog=$('#resetDialog');
const resetDescription=$('#resetDescription').textContent;
$('#resetLeaderboard').addEventListener('click',()=>{
  $('#resetDescription').textContent=resetDescription+(boardPlacements.length?' Organiser PIN required for manual placements.':'');
  resetDialog.showModal();
});
$('#cancelReset').addEventListener('click',()=>resetDialog.close());
$('#confirmReset').addEventListener('click',async()=>{
  if(leaderboard.remote||!resetDialog.open)return;
  if((await readPlacements()).length){
    const authorised=await requestPin();
    authorised?.lock();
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
const directions={ArrowUp:[0,-1],w:[0,-1],W:[0,-1],ArrowDown:[0,1],s:[0,1],S:[0,1],ArrowLeft:[-1,0],a:[-1,0],A:[-1,0],ArrowRight:[1,0],d:[1,0],D:[1,0]};window.addEventListener('keydown',e=>{if(!game?.active)return;const dir=directions[e.key];if(dir){e.preventDefault();if(!e.repeat)game.move(...dir)}});
renderCharacters();$('#selectedPreview').textContent=EMOJI[selected];

// One tap or swipe sets a heading. The game clock drives movement.
const mobileDirs={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
$$('.mobile-controls button').forEach(btn=>{
 btn.addEventListener('pointerdown',e=>{
   e.preventDefault();
   if(game?.active)game.move(...mobileDirs[btn.dataset.dir]);
 });
});
let swipeStart=null;
$('#mazeCanvas').addEventListener('pointercancel',()=>{swipeStart=null});
$('#mazeCanvas').addEventListener('pointerdown',e=>{swipeStart={x:e.clientX,y:e.clientY};});
$('#mazeCanvas').addEventListener('pointerup',e=>{if(!swipeStart||!game?.active)return;const dx=e.clientX-swipeStart.x,dy=e.clientY-swipeStart.y;swipeStart=null;if(Math.max(Math.abs(dx),Math.abs(dy))<18)return;if(Math.abs(dx)>Math.abs(dy))game.move(dx>0?1:-1,0);else game.move(0,dy>0?1:-1)});

// Only five taps within two seconds reveal the PIN form.
const admin=$('#adminModal'),pinDialog=$('#pinDialog'),pinInput=$('#ownerPin');
let session=null,expiry,presses=0,firstPress=0;

function requestPin(){
  const mode=organiserMode(location);
  if(!mode){
    toast('Open the official game link to use organiser tools.');
    return Promise.resolve(null);
  }
  return new Promise(resolve=>{
    const form=$('#pinForm'),status=$('#pinStatus'),submit=$('#pinUnlock');
    const toggle=$('#changePin'),next=$('#newPin'),repeat=$('#repeatPin');
    let authorised=null,cancelled=false,changing=false;
    function message(text,style=''){
      status.textContent=text;
      status.className=style;
    }
    function showChange(value){
      changing=value;
      form.reset();
      $('#currentLabel').hidden=$('#newPinFields').hidden=!changing;
      next.disabled=repeat.disabled=!changing;
      $('#pinTitle').textContent=changing?'Change PIN':'Enter your PIN';
      pinInput.setAttribute('aria-label',changing?'Current PIN':'Six-digit organiser PIN');
      submit.textContent=changing?'SAVE PIN':'UNLOCK';
      toggle.textContent=changing?'BACK TO UNLOCK':'CHANGE PIN';
      message(changing
        ?(mode==='hosted'?'This changes the live PIN on all devices.':'Choose a different six-digit PIN.')
        :'Enter six digits to continue.');
      pinInput.focus();
    }
    showChange(false);
    submit.disabled=toggle.disabled=false;
    toggle.onclick=()=>showChange(!changing);
    form.onsubmit=async event=>{
      event.preventDefault();
      if(submit.disabled)return;
      if(changing&&next.value!==repeat.value){
        message('New PINs do not match.','error');
        repeat.select();
        return;
      }
      if(changing&&next.value===pinInput.value){
        message('Choose a PIN different from your current one.','error');
        next.select();
        return;
      }
      submit.disabled=toggle.disabled=true;
      message(changing?'Saving PIN…':'Checking PIN…');
      const pending=changing?changePin(pinInput.value,next.value):unlockOrganiser(pinInput.value);
      form.reset();
      try{
        const result=await pending;
        if(cancelled||!pinDialog.open||document.hidden){result.lock?.();return}
        if(changing){
          showChange(false);
          message('PIN changed. Enter your new PIN to unlock.','success');
        }else{
          authorised=result;
          pinDialog.close();
        }
      }catch(error){
        if(cancelled)return;
        message(error.message,'error');
        pinInput.focus();
      }finally{
        if(!cancelled)submit.disabled=toggle.disabled=false;
      }
    };
    pinDialog.onclose=()=>{
      cancelled=true;
      form.onsubmit=toggle.onclick=pinDialog.onclose=null;
      form.reset();
      resolve(authorised);
    };
    pinDialog.showModal();
  });
}

$('#pinCancel').addEventListener('click',()=>pinDialog.close());
$('#editionMark').addEventListener('click',async()=>{
  if(game?.active||leaderboard.remote||admin.open||pinDialog.open)return;
  const now=performance.now();
  if(!presses||now-firstPress>2000){presses=0;firstPress=now}
  if(++presses<5)return;
  presses=0;
  session=await requestPin();
  if(!session)return;
  if(game?.active||document.hidden){lockEditor();return}
  const board=$('#leaderboard').classList.contains('active')?activeBoard:'tough';
  screen('leaderboard');
  activeBoard=board;
  refreshScores();
  $('#placementForm').reset();
  $('#placementBoard').value=board;
  $('#adminMessage').textContent='Changes apply only to this browser.';
  $('#adminHistory').open=false;
  admin.showModal();
  expiry=setTimeout(()=>admin.close(),90000);
  await renderAdmin();
  chooseRank();
});

function lockEditor(){
  session?.lock();
  session=null;
  clearTimeout(expiry);
}
$('#closeAdmin').addEventListener('click',()=>admin.close());
function closeDialogs(){
  if(pinDialog.open)pinDialog.close();
  if(admin.open){lockEditor();admin.close()}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)closeDialogs()});
window.addEventListener('pagehide',closeDialogs);
admin.addEventListener('close',()=>{
  lockEditor();
  $('#placementForm').reset();
  $('#adminRecords').replaceChildren();
  $('#placementList').replaceChildren();
  $('#boardPreview').replaceChildren();
  if($('#leaderboard').classList.contains('active'))refreshScores();
});

let currentPlacements=[];
const boardInput=$('#placementBoard'),rankInput=$('#placementRank');
const runnerInput=$('#placementCharacter');
for(const [id,name] of characters)runnerInput.add(new Option(EMOJI[id]+' '+name,id));
const targetTime=$('#targetTime'),targetMoves=$('#targetMoves'),targetMode=$('#targetMode');
function targetDifficulty(){
  return boardInput.value==='overall'?targetMode.value:boardInput.value;
}
function targetLimits(){
  targetTime.required=targetMoves.value!=='';
  targetMoves.required=targetTime.value!=='';
  $('#targetModeLabel').hidden=boardInput.value!=='overall'||!targetTime.value;
  $('#placementForm button[type=submit]').textContent=targetTime.value?'SAVE TARGET':'SAVE PLACEMENT';
}

function chooseRank(){
  const entry=currentPlacements.find(e=>e.board===boardInput.value&&e.rank===rankInput.valueAsNumber);
  $('#placementName').value=entry?.nickname??'';
  runnerInput.value=entry?.character??'';
  targetTime.value=entry?.target?(entry.target.elapsed_ms/1000).toFixed(2):'';
  targetMoves.value=entry?.target?.moves??'';
  targetMode.value=entry?.target?.difficulty??'tough';
  targetLimits();
  describePlacement();
}
function describePlacement(){
  const board=boardInput.value,rank=rankInput.valueAsNumber;
  const existing=currentPlacements.find(entry=>entry.board===board&&entry.rank===rank);
  $('#placementInfo').textContent=existing
    ? `Saving replaces ${existing.nickname} in slot ${rank}. Recorded runs stay saved.`
    : 'Timed entries move down when beaten. Recorded runs stay saved.';
  const rows=topPlayers(leaderboard.local(),board,currentPlacements);
  $('#boardPreview').innerHTML=rows.length?rows.map(r=>`
    <button type="button" data-rank="${r.rank}" data-slot="${r.slot??r.rank}" aria-pressed="${r.manual&&(r.slot??r.rank)===rank}">
      <b>#${r.rank}</b><span>${EMOJI[r.character]||''} ${escapeHtml(r.nickname)}${r.manual?(r.challenge?' · Target':' · Manual'):''}</span>
      <span>${r.elapsed_ms==null?'-':displayTime(r.elapsed_ms)+' · '+Number(r.moves)+' moves'}</span>
    </button>`).join(''):'<p>Empty board. Add the first challenge below.</p>';
}

async function renderAdmin(){
  currentPlacements=await readPlacements();
  if(!session||!admin.open)return;
  describePlacement();
  $('#placementList').innerHTML=currentPlacements.map((entry,i)=>`
    <div class="admin-record"><span>${entry.board.toUpperCase()} ${entry.target?'Slot ':'#'}${entry.rank} · ${escapeHtml(entry.nickname)}</span>
    <button data-remove="${i}" type="button">REMOVE</button></div>`).join('');
  const rows=leaderboard.localAdminRecords();
  $('#adminSummary').textContent=`Manage recorded runs (${rows.length})`;
  $('#adminRecords').innerHTML=rows.map((r,i)=>`
    <div class="admin-record"><span><b>${escapeHtml(r.nickname)}</b><br>
      ${displayTime(r.elapsed_ms)} · ${escapeHtml(r.difficulty||'Unclassified')} · ${Number(r.moves)} moves · ${escapeHtml(r.character||'orb')}</span>
      <button data-delete-record="${i}" type="button">DELETE</button></div>`).join('');
}

async function applyPlacement(change){
  if(!session||!admin.open)return;
  try{
    await session.save(change);
    activeBoard=boardInput.value;
    $('#adminMessage').textContent=change.nickname?(change.target?'Target saved.':'Placement saved.'):'Placement removed.';
    await renderAdmin();
    chooseRank();
    refreshScores();
  }catch(error){
    $('#adminMessage').textContent=error.message||'Could not save the placement.';
  }
}

boardInput.addEventListener('change',()=>{
  activeBoard=boardInput.value;
  drawScores();
  chooseRank();
});
rankInput.addEventListener('input',describePlacement);
for(const input of [targetMode,targetTime,targetMoves])input.addEventListener('input',targetLimits);
$('#boardPreview').addEventListener('click',event=>{
  const button=event.target.closest('[data-rank]');
  if(!button)return;
  rankInput.value=button.dataset.slot;
  chooseRank();
  const row=topPlayers(leaderboard.local(),boardInput.value,currentPlacements).find(r=>r.rank===Number(button.dataset.rank));
  if(row&&!row.manual){
    $('#placementName').value=row.nickname;
    runnerInput.value=row.character??'';
    targetTime.value=targetMoves.value='';
    targetLimits();
  }
});
$('#placementForm').addEventListener('submit',event=>{
  event.preventDefault();
  applyPlacement({
    board:$('#placementBoard').value,
    rank:$('#placementRank').valueAsNumber,
    nickname:$('#placementName').value.trim(),
    character:runnerInput.value||undefined,
    target:targetTime.value?{
      difficulty:targetDifficulty(),elapsed_ms:Math.round(targetTime.valueAsNumber*1000),moves:targetMoves.valueAsNumber
    }:undefined
  });
});
$('#placementList').addEventListener('click',event=>{
  const entry=currentPlacements[event.target.dataset.remove];
  if(entry)applyPlacement({...entry,nickname:null});
});
$('#adminRecords').addEventListener('click',event=>{
  const index=event.target.dataset.deleteRecord;
  if(session&&admin.open&&index!==undefined&&confirm('Delete this local score?')){
    leaderboard.deleteLocal(Number(index));
    renderAdmin();
  }
});
$('#resetRecords').addEventListener('click',()=>{
  if(session&&admin.open&&confirm('Clear all local scores and manual placements?')){
    leaderboard.clearLocal();
    $('#adminMessage').textContent='Local leaderboard cleared.';
    renderAdmin();
  }
});
$('#exportRecords').addEventListener('click',()=>{if(!session||!admin.open)return;const rows=leaderboard.exportLocal();const csv=['nickname,character,difficulty,elapsed_ms,moves,created_at',...rows.map(r=>[r.nickname,r.character,r.difficulty,r.elapsed_ms,r.moves,r.created_at].map(v=>`"${String(v??'').replaceAll('"','""')}"`).join(','))].join('\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));const a=document.createElement('a');a.href=url;a.download='escape-in-60-local-leaderboard.csv';a.click();URL.revokeObjectURL(url)});
