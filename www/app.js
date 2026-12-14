import {empty,merge,migrate,decode,transfer,newCode,passwordKey,rand,seal,openBox,str,utf,must} from './core.js'
import {install,catalog} from './bank.js'

const $=s=>document.querySelector(s), root=$('#app'), modal=$('#modal')
const esc=s=>String(s??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]))
const fmt=n=>n.toLocaleString('en-US'), title=['','Step 1','Step 2 CK','Step 3']
const count=o=>Object.keys(o).length
const themes={midnight:'Midnight',day:'Porcelain',paper:'Ivory',carbon:'OLED',cyber:'Cyberpunk'}
let key,state,db,bank,step=1,current,tick,urls=[],lastActive=Date.now(),generation=0,serial=Promise.resolve()
const store={
 get:id=>new Promise((resolve,reject)=>{
  const q=db.transaction('vault').objectStore('vault').get(id)
  q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)
 }),
 set:(id,value)=>new Promise((resolve,reject)=>{
  const t=db.transaction('vault','readwrite')
  t.objectStore('vault').put(value,id)
  t.oncomplete=()=>resolve();t.onabort=()=>reject(t.error)
 })
}
const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('synaptiq'):null
if(channel)channel.onmessage=()=>{if(key)lock()}
function save(){
 const snapshot=utf(JSON.stringify(state)),k=key
 serial=serial.catch(()=>{}).then(async()=>store.set('state',await seal(k,'state',snapshot)))
 return serial
}
function notify(text){
 $('#status').textContent=text
 clearTimeout(notify.timer);notify.timer=setTimeout(()=>$('#status').textContent='',5400)
}
function fail(e){notify(e.name==='OperationError'?'Incorrect credentials, transfer key or damaged data.':e.message||'Unable to save. Check available storage.')}
addEventListener('unhandledrejection',e=>fail(e.reason))
addEventListener('error',e=>notify(e.message))
for(const event of ['pointerdown','keydown','scroll','touchstart'])addEventListener(event,()=>lastActive=Date.now(),{passive:true})
let importing=false
setInterval(()=>{if(key&&!importing&&Date.now()-lastActive>300000)lock()},5000)
document.addEventListener('visibilitychange',()=>{if(key&&!importing&&Date.now()-lastActive>300000)lock()})
async function lock(){key=null;bank=null;state=null;current=null;reset();root.replaceChildren();await serial.catch(fail);location.reload()}
function reset(){
 generation++;clearInterval(tick);modal.close();modal.replaceChildren()
 for(const u of urls)URL.revokeObjectURL(u)
 urls=[];window.scrollTo(0,0)
}
const on=(id,callback)=>{const el=document.getElementById(id);if(el)el.onclick=callback}
function frame(body,page=''){
 reset()
 const theme=localStorage.theme in themes?localStorage.theme:'midnight'
 document.documentElement.dataset.theme=theme
 root.innerHTML=`<header><div class="brand"><img src="mark.svg" alt="">SynaptiQ</div>
 ${bank?`<nav>${['Study','Library','History','Transfer'].map(t=>`<button id="nav${t}" class="${page===t?'active':''}">${t}</button>`).join('')}</nav>`:''}
 <div class="row"><select id="theme" aria-label="Appearance" style="width:auto;margin:0;padding:8px;font-size:14px">${Object.entries(themes).map(([k,v])=>`<option value="${k}" ${theme===k?'selected':''}>${v}</option>`).join('')}</select>
 ${key?'<button id="lock">Lock</button>':''}</div></header>`+body
 $('#theme').onchange=e=>{localStorage.theme=e.target.value;document.documentElement.dataset.theme=e.target.value}
 on('lock',lock);on('navStudy',()=>home());on('navHistory',historyPage);on('navLibrary',library);on('navTransfer',transferPage)
}
function pop(title,html){
 modal.innerHTML=`<div class="spread"><h2>${esc(title)}</h2><button id="close">Close</button></div><hr>${html}`
 if(!modal.open)modal.showModal()
 modal.scrollTop=0;on('close',()=>modal.close())
}
async function start(){
 must(crypto.subtle,'Use localhost, HTTPS or the installed app.')
 if(location.protocol!=='synaptiq:'&&'serviceWorker' in navigator&&!window.Capacitor?.isNativePlatform()&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>notify('Offline shell unavailable. Check installation.'))
 db=await new Promise((resolve,reject)=>{
  const req=indexedDB.open('synaptiq-1',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('vault')
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)
 })
 const salt=await store.get('salt')
 frame(`<section class="hero"><div><div class="tag">Medical QBank · Personal edition</div>
 <h1>Study medicine.<br><span class="accent">Stay offline.</span></h1>
 <p class="muted">Three Steps, one private workspace. Questions, notes and study history stay on this device.</p></div>
 <form id="login" class="panel visual stack"><h2>${salt?'Unlock your vault':'Create a local vault'}</h2>
 <label>Username<input id="user" required autocomplete="username" maxlength="64" autocapitalize="none"></label>
 <label>Password<input type="password" required minlength="12" id="pw" autocomplete="${salt?'current':'new'}-password"></label>
 ${salt?'':'<label>Repeat password<input type="password" required id="repeat" autocomplete="new-password"></label><small>Use at least 12 characters. Save your credentials separately. There is no password reset.</small>'}
 <button class="primary">${salt?'Unlock':'Create vault'}</button></form></section>`)
 $('#login').onsubmit=async e=>{
  e.preventDefault()
  const submit=e.target.querySelector('button');submit.disabled=true
  try{
   const name=$('#user').value.trim(),pw=$('#pw').value
   must(name&& (salt||pw===$('#repeat').value),'Check the username and repeated password')
   const s=salt||rand(16),k=await passwordKey(JSON.stringify([name,pw]),s)
   if(salt){
    state=JSON.parse(str(await openBox(k,'state',await store.get('state'))))
    key=k
   }else{
    must(!await store.get('salt'),'A vault already exists. Reload.')
    key=k;state={progress:empty(),code:newCode(),step:1};await save();await store.set('salt',s)
   }
   channel?.postMessage('lock');lastActive=Date.now();step=state.step
   if(await store.get('installed')){bank=await catalog(store,key);home()}else setup()
  }finally{submit.disabled=false}
 }
}
function setup(){
 frame(`<section class="study panel visual stack"><span class="tag">One-time setup</span><h1>Add your personal bank</h1>
 <p>Choose Q-Arena_USMLE-v1.apk or select both original files (.zip.001 and .zip.002) at the same time. No installation of the source app is required.</p>
 <small>Keep this screen open. Allow at least 1.5 GB free. This copy is encrypted locally. Keep the originals as a separate backup.</small>
 <input type="file" id="files" multiple><progress value="0" max="100"></progress><p id="pct">Waiting for files</p><button class="primary" id="load">Import on this device</button></section>`)
 on('load',async()=>{
  must($('#files').files.length,'Select the files first')
  importing=true;$('#load').disabled=true;$('#lock').disabled=true
  try{
   await navigator.storage?.persist?.().catch(()=>false)
   await install($('#files').files,store,key,p=>{$('progress').value=p;$('#pct').textContent=p+'% · Encrypting local copy'})
   bank=await catalog(store,key);home()
  }finally{importing=false;lastActive=Date.now();if($('#load'))$('#load').disabled=false;$('#lock').disabled=false}
 })
}
function recent(){
 const last=new Map()
 for(const a of Object.values(state.progress.events))if(!last.has(a.id)||last.get(a.id).at<a.at)last.set(a.id,a)
 return last
}
const options=arr=>arr.map(v=>`<option>${esc(v)}</option>`).join('')
function home(subset=null,topic=''){
 const p=state.progress,latest=recent(),all=[...bank.questions.values()]
 const pool=all.filter(x=>x.step===step&&x.correct>=0&&(!subset||subset.has(x.id)))
 const resume=Object.entries(p.sessions).filter(([,s])=>!s.done).sort((a,b)=>b[1].at-a[1].at)[0]
 const filterNames=['bank','system','subject','topic','difficulty']
 frame(`<div class="stack"><div class="spread"><div><div class="tag">Offline · Personal bank</div><h1>Study dashboard</h1></div>
 ${resume?`<button id="resume" class="primary">Resume · ${resume[1].pos+1} / ${resume[1].ids.length}</button>`:''}</div>
 <section class="grid three">${[1,2,3].map(n=>{
  const items=all.filter(x=>x.step===n&&x.correct>=0),seen=items.filter(x=>latest.has(x.id)),good=seen.filter(x=>latest.get(x.id).ok).length
  return `<button class="tile ${n===step?'active':''}" data-step="${n}"><h3>${title[n]}</h3><div class="big">${fmt(items.length)}</div><small>${fmt(seen.length)} used · ${seen.length?Math.round(good/seen.length*100)+'%':'–'} correct</small><progress value="${seen.length}" max="${items.length}"></progress></button>`
 }).join('')}</section>
 <section class="panel stack visual"><div class="spread"><h2>${subset?esc(topic):'Create a block'}</h2><span class="tag" id="available"></span></div>
 <div class="grid">${filterNames.map(k=>`<label>${k[0].toUpperCase()+k.slice(1)}<select id="${k}"><option value="">All</option>${options([...new Set(pool.map(x=>x[k]).filter(Boolean))].sort())}</select></label>`).join('')}
 <label>Question status<select id="statusFilter">${options(['All','Unused','Incorrect','Flagged','With notes'])}</select></label>
 <label>Question ID<input type="search" placeholder="Source or external ID" id="qid"></label>
 <label>Block size<input type="number" value="20" min="1" max="200" id="length"></label>
 <label>Mode<select id="mode"><option>Tutor</option><option>Exam</option></select></label>
 <label>Order<select id="order"><option>Random</option><option>Source order</option></select></label></div>
 <div class="spread"><small>Linked cases stay together. Exam mode allows 90 seconds per item.</small><button id="begin" class="primary">Start block →</button></div></section>
 <small>48,832 scored questions · 2,965 articles · <button id="unscored" class="ghost">1 unscored entry</button></small></div>`,'Study')
 let matches
 const filter=()=>{
  matches=pool.filter(x=>filterNames.every(k=>!$('#'+k).value||x[k]===$('#'+k).value)&&
   (!$('#qid').value||[String(x.k),String(x.ext)].includes($('#qid').value.trim()))&&
   [true,!latest.has(x.id),latest.get(x.id)?.ok===false,p.flags[x.id]?.value,!!p.notes[x.id]?.value][$('#statusFilter').selectedIndex])
  $('#available').textContent=fmt(matches.length)+' matching';$('#begin').disabled=!matches.length
 }
 root.querySelectorAll('[data-step]').forEach(btn=>btn.onclick=()=>{step=+btn.dataset.step;state.step=step;save();home(subset,topic)})
 root.querySelectorAll('section select,section input').forEach(el=>el.oninput=filter)
 filter()
 on('unscored',async()=>{
  const q=await bank.content(bank.questions.get('2:1008589'))
  pop('1008589 · No answer key','<div id="unkeyed" class="copy"></div>')
  await paint($('#unkeyed'),q.s+q.o.map(a=>'<p>'+a[0]+'</p>').join('')+q.e)
 })
 on('resume',()=>play(resume[0]))
 on('begin',async()=>{
  const n=Math.min(200,Math.max(1,Math.floor(+$('#length').value)||1)),ids=new Set()
  const arr=matches.slice()
  if(!$('#order').selectedIndex)for(let i=arr.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]]}
  for(const x of arr){
   for(const q of x.group?bank.groups.get(x.group):[x])if(q.correct>=0)ids.add(q.id)
   if(ids.size>=n)break
  }
  const id=crypto.randomUUID()
  p.sessions[id]={ids:[...ids],pos:0,mode:$('#mode').value,at:Date.now(),left:ids.size*90,answers:{},cross:{},done:false}
  await save();play(id)
 })
}


