import sharp from 'sharp'
import { logos } from '../../workshopLogos'

export function getStaticPaths() {
  return [...new Set(Array.from(logos.values(), logo => logo.hash))].map(hash => ({params:{hash}}))
}

export async function GET({params}: {params:{hash:string}}) {
  const logo = [...logos.values()].find(item => item.hash === params.hash)!
  const png = await sharp(logo.bytes).resize(144,144,{fit:'contain', background:'#0000'}).png().toBuffer()
  return new Response(new Uint8Array(png), {headers:{'Content-Type':'image/png'}})
}
