import { test, expect } from '@playwright/test'
// El renderizado por software de CI es lento: se usa el perfil más liviano.
test.beforeEach(async ({ page }) => page.addInitScript(() => localStorage.getItem('apex2.quality') || localStorage.setItem('apex2.quality', 'Rendimiento')))
const watch = (page) => { const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text())); return errors }
const tap = (page, s) => page.locator(s).evaluate((e) => e.click())
const speed = (page) => page.locator('#speed').evaluate((el) => Number(el.childNodes[1].textContent))
test('trial: controls, cameras, HUD, pause and diagnostics', async ({ page }, info) => {
  const errors = watch(page), capture = (name) => page.screenshot({ path: info.outputPath(name + '.jpg'), quality: 88, timeout: 60000 })
  await page.goto('/')
  await expect(page.locator('#play')).toBeVisible({ timeout: 110000 })
  await capture('menu')
  await tap(page, '#play')
  await expect(page.locator('#speed')).toContainText('km/h')
  await page.keyboard.down('w')
  await expect.poll(() => speed(page), { timeout: 50000 }).toBeGreaterThan(7)
  await page.keyboard.up('w')
  for (const name of ['COCKPIT', 'HALO', 'CHASE', 'EXTERIOR', 'T-CAM']) { await page.keyboard.press('c'); await expect(page.locator('#notice')).toHaveText(name) }
  await capture('tcam')
  await page.keyboard.press('F2')
  await expect(page.locator('#debug')).toContainText('FPS', { timeout: 20000 })
  console.log(await page.locator('#debug').innerText())
  await page.keyboard.press('r')
  await expect(page.locator('#time')).toHaveText('0:00.000')
  await page.keyboard.press('Escape')
  await expect(page.locator('#resume')).toBeVisible()
  await tap(page, '#quit')
  await expect(page.locator('#play')).toBeVisible()
  expect(errors).toEqual([])
})
test('race: grid, lights, timing tower', async ({ page }, info) => {
  const errors = watch(page)
  await page.goto('/?track=monza&test=1')
  await expect(page.locator('#play')).toBeVisible({ timeout: 110000 })
  await tap(page, '[data-panel=race]')
  await page.locator('#rivals').evaluate((e) => (e.value = 4))
  await tap(page, '#startrace')
  await expect(page.locator('#lights')).toBeVisible()
  await expect(page.locator('#tower li')).toHaveCount(5, { timeout: 20000 })
  await page.evaluate(() => { for (let i = 0; i < 120 * 14; i++) window.apex.S.tick({ gas: 0.5 }) })
  await expect(page.locator('#lights')).toBeHidden({ timeout: 20000 })
  await expect(page.locator('#tower li').first()).toContainText('Líder')
  await page.screenshot({ path: info.outputPath('race.jpg'), quality: 88, timeout: 60000 })
  expect(errors).toEqual([])
})
test('rooms: create, code, leave', async ({ page }) => {
  const errors = watch(page)
  await page.goto('/?track=silverstone')
  await expect(page.locator('#play')).toBeVisible({ timeout: 110000 })
  await tap(page, '[data-panel=rooms]'); await tap(page, '#createroom')
  await expect(page.locator('#copycode')).toHaveText(/^[A-Z0-9]{5}$/)
  await expect(page.locator('#players li')).toHaveCount(1)
  await expect(page.locator('#ready')).toBeEnabled()
  await tap(page, '#roomcup'); await tap(page, '#roompick .quick button:nth-child(5)'); for (const id of ['silverstone', 'monza']) await tap(page, `#roompick [data-round=${id}]`)
  await tap(page, '#roomstart'); await expect(page.locator('#roomseason .rounds i')).toHaveCount(2); await expect(page.locator('#roomseason .now')).toContainText('Silverstone')
  await tap(page, '#roomcup'); await expect(page.locator('#roomseason .rounds')).toHaveCount(0)
  await tap(page, '#leaveroom')
  await expect(page.locator('#createroom')).toBeVisible()
  expect(errors).toEqual([])
})
test('wheels spin true and broken parts come off', async ({ page }) => {
  const errors = watch(page)
  await page.goto('/?track=monaco&test=1&still=1')
  await page.waitForFunction('window.apex', null, { timeout: 150000 })
  const r = await page.evaluate(() => {
    const A = window.apex, car = A.S.player.car, root = A.scene.getObjectByName('RB22'), out = { runout: [], loose: 0 }
    A.drive(); A.frame()
    // Distancia de la cara externa al plano medio, en un punto fijo del aire, mientras la rueda gira.
    const V = root.position.constructor
    for (const name of ['FL', 'FR', 'RL', 'RR']) {
      const spin = root.getObjectByName(name).getObjectByName('Spin'), tilt = spin.parent, tyre = spin.children[0], p = tyre.geometry.attributes.position, v = new V(), bins = Array.from({ length: 24 }, () => [1e9, -1e9])
      spin.rotation.x = 0; root.updateMatrixWorld(true)
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const radius = Math.hypot(v.y, v.z); if (radius < 0.3) continue; const b = bins[Math.floor((Math.atan2(v.z, v.y) / Math.PI + 1) * 11.99)]; b[0] = Math.min(b[0], v.x); b[1] = Math.max(b[1], v.x) }
      const ok = bins.filter((b) => b[0] < 1e8), mid = ok.map((b) => (b[0] + b[1]) / 2)
      out.runout.push(Math.max(...mid) - Math.min(...mid)); out.tilt = [...(out.tilt || []), tilt.rotation.z]
    }
    car.damage.wl = car.damage.rear = car.damage.w1 = 1; car.hits++
    A.frame()
    A.scene.traverse((o) => { if (o.parent === A.scene && o.isGroup && o.getObjectByProperty("isMesh", true) && o.position.distanceTo(root.position) < 6 && o !== root) out.loose++ })
    out.hidden = !root.getObjectByName('FR').getObjectByName('Camber').visible
    return out
  })
  console.log(JSON.stringify(r))
  for (const x of r.runout) expect(x).toBeLessThan(0.004)
  expect(Math.abs(r.tilt[0])).toBeGreaterThan(0.04)
  expect(r.hidden).toBe(true); expect(r.loose).toBeGreaterThanOrEqual(3)
  expect(errors).toEqual([])
})

