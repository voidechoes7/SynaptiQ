// Treat the known archive as bytes. No script, package or stylesheet is executed.
import {str,hex,must,seal,openBox,legacyId} from './core.js'
const size=1048576,original=553738997,archive=543863591,packHash="9601008073c314599522e10847c16658954b8f4766a37c9c8a58a319d2885015", fingerprint='b81eca24eaf8cbb6ddba0547206db8958a850ff0f47050909fdc81fd51f7dc25'
const digest=b=>crypto.subtle.digest('SHA-256',b)
const inflate=(s,kind)=>s.pipeThrough(new DecompressionStream(kind))
const read=async (b,kind)=>new Uint8Array(await new Response(inflate(new Blob([b]).stream(),kind)).arrayBuffer())
export async function install(files,store,key,progress){
 const blob=new Blob([...files].sort((a,b)=>a.name.localeCompare(b.name)))
 const split=blob.size===546432110,packed=blob.size===archive,total=packed?archive:original
 must(split||blob.size===total,'Select both SynaptiQ data files together, or the v1 source APK / both original ZIP parts')
 const reader=(split?inflate(blob.slice(50,50+0x2091e3c0).stream(),'deflate-raw'):blob.stream()).getReader()
 let block=new Uint8Array(size),used=0,n=0,bytes=0
 const hashes=[]
 async function save(){
  const name='bank/'+n++
  const data=block.subarray(0,used)
  bytes+=used;must(bytes<=total);hashes.push(...new Uint8Array(await digest(data)))
  await store.set(name,await seal(key,name,data))
  progress(Math.floor(100*bytes/total));used=0
 }
 for(;;){
  const {value,done}=await reader.read()
  if(done)break
  for(let i=0;i<value.length;){
   const len=Math.min(value.length-i,size-used)
   block.set(value.subarray(i,i+len),used);used+=len;i+=len
   if(used===size)await save()
  }
 }
 if(used)await save()
 must(bytes===total&&hex(await digest(new Uint8Array(hashes)))===(packed?packHash:fingerprint),'Unrecognized edition or damaged data. Use the original v1 files.')
 await store.set('installed',packed?'pack':true)
}
export async function catalog(store,key){
 const packed=(await store.get('installed'))==='pack',total=packed?archive:original,cache=new Map()
 async function slice(offset,length){
  const out=new Uint8Array(length)
  for(let i=0;i<length;){
   const n=Math.floor((offset+i)/size),name='bank/'+n
   if(!cache.has(n)){
    const b=await openBox(key,name,await store.get(name))
    if(cache.size>=10)cache.delete(cache.keys().next().value)
    cache.set(n,new Uint8Array(b))
   }
   const pos=(offset+i)%size,src=cache.get(n).subarray(pos,pos+length-i)
   must(src.length);out.set(src,i);i+=src.length
  }
  return out
 }
 const end=new DataView((await slice(total-22,22)).buffer)
 const dir=await slice(end.getUint32(16,true),end.getUint32(12,true))
 const dv=new DataView(dir.buffer),index=new Map()
 for(let i=0;i<dir.length;){
  must(dv.getUint32(i,true)===0x02014b50)
  const len=dv.getUint16(i+28,true),name=str(dir.subarray(i+46,i+46+len)).replace('assets/www/','')
  let k=name.match(/^step(\d)\/data\/d-(\d+)\./)
  const lib=name.match(/^shared\/L-(\d+)\./),media=name.match(/^img\/.*\/([^/]+)\.(\w+)$/)
  const code=k?k[1]+'-'+k[2]:lib?'lib-'+lib[1]:media?'img-'+media[1]:name
  index.set(code,{offset:dv.getUint32(i+42,true),len:dv.getUint32(i+20,true),method:dv.getUint16(i+10,true),ext:media?.[2]})
  i+=46+len+dv.getUint16(i+30,true)+dv.getUint16(i+32,true)
 }
 async function member(code){
  const part=index.get(code);must(part,'Missing asset '+code)
  const {offset,len,method}=part,head=new DataView((await slice(offset,30)).buffer)
  const body=await slice(offset+30+head.getUint16(26,true)+head.getUint16(28,true),len)
  return method===8?read(body,'deflate-raw'):body
 }
 const questions=new Map(),articles=new Map(),configs=[],groups=new Map()
 for(const step of [1,2,3]){
  const page=str(await member('step'+step+(packed?'/data.json':'/index.html')))
  const c=JSON.parse(packed?page:page.split('<script id="cfg" type="application/json">')[1].split('</script>')[0])
  const q=c.q,a=c.lib.arts
  configs[step]=c
  for(const [i,k] of a.id.entries()){
   if(!articles.has(k))articles.set(k,{id:k,title:a.t[i],paths:a.p[i].map(p=>c.lib.paths[p]),source:c.lib.sources[a.s[i]],chunk:'lib-'+a.c[i],related:new Set()})
   const rel=articles.get(k).related
   for(const [,ids] of c.lib.prac[k]||[])for(const id of ids)rel.add(step+':'+id)
  }
  for(const [i,k] of q.id.entries()){
   const id=step+':'+k,group=q.gpos[i]>0?step+':'+q.bank[i]+':'+q.grp[i]:null
   const item={id,k,step,family:c.families.find(f=>f.banks.includes(q.bank[i]))?.name,bankIndex:q.bank[i],peer:q.peer[i],correct:q.cor[i],ext:q.ext[i],bank:c.banks[q.bank[i]].name,subject:c.subjects[q.subj[i]],
    system:c.systems[q.sys[i]],topic:c.topics[q.top[i]],difficulty:c.diffs[q.diff[i]],chunk:step+'-'+q.chunk[i],group,pos:q.gpos[i]}
   questions.set(id,item)
   if(group){if(!groups.has(group))groups.set(group,[]);groups.get(group).push(item)}
  }
 }
 for(const list of groups.values())list.sort((a,b)=>a.pos-b.pos)
 must(questions.size===48833&&articles.size===2965)
 const chunks=new Map()
 async function content(item){
  if(!chunks.has(item.chunk)){
   const data=JSON.parse(str(await read(await member(item.chunk),'gzip')))
   if(chunks.size>=6)chunks.delete(chunks.keys().next().value)
   chunks.set(item.chunk,data)
  }
  const value=chunks.get(item.chunk)[item.k??item.id];must(value!=null,'Missing entry')
  return value
 }
 async function media(id){
  const code='img-'+id,type={mp3:'audio/mpeg',webp:'image/webp',avif:'image/avif'}[index.get(code)?.ext]
  must(type,'Unknown media')
  return new Blob([await member(code)],{type})
 }
 async function mapping(progress){
  const map=new Map(),arr=[...questions.values()]
  for(let i=0;i<arr.length;i+=500){
   await Promise.all(arr.slice(i,i+500).map(async x=>{
    const step=x.step===2?'step2ck':'step'+x.step
    map.set(await legacyId(step+':'+x.k),x.id)
   }))
   progress(Math.round(100*map.size/arr.length))
  }
  return map
 }
 return {questions,articles,content,media,groups,mapping,collections:configs.map(c=>c.banks),families:configs.map(c=>c.families),labs:configs[1].labs}
}
