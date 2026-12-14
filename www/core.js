const subtle=crypto.subtle, enc=new TextEncoder(), dec=new TextDecoder()
export const utf=s=>enc.encode(s), str=b=>dec.decode(b), rand=n=>crypto.getRandomValues(new Uint8Array(n))
export function must(test,msg='Invalid file or format'){if(!test)throw Error(msg)}
export function b64(data){
 const buf=new Uint8Array(data);let s=''
 for(let i=0;i<buf.length;i+=8192)s+=String.fromCharCode(...buf.subarray(i,i+8192))
 return btoa(s)
}
const un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
export const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
export async function passwordKey(secret,salt,iterations=600000){
 const material=await subtle.importKey('raw',utf(secret),'PBKDF2',false,['deriveKey'])
 return subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations,salt},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export async function seal(key,label,data){
 const iv=rand(12)
 return {iv,body:await subtle.encrypt({name:'AES-GCM',iv,additionalData:utf(label)},key,data)}
}
export async function openBox(key,label,{iv,body}){
 return subtle.decrypt({name:'AES-GCM',iv,additionalData:utf(label)},key,body)
}
export const newCode=()=>hex(rand(32))
async function shared(code){
 must(/^[a-f0-9]{64}$/i.test(code),'Enter the 64-character transfer key')
 return subtle.importKey('raw',Uint8Array.from(code.match(/../g),x=>parseInt(x,16)),'AES-GCM',false,['encrypt','decrypt'])
}
export async function transfer(data,code){
 const {iv,body}=await seal(await shared(code),'SynaptiQ/1',utf(JSON.stringify(data)))
 return {format:'synaptiq-1',iv:b64(iv),ciphertext:b64(body)}
}
export async function decode(file,secret){
 const med=file.format==='qynx-encrypted-progress'
 must(med||file.format==='synaptiq-1')
 if(med)must(file.version===1&&file.kdf==='PBKDF2-SHA256'&&file.cipher==='AES-256-GCM'&&file.iterations===100000&&un64(file.salt).length===16)
 const key=med?await passwordKey(secret,un64(file.salt),100000):await shared(secret)
 const iv=un64(file.iv);must(iv.length===12)
 const plain=await openBox(key,med?'QYNX-PROGRESS-1':'SynaptiQ/1',{iv,body:un64(file.ciphertext)})
 const data=JSON.parse(str(plain))
 if(med)must(data.format==='qynx-progress'&&data.version===1)
 else must(data.format==='synaptiq-progress')
 return data
}
// UUIDv5 is only an identifier for matching records from the original catalog.
export async function legacyId(id){
 const ns=Uint8Array.from('2d65d405e7854d788f5901f76f9ae927'.match(/../g),x=>parseInt(x,16))
 const bytes=new Uint8Array(await subtle.digest('SHA-1',new Uint8Array([...ns,...utf(id)])))
 bytes[6]=bytes[6]&15|80;bytes[8]=bytes[8]&63|128
 return hex(bytes.slice(0,16)).replace(/(.{8})(....)(....)(....)(.*)/,'$1-$2-$3-$4-$5')
}
export function empty(){return {format:'synaptiq-progress',events:{},sessions:{},flags:{},notes:{},cards:{},plans:{},marks:{},articles:{}}}
export function migrate(data,map){
 const result=empty(),items=new Map(),unknown=new Set()
 for(const v of data.items)items.set(v.block_id+':'+v.position,v.question_id)
 for(const v of data.attempts){
  const i=v.block_id+':'+v.position, old=items.get(i), id=map.get(old)
  if(!id||typeof v.is_correct!=='boolean'){unknown.add(old||i);continue}
  result.events['mf:'+i]={id,choice:v.selected_answer-1,ok:v.is_correct,at:Date.parse(v.answered_at)||0}
 }
 for(const v of data.bookmarks){
  const id=map.get(v.question_id)
  if(id)result.flags[id]={value:true,at:Date.parse(v.created_at)||0}
  else unknown.add(v.question_id)
 }
 let omitted=0
 const byBlock=new Map()
 for(const v of data.items){
  if(!byBlock.has(v.block_id))byBlock.set(v.block_id,[])
  byBlock.get(v.block_id).push(v)
 }
 for(const b of data.blocks||[]){
  const members=(byBlock.get(b.id)||[]).sort((a,b)=>a.position-b.position)
  const ids=members.map(v=>map.get(v.question_id))
  if(!ids.length||ids.some(v=>!v)||new Set(ids).size!==ids.length||ids.length!==b.question_count){omitted++;continue}
  const answers={}
  for(const [i,v] of members.entries()){
   const attempt=result.events['mf:'+b.id+':'+v.position]
   if(attempt)answers[ids[i]]=attempt.choice
  }
  const done=!!b.finished_at||b.status==='finished'||b.status==='completed'
  const at=Math.max(Date.parse(b.finished_at||b.created_at)||0,...members.map(v=>result.events['mf:'+b.id+':'+v.position]?.at||0))
  result.sessions['mf:'+b.id]={mode:b.mode==='tutor'?'Tutor':'Exam',pos:Math.max(0,members.findIndex(v=>v.position===b.current_position)),ids,answers,imported:Object.keys(answers),at,done,left:Math.max(1,90*ids.length-(b.elapsed_seconds||0)),cross:{},name:'MedFlux'}
 }
 return {result,unknown:[...unknown],omitted}
}
export function merge(local,other,known){
 must(other.format===local.format)
 const out=structuredClone(local)
 for(const kind of ['events','sessions','flags','notes','cards','plans','marks','articles']){
  for(const [k,v] of Object.entries(other[kind]||{})){
   must(!['__proto__','constructor','prototype'].includes(k)&&Number.isFinite(v.at))
   if(kind==='sessions')must(v.ids.length&&v.ids.every(id=>known.has(id))&&Number.isInteger(v.pos)&&v.ids[v.pos])
   else if(kind==='plans')must(['1','2','3'].includes(k)&&v.target>0&&v.target<=500)
   else if(kind==='cards')must(typeof v.front==='string'&&typeof v.back==='string'&&Number.isFinite(v.due))
   else if(kind==='articles')must(/^\d+$/.test(k)&&typeof v.value==='string')
   else must(known.has(kind==='events'?v.id:k),'Different catalog')
   if(kind==='events')must(typeof v.ok==='boolean'&&Number.isInteger(v.choice))
   const prev=out[kind][k]
   if(!prev||prev.at<v.at||prev.at===v.at&&JSON.stringify(prev)<JSON.stringify(v))out[kind][k]=v
  }
 }
 return out
}
