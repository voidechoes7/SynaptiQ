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
 ${bank?`<nav>${['Study','Library','History','Tools','Transfer'].map(t=>`<button id="nav${t}" class="${page===t?'active':''}">${t}</button>`).join('')}</nav>`:''}
 <div class="row"><select id="theme" aria-label="Appearance" style="width:auto;margin:0;padding:8px;font-size:14px">${Object.entries(themes).map(([k,v])=>`<option value="${k}" ${theme===k?'selected':''}>${v}</option>`).join('')}</select>
 ${key?'<button id="lock">Lock</button>':''}</div></header>`+body
 $('#theme').onchange=e=>{localStorage.theme=e.target.value;document.documentElement.dataset.theme=e.target.value}
 on('lock',lock);on('navStudy',()=>home());on('navTools',toolbox);on('navHistory',historyPage);on('navLibrary',library);on('navTransfer',transferPage)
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
   state.progress={...empty(),...state.progress};channel?.postMessage('lock');lastActive=Date.now();step=state.step
   if(await store.get('installed')){bank=await catalog(store,key);home()}else setup()
  }finally{submit.disabled=false}
 }
}
function setup(){
 frame(`<section class="study panel visual stack"><span class="tag">One-time setup</span><h1>Add your personal bank</h1>
 <p>Select both SynaptiQ-v1.sqbank files (.001 and .002) together. The original v1 APK or its two ZIP parts also work. No source app or network is needed.</p>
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
 const filterNames=['family','bank','system','subject','topic','difficulty']
 frame(`<div class="stack"><div class="spread"><div><div class="tag">Offline · Personal bank</div><h1>Study dashboard</h1></div>
 ${resume?`<button id="resume" class="primary">Resume · ${resume[1].pos+1} / ${resume[1].ids.length}</button>`:''}</div>
 <section class="grid three">${[1,2,3].map(n=>{
  const items=all.filter(x=>x.step===n&&x.correct>=0),seen=items.filter(x=>latest.has(x.id)),good=seen.filter(x=>latest.get(x.id).ok).length
  return `<button class="tile ${n===step?'active':''}" data-step="${n}"><h3>${title[n]}</h3><div class="big">${fmt(items.length)}</div><small>${fmt(seen.length)} used · ${seen.length?Math.round(good/seen.length*100)+'%':'–'} correct</small><progress value="${seen.length}" max="${items.length}"></progress></button>`
 }).join('')}</section>
 <div class="row shortcuts"><button id="forms">Assessments</button><button id="deck">Flashcards</button><button id="analytics">Performance</button><button id="plan">Plan</button><button id="browse">Browse</button></div>
 <section class="panel stack visual"><div class="spread"><h2>${subset?esc(topic):'Create a block'}</h2><span class="tag" id="available"></span></div>
 <div class="grid">${filterNames.map(k=>`<label>${k[0].toUpperCase()+k.slice(1)}<select id="${k}"><option value="">All</option>${options([...new Set(pool.map(x=>x[k]).filter(Boolean))].sort())}</select></label>`).join('')}
 <label>Question status<select id="statusFilter">${options(['All','Unused','Incorrect','Flagged','With notes','Correct','Highlighted'])}</select></label>
 <label>Question ID<input type="search" placeholder="IDs separated by commas" id="qid"></label>
 <label>Block size<input type="number" value="20" min="1" max="200" id="length"></label>
 <label>Mode<select id="mode"><option>Tutor</option><option>Exam</option></select></label>
 <label>Order<select id="order"><option>Random</option><option>Source order</option></select></label></div>
 <div class="spread"><small>Linked cases stay together. Exam mode allows 90 seconds per item.</small><button id="begin" class="primary">Start block →</button></div></section>
 <small>48,832 scored questions · 2,965 articles · <button id="unscored" class="ghost">1 unscored entry</button></small></div>`,'Study')
 let matches
 const filter=()=>{
  const fields=filterNames.map(f=>[f,$('#'+f).value]),qid=new Set($('#qid').value.trim().split(/[\s,;]+/).filter(Boolean)),filterIndex=$('#statusFilter').selectedIndex
  matches=pool.filter(x=>fields.every(([k,v])=>!v||x[k]===v)&&
   (!qid.size||qid.has(String(x.k))||qid.has(String(x.ext)))&&
   [true,!latest.has(x.id),latest.get(x.id)?.ok===false,p.flags[x.id]?.value,!!p.notes[x.id]?.value,latest.get(x.id)?.ok===true,!!p.marks[x.id]?.value?.length][filterIndex])
  $('#available').textContent=fmt(matches.length)+' matching';$('#begin').disabled=!matches.length
 }
 root.querySelectorAll('[data-step]').forEach(btn=>btn.onclick=()=>{step=+btn.dataset.step;state.step=step;save();home(subset,topic)})
 root.querySelectorAll('section select,section input').forEach(el=>el.oninput=filter)
 $('#family').oninput=()=>{
  const banks=pool.filter(x=>!$('#family').value||x.family===$('#family').value).map(x=>x.bank)
  $('#bank').innerHTML='<option value="">All</option>'+options([...new Set(banks)])
  filter()
 }
 shortcuts();filter()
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
 <input id="search" type="search" placeholder="Search titles or categories">
 <select id="source"><option value="">All sources</option><option>UWorld</option><option>Amboss</option></select>
 <select id="category"><option value="">All categories</option>${options([...new Set([...bank.articles.values()].flatMap(a=>a.paths||[]))].sort())}</select></div><div class="list" id="articles"></div><button id="more">Show more</button></section>`,'Library')
 let limit=60
 const draw=()=>{
  const matches=[...bank.articles.values()].filter(a=>(!$('#source').value||a.source===$('#source').value)&&(!$('#category').value||a.paths?.includes($('#category').value))&&[a.title,...(a.paths||[])].join(' ').toLowerCase().includes($('#search').value.toLowerCase().trim()))
  $('#articles').innerHTML=matches.slice(0,limit).map(a=>`<button data-art="${a.id}">${esc(a.title)}<br><small>${esc(a.source)} · ${a.related.size} linked questions</small></button>`).join('')||'No articles found.'
  $('#more').hidden=matches.length<=limit
 }
 $('#category').onchange=$('#source').onchange=$('#search').oninput=()=>{limit=60;draw()};on('more',()=>{limit+=60;draw()});draw()
}
document.addEventListener('click',e=>{const id=e.target.closest('[data-art]')?.dataset.art;if(id)article(+id)})
async function article(id){
 const a=bank.articles.get(id);if(!a)return
 const related=[...a.related].map(i=>bank.questions.get(i)).filter(v=>v&&v.correct>=0)
 pop(a.title,`<div class="row">${[1,2,3].map(n=>{
  const len=related.filter(x=>x.step===n).length
  return len?`<button id="related${n}">${title[n]} · ${len} questions</button>`:''
 }).join('')}<button id="artNote">Notes</button><button id="artCard">New card</button></div><div class="copy spacer" id="article"></div>`)
 for(let n=1;n<=3;n++)on('related'+n,()=>{step=n;home(a.related,a.title)})
 on('artNote',()=>editArticle(a));on('artCard',()=>cardEditor(null,{front:a.title,back:String(getSelection()||'')||state.progress.articles[id]?.value||'',article:id}))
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
 <section class="panel stack"><small>${esc(q.bank)} · ID ${q.k} ${q.group?'· Case '+q.pos:''}</small><div class="row shortcuts"><button id="jump">Navigator</button><button id="highlight">Highlight</button><button id="calc">Calculator</button><button id="suspend">Save & exit</button>${graded?'<button id="makeCard">Flashcard</button>':''}</div><div class="copy" id="stem"></div><div id="answers" class="list"></div>
 <div class="spread"><button id="prev" ${s.pos?'':'disabled'}>← Previous</button><button id="finish">${s.done?'Results':'End block'}</button><button class="primary" id="next">${tutor&&!graded?'Submit':s.pos===s.ids.length-1?'Finish':'Next →'}</button></div></section>
 ${graded?`<section class="panel stack"><div><span class="tag">${esc(q.system)} · ${esc(q.topic)}</span><h2 class="${answer===q.correct?'correct':'bad'}">${answer===undefined?'Unanswered':answer===q.correct?'Correct':'Incorrect'} · ${String.fromCharCode(65+q.correct)}</h2></div>
 <div class="copy" id="explanation"></div><div id="links" class="list"></div></section>`:''}</div>`,'Study')
 const g=generation,item=await bank.content(q)
 if(g!==generation)return
 let selected=answer
 const tasks=[paint($('#stem'),item.s)]
 runnerExtras(s,q,item,move)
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
  if(choice!==undefined&&!p.events[id+'/'+v]&&!(id.startsWith('mf:')&&s.imported?.includes(v)))p.events[id+'/'+v]={id:v,choice,ok:choice===bank.questions.get(v).correct,at:Date.now()}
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
 if(s.next&&state.progress.sessions[s.next]){
  const btn=listRow($('.study'),'Next section →',()=>play(s.next))
  btn.className='primary';$('.study h2').after(btn)
 }
 root.querySelectorAll('[data-pos]').forEach(el=>el.onclick=()=>{s.pos=+el.dataset.pos;play(id)})
}
function historyPage(){
 const p=state.progress,arr=Object.entries(p.sessions).sort((a,b)=>b[1].at-a[1].at)
 frame(`<section class="study stack"><span class="tag">Study history</span><h1>${fmt(count(p.events))} graded attempts</h1><small>${fmt(Object.keys(p.events).filter(k=>k.startsWith('mf:')).length)} from MedFlux</small>
 <div id="blocks" class="list"></div></section>`,'History')
 for(const [id,s] of arr){
  const btn=document.createElement('button')
  btn.textContent=(s.name?s.name+' · ':'')+new Date(s.at).toLocaleDateString()+' · '+s.mode+' · '+(s.done?summary(s):'Resume '+(s.pos+1)+' / '+s.ids.length)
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
   const {result,unknown,omitted}=med?migrate(data,await bank.mapping(n=>report.textContent='Matching IDs · '+n+'%')):{result:data,unknown:[]}
   if(g!==generation)return
   const merged=merge(state.progress,result,bank.questions)
   report.textContent=`${count(result.events)} matched attempts · ${count(merged.events)-count(state.progress.events)} new · ${count(result.flags)} flag records · ${unknown.length} unresolved IDs. `+(med?`${count(result.sessions)} complete ID matches for blocks. ${omitted} unmatched blocks. MedFlux notes are not in this backup.`:'The most recent edit of each note, flag and session wins.')
   apply.hidden=false
   apply.onclick=async()=>{
    apply.disabled=true
    state.progress=merged;await save();transferPage();notify('Progress merged locally.')
   }
  }finally{btn.disabled=false}
 })
}


