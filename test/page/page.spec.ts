import { readFileSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'
import { decodeGraph, type GraphFile } from '../../src/model/graph.ts'
import { DEFENSES } from '../../src/model/outbreak.ts'
import { writeShareLink } from '../../src/page/share-link.ts'

const graph = JSON.parse(readFileSync(new URL('../../public/data/graph.json', import.meta.url), 'utf8')) as GraphFile
const decoded = decodeGraph(graph)

function link(start: string, defenses = '', id = graph.id): string {
  const chosen = DEFENSES.filter((defense) => defenses.split('.').includes(defense))
  return `/${writeShareLink({ ...decoded, id }, { start: graph.names.indexOf(start), seed: 2, defenses: new Set(chosen) })}`
}

/** Reduced motion skips the 12-second playback, so most tests ask for it. */
test.use({ contextOptions: { reducedMotion: 'reduce' } })

async function skipIntro(page: Page): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'Skip intro' }).click()
}

async function reached(page: Page): Promise<string> {
  await expect(page.locator('#result')).toBeVisible()
  return (await page.locator('#count-packages').textContent()) ?? ''
}

test('the page opens without a long freeze', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Skip intro' })).toBeVisible()
  const slowest = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const started = performance.now()
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now() - started)))
      }),
  )
  expect(slowest).toBeLessThan(2000)
})

test('the page asks for nothing outside its own address', async ({ page }) => {
  const outside: string[] = []
  page.on('request', (request) => {
    if (!/^(http:\/\/localhost:|blob:|data:)/.test(request.url())) outside.push(request.url())
  })
  await page.goto(link('keyv', 'waiting'))
  await reached(page)
  expect(outside).toEqual([])
})

test('a shared link gives the same numbers in two separate browsers', async ({ browser }) => {
  const results: (string | null)[] = []
  for (let visit = 0; visit < 2; visit += 1) {
    const context = await browser.newContext({ reducedMotion: 'reduce' })
    const page = await context.newPage()
    await page.goto(link('chalk', 'waiting'))
    await reached(page)
    results.push(await page.locator('#result-text').textContent())
    await context.close()
  }
  expect(results[0]).toContain('Run 2 from chalk with waiting period')
  expect(results[1]).toBe(results[0])
})

test('a tampered link explains itself and runs nothing', async ({ page }) => {
  await page.goto('/#p=%3Cimg%20src=x%20onerror=alert(1)%3E&s=2&d=&g=000000000000')
  await expect(page.locator('#map-note')).toContainText("names a package that isn't on this map")
  await expect(page.locator('#result')).toBeHidden()
  await expect(page.locator('#map-note img')).toHaveCount(0)
})

test('a link made from older data still runs and says the numbers can differ', async ({ page }) => {
  await page.goto(link('keyv', '', '000000000000'))
  await reached(page)
  await expect(page.locator('#map-note')).toContainText('can differ')
})

test('changing anything after opening a link clears the old run from the address', async ({ page }) => {
  await page.goto(link('keyv'))
  await reached(page)
  await page.getByRole('checkbox', { name: /Lockfiles/ }).check()
  expect(new URL(page.url()).hash).toBe('')
})

test('a link opened while the intro plays replays its own run', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#story')).toBeVisible()
  await page.evaluate((hash) => {
    window.location.hash = hash
  }, link('chalk').slice(1))
  await expect(page.locator('#result-text')).toContainText('Run 2 from chalk with no defenses')
})

test('a very long package name stays inside the map', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto(link(graph.names.reduce((longest, name) => (name.length > longest.length ? name : longest))))
  await reached(page)
  const label = await page.locator('.mark.start span').boundingBox()
  expect(label).not.toBeNull()
  expect((label?.x ?? 0) + (label?.width ?? 0)).toBeLessThanOrEqual(360)
  expect(label?.x ?? -1).toBeGreaterThanOrEqual(0)
})

test('search works from the keyboard, scopes included', async ({ page }) => {
  await skipIntro(page)
  const search = page.getByRole('combobox')
  await search.fill('@babel/co')
  await expect(page.getByRole('option').first()).toHaveText(/^@babel\/co/)
  await search.press('ArrowDown')
  const second = await page.getByRole('option').nth(1).textContent()
  await search.press('Enter')
  await expect(search).toHaveValue(second ?? '')
  await expect(page.getByRole('listbox')).toBeHidden()
})

test('searching for something missing says so and keeps the old choice', async ({ page }) => {
  await skipIntro(page)
  const search = page.getByRole('combobox')
  await search.fill('no-such-package-here')
  await expect(page.getByRole('option')).toHaveText(/^Not among these/)
  await search.press('Enter')
  await search.blur()
  await expect(search).toHaveValue('keyv')
})

test('any listed package explains its path back to the start', async ({ page }) => {
  await page.goto(link('chalk'))
  await reached(page)
  await page.locator('#reached summary').click()
  const last = page.locator('#reached li button').last()
  await last.click()
  const steps = page.locator('#path-steps li')
  await expect(steps.first()).toContainText('0 min')
  await expect(steps.first()).toContainText('is stolen')
  await expect(steps.nth(1)).toContainText('poisoned')
  await page.keyboard.press('Escape')
  await expect(page.locator('#path')).toBeHidden()
  await expect(last).toBeFocused()
})

