import p from './contentdata/profile.json'

export type Reference = {label: string, url: string, platform?: string}

export function referencesFor(role: {references?: Reference[]}) {
  return (role.references ?? []).filter(({url}) => {
    if (!URL.canParse(url)) return false
    const link = new URL(url)
    return link.protocol === 'https:' && !link.username && !link.password
  })
}

export function linksFor(id: number) {
  return p.roles.filter(role => role.feature === id).flatMap(referencesFor)
    .filter(link => link.platform)
}

export function platformsFor(id: number) {
  const roles = p.roles.filter(role => role.feature === id)
  return [...new Set(roles.flatMap(role => role.platforms || []))]
}
