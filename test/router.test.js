import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { summarize } from '../lib/policy.js'
import { endpoint, bridge } from '../lib/bridge.js'
import { createStore } from '../lib/state.js'
import { createEngine, provider } from '../lib/router.js'

const now = Date.parse('2026-12-25T15:59:30Z')
const config = { allowed:['codearts','qodercn','workbuddy'] }
const item = value => ({ value, at:now, stale:false })
const model = 'example-1'
const request = { provider, model, messages:[{role:'user',content:'PRIVATE'}] }
const fixture = () => ({
  'provider.status':item({ statuses:{qodercn:{closed:false}} }),
  'qodercn/account.list':item({accounts:[{provider:'qodercn',id:'a',enabled:true}]}),
  'qodercn/credits.balances':item({accounts:[{accountId:'a',updatedAt:now,
    balance:{total:13,packages:[{active:true,remaining:13,expiresAt:now+90000}]}}]}),
  'qodercn/model.list':item({source:'remote',models:[{id:model,isFree:true,disabled:false}]}),
  'codearts/managed.snapshot':item({enabled:true,accounts:[{enabled:true,signedIn:true,
    updatedAt:now,windows:[{name:'免费日额度',balance:2}]}]}),
  'codearts/managed.models':item({source:'remote',models:[{id:model,free:true,enabled:true}]}),
  'workbuddy/workbuddy.snapshot':item({enabled:true,accounts:[{enabled:true,signedIn:true,updatedAt:now,balance:20}]}),
  'workbuddy/workbuddy.models':item({source:'remote',models:[{id:model,free:true,enabled:true}]})
})
const catalog = f => f['codearts/managed.models'].value
const account = f => f['codearts/managed.snapshot'].value.accounts[0]
const choices = (f,t=now) => summarize(f,config,t).candidates.map(c=>c.route)
test('no opt-in means no routing',()=>assert.deepEqual(summarize(fixture(),{allowed:[]},now).candidates,[]))
test('sort by expiry, exclude auto-paid WorkBuddy',()=>{
  assert.deepEqual(choices(fixture()),['codearts','qodercn'])
})
test('UTC+8 date rollover invalidates previous daily window',()=>{
  assert.deepEqual(choices(fixture(),now+30000),['qodercn'])
})
for (const [name,mutate] of Object.entries({
  'unknown pricing':f=>delete catalog(f).models[0].free,
  'disabled':f=>catalog(f).models[0].enabled=false,
  'subscription only':f=>catalog(f).models[0].subscriptionOnly=true,
  'contradictory price':f=>catalog(f).models[0].rate={label:'x1'},
  'ambiguous model':f=>catalog(f).models.push({id:model,free:false}),
  'cached':f=>catalog(f).source='cached',
  'stale':f=>f['codearts/managed.snapshot'].stale=true,
  'expired account data':f=>account(f).updatedAt-=180001,
  'future':f=>account(f).updatedAt++,
  'logged out':f=>account(f).signedIn=false,
  'uneven pool':f=>f['codearts/managed.snapshot'].value.accounts.push({enabled:true,signedIn:false}),
  'estimated':f=>account(f).windows[0].estimate=true,
  'model exclusion':f=>account(f).windows[0].notModels=[model],
  'unknown deadline':f=>account(f).windows[0].resetsAt='invalid',
  'zero':f=>account(f).windows[0].balance=0,
  'expired':f=>account(f).windows[0].resetsAt=now,
  'paid fallback':f=>account(f).freeTierExhausted=true
})) test('block '+name,()=>{const f=fixture();mutate(f);assert.deepEqual(choices(f),['qodercn'])})

