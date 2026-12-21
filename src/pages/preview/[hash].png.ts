import { openSync, type Font } from 'fontkit'
import sharp from 'sharp'
import { preview } from '../../previews'
import { routes, type Page } from '../../routes'
import { logos } from '../../workshopLogos'

type Card = ReturnType<typeof preview>['card']
export function getStaticPaths() {
  const paths = new Map()
  for (const page of Object.keys(routes) as Page[]) for (const lang of ['en','de'] as const) {
    const {card,hash} = preview(page,lang)
    paths.set(hash,{params:{hash},props:{card}})
  }
  return [...paths.values()]
}

// Outline the site's local fonts so GitHub's build machine needs no installed fonts.
function face(name:string, weight:number) {
  const path = 'node_modules/@fontsource-variable/'+name+'/files/'+name+'-latin-wght-normal.woff2'
  return (openSync(path) as Font).getVariation({wght:weight})
}
const sans = face('dm-sans',620)
const small = face('dm-sans',480)
const serif = face('source-serif-4',540)
function line(font:Font, value:string, y:number, size:number, max:number, fill:string, right=false) {
  const run = font.layout(value)
  const tracking = -font.unitsPerEm * (size > 40 ? 0.035 : 0.015)
  const width = run.advanceWidth + tracking * (run.glyphs.length - 1)
  const scale = Math.min(size/font.unitsPerEm,max/Math.max(1,width))
  let x = right ? 1120-width*scale : 80
  return run.glyphs.map((glyph,i) => {
    const pos = run.positions[i]
    const path = '<path fill="'+fill+'" transform="translate('+(x+pos.xOffset*scale)+' '+(y-pos.yOffset*scale)+') scale('+scale+' '+(-scale)+')" d="'+glyph.path.toSVG()+'"/>'
    x += (pos.xAdvance+tracking)*scale
    return path
  }).join('')
}

export async function GET({props:{card}}:{props:{card:Card}}) {
  const ink = '#202c26'
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">' +
    '<rect width="1200" height="630" fill="#faf9f4"/>' +
    line(sans,card.alias,107,48,530,ink) +
    line(small,card.caption,105,29,475,'#515c56',true) +
    line(serif,card.first,card.second ? 289 : 348,89,1040,ink) +
    line(serif,card.second,396,89,1040,'#48735f') +
    line(sans,card.path,550,32,650,ink,true) + '</svg>'
  const icons = await Promise.all(card.icons.map(async (hash,i) => {
    const logo = [...logos.values()].find(l=>l.hash===hash)!
    const input = await sharp(logo.bytes).resize(56,56,{fit:'contain',background:'#0000'}).png().toBuffer()
    return {input,left:80+i*79,top:511}
  }))
  const png = await sharp(Buffer.from(svg)).composite(icons).png().toBuffer()
  return new Response(new Uint8Array(png),{headers:{'Content-Type':'image/png'}})
}
