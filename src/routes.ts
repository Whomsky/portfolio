export const routes = {
  home: { en: '/', de: '/de/' },
  imprint: { en: '/impressum/', de: '/de/impressum/' },
  privacy: { en: '/privacy/', de: '/de/datenschutz/' }
} as const

export type Page = keyof typeof routes
export type Language = 'en' | 'de'