test('pack switch and account-to-wallet matching',()=>{
  const f=fixture()
  f['qodercn/credits.balances'].value.accounts[0].accountId='other'
  assert.deepEqual(choices(f),['codearts'])
  const g=fixture()
  g['provider.status'].value.statuses.qodercn.closed=true
  assert.deepEqual(choices(g),['codearts'])
})
function rig(overrides={}) {
  const streamCalls=[],log=[]
  const llm={listModels:async()=>[{id:model}],async *stream(o) {
    streamCalls.push(o.provider)
    yield {type:'usage',usage:{inputTokens:10,outputTokens:5,cacheReadTokens:4}}
    yield {type:'finish',reason:{kind:'stop'}}
  }}
  const store={read:()=>({...config,log}),record:row=>log.push(row)}
  const router=createEngine({llm,store,snapshot:fixture,clock:()=>now,...overrides})
  return {llm,router,streamCalls,log}
}
test('one catalog entry, one dispatch, no message in local history',async()=>{
  const {router,streamCalls,log}=rig()
  assert.deepEqual(await router.listModels(),[{id:model,provider,name:model}])
  assert.equal((await Array.fromAsync(router.stream(request))).length,2)
  assert.deepEqual(streamCalls,['codearts'])
  assert.equal(log[0].tokens,19)
  assert.ok(!JSON.stringify(log).includes('PRIVATE'))
})
test('catalog missing in host falls through before dispatch',async()=>{
  const {router,llm,streamCalls}=rig()
  llm.listModels=async name=>name==='codearts'?[]:[{id:model}]
  await Array.fromAsync(router.stream(request))
  assert.deepEqual(streamCalls,['qodercn'])
})
test('fresh check just before dispatch and no fuzzy matching',async()=>{
  let n=0
  const {router,streamCalls}=rig({snapshot:()=>++n===1?fixture():{}})
  await assert.rejects(Array.fromAsync(router.stream(request)))
  assert.deepEqual(streamCalls,[])
  await assert.rejects(Array.fromAsync(rig().router.stream({...request,model:'example'})))
})
test('never replay a partially sent request',async()=>{
  const {router,llm,log}=rig()
  let calls=0
  llm.stream=async function*(){ calls++;yield {type:'text'};throw Error('hidden') }
  await assert.rejects(Array.fromAsync(router.stream(request)),/未自动重放/)
  assert.equal(calls,1)
  assert.equal(log[0].status,'失败')
})
test('cancellation and concurrent requests release locks',async()=>{
  const {router,streamCalls}=rig()
  const controller=new AbortController()
  controller.abort()
  await assert.rejects(Array.fromAsync(router.stream({...request,signal:controller.signal})),{name:'AbortError'})
  const first=router.stream(request)
  await first.next()
  await Array.fromAsync(router.stream(request))
  await first.return()
  await Array.fromAsync(router.stream(request))
  assert.deepEqual(streamCalls,['codearts','qodercn','codearts'])
})
test('settings persist, invalid channels rejected, history bounded',t=>{
  const dir=mkdtempSync(join(tmpdir(),'fr-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const store=createStore(dir)
  store.toggle('trae',true)
  assert.throws(()=>store.toggle('workbuddy',true))
  assert.throws(()=>store.toggle('other',true))
  for(let i=0;i<205;i++) store.record({at:i})
  const state=createStore(dir).read()
  assert.deepEqual(state.allowed,['trae'])
  assert.equal(state.log.length,200)
  assert.equal(state.log[0].at,204)
})
test('upstream bridge reads snapshots only and verifies correlation',async()=>{
  let mismatch=false
  const snapshot=bridge({effect:()=>{},connection:{createPeer:()=>({}),createSharedFetchHandler:()=>({
    async fetch(req){
      const msg=await req.json()
      assert.equal(msg.payload.method,'settings.snapshot')
      return Response.json({type:'server-response',rpcId:mismatch?'wrong':msg.rpcId,
        result:{ok:true,value:{entries:fixture()}}})
    }
  })}})
  assert.deepEqual(await snapshot(),fixture())
  mismatch=true
  await assert.rejects(snapshot())
})
test('origin, method and host authorization checks',async()=>{
  let calls=0
  const connection={}
  const api=endpoint({connection},()=>++calls)
  async function run(origin,method='view'){
    const req=new Request('http://local/api/free-router',{method:'POST',headers:{origin,'content-type':'application/json'},
      body:JSON.stringify({type:'client-request',method:'free-router',rpcId:'x',payload:{method,payload:{}}})})
    return (await (await api.fetch(req)).json()).result.ok
  }
  assert.ok(await run('http://local'))
  assert.ok(!await run('http://different'))
  assert.ok(!await run('http://local','admin'))
  connection.requestRejection=()=>403
  assert.ok(!await run('http://local'))
  assert.equal(calls,1)
})
test('client mounts settings, distinguishes server verification from local status',()=>{
  let client,slot
  const window={__ModuleLoader__:{load:m=>client=m.factory(()=>({}))}}
  runInNewContext(readFileSync(new URL('../lib/client.js',import.meta.url),'utf8'),{window})
  client.apply({slots:{inject:(_,fn)=>fn(),register:meta=>slot=meta}})
  assert.equal(slot.id,provider)
  const yes={verified:true,outcome:{kind:'claimed',credit:6}}
  const text=client.verifiedText({results:[yes,{...yes,verified:false},{...yes,queryFailed:true},
    {verified:true,outcome:{kind:'not-claimed'}}]})
  assert.match(text,/1 \/ 4/)
  assert.match(text,/回执积分 6/)
})

for (const [id,flag,required] of [['trae','traeMaxMode',false],['raccoon','raccoonUnifiedModels',false]]) {
  test(id+' must reject enabled or missing billing switch',()=>{
    const f=JSON.parse(JSON.stringify(fixture()).replaceAll('qodercn',id))
    const select=()=>summarize(f,{allowed:[id]},now).candidates.length
    assert.equal(select(),0)
    f['automation/automation.status']=item({config:{[flag]:true}})
    assert.equal(select(),0)
    f['automation/automation.status'].value.config[flag]=required
    assert.equal(select(),1)
  })
}
test('host offline advertises zero models and denies direct requests',async()=>{
  const {router,streamCalls}=rig({snapshot:async()=>{throw Error('offline')}})
  assert.deepEqual(await router.listModels(),[])
  await assert.rejects(Array.fromAsync(router.stream(request)))
  assert.deepEqual(streamCalls,[])
})
