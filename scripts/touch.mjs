import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(60000)
  const exact = (name) => p.getByText(name, { exact: true }).first()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const api = await p.context().newCDPSession(p)
  const touch = (type, x = 0, y = 0) =>
    api.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  const drag = async (x, y, dx, dy) => {
    await touch('touchStart', x, y)
    await touch('touchMove', x + dx, y + dy)
    await touch('touchEnd')
  }
  await p.goto('http://localhost:5173')
  await p.getByText('체험 계정으로').tap()
  await exact('마을에서 놀기').tap()
  await exact('마을 전경').waitFor()
  const canvas = p.locator('canvas')
  const stick = p.locator('.stick')
  const shot = () => canvas.screenshot({ type: 'jpeg', quality: 60 })
  const start = await shot()
  const box = await stick.boundingBox()
  assert(box)
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await touch('touchStart', x, y)
  await touch('touchMove', x, y - 40)
  await p.waitForFunction(() => !!document.querySelector('.stick').style.getPropertyValue('--y'))
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await touch('touchEnd')
  await p.waitForFunction(() => !document.querySelector('.stick').style.getPropertyValue('--y'))
  const moved = await shot()
  assert(!start.equals(moved), 'Joystick did not move the scene')
  await drag(200, 330, 90, 25)
  assert(!moved.equals(await shot()), 'Camera did not rotate')
  await p.setViewportSize({ width: 844, height: 390 })
  await p.waitForFunction(
    () => document.querySelector('canvas').width > document.querySelector('canvas').height,
  )
  await exact('마을 전경').tap()
  await exact('걷기').waitFor()
  await stick.waitFor({ state: 'hidden' })
  await exact('걷기').tap()
  await stick.waitFor()
  await p.locator('.friends button').first().tap()
  await p.locator('dialog').waitFor()
  await p.keyboard.press('Escape')
  await p.locator('dialog').waitFor({ state: 'hidden' })
  await canvas.evaluate((c) => c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())
  await exact('다시 시도').waitFor()
  assert(!(await p.locator('.friends').isVisible()))
  await exact('다시 시도').tap()
  await exact('마을 전경').waitFor()
  await p.locator('.friends').waitFor()
  await exact('보호자').tap()
  await p.locator('dialog input').fill('1234')
  await exact('확인').tap()
  await exact('연습 리포트').waitFor()
  assert.deepEqual(errors, [])
  console.log('TOUCH, ROTATION, WEBGL RECOVERY PASS')
} finally {
  await browser.close()
}