test('rain, pit stop, flags and championship panel', async ({ page }, info) => {
  const errors = watch(page)
  await page.goto('/?track=monza&test=1&still=1')
  await page.waitForFunction('window.apex', null, { timeout: 150000 })
  const r = await page.evaluate(() => {
    const A = window.apex, out = {}
    A.setSession({ mode: 'race', laps: 4, rivals: 5, weather: 'heavy', seed: 5, start: 5, compound: 'medium', pitAssist: true }); A.drive(); A.autopilot(true)
    out.start = A.S.player.car.compound; A.S.pickTyre('inter'); A.S.callBox()
    A.skip(240, (S) => S.player.pit?.stopped); out.stopped = !!A.S.player.pit?.stopped; out.limit = A.S.player.car.u
    A.skip(60, (S) => !S.player.pit); out.stops = A.S.player.stops; out.after = A.S.player.car.compound
    A.S.race.deploy(); A.advance(0.05); out.flag = document.querySelector('#flagbar').textContent; out.water = document.querySelector('#skynow').textContent
    return out
  })
  console.log(JSON.stringify(r))
  expect(r).toMatchObject({ stopped: true, stops: 1, after: 'inter', flag: 'Auto de seguridad' }); expect(['inter', 'wet']).toContain(r.start); expect(r.water).toMatch(/Lluvia|Llueve|mojada/)
  await page.screenshot({ path: info.outputPath('rain.jpg'), quality: 88, timeout: 60000 })
  await page.goto('/?track=monza'); await expect(page.locator('#play')).toBeVisible({ timeout: 110000 })
  await tap(page, '[data-panel=season]'); await tap(page, '#seasonpick .quick button:nth-child(5)'); await expect(page.locator('#createseason')).toBeDisabled()
  for (const id of ['spa', 'monza', 'monaco']) await tap(page, `#seasonpick [data-round=${id}]`)
  await tap(page, '#createseason'); await expect(page.locator('#seasonnext')).toContainText('Fecha 1 de 3: Spa'); await tap(page, '#dropseason'); await expect(page.locator('#createseason')).toBeVisible()
  expect(errors).toEqual([])
})
