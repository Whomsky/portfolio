import { preview } from 'astro'
import { chromium } from 'playwright-core'

// Use the same print stylesheet as Ctrl+P. Chrome is preinstalled on the Pages runner.
const server = await preview({ server: { host: '127.0.0.1', port: 0 } })
let browser
try {
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ javaScriptEnabled: false })
  await page.emulateMedia({ media: 'print' })
  for (const [lang, path] of [['EN', '/'], ['DE', '/de/']]) {
    await page.goto('http://127.0.0.1:' + server.port + path)
    await page.locator('.resume').waitFor()
    await page.evaluate(() => document.fonts.ready)
    await page.pdf({ path: 'dist/Whomsky-' + lang + '.pdf', format: 'A4', printBackground: true })
  }
} finally {
  await browser?.close()
  await server.stop()
}
