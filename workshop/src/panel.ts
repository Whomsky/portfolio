import { ApiError, button, client, noMentions, row, type Env } from './discord.ts'

type Settings = {
  start: string, portfolio: string, prompt: string, logos: boolean,
  question: string, questionDe: string, hint: string, hintDe: string
}
type Feed = {
  alias: string, intro: string, availability: string, settings: Settings,
  highlights: {
    name:string, title:string, description:string, platforms:string[], logo?:string,
    links?: {platform:string, url:string}[]
  }[]
}
const site = 'https://whomsky.com/'
const text = (content:string) => ({type:10, content})
function field(value:string, limit:number, label:string) {
  if (!value?.trim() || value.length > limit) throw Error(label + ' must contain 1–' + limit + ' characters')
  return value
}

export function renderPanel(data:Feed) {
  const {alias, intro, availability, highlights, settings:s} = data
  for (const key of ['start','question','questionDe','hint','hintDe','portfolio'] as const)
    field(s[key], key.startsWith('hint') ? 100 : key === 'portfolio' ? 80 : 45, key)
  const header = '## Hey, I’m ' + alias + '.\n' + intro + ' ' + availability
  const contact = s.prompt
  const notices = '-# [Legal notice](' + site + 'impressum/) · [Privacy notice](' + site + 'privacy/)'
  const heading = '### Selected work'
  let length = header.length + contact.length + notices.length + heading.length
  const items = highlights.slice(0,10).map(item => {
    const platforms = item.platforms.map(name => {
      const url = item.links?.find(link => link.platform === name)?.url
      if (!url || !/^https:\/\/[^\s<>]+$/i.test(url)) return name
      const href = url.replaceAll('(', '%28').replaceAll(')', '%29')
      return '[' + name + '](' + href + ')'
    })
    const body = item.description + (platforms.length ? '\n-# ' + platforms.join(' · ') : '')
    length += body.length
    const section = s.logos && item.logo && /^[a-f0-9]{16}$/.test(item.logo)
      ? {type:9, components:[text(body)], accessory:{type:11, size:4, media:{url:site+'workshop/'+item.logo+'.png'}}}
      : text(body)
    return {label:field(item.name,100,'Organization'), description:field(item.title,100,'Role'), components:[section]}
  })
  if (length > 4000) throw Error('Shorten the welcome panel or Selected work summaries to fit Discord’s 4000 character limit.')
  return {flags:32768, allowed_mentions:noMentions, components:[{
    type:17, components:[
      text(header),
      ...(items.length ? [text(heading), {type:24,items}, {type:14, divider:false}] : []),
      text(contact),
      row(button('start',s.start,1), {type:2,style:5,label:s.portfolio,url:site}),
      text(notices)
    ]
  }]}
}

export async function modalSettings(env:Env):Promise<Settings | null> {
  const saved = await env.DB.prepare('SELECT settings FROM panel WHERE slot=1').first<string>('settings')
  return saved ? JSON.parse(saved).settings : null
}

export async function syncPanel(env:Env, manual = false) {
  const old = await env.DB.prepare('SELECT message, settings FROM panel WHERE slot=1')
    .first<{message:string,settings:string|null}>()
  if (!old && !manual) return
  const res = await fetch(site+'workshop.json', {redirect:'manual', signal:AbortSignal.timeout(6000)})
  if (!res.ok) throw Error('Workshop feed unavailable')
  const feed = await res.json<Feed>()
  const panel = renderPanel(feed)
  const settings = JSON.stringify({panel, settings:feed.settings})
  if (!manual && old?.settings === settings) return
  const path = '/channels/' + env.WELCOME_ID + '/messages'
  const api = client(env)
  let id = old?.message
  if (id) {
    try {
      await api('PATCH', path+'/'+id, {...panel, content:null, embeds:[]})
    } catch (e) {
      if (!manual || !(e instanceof ApiError && e.code === 10008)) throw e
      id = undefined
    }
  }
  if (!id) id = (await api('POST', path, panel)).id
  await env.DB.prepare('INSERT OR REPLACE INTO panel(slot,message,settings) VALUES (1,?,?)').bind(id,settings).run()
  return id === old?.message ? 'Updated the welcome panel.' : 'Published the welcome panel.'
}
