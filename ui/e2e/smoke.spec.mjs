// Every app opens, on the mock backend, without an error on the page.
//
// Not much of a test of any one app, on purpose: it is the cheapest check that
// the whole interface -- every store, every route, the lock screen and the
// frame around the apps -- loads in a real browser, and that nothing throws
// while it does. A pipeline can gate on it; more specific specs belong in
// files of their own beside this one.
//
// How to get in is what `scripts/phone/check.mjs` does, and the selectors are
// the ones it has used: the mock accepts `?section=` and `?theme=` so the
// interface can be opened straight to an app (`state.svelte.ts`), and `?mobile`
// to stand in for the phone's shell (`api.ts`); its vault opens with the demo
// password.

import { test as base, expect } from '@playwright/test'

/** The apps, in `APP_ORDER` (`src/lib/apps.ts`). A name added there and not
 *  here is an app this suite never opens; a name here and not there opens the
 *  default app, which is harmless but should be tidied. */
const APPS = [
  'overview',
  'notes',
  'todo',
  'calendar',
  'library',
  'mail',
  'feed',
  'money',
  'screentime',
  'files',
  'health',
  'assistant',
  'journal',
]

const PASSWORD = 'jatayu'

/** Console errors that are not the page's doing: WebKit warns, at error level,
 *  about a viewport key it does not know (`interactive-widget`), and a
 *  sandboxed frame -- a mail body, a feed story -- refuses a script a test
 *  runner may inject into it. */
const NOT_THE_PAGES = ["Blocked script execution in 'about:srcdoc'", 'interactive-widget']

/** `page`, with whatever it logged as an error or threw collected in `errors`. */
const test = base.extend({
  errors: async ({ page }, use) => {
    const errors = []
    page.on('pageerror', (e) => errors.push(`exception: ${e.message}`))
    page.on('console', (m) => {
      if (m.type() !== 'error') return
      const text = m.text()
      if (NOT_THE_PAGES.some((s) => text.includes(s))) return
      errors.push(`console: ${text}`)
    })
    await use(errors)
  },
})

/** Open the interface on `section` and unlock the mock vault. */
async function open(page, isMobile, section) {
  const params = new URLSearchParams({ theme: 'light', section })
  if (isMobile) params.set('mobile', '')
  await page.goto(`/?${params}`)
  const password = page.locator('input[type=password]')
  await password.waitFor()
  await password.fill(PASSWORD)
  await password.press('Enter')
  await expect(page.locator('.shell')).toBeVisible()
}

test('the demo password opens the vault, and a wrong one does not', async ({
  page,
  isMobile,
  errors,
}) => {
  await page.goto(isMobile ? '/?mobile' : '/')
  const password = page.locator('input[type=password]')
  await password.waitFor()

  await password.fill('not the password')
  await password.press('Enter')
  await expect(page.locator('.shell')).toHaveCount(0)
  await expect(password).toBeVisible()

  await password.fill(PASSWORD)
  await password.press('Enter')
  await expect(page.locator('.shell')).toBeVisible()
  expect(errors).toEqual([])
})

for (const section of APPS) {
  test(`${section} opens`, async ({ page, isMobile, errors }) => {
    await open(page, isMobile, section)
    // A store's first load and the transition into the app: let both finish
    // before judging the page by what it logged.
    await page.waitForLoadState('networkidle').catch(() => {})
    await expect(page.locator('.shell')).toBeVisible()
    expect(errors).toEqual([])
  })
}
