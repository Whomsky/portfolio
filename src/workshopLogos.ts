import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import profile from './contentdata/profile.json'
import settings from './contentdata/workshop.json'

// Content-addressed PNGs so Discord can display SVG logos and refresh replacements.
export const logos = new Map<string, {hash: string, bytes: Buffer}>()
if (settings.logos) for (const {logo} of profile.highlights) {
  if (!logo || !/^\/logos\/[^/\\]+\.(svg|png|jpg|webp)$/i.test(logo)) continue
  let bytes = readFileSync('public' + logo)
  // Match the tile behind the transparent Community Support mark on the site.
  if (logo === '/logos/community-support.png') {
    bytes = await sharp(bytes).flatten({background:'#f4f2e9'}).png().toBuffer()
  }
  logos.set(logo, {hash: createHash('sha256').update(bytes).digest('hex').slice(0,16), bytes})
}
