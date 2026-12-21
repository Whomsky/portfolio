import test from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import { buildSync } from 'esbuild'

const config = JSON.parse(readFileSync('wrangler.json', 'utf8'))
const { OWNER_ID: owner, WELCOME_ID: welcome, GUILD_ID: guild } = config.vars
const app = '1200000000000000001', visitor = '1200000000000000002', other = '1200000000000000003'
const url = 'https://worker.test/interactions'
const { privateKey, publicKey } = generateKeyPairSync('ed25519')
const code = buildSync({ entryPoints:['src/index.ts'], format:'esm', bundle:true, write:false }).outputFiles[0].text
const question = 'My private note @everyone <@' + other + '>'
const modal = { type:5, data:{custom_id:'submit',components:[{type:18,component:{type:4,custom_id:'question',value:question}}]} }
const click = custom_id => ({type:3, data:{custom_id}})
const command = (name, value) => ({type:2, member:{user:{id:owner}},data:{name,options:[{value}]}})

test('signed interactions in workerd with local D1 and simulated Discord', async t => {
  const calls = [], threads = new Map(), replies = []
  let serial = 1300000000000000000n
  let broken = ''
  const configCopy = JSON.parse(readFileSync('../src/contentdata/workshop.json','utf8'))
  const feed = {alias:'Whomsky', intro:'Hello', availability:'Available', email:'hi@whomsky.com',
    settings:{...configCopy,question:configCopy.question.en,hint:configCopy.hint.en,hintDe:configCopy.hint.de,questionDe:'Deine Frage?'},
    highlights:[{name:'Studio', title:'Moderator', description:'My work', platforms:['Discord','IRC'],
      links:[{platform:'Discord',url:'https://discord.gg/example'}], logo:'abcdef0123456789'}]}
  const mf = new Miniflare(convertV4MiniflareOptions({workers:[{
    name:'workshop',
    modules:true, script:code, compatibilityDate:config.compatibility_date,
    bindings:{...config.vars,APP_ID:app,BOT_TOKEN:'test-only',
      PUBLIC_KEY:Buffer.from(publicKey.export({format:'jwk'}).x,'base64url').toString('hex')},
    d1Databases:['DB'],
    outboundService: async req => {
      if(req.url==='https://whomsky.com/workshop.json'){
        assert.equal(req.headers.get('authorization'),null)
        return Response.json(feed)
      }
      const path = new URL(req.url).pathname.replace('/api/v10','')
      const data = JSON.parse((await req.text()) || 'null')
      calls.push({path,method:req.method,data})
      if(path.startsWith('/webhooks/')){
        assert.equal(req.headers.get('authorization'),null)
        replies.push(data)
        return Response.json({id:'reply'})
      }
      assert.equal(req.headers.get('authorization'),'Bot test-only')
      if(path==='/channels/'+welcome)return Response.json({id:welcome,type:0,guild_id:guild})
      if(path.endsWith('/threads')){
        if(broken==='denied')return Response.json({code:50013},{status:403})
        const id=String(++serial)
        const channel={id,guild_id:guild,owner_id:app,parent_id:welcome,type:broken==='public'?11:12,
          thread_metadata:{archived:false,locked:false,invitable:false}}
        threads.set(id,channel)
        return Response.json(channel)
      }
      if(path.includes('/thread-members/')) {
        if(broken==='member')return Response.json({code:50013},{status:403})
        return new Response(null,{status:204})
      }
      if(path.includes('/messages'))return Response.json({id:'1100000000000000000'})
      const id=path.split('/')[2], ch=threads.get(id)
      if(!ch)return Response.json({code:10003},{status:404})
      if(req.method==='PATCH')Object.assign(ch.thread_metadata,data)
      if(req.method==='DELETE')threads.delete(id)
      return Response.json(ch)
    }
  }]}))
  t.after(()=>mf.dispose())
  const db=await mf.getD1Database('DB')
  const migration=['0001_threads','0002_panel'].map(name=>readFileSync('migrations/'+name+'.sql','utf8')).join('\n').replace(/^--.*$/gm,'')
  for(const sql of migration.split(';').filter(q=>q.trim()))await db.prepare(sql.trim()).run()
  async function send(overrides, user=visitor, channel=welcome, age=0) {
    const body=JSON.stringify({application_id:app,id:String(++serial),token:'local',guild_id:guild,
      channel_id:channel,member:{user:{id:user}},...overrides})
    const ts=String(Math.floor(Date.now()/1000)-age)
    const signature=sign(null, Buffer.from(ts+body), privateKey).toString('hex')
    const result=await mf.dispatchFetch(url,{method:'POST',body,headers:{
      'X-Signature-Ed25519':signature,'X-Signature-Timestamp':ts}})
    if(!result.ok)return result.status
    return result.json()
  }
  async function wait(count) {
    for(let n=0;n<60 && replies.length<count;n++)await new Promise(r=>setTimeout(r,10))
    assert.equal(replies.length,count,JSON.stringify(calls.slice(-2)))
  }
  async function deferred(...args){
    const count=replies.length
    const response=await send(...args)
    assert.equal(response.type,5)
    assert.equal(response.data.flags,64)
    await wait(count+1)
    return replies.at(-1)
  }

  await t.test('rejects unsigned, stale, wrong-app and foreign-guild requests',async()=>{
    assert.equal((await mf.dispatchFetch(url,{method:'POST',body:'{}'})).status,401)
    assert.equal(await send({type:1},visitor,welcome,600),401)
    assert.equal(await send({type:1,application_id:'wrong'}),403)
    assert.equal((await send({type:1})).type,1)
    assert.equal((await send({...modal,guild_id:'wrong'})).data.flags,64)
    assert.equal((await send({type:2,data:{name:'setup'}})).type,4)
    assert.equal(calls.length,0)
  })
  await t.test('updates a single panel and opens a one-question modal',async()=>{
    await deferred(command('setup'))
    await deferred(command('setup'))
    assert.deepEqual(calls.filter(c=>c.path.includes(welcome+'/messages')).map(c=>c.method),['POST','PATCH'])
    const reply=await send({...click('start'),locale:'de'})
    assert.equal(reply.type,9)
    assert.equal(reply.data.components.length,1)
    assert.equal(reply.data.components[0].component.custom_id,'question')
    assert.equal(reply.data.components[0].label,'Deine Frage?')
    const worker=await mf.getWorker()
    const edits=()=>calls.filter(c=>c.path.includes(welcome+'/messages') && c.method==='PATCH')
    await worker.scheduled()
    assert.equal(edits().length,1)
    feed.highlights[0].name='Updated'
    await worker.scheduled()
    assert.equal(edits().length,2)
    const panel=edits().at(-1).data
    assert.equal(panel.flags,32768)
    assert.equal(panel.content,null)
    assert.equal(panel.components[0].accent_color,undefined)
    assert.equal(panel.components[0].components[0].content,'## Hey, I’m Whomsky.\nHello Available')
    assert.equal(panel.components[0].components.find(c=>c.type===14).divider,false)
    assert.doesNotMatch(JSON.stringify(panel),/hi@whomsky/)
    assert.match(panel.components[0].components.at(-1).content,/Legal notice.*Privacy notice/)
    const item=panel.components[0].components.find(c=>c.type===24).items[0]
    assert.equal(item.label,'Updated')
    assert.equal(item.components[0].accessory.size,4)
    assert.ok(item.components[0].components[0].content.endsWith('[Discord](https://discord.gg/example) · IRC'))
  })
  await t.test('no content on permission failure, public thread or missing member',async()=>{
    for(const mode of ['denied','public','member']){
      broken=mode
      const response=await deferred(modal)
      assert.match(response.content,/hi@whomsky/)
      assert(!JSON.stringify(calls).includes(question))
      assert.equal((await db.prepare('SELECT count(*) n FROM threads').first()).n,0)
    }
    broken=''
  })
  let id
  await t.test('concurrent submissions produce just one private conversation',async()=>{
    const n=replies.length
    await Promise.all([send(modal),send(modal)])
    await wait(n+2)
    const rows=(await db.prepare('SELECT * FROM threads').all()).results
    assert.equal(rows.length,1,JSON.stringify(calls.slice(-6)))
    assert.equal(rows[0].state,'open')
    assert(!JSON.stringify(rows).includes(question))
    id=rows[0].id
    const create=calls.filter(c=>c.path.endsWith('/threads')).at(-1)
    assert.equal(create.data.type,12)
    assert.equal(create.data.invitable,false)
    const posts=calls.filter(c=>JSON.stringify(c).includes(question))
    assert.equal(posts.length,1)
    assert.equal(posts[0].path,'/channels/'+id+'/messages')
    assert.deepEqual(posts[0].data.allowed_mentions,{parse:[],users:[owner]})
    for(const uid of [owner,visitor])assert(calls.some(c=>c.path==='/channels/'+id+'/thread-members/'+uid))
    assert.equal((await send(click('start'))).type,4)
  })
  await t.test('resume idle archive, protect controls, then lock and archive',async()=>{
    threads.get(id).thread_metadata.archived=true
    await deferred(click('continue'))
    assert.equal(threads.get(id).thread_metadata.archived,false)
    await deferred(click('close'),other,id)
    assert.equal(threads.get(id).thread_metadata.locked,false)
    await deferred(click('close'),visitor,id)
    assert.equal(threads.get(id).thread_metadata.locked,true)
    assert.equal(threads.get(id).thread_metadata.archived,true)
    assert.equal((await send(click('start'))).type,9)
    assert.match((await deferred(modal)).content,/minute/)
  })
  await t.test('only the owner can reopen or confirm deletion',async()=>{
    await deferred(command('reopen',id))
    assert.equal(threads.get(id).thread_metadata.locked,false)
    await deferred(command('close'),owner,id)
    const confirmation=await deferred(command('delete',id))
    const button=confirmation.components[0].components[0].custom_id
    assert.equal((await send(click(button))).type,4)
    assert(threads.has(id))
    await deferred(click(button),owner)
    assert(!threads.has(id))
    assert.equal((await db.prepare('SELECT count(*) n FROM threads').first()).n,0)
  })
})



