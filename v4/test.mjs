import './build.mjs'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Script,runInNewContext} from 'node:vm'
import {accountStorage} from './storage.mjs'
const shell=readFileSync('v4-local.html','utf8').split('<script type="module">')[1].split('</script>')[0]
new Function('return (async()=>{'+shell+'})()')
const game=JSON.parse(shell.match(/^const game=(.*)$/m)[1])
for(const [,code] of game.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new Script(code)
assert(!/\b(localStorage|sessionStorage)\b/.test(game))
const map=new Map([['mahjongV3Official','legacy']])
const raw={get length(){return map.size},key:i=>[...map.keys()][i],getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}
const id=n=>'00000000-0000-0000-0000-00000000000'+n
assert.throws(()=>accountStorage(raw,''))
const a=accountStorage(raw,id(1)),b=accountStorage(raw,id(2))
const KEY='mahjongV3Official',RECOVERY_KEY=KEY+'_recovery'
function save(accountLocal,name){
 const db={players:[name],matches:[{name}],active:{name}}
 return runInNewContext(game.slice(game.indexOf('function save(){'),game.indexOf('function showStorageNotice'))+';save()',{
  accountLocal,KEY,RECOVERY_KEY,db,OFFICIAL_STAGE_LOCAL_INPUT_LOCKED:false,storageReadError:null,
  document:{getElementById:()=>null},window:{dispatchEvent(){}},Event,diagProbe:()=>({state:"ok"}),diagRecord(){},alert:console.log
 })
}
assert(save(a,'A'))
assert.equal(b.getItem(KEY),null)
assert(save(b,'B'))
assert.equal(JSON.parse(b.getItem(RECOVERY_KEY)).active.name,'B')
assert.equal(a.length,2)
assert.equal(a.key(0),KEY)
a.close()
assert.throws(()=>a.setItem(KEY,'late'))
const again=accountStorage(raw,id(1))
assert.equal(JSON.parse(again.getItem(KEY)).matches[0].name,'A')
again.removeItem(KEY)
assert.equal(JSON.parse(b.getItem(KEY)).players[0],'B')
assert.equal(map.get(KEY),'legacy')
console.log('PASS: shell, game, owner isolation, backup, switch, stale writes, legacy preservation')
