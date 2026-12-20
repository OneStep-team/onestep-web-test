import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    hasTouch: true,
  })
  p.setDefaultTimeout(90000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.addInitScript(() => {
    window.framesDrawn = 0
    const proto = WebGL2RenderingContext.prototype,
      clear = proto.clear
    proto.clear = function (mask) {
      if (mask & this.COLOR_BUFFER_BIT && !this.getParameter(this.FRAMEBUFFER_BINDING)) window.framesDrawn++
      return clear.call(this, mask)
    }
  })
  await p.goto('http://localhost:5173')
  await p.getByText('체험 계정으로').click()
  await p.getByText('마을에서 놀기').waitFor()
  const start = Date.now()
  await p.getByText('마을에서 놀기').click()
  await p.getByText('마을 전경').waitFor()
  const frames = () => p.evaluate(() => window.framesDrawn)
  const snapshot = () => p.locator('canvas').evaluate((c) => [c.width, c.height])
  console.log('ready ms', Date.now() - start, 'frames', await frames(), 'canvas', await snapshot())
  const sample = async () => {
    const before = await frames()
    await new Promise((r) => setTimeout(r, 2500))
    return (await frames()) - before
  }
  const active = await sample()
  await p.locator('.friends button').first().click()
  await p.locator('dialog').waitFor()
  const modal = await sample()
  await p.getByLabel('닫기').click()
  const resumed = await sample()
  console.log({ active, modal, resumed })
  await p.emulateMedia({ reducedMotion: 'reduce' })
  const reduced = await sample()
  console.log({ reduced })
  for (const [width, height] of [
    [844, 390],
    [768, 1024],
    [1366, 768],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForFunction(() => {
      const c = document.querySelector('canvas')
      return Math.abs(c.width / c.height - innerWidth / innerHeight) < 0.01
    })
    console.log(width, height, await snapshot())
  }
  assert.deepEqual(errors, [])
  assert(active > 0 && resumed > 0)
  assert.equal(modal, 0)
  assert.equal(reduced, 0)
} finally {
  await browser.close()
}
