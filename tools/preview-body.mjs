// Dev aid: render the app's muscle map to a PNG. Run node tools/preview-body.mjs out.png.
import { readFile } from 'node:fs/promises'
import puppeteer from 'puppeteer-core'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
try {
  const { BodyMap } = await vite.ssrLoadModule('/src/components/BodyMap.tsx')
  const { RAMP, UNFILLED } = await vite.ssrLoadModule('/src/lib/theme.ts')
  const demo = { 'chest-upper': 4, chest: 2, 'front-delts': 1, 'side-delts': 3, triceps: 4, lats: 2, quads: 0, glutes: 1 }
  const map = renderToStaticMarkup(createElement(BodyMap, {
    color: (muscle) => demo[muscle] === undefined ? UNFILLED : RAMP[demo[muscle]],
    height: 650,
    label: 'Muscle map preview',
  }))
  const styles = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8')
  const executablePath = process.env.BROWSER_PATH ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
  const browser = await puppeteer.launch({ executablePath, headless: true })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 660, height: 690 })
    await page.setContent(`<style>${styles}</style><main style="padding:20px;background:#fff">${map}</main>`)
    await page.screenshot({ path: process.argv[2] || 'body.png' })
  } finally {
    await browser.close()
  }
} finally {
  await vite.close()
}