function shortcuts(){
 on('forms',forms);on('deck',deck);on('analytics',analytics);on('plan',planner);on('browse',()=>browse());on('notebook',notebook)
}
function toolbox(){
 const tools=[['forms','Assessments','Source order and block boundaries'],['analytics','Performance','Review weak subjects and systems'],['plan','Study plan','Daily goal and remaining work'],['deck','Flashcards','Spaced review and card editor'],['notebook','Notebook','Question notes and article annotations'],['browse','Browse questions','IDs, metadata and full text']]
 frame(`<section class="stack"><span class="tag">${title[step]} · Local tools</span><h1>Study tools</h1><div class="grid">${tools.map(([id,label,detail])=>`<button class="tile visual" id="${id}"><h2>${label}</h2><small>${detail}</small></button>`).join('')}</div></section>`,'Tools')
 shortcuts()
}
const stepItems=()=>[...bank.questions.values()].filter(x=>x.step===step&&x.correct>=0)
function listRow(el,text,click){
 const b=document.createElement('button');b.textContent=text;b.onclick=click;el.append(b);return b
}
async function beginSet(ids,mode,name){
 if(!ids.length)return notify('No eligible questions')
 const id=crypto.randomUUID()
 state.progress.sessions[id]={ids,pos:0,mode,name,at:Date.now(),left:ids.length*90,answers:{},cross:{},done:false}
 await save();play(id)
}
function forms(){
 frame(`<section class="study stack"><span class="tag">${title[step]} · Self-assessments</span><h1>Choose a form</h1>
 <p class="muted">Choose a section to study it separately or queue the entire form. Each section has its own clock and results.</p><select id="formMode"><option>Exam</option><option>Tutor</option></select><div class="list" id="formsList"></div></section>`,'Tools')
 const pool=stepItems()
 for(const [i,b] of (bank.collections?.[step]||[]).entries()){
  if(!b.block&&!b.name.startsWith('NBME'))continue
  const ids=pool.filter(x=>x.bankIndex===i).map(x=>x.id)
  const blocks=b.blocks?.length?b.blocks:[[0,ids.length]]
  const box=document.createElement('div')
  box.className='panel';box.innerHTML=`<h3>${esc(b.name)}</h3><small>${ids.length} items · ${blocks.length} section(s) ${b.retired?'· Retired':''}</small><div class="row spacer"></div>`
  $('#formsList').append(box)
  const row=box.lastChild
  blocks.forEach(([lo,hi],j)=>listRow(row,`Block ${j+1} · ${hi-lo}`,()=>beginSet(ids.slice(lo,hi),$('#formMode').value,b.name+' · '+(j+1))))
  if(blocks.length>1)listRow(row,'Queue all sections',async()=>{
   const set=crypto.randomUUID()
   for(const [j,[lo,hi]] of blocks.entries()){
    state.progress.sessions[set+'-'+j]={ids:ids.slice(lo,hi),pos:0,name:b.name+' · '+(j+1),mode:$('#formMode').value,at:Date.now()-j*1000,left:(hi-lo)*90,done:false,cross:{},answers:{},next:j+1<blocks.length?set+'-'+(j+1):null}
   }
   await save();play(set+'-0')
  }).className='primary'
 }
}
function analytics(){
 const used=recent(),items=stepItems(),seen=items.filter(x=>used.has(x.id)),correct=seen.filter(x=>used.get(x.id).ok)
 frame(`<section class="study stack"><span class="tag">${title[step]} · Latest attempt per item</span>
 <h1>Performance</h1><div class="grid three">${[['Answered',seen.length],['Correct',correct.length],['Accuracy',seen.length?Math.round(100*correct.length/seen.length)+'%':'—']].map(([k,v])=>`<div class="tile"><small>${k}</small><strong class="big">${fmt(v)}</strong></div>`).join('')}</div>
 <select id="by">${options(['System','Subject','Topic','Bank'])}</select><small>Select a row to practice its missed items.</small><div class="list" id="areas"></div></section>`,'Tools')
 const draw=()=>{
  const by=$('#by').value.toLowerCase(),groups=new Map()
  for(const q of seen){
   const k=q[by]||'Other'
   if(!groups.has(k))groups.set(k,{n:0,miss:new Set()})
   const g=groups.get(k);g.n++;if(!used.get(q.id).ok)g.miss.add(q.id)
  }
  const list=$('#areas');list.replaceChildren()
  const score=g=>100*(1-g.miss.size/g.n)
  for(const [k,g] of [...groups].sort((a,b)=>score(a[1])-score(b[1]))){
   const btn=listRow(list,`${k} · ${Math.round(score(g))}% · ${g.miss.size} missed of ${g.n}`,()=>home(g.miss,k))
   btn.disabled=!g.miss.size
  }
  if(!seen.length)list.textContent='Finish a block or import progress to see your results.'
 }
 $('#by').onchange=draw;draw()
}
function planner(){
 const plan=state.progress.plans[step]||{target:40,bank:''},items=stepItems()
 frame(`<section class="study stack"><span class="tag">${title[step]}</span><h1>Daily study plan</h1><div class="panel stack">
 <label>Question bank<select id="scope"><option value="">All banks</option>${options([...new Set(items.map(q=>q.bank))])}</select></label>
 <label>New questions per day<input type="number" id="goal" min="1" max="500" value="${Number(plan.target)}"></label>
 <div id="pace"></div><button id="schedule">Save goal</button><button id="today" class="primary">Start today’s work</button></div></section>`,'Tools')
 const used=recent(),midnight=new Date().setHours(0,0,0,0)
 const first=new Map()
 for(const e of Object.values(state.progress.events))first.set(e.id,Math.min(first.get(e.id)??Infinity,e.at))
 $('#scope').value=plan.bank||''
 const draw=()=>{
  const target=Math.max(1,Math.min(500,Math.floor(+$('#goal').value)||1)),scope=$('#scope').value
  const pool=items.filter(q=>!scope||q.bank===scope),unused=pool.filter(q=>!used.has(q.id))
  const done=pool.filter(q=>first.get(q.id)>=midnight).length,n=Math.min(Math.max(0,target-done),unused.length,40)
  $('#pace').innerHTML=`<strong>${done} / ${target} new today</strong><progress max="${target}" value="${done}"></progress><small>${fmt(unused.length)} unused · ${Math.ceil(unused.length/target)} full study days at this pace</small>`
  const persist=()=>{state.progress.plans[step]={target,bank:scope,at:Date.now()};return save()}
  on('schedule',async()=>{await persist();notify('Study goal saved')})
  $('#today').disabled=!n
  $('#today').textContent=n?'Start next '+n+' · Tutor':'Daily goal complete'
  on('today',async()=>{
   await persist()
   const ids=new Set()
   for(const x of unused){for(const v of x.group?bank.groups.get(x.group):[x])if(v.correct>=0)ids.add(v.id);if(ids.size>=n)break}
   beginSet([...ids],'Tutor','Daily plan')
  })
 }
 $('#goal').oninput=$('#scope').onchange=draw;draw()
}
function editArticle(a){
 pop('Article note','<textarea id="artText" maxlength="16000"></textarea><button id="saveArt">Save note</button>')
 $('#artText').value=state.progress.articles[a.id]?.value||''
 on('saveArt',async()=>{state.progress.articles[a.id]={value:$('#artText').value,at:Date.now()};await save();article(a.id)})
}
function notebook(){
 frame(`<section class="study stack"><h1>Notebook</h1><input id="findNote" placeholder="Search notes"><div id="notesList" class="list"></div></section>`,'Tools')
 const draw=()=>{
  const el=$('#notesList');el.replaceChildren()
  for(const kind of ['notes','articles'])for(const [id,e] of Object.entries(state.progress[kind])){
   if(!e.value||!e.value.toLowerCase().includes($('#findNote').value.toLowerCase()))continue
   const q=bank.questions.get(id),a=bank.articles.get(+id)
   if(!q&&!a)continue
   listRow(el,(q?title[q.step]+' · '+q.topic:a.title)+' — '+e.value,()=>q?inspect(q):article(+id))
  }
  if(!el.childElementCount)el.textContent='No matching notes.'
 }
 $('#findNote').oninput=draw;draw()
}
async function inspect(q){
 const item=await bank.content(q)
 pop(title[q.step]+' · '+q.k,'<div id="preview" class="copy"></div><div class="row"><button id="practice">Practice</button><button id="showAnswer">Explanation</button></div>')
 on('practice',()=>beginSet(q.group?bank.groups.get(q.group).map(x=>x.id):[q.id],'Tutor','Browse'))
 on('showAnswer',()=>{ $('#showAnswer').disabled=true;paint($('#preview'),'<hr><b>Answer '+String.fromCharCode(65+q.correct)+'</b>'+item.e) })
 await paint($('#preview'),item.s+item.o.map(([s],i)=>'<p>'+String.fromCharCode(65+i)+'. '+s+'</p>').join(''))
}
function browse(){
 frame(`<section class="study stack"><span class="tag">${title[step]}</span><h1>Browse questions</h1>
 <input id="findQ" type="search" placeholder="Search ID, system, topic or subject"><button id="full">Search stems and explanations</button><small id="found"></small><div id="hits" class="list"></div><button id="moreQ">Show more</button></section>`,'Tools')
 const items=stepItems();let matches=items,limit=50,request=0
 const query=()=>$('#findQ').value.toLowerCase().trim()
 const draw=()=>{
  $('#hits').replaceChildren()
  for(const q of matches.slice(0,limit))listRow($('#hits'),q.k+' · '+q.topic+' · '+q.bank,()=>inspect(q))
  $('#found').textContent=fmt(matches.length)+' matches';$('#moreQ').hidden=matches.length<=limit
 }
 const g=generation
 $('#findQ').oninput=()=>{
  ++request;limit=50
  const word=query();matches=items.filter(x=>[x.k,x.ext,x.topic,x.subject,x.system,x.bank].join(' ').toLowerCase().includes(word));draw()
 }
 on('moreQ',()=>{limit+=50;draw()})
 on('full',async()=>{
  const term=query(),r=++request
  if(!term)return notify('Enter a search term.')
  matches=[];limit=50;$('#hits').replaceChildren()
  for(const [i,q] of items.entries()){
   if(g!==generation||request!==r)return
   if(i%100===0)$('#found').textContent='Scanning locally · '+Math.floor(i*100/items.length)+'%'
   const item=await bank.content(q)
   if((item.s+' '+item.e).replace(/<[^>]+>/g,' ').toLowerCase().includes(term))matches.push(q)
  }
  if(g===generation&&request===r)draw()
 })
 draw()
}


