import test from 'node:test'
import assert from 'node:assert/strict'
import {b64,decode,empty,legacyId,merge,migrate,newCode,passwordKey,rand,seal,transfer,utf,openBox} from '../www/core.js'
const id='1:1038281',known=new Set([id])
test('transfer authenticates data, is randomized and excludes the key',async()=>{
 const code=newCode(),data=empty()
 data.notes[id]={value:'private test',at:1}
 const file=await transfer(data,code)
 assert.notDeepEqual(file,await transfer(data,code))
 assert(!JSON.stringify(file).includes(code))
 assert(!JSON.stringify(file).includes('private test'))
 assert.deepEqual(await decode(file,code),data)
 await assert.rejects(decode(file,newCode()))
 file.ciphertext=(file.ciphertext[0]==='X'?'Y':'X')+file.ciphertext.slice(1)
 await assert.rejects(decode(file,code))
})
test('storage binds a chunk to its address',async()=>{
 const key=await passwordKey('fixture',rand(16))
 const box=await seal(key,'bank/1',rand(32))
 await assert.rejects(openBox(key,'bank/2',box))
})
test('MedFlux v1 envelope, exact ID, attempt, flag and unmapped ID',async()=>{
 const uuid=await legacyId('step1:1038281')
 assert.equal(uuid,'0881bf82-6d54-5e27-a374-cf6c49921137')
 const item={block_id:'test',position:1,question_id:uuid}
 const raw={format:'qynx-progress',version:1,items:[item],attempts:[{...item,selected_answer:3,is_correct:true}],bookmarks:[item,{question_id:'other'}]}
 const salt=rand(16),pw='test-credential-not-real'
 const {iv,body}=await seal(await passwordKey(pw,salt,100000),'QYNX-PROGRESS-1',utf(JSON.stringify(raw)))
 const env={format:'qynx-encrypted-progress',version:1,kdf:'PBKDF2-SHA256',iterations:100000,cipher:'AES-256-GCM',salt:b64(salt),iv:b64(iv),ciphertext:b64(body)}
 await assert.rejects(decode(env,'incorrect'))
 const {result,unknown}=migrate(await decode(env,pw),new Map([[uuid,id]]))
 assert.deepEqual(unknown,['other'])
 assert(result.flags[id].value)
 assert.equal(result.events['mf:test:1'].choice,2)
 assert.deepEqual(merge(result,result,known),result)
})
test('merge keeps distinct attempts and latest edit; foreign IDs fail closed',()=>{
 const left=empty(),right=empty()
 left.notes[id]={value:'new',at:2};right.notes[id]={value:'old',at:1}
 left.events.a={id,at:1,choice:2,ok:true};right.events.b={id,at:2,choice:3,ok:false}
 const both=merge(left,right,known)
 assert.deepEqual(both,merge(right,left,known))
 assert.equal(both.notes[id].value,'new')
 assert.equal(Object.keys(both.events).length,2)
 assert.throws(()=>merge(left,right,new Set()))
})
test('MedFlux resumes only completely mapped blocks and keeps original positions',()=>{
 const data={items:[{block_id:'b',position:1,question_id:'one'},{block_id:'b',position:2,question_id:'two'}],
  blocks:[{id:'b',mode:'tutor',question_count:2,current_position:2}],attempts:[{block_id:'b',position:1,is_correct:true,selected_answer:3}],bookmarks:[]}
 const map=new Map([['one',id]])
 assert.equal(migrate(data,map).omitted,1)
 map.set('two','2:234')
 const s=migrate(data,map).result.sessions['mf:b']
 assert.equal(s.pos,1)
 assert.equal(s.answers[id],2)
 assert.equal(s.done,false)
})
test('flashcards and plans merge without rolling back new ratings',()=>{
 const one=empty(),two=empty()
 one.cards.a={at:10,due:100,front:'A',back:'B'}
 two.cards.a={at:5,due:50,front:'A',back:'B'}
 two.plans[1]={target:40,at:3}
 const result=merge(one,two,known)
 assert.equal(result.cards.a.due,100)
 assert.equal(result.plans[1].target,40)
})
