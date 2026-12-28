import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import profile from './contentdata/profile.json'
import settings from './contentdata/workshop.json'

// Content-addressed PNGs so Discord can display SVG logos and refresh replacements.
export const logos = new Map<string, {hash: string, bytes: Buffer}>()
if (settings.logos) for (const {logo} of profile.highlights) {
  if (!logo || !/^\/logos\/[^/\\]+\.(svg|png|jpg|webp)$/i.test(logo)) continue
  const bytes = readFileSync('public' + logo)
  logos.set(logo, {hash: createHash('sha256').update(bytes).digest('hex').slice(0,16), bytes})
}
