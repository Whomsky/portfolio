import { authentic, button, client, message, row, type Env, type Interaction } from './discord.ts'
import { workshop } from './conversations.ts'
import { modalSettings, syncPanel } from './panel.ts'

const ephemeral = (data: object) => Response.json({type: 4, data: {...data, flags: 64}})
const unavailable = (de: boolean) => message(de
  ? 'Das hat leider nicht geklappt. Versuch es später erneut oder schreib an hi@whomsky.com.'
  : 'That didn’t work. Please try again later or email hi@whomsky.com.')

function modal(de: boolean, settings: Awaited<ReturnType<typeof modalSettings>>) {
  return Response.json({type: 9, data: {
    title: de ? 'Unterhaltung starten' : settings?.start ?? 'Start a conversation',
    custom_id: 'submit',
    components: [{
      type: 18,
      label: de ? settings?.questionDe ?? 'Worum geht’s?' : settings?.question ?? 'What would you like to talk about?',
      description: de ? settings?.hintDe ?? 'Ein paar Zeilen reichen.' : settings?.hint ?? 'A few lines are plenty.',
      component: {type: 4, custom_id: 'question', style: 2, required: true, max_length: 1500}
    }]
  }})
}

export default {
  async scheduled(_event, env) {
    await syncPanel(env)
  },
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    if (new URL(request.url).pathname !== '/interactions') return new Response(null, {status: 404})
    if (request.method !== 'POST') return new Response(null, {status: 405})
    const raw = await request.text()
    if (!await authentic(request, raw, env.PUBLIC_KEY).catch(() => false))
      return new Response(null, {status: 401})

    let i: Interaction
    try { i = JSON.parse(raw) } catch { return new Response(null, {status: 400}) }
    if (!env.APP_ID || i.application_id !== env.APP_ID) return new Response(null, {status: 403})
    if (i.type === 1) return Response.json({type: 1})
    const user = i.member?.user.id
    const de = i.locale === 'de'
    if (i.guild_id !== env.GUILD_ID || !user || !i.channel_id)
      return ephemeral(message(de ? 'Nur in Whomsky’s Workshop verfügbar.' : 'Only available in Whomsky’s Workshop.'))

    const action = i.type === 2 ? i.data?.name : i.data?.custom_id
    const owner = user === env.OWNER_ID
    const bot = workshop(env)
    if (i.type === 3 && action === 'start' && i.channel_id === env.WELCOME_ID) {
      if (owner) return ephemeral(message('Use a regular member account to test the visitor flow.'))
      try {
        if (await bot.current(user)) return ephemeral(message(
          de ? 'Du hast schon eine Unterhaltung.' : 'You already have a conversation.',
          [row(button('continue', de ? 'Weiter' : 'Continue', 1))]))
        return modal(de, await modalSettings(env))
      } catch { return ephemeral(unavailable(de)) }
    }

    const permitted = action && (
      (i.type === 5 && action === 'submit') ||
      (i.type === 3 && (['continue','close'].includes(action) || (owner && action.startsWith('delete:')))) ||
      (owner && i.type === 2 && ['setup','close','reopen','add','remove','delete'].includes(action))
    )
    if (!permitted) return ephemeral(message(de ? 'Keine Berechtigung.' : 'You cannot use this action.'))

    // Acknowledge before Discord's three-second deadline. Only the caller sees the follow-up.
    ctx.waitUntil((async () => {
      const result = await bot.run(i, action, user, de).catch(() => unavailable(de))
      const path = '/webhooks/' + env.APP_ID + '/' + i.token + '/messages/@original'
      await client(env)('PATCH', path, result).catch(() => undefined)
    })())
    return Response.json({type: 5, data: {flags: 64}})
  }
} satisfies ExportedHandler<Env>

