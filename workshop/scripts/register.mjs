import { readFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const { APP_ID, BOT_TOKEN } = process.env
const { GUILD_ID } = JSON.parse(readFileSync(new URL('../wrangler.json', import.meta.url))).vars
if (!/^\d{17,20}$/.test(APP_ID || '') || !BOT_TOKEN) throw new Error('Set APP_ID and BOT_TOKEN in .dev.vars first.')

const thread = { type: 3, name: 'thread', required: true, description: 'Copy the closed thread ID from Discord' }
const user = { type: 6, name: 'user', required: true, description: 'Workshop member' }
const commands = [
  ['setup', 'Publish or refresh the welcome panel'],
  ['close', 'Lock and archive this conversation'],
  ['reopen', 'Reopen a closed conversation by ID', thread],
  ['delete', 'Review a closed conversation for permanent deletion', thread],
  ['add', 'Give a member access to this conversation and all its history', user],
  ['remove', 'Remove an invited member from this conversation', user]
]
for (const [name, description, option] of commands) {
  // Upsert only these names. Do not bulk replace unrelated guild commands.
  const register = () => fetch('https://discord.com/api/v10/applications/' + APP_ID + '/guilds/' + GUILD_ID + '/commands', {
    method: 'POST',
    headers: { Authorization: 'Bot ' + BOT_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, description, default_member_permissions: '0', options: option ? [option] : [] })
  })
  let response = await register()
  for (let attempt = 0; response.status === 429 && attempt < 3; attempt++) {
    const { retry_after } = await response.json()
    await sleep(Math.ceil((Number(retry_after) || 2) * 1000) + 200)
    response = await register()
  }
  if (!response.ok) throw new Error('/' + name + ' registration failed (HTTP ' + response.status + ')')
  console.log('Registered /' + name)
}
