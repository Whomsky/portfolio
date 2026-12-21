import { syncPanel } from './panel.ts'
import { ApiError, button, client, message, row, type Channel, type Env, type Interaction } from './discord.ts'

type Thread = { id: string; visitor: string; state: 'pending' | 'open' | 'closed' }
const locked = { archived: true, locked: true }
const active = { archived: false, locked: false, invitable: false }
const snowflake = /^\d{17,20}$/
const closeButton = row(button('close', 'Close conversation'))

export function workshop(env: Env) {
  const api = client(env)
  const db = env.DB
  const welcome = '/channels/' + env.WELCOME_ID
  const start = () => row(button('start', 'Start a conversation', 1))
  const current = (visitor: string) => db.prepare(
    "SELECT id, visitor, state FROM threads WHERE visitor = ? AND state <> 'closed' AND (state = 'open' OR created > unixepoch()-120)"
  ).bind(visitor).first<Thread>()
  const byId = (id: string) => db.prepare('SELECT * FROM threads WHERE id=?').bind(id).first<Thread>()
  const forget = (id: string) => db.prepare('DELETE FROM threads WHERE id=?').bind(id).run()
  const finish = (id: string) => db.prepare("UPDATE threads SET state='closed' WHERE id=?").bind(id).run()

  function check(thread: Channel) {
    if (thread.type !== 12 || thread.guild_id !== env.GUILD_ID || thread.parent_id !== env.WELCOME_ID ||
        thread.owner_id !== env.APP_ID || !thread.thread_metadata || thread.thread_metadata.invitable === true)
      throw new Error('Unexpected thread')
    return thread
  }

  async function lookup(id: string) {
    try {
      return check(await api<Channel>('GET', '/channels/' + id))
    } catch (e) {
      // Only a definitive Unknown Channel may clear an entry. Never infer deletion on a 403.
      if (!(e instanceof ApiError && e.code === 10003)) throw e
      await forget(id)
      return null
    }
  }

  async function setup() {
    const parent = await api<Channel>('GET', welcome)
    if (parent.type !== 0 || parent.guild_id !== env.GUILD_ID) throw new Error('Expected guild text channel')
    return message((await syncPanel(env, true))!)
  }

  async function create(i: Interaction, visitor: string, de: boolean) {
    const text = i.data?.components?.[0]?.component
    const question = text?.value?.trim()
    if (text?.custom_id !== 'question' || !question || question.length > 1500)
      return message(de ? 'Bitte schreib mir ein paar Zeilen.' : 'Please include a short message.', [start()])

    const [, claim] = await db.batch([
      db.prepare("DELETE FROM threads WHERE state='pending' AND created <= unixepoch()-120"),
      db.prepare(`INSERT OR IGNORE INTO threads(id,visitor,state,created)
        SELECT ?,?,'pending',unixepoch() WHERE NOT EXISTS
        (SELECT 1 FROM threads WHERE visitor=? AND created > unixepoch()-60)`).bind(i.id, visitor, visitor)
    ])
    if (!claim.meta.changes) return message(de
      ? 'Nicht gesendet. Du hast schon eine Unterhaltung oder hast gerade eine erstellt. Versuche es in einer Minute erneut.'
      : 'Not sent. You already have a conversation or just started one. Try again in a minute.', [start()])

    let thread: Channel | undefined
    let indexed = false
    try {
      thread = check(await api<Channel>('POST', welcome + '/threads', {
        name: 'conversation-' + i.id.slice(-8), type: 12, invitable: false, auto_archive_duration: 1440
      }))
      const path = '/channels/' + thread.id
      // Add only the two intended participants, before sending any visitor content.
      for (const id of [env.OWNER_ID, visitor]) await api('PUT', path + '/thread-members/' + id)
      const saved = await db.prepare("UPDATE threads SET id=?, state='open' WHERE id=? AND state='pending'")
        .bind(thread.id, i.id).run()
      if (!saved.meta.changes) throw new Error('Expired claim')
      indexed = true
      await api('POST', path + '/messages', {
        content: '<@' + env.OWNER_ID + '> · <@' + visitor + '>\n' + (de
          ? 'Danke für deine Nachricht! Ich antworte dir direkt hier im Thread.'
          : 'Thanks for reaching out! I’ll reply right here in this thread.'),
        allowed_mentions: {parse: [], users: [env.OWNER_ID]},
        embeds: [{title: de ? 'Deine Nachricht' : 'Your message', description: question}],
        components: [closeButton]
      })
      return message((de ? 'Hier geht’s zu deiner Unterhaltung ' : 'Your conversation is ready ') + '<#' + thread.id + '>.')
    } catch (error) {
      if (!indexed) {
        if (thread) await api('PATCH', '/channels/' + thread.id, locked).catch(() => undefined)
        await forget(i.id)
      } else if (thread) {
        // A timeout can mean the first post succeeded. Never resend or create another thread blindly.
        return message((de ? 'Bitte prüfe deine Nachricht in ' : 'Please check whether your message arrived in ') +
          '<#' + thread.id + '>. ' + (de ? 'Falls nötig, schreib dort noch einmal.' : 'If it is missing, post it there.'))
      }
      throw error
    }
  }

  async function resume(user: string, de: boolean) {
    const existing = await current(user)
    if (existing?.state === 'pending') return message(de ? 'Die Unterhaltung wird erstellt.' : 'Still creating your conversation.')
    if (existing) {
      const thread = await lookup(existing.id)
      if (thread && !thread.thread_metadata!.locked) {
        const path = '/channels/' + thread.id
        if (thread.thread_metadata!.archived) await api('PATCH', path, {archived: false})
        await api('PUT', path + '/thread-members/' + user)
        return message((de ? 'Hier geht’s weiter ' : 'Continue here ') + '<#' + thread.id + '>.')
      }
      if (thread) await finish(thread.id)
    }
    return message(de ? 'Du kannst eine neue Unterhaltung starten.' : 'You can start a new conversation.', [start()])
  }

  async function run(i: Interaction, action: string, user: string, de: boolean) {
    const owner = user === env.OWNER_ID
    const inWelcome = i.channel_id === env.WELCOME_ID
    const denied = message(de ? 'Hier ist diese Aktion nicht möglich.' : 'This action is unavailable here.')
    if (inWelcome && !owner && action === 'submit') return create(i, user, de)
    if (inWelcome && !owner && action === 'continue') return resume(user, de)
    if (owner && inWelcome && action === 'setup') return setup()
    if (!owner && action !== 'close') return denied

    const option = i.data?.options?.[0]?.value ?? ''
    const confirmDelete = action.startsWith('delete:')
    const archivedAction = confirmDelete || action === 'delete' || action === 'reopen'
    if (archivedAction && !inWelcome) return message('Use this command in the welcome channel.')
    const id = confirmDelete ? action.slice(7) : archivedAction ? option : i.channel_id
    if (!id || !snowflake.test(id)) return denied
    const record = await byId(id)
    if (!record || record.state === 'pending' || (!owner && user !== record.visitor)) return denied
    const thread = await lookup(id)
    if (!thread) return message(de ? 'Die Unterhaltung wurde gelöscht.' : 'The thread was deleted.')
    const path = '/channels/' + id
    if (action === 'close') {
      await api('PATCH', path, locked)
      await finish(id)
      return message(de ? 'Gespräch gesperrt und archiviert.' : 'Conversation locked and archived.')
    }
    if (archivedAction) {
      if (!thread.thread_metadata!.locked || !thread.thread_metadata!.archived)
        return message('Lock and archive the thread first.')
      if (action === 'delete') return message('Permanently delete <#' + id + '> and all of its messages?',
        [row(button('delete:' + id, 'Delete permanently', 4))])
      if (confirmDelete) {
        await api('DELETE', path)
        await forget(id)
        return message('Deleted the thread and its index entry.')
      }
      const updated = await db.prepare(`UPDATE OR IGNORE threads SET state='open' WHERE id=? AND state='closed'`).bind(id).run()
      if (!updated.meta.changes) return message('Cannot reopen. Check for an existing conversation or run /close first.')
      try {
        await api('PATCH', path, active)
      } catch (e) { await finish(id); throw e }
      return message('Reopened <#' + id + '>.')
    }
    if (record.state !== 'open' || thread.thread_metadata!.locked || !['add','remove'].includes(action)) return denied
    if (!snowflake.test(option) || [record.visitor, env.OWNER_ID, env.APP_ID].includes(option)) return denied
    await api(action === 'add' ? 'PUT' : 'DELETE', path + '/thread-members/' + option)
    return message(action === 'add' ? 'Added the member.' : 'Removed the member.')
  }

  return { current, run }
}
