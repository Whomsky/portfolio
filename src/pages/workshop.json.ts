import profile from '../contentdata/profile.json'
import config from '../contentdata/workshop.json'
import { platformsFor, linksFor } from '../platforms'
import { logos } from '../workshopLogos'
import { renderPanel } from '../../workshop/src/panel'

export function GET() {
  const {alias, intro, availability} = profile
  const {question, hint, ...shared} = config
  const settings = {...shared, question:question.en, questionDe:question.de, hint:hint.en, hintDe:hint.de}
  const highlights = profile.highlights.map(({id, name, title, description, logo}) => ({
    name:name.en, title:title.en, description:description.en, platforms: platformsFor(id),
    links: linksFor(id), logo: logos.get(logo)?.hash
  }))
  const data = {alias, intro:intro.en, availability:availability.en, highlights, settings}
  renderPanel(data) // Check Discord's field limits before publishing.
  return Response.json(data)
}
