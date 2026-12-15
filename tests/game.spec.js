import { test, expect } from '@playwright/test'
test('production build: controls, cameras, HUD and render diagnostics', async ({ page }, info) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  const capture = (name) => page.screenshot({ path: info.outputPath(name + '.jpg'), quality: 92 })
  await page.goto('/')
  await expect(page.locator('#play')).toBeVisible({ timeout: 60000 })
  await capture('menu')
  await page.locator('#play').click()
  await expect(page.locator('#speed')).toContainText('KM/H')
  await capture('tcam')
  await page.keyboard.down('w')
  await expect
    .poll(
      async () => Number(await page.locator('#speed').evaluate((el) => el.childNodes[1].textContent)),
      { timeout: 25000 },
    )
    .toBeGreaterThan(7)
  await page.keyboard.up('w')
  await page.keyboard.down('d')
  await page.keyboard.press('c')
  await expect(page.locator('#notice')).toHaveText('COCKPIT')
  await capture('cockpit')
  await page.keyboard.up('d')
  for (const name of ['HALO', 'CHASE', 'EXTERIOR', 'T-CAM']) {
    await page.keyboard.press('c')
    await expect(page.locator('#notice')).toHaveText(name)
    await capture(name)
  }
  await page.keyboard.press('F2')
  await expect(page.locator('#debug')).toContainText('FPS', { timeout: 12000 })
  console.log(await page.locator('#debug').innerText())
  await capture('diagnostics')
  await page.keyboard.press('r')
  await expect(page.locator('#time')).toHaveText('0:00.000')
  await page.keyboard.press('Escape')
  await expect(page.locator('#menu')).toBeVisible()
  expect(errors).toEqual([])
})
