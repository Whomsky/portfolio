import profile from '../contentdata/profile.json'
import config from '../contentdata/workshop.json'
import { platformsFor, linksFor } from '../platforms'
import { logos } from '../workshopLogos'

function field(value: string, limit: number, label: string) {
  if (!value?.trim() || value.length > limit) {
    throw new Error(`${label} must contain 1 to ${limit} characters.`)
  }
  return value
}

export function GET() {
  const {alias, intro} = profile
  // Only public copy belongs in this feed. Never spread the full CMS configuration.
  const settings = {
    prompt: config.prompt,
    start: field(config.start, 45, 'Start button'),
    portfolio: field(config.portfolio, 80, 'Portfolio button'),
    logos: config.logos,
    question: field(config.question.en, 45, 'Question (EN)'),
    questionDe: field(config.question.de, 45, 'Question (DE)'),
    hint: field(config.hint.en, 100, 'Hint (EN)'),
    hintDe: field(config.hint.de, 100, 'Hint (DE)')
  }
  const highlights = profile.highlights.map(({id, name, title, description, logo}) => ({
    name:name.en, title:title.en, description:description.en, platforms: platformsFor(id),
    links: linksFor(id), logo: logos.get(logo)?.hash
  }))
  // Count Discord's text budget, including the Markdown around each link.
  const heading = `## Hey, I’m ${alias}.\n${intro.en}`
  const footer = '-# [Legal notice](https://whomsky.com/impressum/) · [Privacy notice](https://whomsky.com/privacy/)'
  let length = heading.length + settings.prompt.length + '### Selected work'.length + footer.length
  for (const item of highlights.slice(0, 10)) {
    field(item.name, 100, 'Organization')
    field(item.title, 100, 'Role')
    const labels = item.platforms.map(name => {
      const url = item.links.find(link => link.platform === name)?.url
      if (!url || !/^https:\/\/[^\s<>]+$/i.test(url)) return name
      return `[${name}](${url.replaceAll('(', '%28').replaceAll(')', '%29')})`
    })
    length += item.description.length + (labels.length ? ('\n-# ' + labels.join(' · ')).length : 0)
  }
  if (length > 4000) throw new Error('Shorten the welcome text or Selected work summaries to fit 4,000 characters.')
  return Response.json({alias, intro:intro.en, highlights, settings})
}
