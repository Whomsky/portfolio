import { createHash } from 'node:crypto'
import metadata from './contentdata/metadata.json'
import profile from './contentdata/profile.json'
import { routes, type Language, type Page } from './routes'
import { logos } from './workshopLogos'

type Translation = Record<Language,string>
type Overrides = {socialTitle?: Partial<Translation>, socialDescription?: Partial<Translation>}
export function preview(page: Page, lang: Language) {
  const section: typeof metadata[Page] & Overrides = metadata[page]
  const title = section.title[lang]
  const description = section.description[lang]
  const socialTitle = section.socialTitle?.[lang]?.trim() || title
  const socialDescription = section.socialDescription?.[lang]?.trim() || description
  const home = page === 'home'
  const card = {
    alias: profile.alias, caption: home ? profile.availability[lang] : '',
    first: home ? metadata.home.headline[lang] : socialTitle,
    second: home ? metadata.home.subline[lang] : '',
    path: 'whomsky.com' + (routes[page][lang] === '/' ? '' : routes[page][lang].slice(0,-1)),
    icons: home ? profile.highlights.slice(0,4).flatMap(h => {
      const logo = logos.get(h.logo)
      return logo ? [logo.hash] : []
    }) : []
  }
  const hash = createHash('sha256').update(JSON.stringify(card)).digest('hex').slice(0,16)
  return {title, description, socialTitle, socialDescription, card, hash}
}

export function discordEmbed(page: Page, lang: Language, site: URL) {
  const {socialTitle, socialDescription} = preview(page,lang)
  const settings = metadata.discord
  const home = page === 'home'
  const url = new URL(routes[page][lang],site).href
  const text = (content:string) => ({type:10,content})
  const button = (label:string, href:string) => ({type:2, style:5, label:label.slice(0,80), url:href})
  const description = home ? [profile.intro[lang],profile.availability[lang]].join(' ') : socialDescription
  const header = text('## [' + socialTitle + '](' + url + ')\n' + description)
  const buttons = {type:1,components:home
    ? [button(settings.portfolio[lang],url),button(settings.contact[lang],url+'#contact')]
    : [button(socialTitle,url),button(settings.portfolio[lang],new URL(routes.home[lang],site).href)]}
  const payload = JSON.stringify({component:{type:17,components:[header,buttons]}})
    .replaceAll('<','\\u003c')
  return Buffer.byteLength(payload) <= 3000 ? payload : null
}
