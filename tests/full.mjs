import {install,catalog} from '../www/bank.js'
import {passwordKey} from '../www/core.js'
import {openAsBlob} from 'node:fs'
const file=await openAsBlob(process.argv[2])
const key=await passwordKey('test',new Uint8Array(16))
const db=new Map()
await install([file],db,key,()=>{})
const c=await catalog(db,key)
console.log(c.questions.size,c.articles.size)
let bad=0,refs=new Set(),missing=0
for(const v of [...c.questions.values(),...c.articles.values()]){
 const item=await c.content(v)
 if(v.k&&v.correct<0)bad++
 if(!v.k)for(const q of v.related)if(!c.questions.has(q))missing++
 for(const match of JSON.stringify(item).matchAll(/data-i=\\"([\w-]+)/g))refs.add(match[1])
}
console.log('unkeyed',bad,'unresolved links',missing,'assets',refs.size)
for(const id of refs)if(!(await c.media(id)).size)throw Error('empty asset')
console.log('done')