// Copy only safe formatting. Never attach source HTML or remote URLs to the document.
async function paint(el,html){
 const tpl=document.createElement('template');tpl.innerHTML=String(html||'')
 const jobs=[],g=generation
 function copy(src,dst){
  for(const n of src.childNodes){
   if(n.nodeType===3){dst.append(n.textContent);continue}
   const t=n.localName
   if(!t||['script','style','object','iframe','svg','embed','link'].includes(t))continue
   if(n.dataset.i){
    const holder=document.createElement('span')
    dst.append(holder)
    jobs.push((async()=>{
     const blob=await bank.media(n.dataset.i)
     if(g!==generation)return
     const media=document.createElement(blob.type.startsWith('audio')?'audio':'img')
     media.controls=true;media.alt=n.getAttribute('alt')||'Exhibit'
     media.src=URL.createObjectURL(blob);urls.push(media.src)
     if(media.localName==='img')media.onclick=e=>{e.stopPropagation();if(!modal.open){pop('Exhibit','<div class="scroll"></div>');modal.querySelector('.scroll').append(media.cloneNode())}else media.style.maxWidth=media.style.maxWidth==='none'?'100%':'none'}
     holder.replaceWith(media)
    })())
    continue
   }
   if(!' p span em u strong b i br hr sub sup s div ol ul li table tbody thead tfoot td th tr figure figcaption h1 h2 h3 h4 h5 blockquote details summary mark pre '.includes(' '+t+' ')){copy(n,dst);continue}
   const target=document.createElement(t)
   for(const a of ['colspan','rowspan'])if(/^[1-9]\d?$/.test(n.getAttribute(a)))target.setAttribute(a,n.getAttribute(a))
   dst.append(target);copy(n,target)
  }
 }
 copy(tpl.content,el);await Promise.all(jobs)
}
function library(){
 frame(`<section class="study stack"><div><span class="tag">2,965 articles · Offline</span><h1>Medical library</h1>
 <input id="search" type="search" placeholder="Search article titles"></div><div class="list" id="articles"></div><button id="more">Show more</button></section>`,'Library')
 let limit=60
 const draw=()=>{
  const matches=[...bank.articles.values()].filter(a=>a.title.toLowerCase().includes($('#search').value.toLowerCase().trim()))
  $('#articles').innerHTML=matches.slice(0,limit).map(a=>`<button data-art="${a.id}">${esc(a.title)}<br><small>${esc(a.source)} · ${a.related.size} linked questions</small></button>`).join('')||'No articles found.'
  $('#more').hidden=matches.length<=limit
 }
 $('#search').oninput=()=>{limit=60;draw()};on('more',()=>{limit+=60;draw()});draw()
}
document.addEventListener('click',e=>{const id=e.target.closest('[data-art]')?.dataset.art;if(id)article(+id)})
async function article(id){
 const a=bank.articles.get(id);if(!a)return
 const related=[...a.related].map(i=>bank.questions.get(i)).filter(v=>v&&v.correct>=0)
 pop(a.title,`<div class="row">${[1,2,3].map(n=>{
  const len=related.filter(x=>x.step===n).length
  return len?`<button id="related${n}">${title[n]} · ${len} questions</button>`:''
 }).join('')}</div><div class="copy spacer" id="article"></div>`)
 for(let n=1;n<=3;n++)on('related'+n,()=>{step=n;home(a.related,a.title)})
 const el=$('#article');await paint(el,await bank.content(a))
}
function clock(seconds){return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')}
async function play(id){
 const p=state.progress,s=p.sessions[id],q=bank.questions.get(s.ids[s.pos]),x=q.id
 const tutor=s.mode==='Tutor',answer=s.answers[x],graded=s.done||(tutor&&answer!==undefined)
 current=id
 frame(`<div class="study stack"><div class="spread"><div><div class="tag">${title[q.step]} · ${esc(s.mode)} ${s.done?'review':''}</div><h2>Question ${s.pos+1} of ${s.ids.length}</h2></div>
 <div class="row"><span class="accent" id="timer"></span><button id="flag">${p.flags[x]?.value?'★ Flagged':'☆ Flag'}</button><button id="note">Notes</button><button id="labs">Labs</button></div></div>
 <progress value="${s.pos+1}" max="${s.ids.length}"></progress>
 <section class="panel stack"><small>${esc(q.bank)} · ID ${q.k} ${q.group?'· Case '+q.pos:''}</small><div class="copy" id="stem"></div><div id="answers" class="list"></div>
 <div class="spread"><button id="prev" ${s.pos?'':'disabled'}>← Previous</button><button id="finish">${s.done?'Results':'End block'}</button><button class="primary" id="next">${tutor&&!graded?'Submit':s.pos===s.ids.length-1?'Finish':'Next →'}</button></div></section>
 ${graded?`<section class="panel stack"><div><span class="tag">${esc(q.system)} · ${esc(q.topic)}</span><h2 class="${answer===q.correct?'correct':'bad'}">${answer===undefined?'Unanswered':answer===q.correct?'Correct':'Incorrect'} · ${String.fromCharCode(65+q.correct)}</h2></div>
 <div class="copy" id="explanation"></div><div id="links" class="list"></div></section>`:''}</div>`,'Study')
 const g=generation,item=await bank.content(q)
 if(g!==generation)return
 let selected=answer
 const tasks=[paint($('#stem'),item.s)]
 const cross=s.cross[x]??=[]
 item.o.forEach(([markup],i)=>{
  const row=document.createElement('div');row.className='option'
  row.innerHTML=`<button class="choice ${graded?(q.correct===i?'correct':answer===i?'bad':''):answer===i?'active':''} ${cross.includes(i)?'cross':''}" ${graded?'aria-disabled="true"':''}><b>${String.fromCharCode(65+i)}</b><div class="copy"></div></button><button class="ghost" aria-label="Strike option ${i+1}">⊘</button>`
  $('#answers').append(row)
  tasks.push(paint(row.querySelector('.copy'),markup?.trim()||'See exhibit · '+String.fromCharCode(65+i)))
  row.firstChild.onclick=()=>{
   if(graded)return
   selected=i
   document.querySelectorAll('.choice').forEach((el,j)=>el.classList.toggle('active',j===i))
   if(!tutor){s.answers[x]=i;s.at=Date.now();save()}
  }
  row.lastChild.onclick=()=>{if(!graded){const j=cross.indexOf(i);if(j<0)cross.push(i);else cross.splice(j,1);row.firstChild.classList.toggle('cross');s.at=Date.now();save()}}
 })
 if(graded){
  tasks.push(paint($('#explanation'),item.e))
  $('#links').innerHTML=(item.l||[]).map(([,k])=>bank.articles.has(+k)?`<button data-art="${+k}">Read · ${esc(bank.articles.get(+k).title)}</button>`:'').join('')
 }
 on('labs',()=>pop('Lab reference',`<div class="scroll"><table>${bank.labs.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')}</table></div>`))
 on('flag',()=>{p.flags[x]={value:!p.flags[x]?.value,at:Date.now()};$('#flag').textContent=p.flags[x].value?'★ Flagged':'☆ Flag';save()})
 on('note',()=>{
  pop('Private note','<textarea maxlength="12000" id="text"></textarea><button class="primary" id="keep">Save note</button>')
  $('#text').value=p.notes[x]?.value||''
  on('keep',async()=>{p.notes[x]={value:$('#text').value,at:Date.now()};await save();modal.close()})
 })
 function record(v){
  const choice=s.answers[v]
  if(choice!==undefined&&!p.events[id+'/'+v])p.events[id+'/'+v]={id:v,choice,ok:choice===bank.questions.get(v).correct,at:Date.now()}
 }
 async function finish(force=false){
  if(!s.done){
   if(!force&&!confirm('Finish and grade this block? '+(s.ids.length-count(s.answers))+' unanswered.'))return
   clearInterval(tick);s.ids.forEach(record);s.done=true;s.at=Date.now();await save()
  }
  results(id)
 }
 async function move(n){s.pos=n;s.at=Date.now();await save();play(id)}
 on('prev',()=>move(s.pos-1));on('finish',()=>finish())
 on('next',async()=>{
  if(tutor&&!graded){
   if(selected===undefined)return notify('Choose an answer first.')
   s.answers[x]=selected;record(x);s.at=Date.now();await save();await play(id);$('#explanation')?.parentElement.scrollIntoView()
  }else if(s.pos===s.ids.length-1)finish()
  else move(s.pos+1)
 })
 if(!tutor&&!s.done){
  const end=Date.now()+s.left*1000
  const update=()=>{
   s.left=Math.max(0,Math.ceil((end-Date.now())/1000))
   $('#timer').textContent=clock(s.left)
   if(!s.left)finish(true)
   else if(s.left%10===0){s.at=Date.now();save()}
  }
  tick=setInterval(update,1000);update()
 }
 await Promise.all(tasks)
}
function summary(s){
 const n=s.ids.filter(id=>s.answers[id]===bank.questions.get(id).correct).length
 return Math.round(n/s.ids.length*100)+'% · '+n+' correct · '+(count(s.answers)-n)+' incorrect · '+(s.ids.length-count(s.answers))+' skipped'
}
function results(id){
 const s=state.progress.sessions[id]
 frame(`<section class="study stack"><span class="tag">Block review</span><h2>${summary(s)}</h2><div class="list">${s.ids.map((k,i)=>{
  const q=bank.questions.get(k),choice=s.answers[k],ok=choice===q.correct
  return `<button data-pos="${i}"><span class="${ok?'correct':'bad'}">${i+1} · ${choice===undefined?'Skipped':ok?'Correct':'Incorrect'}</span> · ${esc(q.topic)} · ${q.k}</button>`
 }).join('')}</div></section>`,'History')
 root.querySelectorAll('[data-pos]').forEach(el=>el.onclick=()=>{s.pos=+el.dataset.pos;play(id)})
}
function historyPage(){
 const p=state.progress,arr=Object.entries(p.sessions).sort((a,b)=>b[1].at-a[1].at)
 frame(`<section class="study stack"><span class="tag">Study history</span><h1>${fmt(count(p.events))} graded attempts</h1><small>${fmt(Object.keys(p.events).filter(k=>k.startsWith('mf:')).length)} from MedFlux</small>
 <div id="blocks" class="list"></div></section>`,'History')
 for(const [id,s] of arr){
  const btn=document.createElement('button')
  btn.textContent=new Date(s.at).toLocaleDateString()+' · '+s.mode+' · '+(s.done?summary(s):'Resume '+(s.pos+1)+' / '+s.ids.length)
  btn.onclick=()=>s.done?results(id):play(id);$('#blocks').append(btn)
 }
}


async function download(name,text){
 const cap=window.Capacitor
 if(cap?.isNativePlatform()){
  const fs=cap.Plugins.Filesystem
  const file=await fs.writeFile({path:name,data:text,directory:'CACHE',encoding:'utf8'})
  await cap.Plugins.Share.share({title:'SynaptiQ encrypted progress',files:[file.uri]})
 }else{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([text],{type:'application/octet-stream'}));a.download=name
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
}
function transferPage(){
 frame(`<section class="study stack"><span class="tag">Device to device</span><h1>Encrypted transfer</h1>
 <div class="panel stack"><h2>Back up this device</h2>
 <p>Export your answers, blocks, flags and notes. Save the transfer key separately in a password manager. The question bank and this key are excluded from the file.</p>
 <div class="row"><button id="show">Reveal transfer key</button><button class="primary" id="export">Export .synq</button></div></div>
 <div class="panel stack"><h2>Merge progress</h2>
 <small>Use a SynaptiQ file with the sending device’s key, or a personal MedFlux .qynxbackup with its own export passphrase. Only exact MedFlux matches are imported. Keep the original.</small>
 <input type="file" id="backup"><label>Transfer key or MedFlux export passphrase<input type="password" autocomplete="off" id="secret"></label>
 <button id="check">Preview import</button><p id="report"></p><button id="apply" class="primary" hidden>Merge into my vault</button></div>
 <small>Transfers are manual. Export after studying, then merge on the other device. Finish active blocks before switching devices to avoid concurrent edits.</small></section>`,'Transfer')
 on('show',()=>{
  pop('Transfer key','<p>Keep this secret. Send it separately from the backup.</p><input readonly id="code">')
  $('#code').value=state.code;$('#code').select()
 })
 on('export',async()=>download('SynaptiQ-'+Date.now()+'.synq',JSON.stringify(await transfer(state.progress,state.code))))
 const clear=()=>{$('#apply').hidden=true;$('#apply').onclick=null;$('#report').textContent=''}
 $('#backup').onchange=clear;$('#secret').oninput=clear
 on('check',async()=>{
  clear()
  const file=$('#backup').files[0]
  must(file&&file.size<64*1024*1024,'Choose a progress file smaller than 64 MB')
  const btn=$('#check'),report=$('#report'),apply=$('#apply'),g=generation
  btn.disabled=true
  try{
   const data=await decode(JSON.parse(await file.text()),$('#secret').value)
   if(g!==generation)return
   $('#secret').value=''
   const med=data.format==='qynx-progress'
   const {result,unknown}=med?migrate(data,await bank.mapping(n=>report.textContent='Matching IDs · '+n+'%')):{result:data,unknown:[]}
   if(g!==generation)return
   const merged=merge(state.progress,result,bank.questions)
   report.textContent=`${count(result.events)} matched attempts · ${count(merged.events)-count(state.progress.events)} new · ${count(result.flags)} flag records · ${unknown.length} unresolved IDs. `+(med?'MedFlux sessions and notes are not imported.':'The most recent edit of each note, flag and session wins.')
   apply.hidden=false
   apply.onclick=async()=>{
    apply.disabled=true
    state.progress=merged;await save();transferPage();notify('Progress merged locally.')
   }
  }finally{btn.disabled=false}
 })
}
start()

