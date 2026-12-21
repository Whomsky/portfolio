export interface Env {
  APP_ID: string
  PUBLIC_KEY: string
  BOT_TOKEN: string
  GUILD_ID: string
  WELCOME_ID: string
  OWNER_ID: string
  DB: D1Database
}

export interface Interaction {
  id: string
  application_id: string
  type: number
  token: string
  guild_id?: string
  channel_id?: string
  locale?: string
  member?: { user: { id: string } }
  data?: {
    name?: string
    custom_id?: string
    options?: { name: string; value: string }[]
    components?: { component?: { custom_id: string; value: string } }[]
  }
}

function bytes(hex: string) {
  return Uint8Array.from(hex.match(/../g)!, pair => parseInt(pair, 16))
}

export async function authentic(request: Request, raw: string, publicKey: string) {
  const sig = request.headers.get('X-Signature-Ed25519') ?? ''
  const timestamp = request.headers.get('X-Signature-Timestamp') ?? ''
  if (!/^[\da-f]{128}$/i.test(sig) || !/^[\da-f]{64}$/i.test(publicKey)
      || !/^\d+$/.test(timestamp) || Math.abs(Date.now()/1000 - Number(timestamp)) > 300) return false
  const key = await crypto.subtle.importKey('raw', bytes(publicKey), 'Ed25519', false, ['verify'])
  return crypto.subtle.verify('Ed25519', key, bytes(sig), new TextEncoder().encode(timestamp + raw))
}

export class ApiError extends Error {
  code: number
  constructor(code: number) {
    super('Discord request failed')
    this.code = code
  }
}

export interface Channel {
  id: string
  type: number
  parent_id?: string
  guild_id: string
  owner_id?: string
  thread_metadata?: { locked: boolean; archived: boolean; invitable?: boolean }
}

export function client(env: Env) {
  return async function api<T = {id:string}>(method: string, path: string, payload?: unknown): Promise<T> {
    const headers = new Headers({'Content-Type':'application/json'})
    if (!path.startsWith('/webhooks/')) headers.set('Authorization', 'Bot ' + env.BOT_TOKEN)
    const result = await fetch('https://discord.com/api/v10' + path, {
      method, headers, body: JSON.stringify(payload), redirect: 'manual',
      signal: AbortSignal.timeout(4500)
    })
    if (!result.ok) {
      const error = await result.json<{code?: number}>().catch(() => ({code: 0}))
      throw new ApiError(error.code ?? 0)
    }
    return result.status === 204 ? undefined as T : result.json<T>()
  }
}

export const button = (custom_id: string, label: string, style = 2) => ({type: 2, style, custom_id, label})
export const row = (...components: object[]) => ({type: 1, components})
export const noMentions = {parse: []}
export const message = (content: string, components: object[] = []) => ({content, components, allowed_mentions: noMentions})