function cardEditor(id,source={}){
 const c=id?state.progress.cards[id]:source
 pop('Flashcard',`<div class="stack"><label>Front<textarea id="front" maxlength="15000"></textarea></label><label>Back<textarea id="back" maxlength="30000"></textarea></label><div class="row"><button class="primary" id="saveCard">Save card</button>${id?'<button id="removeCard">Archive</button>':''}</div></div>`)
 $('#front').value=c.front||'';$('#back').value=c.back||''
 on('saveCard',async()=>{
  const front=$('#front').value.trim(),back=$('#back').value.trim()
  if(!front||!back){$('#back').placeholder='Complete both sides';return}
  state.progress.cards[id||crypto.randomUUID()]={due:0,days:0,step,...c,front,back,at:Date.now()}
  await save();modal.close();if($('#cardList'))deck();notify('Flashcard saved')
 })
 on('removeCard',async()=>{c.deleted=true;c.at=Date.now();await save();modal.close();deck()})
}
function deck(){
 const cards=Object.entries(state.progress.cards).filter(([,c])=>!c.deleted&&c.step===step).sort((a,b)=>a[1].due-b[1].due),due=cards.filter(([,c])=>c.due<=Date.now())
 frame(`<section class="study stack"><span class="tag">${title[step]} · Spaced review</span><h1>${due.length} due · ${cards.length} cards</h1>
 <div class="row"><button id="review" class="primary" ${due.length?'':'disabled'}>Study due</button><button id="create">New card</button><button id="tsv">Export TSV</button></div>
 <small>Create cards from the review screen or from selected article text. The optional TSV export is unencrypted and can be imported in Anki.</small>
 <input id="findCard" placeholder="Search cards"><div id="cardList" class="list"></div></section>`,'Tools')
 const show=()=>{
  const list=$('#cardList');list.replaceChildren()
  for(const [id,c] of cards)if((c.front+' '+c.back).toLowerCase().includes($('#findCard').value.toLowerCase()))listRow(list,c.front.slice(0,150)+' · '+(c.due<=Date.now()?'Due':new Date(c.due).toLocaleDateString()),()=>cardEditor(id))
 }
 $('#findCard').oninput=show;show();on('create',()=>cardEditor())
 on('tsv',()=>{
  if(!cards.length||!confirm('Export plaintext flashcards? Only save this file in a protected folder.'))return
  const cell=s=>esc(s).replace(/\t/g,' ').replace(/\r?\n/g,'<br>')
  download('SynaptiQ-cards.tsv','#separator:tab\n#html:true\n'+cards.map(([,c])=>cell(c.front)+'\t'+cell(c.back)).join('\n'))
 })
 function next(){
  const row=due.shift()
  if(!row)return deck()
  const [,c]=row
  pop('Review · '+(due.length+1)+' remaining',`<div class="stack"><div class="plain">${esc(c.front)}</div><button id="flip">Show answer</button><div class="plain accent" id="solution" hidden>${esc(c.back)}</div><div class="row" id="rating"></div></div>`)
  on('flip',()=>{
   $('#flip').hidden=true;$('#solution').hidden=false
   const gap=c.days||0
   for(const [label,d] of [['Again',0],['Hard',Math.max(1,Math.round(gap*1.2))],['Good',Math.max(2,Math.round(gap*2.5))],['Easy',Math.max(4,Math.round(gap*3.5))]]){
    listRow($('#rating'),label+' · '+(d?d+'d':'10m'),async()=>{
     c.days=d;c.due=Date.now()+(d?d*86400000:600000);c.at=Date.now()
     $('#rating').replaceChildren();await save();next()
    })
   }
  })
 }
 on('review',next)
}
function calculator(){
 pop('Calculator',`<div class="grid"><input aria-label="First value" id="aNum" type="number" value="0"><input aria-label="Second value" id="bNum" type="number" value="0"></div><div id="operations" class="row spacer"></div><output class="big" id="answerNum">0</output>`)
 for(const op of ['+','−','×','÷','% of','√'])listRow($('#operations'),op,()=>{
  const a=+$('#aNum').value,b=+$('#bNum').value
  const result={'+':a+b,'−':a-b,'×':a*b,'÷':a/b,'% of':a*b/100,'√':Math.sqrt(a)}[op]
  $('#answerNum').textContent=Number.isFinite(result)?Number(result.toPrecision(12)):'Undefined'
 })
}
function runnerExtras(s,q,item,move){
 const p=state.progress
 on('calc',calculator)
 on('suspend',async()=>{s.at=Date.now();await save();historyPage()})
 on('jump',()=>{
  pop('Navigator','<small>● answered · ★ flagged</small><div id="numbers" class="row spacer"></div>')
  s.ids.forEach((id,i)=>listRow($('#numbers'),(i+1)+(s.answers[id]!==undefined?' ●':'')+(p.flags[id]?.value?' ★':''),()=>move(i)).classList.toggle('active',i===s.pos))
 })
 const stem=$('#stem'),mark=$('#highlight')
 function restore(){
  const ranges=p.marks[q.id]?.value||[]
  const walker=document.createTreeWalker(stem,NodeFilter.SHOW_TEXT)
  const nodes=[];let el,n=0
  while((el=walker.nextNode())){nodes.push([el,n]);n+=el.length}
  for(const [node,start] of nodes){
   const end=start+node.length
   for(const [a,b] of [...ranges].sort((l,r)=>r[0]-l[0])){
    if(a>=end||b<=start)continue
    const range=document.createRange()
    range.setStart(node,Math.max(0,a-start));range.setEnd(node,Math.min(node.length,b-start))
    range.surroundContents(document.createElement('mark'))
   }
  }
 }
 restore()
 mark.onpointerdown=e=>e.preventDefault()
 mark.onclick=async()=>{
  const sel=getSelection()
  if(!sel.rangeCount||sel.isCollapsed||!stem.contains(sel.getRangeAt(0).commonAncestorContainer)){
   if(p.marks[q.id]?.value.length&&confirm('Clear highlights for this question?')){
    p.marks[q.id]={value:[],at:Date.now()};await save()
    for(const el of stem.querySelectorAll('mark'))el.replaceWith(...el.childNodes)
   }else notify('Select text in the stem, then tap Highlight.')
   return
  }
  const span=sel.getRangeAt(0),pre=span.cloneRange()
  pre.selectNodeContents(stem);pre.setEnd(span.startContainer,span.startOffset)
  const start=pre.toString().length,end=start+span.toString().length
  const entries=[...(p.marks[q.id]?.value||[]),[start,end]].sort((a,b)=>a[0]-b[0])
  const value=[]
  for(const [a,b] of entries){
   const last=value.at(-1)
   if(last&&a<=last[1])last[1]=Math.max(last[1],b)
   else value.push([a,b])
  }
  sel.removeAllRanges()
  for(const el of stem.querySelectorAll('mark'))el.replaceWith(...el.childNodes)
  p.marks[q.id]={value,at:Date.now()};restore();await save()
 }
 on('makeCard',()=>{
  const selection=String(getSelection()||'').trim(),answer=document.querySelectorAll('.choice')[q.correct]?.textContent
  cardEditor(null,{front:selection||stem.innerText,back:(answer||'')+'\n\n'+$('#explanation').innerText,step:q.step,question:q.id})
 })
}
start()