test('Escape closes an open path while the map has focus', async ({ page }) => {
  await page.goto(link('chalk'))
  await reached(page)
  await page.locator('#reached summary').click()
  await page.locator('#reached li button').first().click()
  await expect(page.locator('#path')).toBeVisible()
  await page.locator('#map').focus()
  await page.keyboard.press('Escape')
  await expect(page.locator('#path')).toBeHidden()
  await expect(page.locator('#map')).toBeFocused()
})

test('without WebGL the simulation still runs and lists what it reached', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null
  })
  await page.goto('/')
  await expect(page.locator('#map-note')).toContainText("can't draw the map")
  await page.getByRole('button', { name: 'Start outbreak' }).click()
  expect(Number((await reached(page)).replace(',', ''))).toBeGreaterThan(0)
  await page.locator('#reached summary').click()
  await expect(page.locator('#reached li').first()).toHaveText('keyv')
  await page.locator('#reached li button').first().click()
  await expect(page.locator('#path')).toBeVisible()
  await expect(page.locator('#map-note'), 'the note would sit under the path').toBeHidden()
  await page.locator('#path-close').click()
  await expect(page.locator('#map-note')).toBeVisible()
  await page.getByRole('button', { name: 'Watch the intro' }).click()
  await page.getByRole('button', { name: 'Skip intro' }).click()
  await expect(page.locator('#map-note')).toContainText("can't draw the map")
})

test('a package with no dependents and one account still runs', async ({ page }) => {
  const depended = new Set(graph.linkTargets)
  const owners = new Map<number, number>()
  for (const packages of graph.accounts) for (const item of packages) owners.set(item, Math.max(owners.get(item) ?? 0, packages.length))
  const lonely = graph.names.findIndex((_, item) => !depended.has(item) && owners.get(item) === 1)
  await page.goto(link(graph.names[lonely]!))
  await expect(page.locator('#result-text')).toContainText('1 package reached and 1 account taken')
})

test.describe('the intro with motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } })

  test('shows accounts falling, then ends with the visitor in charge and the waiting period on', async ({ page }) => {
    await page.clock.install()
    await page.goto('/')
    await expect(page.locator('#story')).toBeVisible()
    for (const sceneMs of [6000, 6000, 8000, 6000]) await page.clock.fastForward(sceneMs)
    await expect(page.locator('#story-text')).toContainText(/and ([2-9]|\d\d+) accounts/)
    for (const sceneMs of [5000, 9000]) await page.clock.fastForward(sceneMs)
    await expect(page.locator('#story')).toBeHidden()
    await expect(page.locator('#map-note')).toContainText('Your turn')
    await expect(page.getByRole('checkbox', { name: /Waiting period/ })).toBeChecked()
    await page.reload()
    await expect(page.getByRole('button', { name: 'Start outbreak' })).toBeEnabled()
    await expect(page.locator('#story')).toBeHidden()
  })

  test('an open path updates when the worm arrives', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(link('chalk'))
    await reached(page)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.locator('#reached summary').click()
    const last = page.locator('#reached li button').last()
    await last.click()
    await page.getByRole('button', { name: 'Start again' }).click()
    await expect(page.locator('#path-summary')).toContainText('Not reached')
    await expect(page.locator('#path-summary')).toContainText('Reached in this simulation', { timeout: 20_000 })
  })
})

test('with reduced motion the intro waits for the visitor', async ({ page }) => {
  await page.goto('/')
  const next = page.getByRole('button', { name: 'Next' })
  for (let scene = 0; scene < 6; scene += 1) await next.click()
  await expect(page.locator('#story')).toBeHidden()
  await expect(page.locator('#map-note')).toContainText('Your turn')
})

test('using the controls during the intro ends it without leaving its message behind', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('checkbox', { name: /Lockfiles/ }).check()
  await expect(page.locator('#story')).toBeHidden()
  await expect(page.locator('#map-note')).toHaveText('')
  await expect(page.getByRole('checkbox', { name: /Waiting period/ })).not.toBeChecked()
})

test('replaying the intro clears an old shared run from the address', async ({ page }) => {
  await page.goto(link('chalk'))
  await reached(page)
  await page.getByRole('button', { name: 'Watch the intro' }).click()
  expect(new URL(page.url()).hash).toBe('')
})

test('the map leaves browser shortcuts alone', async ({ page }) => {
  await skipIntro(page)
  const taken = await page.locator('#map').evaluate((map) => {
    const press = (key: string, ctrlKey: boolean) =>
      !map.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey, cancelable: true }))
    return { zoomShortcut: press('0', true), mapKey: press('0', false) }
  })
  expect(taken).toEqual({ zoomShortcut: false, mapKey: true })
})

test('the map, the result and the image all say simulated', async ({ page }) => {
  await page.addInitScript(() => {
    const drawn: string[] = []
    const fillText = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      drawn.push(text)
      document.documentElement.dataset.drawn = drawn.join('|')
      fillText.call(this, text, x, y, maxWidth ?? 10_000)
    }
  })
  await page.goto(link('keyv'))
  await reached(page)
  await expect(page.locator('.stamp')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Simulated result' })).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save image' }).click()
  expect((await download).suggestedFilename()).toBe('wormlab-simulated-keyv-run-2.png')
  expect(await page.evaluate(() => document.documentElement.dataset.drawn?.split('|'))).toContain('SIMULATED')
})

for (const [width, height] of [
  [360, 740],
  [740, 360],
  [768, 1024],
  [1440, 900],
] as const) {
  test(`nothing spills sideways at ${width} by ${height} pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto(link('chalk', 'waiting.lockfiles.trusted.scripts'))
    await reached(page)
    await expect(page.locator('#repeats table')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  })
}
