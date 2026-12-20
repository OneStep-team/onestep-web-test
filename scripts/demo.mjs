import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 770 }, reducedMotion: 'reduce' })
  p.setDefaultTimeout(18000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 170))
  })
  const url = 'http://localhost:5173'
  const click = (name) => p.getByText(name, { exact: true }).first().click()

  const wait = (name) => p.getByText(name, { exact: true }).first().waitFor()
  const sizes = [
    [320, 568],
    [390, 844],
    [844, 390],
    [768, 1024],
    [1024, 768],
    [1440, 900],
  ]
  let checks = 0
  const responsive = async (label) => {
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      const issues = await p.evaluate(async () => {
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        const issues = []
        if (document.documentElement.scrollWidth > innerWidth) issues.push('page overflow')
        const dialog = document.querySelector('dialog[open]')
        if (dialog && dialog.scrollWidth > dialog.clientWidth + 1) issues.push('dialog overflow')
        const bars = [...document.querySelectorAll('.view,.villagebar,.friends,.guide,.stick')]
          .map((el) => [el.className, el.getBoundingClientRect()])
          .filter(([, box]) => box.width)
        for (const [name, box] of bars) {
          if (box.left < 0 || box.right > innerWidth + 1 || box.top < 0 || box.bottom > innerHeight + 1)
            issues.push(name + ' outside')
          for (const [other, b] of bars)
            if (
              name < other &&
              box.left < b.right &&
              box.right > b.left &&
              box.top < b.bottom &&
              box.bottom > b.top
            )
              issues.push(name + ' overlaps ' + other)
        }
        return issues
      })
      if (issues.length) errors.push([label, width, issues])
      checks++
    }
  }
  await p.goto(url + '/not-a-route')
  await wait('페이지를 찾지 못했어요')
  await responsive('404')
  await p.goto(url + '/guardian')
  await wait('회원가입')
  await responsive('login')
  await p.getByText('체험 계정으로').click()
  await wait('보호자 공간')
  await responsive('profile')
  await click('보호자 공간')
  await responsive('pin')
  assert(await p.locator('dialog input').evaluate((x) => document.activeElement === x), 'PIN autofocus')
  await p.keyboard.press('Escape')
  await p.locator('dialog').waitFor({ state: 'hidden' })
  assert(await p.evaluate(() => document.activeElement?.textContent.includes('보호자 공간')), 'focus return')
  await click('보호자 공간')
  const pin = async () => {
    await p.locator('dialog input').fill('1234')
    await click('확인')
  }
  await pin()
  await wait('연습 리포트')
  await responsive(new URL(p.url()).pathname)
  await p.getByLabel('리포트 검색').fill('없는연습')
  await click('전체 보기')
  await p.getByLabel('리포트 상태').selectOption('DONE')
  await click('미확인만')
  await click('확인')
  await wait('모두 확인했어요.')
  await click('자세히 보기 →')
  await wait('가정 미션')
  await responsive(new URL(p.url()).pathname)
  await click('가정 미션 ↓')
  assert.equal(await p.evaluate(() => document.activeElement.id), 'missions')
  await click('연습 주제')
  await wait('같이 그네를 타요')
  await responsive(new URL(p.url()).pathname)
  await click('같이 그네를 타요')
  await wait('기본 주제는 읽기 전용이에요.')
  await p.getByLabel('닫기').click()
  await click('주제 추가')
  await responsive('new-topic')
  await p.locator('dialog input').fill('연습 새 주제')
  await click('AI로 초안 채우기')
  await p.getByLabel('연습할 상황').fill('친구와 모래놀이를 해요')
  await click('초안 만들기')
  await click('초안 적용 전으로 되돌리기')
  assert.equal(await p.locator('dialog input').inputValue(), '연습 새 주제')
  await p.locator('dialog select').nth(2).selectOption({ label: '위로하기' })
  await click('저장')
  await wait('연습 새 주제')
  await click('연습 새 주제')
  await p.locator('dialog input').fill('차례를 지켜요')
  await click('저장')
  await wait('차례를 지켜요')
  await p.getByLabel('주제 유형').selectOption('family')
  await p.getByLabel('주제 검색').fill('차례')
  await click('차례를 지켜요')
  await click('삭제')
  await click('삭제 확인')
  await p.locator('dialog').waitFor({ state: 'hidden' })
  await click('내 정보')
  await wait('아이 정보 저장')
  await responsive(new URL(p.url()).pathname)
  await click('아이 화면으로')
  await click('마을에서 놀기')
  await wait('마을 전경')
  await responsive(new URL(p.url()).pathname)
  await p.keyboard.press('m')
  await wait('걷기')
  await responsive('overview')
  await p.keyboard.press('m')
  await wait('마을 전경')
  await click('놀이터 · 민수')
  await responsive('choose')
  await p.locator('dialog .listitem').first().click()
  await wait('민수')
  await responsive(new URL(p.url()).pathname)
  await click('← 마을로')
  await click('계속 이야기하기')
  await p.locator('.conversation .listitem').last().click()
  await p.getByText('괜찮아.', { exact: false }).waitFor()
  for (let i = 1; i < 4; i++) {
    await p.locator('.conversation .listitem').first().click()
    await wait(i + 1 + ' / 4')
  }
  await p.getByText('영상편지 보내기').click()
  await wait('예시 결과 보기')
  await responsive('letter')
  await click('예시 결과 보기')
  await wait('마을로 돌아가기')
  await responsive('letter-finish')
  await click('마을로 돌아가기')
  await wait('마을 전경')
  await click('보호자')
  await pin()
  await wait('연습 리포트')
  await click('로그아웃')
  await wait('회원가입')
  await p.goBack()
  await wait('회원가입')
  await p.setViewportSize({ width: 360, height: 800 })
  await click('회원가입')
  await wait('보호자 정보')
  await responsive('signup')
  assert((await p.title()).includes('회원가입'))
  const inputs = p.locator('form input')
  await inputs.nth(0).fill('signup@example.invalid')
  await inputs.nth(1).fill('Sample888')
  await inputs.nth(2).fill('가입 확인')
  await click('다음')
  await wait('아이 정보')
  await responsive('child-fields')
  await inputs.nth(0).fill('테스트')
  await inputs.nth(1).fill('2018-01-01')
  await p.locator('input[type=radio]').first().check()
  await click('다음')
  await wait('보호자 PIN 설정')
  await responsive('signup-pin')
  await inputs.nth(0).fill('1234')
  await inputs.nth(1).fill('1235')
  await p.locator('input[type=checkbox]').check()
  await click('가입하기')
  await wait('PIN이 일치하지 않아요.')
  console.log('viewport checks', checks)
  assert.deepEqual(errors, [])
  console.log('DEMO TEST PASS')
} finally {
  await b.close()
}
