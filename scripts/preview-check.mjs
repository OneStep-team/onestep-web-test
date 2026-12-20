import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage()
  const errors = [],
    heavy = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (res) => {
    if (res.status() >= 400) errors.push(res.status())
  })
  page.on('request', (r) => {
    if (/\.glb|\/Village-|\/demo-|\/vision_bundle-|\.wasm/.test(r.url())) heavy.push(r.url())
  })
  await page.goto(origin + '/guardian')
  await page.waitForURL('**/login')
  await page.getByText('회원가입', { exact: true }).waitFor()
  assert.equal(await page.locator('button.preview').count(), 0)
  await page.getByText('회원가입', { exact: true }).click()
  await page.waitForURL('**/signup')
  await page.reload()
  await page.getByText('보호자 정보', { exact: true }).waitFor()
  assert.deepEqual(heavy, [])
  assert.deepEqual(errors, [])
  console.log('PREVIEW PASS: no demo button, GLB or vision preloads, SPA refresh OK')
} finally {
  await browser?.close()
  await new Promise((resolve) => server.httpServer.close(resolve))
}
