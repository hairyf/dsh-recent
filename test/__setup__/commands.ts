import type { Locator, Page } from 'playwright'
import type { BrowserCommand } from 'vitest/node'
import type { ShellScaffold } from './shell'
import { launchShell, logs } from './shell'
import { exchangeProcessLaunchToken } from './shell.utils'

interface BrowserDshSession {
  scaffold: ShellScaffold
  page?: Page
  errors: () => string[]
}

const sessions = new Map<string, BrowserDshSession>()

export const launchDsh: BrowserCommand<[], { baseUrl: string }> = async (context) => {
  if (context.provider.name !== 'playwright')
    throw new Error('DSH browser tests require the Playwright browser provider')

  const existing = sessions.get(context.sessionId)
  if (existing)
    return { baseUrl: existing.scaffold.baseUrl }

  const scaffold = await launchShell()
  sessions.set(context.sessionId, { scaffold, errors: () => [] })

  const exchange = await exchangeProcessLaunchToken(scaffold.baseUrl, scaffold.processLaunchUrl)
  if (exchange)
    await context.context.addCookies([exchange.cookie])

  return { baseUrl: scaffold.baseUrl }
}

/**
 * The official shell blocks its whole tree behind a first-run "Preview Notice"
 * modal (`#root[inert]`). A fresh E2E profile always shows it, so the harness
 * acknowledges it before any assertion touches the plugin UI.
 */
async function dismissFirstRunNotice(page: Page): Promise<void> {
  const notice = page.getByRole('dialog', { name: 'Preview Notice', exact: true })
  await notice.waitFor({ state: 'visible' })
  await notice.getByRole('button', { name: 'Continue', exact: true }).click()
  await notice.waitFor({ state: 'detached' })
  await dismissModelOnboarding(page)
}

/**
 * The official shell opens model onboarding for a profile without a provider.
 * It is an unrelated overlay that masks the whole window, so the harness closes
 * it (the modal's own Close control) before touching the plugin UI.
 */
async function dismissModelOnboarding(page: Page): Promise<void> {
  const onboarding = page.getByRole('dialog', { name: 'Get started', exact: true })
  try {
    await onboarding.waitFor({ state: 'visible', timeout: 5000 })
  }
  catch {
    return
  }
  await onboarding.getByRole('button', { name: 'Close', exact: true }).click()
  await onboarding.waitFor({ state: 'detached' })
}

export const openDshPage: BrowserCommand<[], { url: string }> = async (context) => {
  const session = sessions.get(context.sessionId)
  if (!session)
    throw new Error('DSH shell must be launched before opening the page')

  const page = await context.context.newPage()
  const consoleTripwire = logs(page)

  session.page = page
  session.errors = consoleTripwire.errors
  await page.goto(session.scaffold.baseUrl, { waitUntil: 'load' })
  await dismissFirstRunNotice(page)
  return { url: page.url() }
}

export const getDshErrors: BrowserCommand<[], string[]> = async (context) => {
  const session = sessions.get(context.sessionId)
  if (!session?.page)
    throw new Error('DSH page must be opened before reading browser errors')
  return session.errors()
}

export interface RecentInspection {
  position: boolean
  matchingTitle: boolean
  menuItems: string[]
  contextItems: string[]
  searchRestored: boolean
  started: boolean
  sessionIds: string[]
  titles: string[]
  collapsed: boolean
  expanded: boolean
  independentSelection: boolean
  independentHover: boolean
  gap: number
  savedExpansion: boolean
  localPin: boolean
  persistedPin: boolean
  styleTags: number
}

export const inspectRecent: BrowserCommand<[], RecentInspection> = async (context) => {
  const page = sessions.get(context.sessionId)?.page
  if (!page)
    throw new Error('DSH page must be opened before inspecting Recent')

  const recent = page.getByRole('region', { name: 'Recent', exact: true })
  await recent.waitFor({ state: 'visible' }).catch((error) => {
    throw new Error(`${error}\n${sessions.get(context.sessionId)?.errors().join('\n')}`)
  })
  const overflow = recent.getByRole('button', { name: 'Show 10 more sessions' })
  await overflow.click()
  await page.waitForFunction(() => document.querySelectorAll('.dsh-recent-row').length === 15)
  const titles = await recent.locator('.dsh-recent-row .dsh-recent-title').allTextContents()
  // Cold sessions can share a fallback title; compare identities instead.
  const sessionIds = await recent.locator('.dsh-recent-row').evaluateAll(
    rows => rows.map(row => row.getAttribute('data-dsh-recent-session') ?? ''),
  )
  const header = recent.getByRole('button', { name: 'Recent', exact: true })
  const workspaceTitle = page.getByText('Workspaces', { exact: true }).first()
  const tree = page.locator('[role="tree"][aria-label="Sessions"]')
  const typography = (element: Locator): Promise<string> => element.evaluate((node) => {
    const style = getComputedStyle(node)
    return [style.font, style.color, style.letterSpacing].join(';')
  })
  const matchingTitle = await typography(workspaceTitle) === await typography(recent.locator('.dsh-recent-toggle .dsh-recent-title'))
  const titleBox = (await workspaceTitle.boundingBox())!
  const box = (await recent.boundingBox())!
  await page.mouse.move(0, 0)
  const icon = (await header.locator('svg').first().boundingBox())!
  const toggle = (await header.boundingBox())!
  const position = titleBox.y + titleBox.height <= box.y && box.y + box.height + 4 === (await tree.boundingBox())!.y
    && icon.width === 14 && icon.y + icon.height / 2 === toggle.y + toggle.height / 2
  await header.click()
  await page.reload()
  await header.waitFor()
  await dismissModelOnboarding(page)
  const collapsed = await header.getAttribute('aria-expanded') === 'false'
    && !await recent.locator('.dsh-recent-row').first().isVisible()
  await header.click()
  await overflow.waitFor()
  await page.reload()
  await overflow.waitFor()
  await dismissModelOnboarding(page)
  const savedExpansion = await recent.locator('.dsh-recent-row').count() === 5
  const expanded = await header.getAttribute('aria-expanded') === 'true'
    && await recent.locator('.dsh-recent-row').first().isVisible()

  const nativeRow = (id: string): Locator => tree.locator(`[role="treeitem"][data-row-key="session:${id}"]`)
  const recentRow = (id: string): Locator => recent.locator(`[data-dsh-recent-session="${id}"]`)
  const painted = (element: Locator): Promise<boolean> => element.evaluate(node => getComputedStyle(node).backgroundColor !== 'rgba(0, 0, 0, 0)')
  const first = recentRow(sessionIds[0]!)
  const second = recentRow(sessionIds[1]!)
  const source = nativeRow(sessionIds[0]!)
  await first.locator('.dsh-recent-open').click()
  await first.locator('[aria-current="page"]').waitFor()
  await source.waitFor()
  await second.hover()
  const firstBox = (await first.boundingBox())!
  const gap = (await second.boundingBox())!.y - firstBox.y - firstBox.height
  const recentSelected = await painted(first) && !await painted(source)
  const color = (element: Locator): Promise<string> => element.evaluate(node => getComputedStyle(node).backgroundColor)
  const independentHover = await painted(second) && !await painted(nativeRow(sessionIds[1]!)) && await color(first) !== await color(second)
  await source.click()
  await header.hover()
  const independentSelection = recentSelected && !await painted(first) && await painted(source)

  await second.hover()
  await second.getByRole('button', { name: 'Pin session', exact: true }).click()
  await recent.locator('.dsh-recent-row').first().locator('.dsh-recent-pin').waitFor({ state: 'attached' })
  const localPin = await recent.locator('.dsh-recent-row').first().getAttribute('data-dsh-recent-session') === sessionIds[1]
    && await nativeRow(sessionIds[1]!).locator('button[aria-label="Pin session"]').count() === 1
  const storedPins = await page.evaluate(() => localStorage.getItem('dsh-recent.pinned'))
  await page.reload()
  await recent.waitFor()
  await dismissModelOnboarding(page)
  await recentRow(sessionIds[1]!).waitFor()
  const persistedPin = storedPins?.includes(sessionIds[1]!) === true
    && await recent.locator('.dsh-recent-row').first().getAttribute('data-dsh-recent-session') === sessionIds[1]
    && await recentRow(sessionIds[1]!).locator('.dsh-recent-pin').count() === 1
    && await recentRow(sessionIds[1]!).locator('.dsh-recent-actions button[aria-pressed="true"]').count() === 1
  await second.hover()
  await second.locator('[aria-haspopup="menu"]').click()
  await page.getByRole('menuitem', { name: 'Unpin session' }).click()
  await second.locator('[aria-pressed="false"]').waitFor({ state: 'attached' })
  await second.locator('.dsh-recent-open').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Pin session', exact: true }).click()
  await recent.locator('.dsh-recent-row').first().locator('.dsh-recent-pin').waitFor({ state: 'attached' })
  await nativeRow(sessionIds[1]!).locator('button[aria-label="Pin session"]').waitFor({ state: 'attached' })
  await second.locator('.dsh-recent-open').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Unpin session', exact: true }).click()
  await second.locator('[aria-pressed="false"]').waitFor({ state: 'attached' })
  await first.hover()
  await second.hover()
  await second.locator('[aria-haspopup="menu"]').click()
  await page.getByRole('menuitem', { name: 'Pin session', exact: true }).click()
  await recent.locator('.dsh-recent-row').first().locator('.dsh-recent-pin').waitFor({ state: 'attached' })
  await nativeRow(sessionIds[1]!).locator('button[aria-label="Pin session"]').waitFor({ state: 'attached' })
  await second.hover()
  await second.getByRole('button', { name: 'Unpin session' }).click()
  const more = recent.locator('.dsh-recent-header [aria-haspopup="menu"]')
  const hide = page.getByRole('menuitem', { name: 'Hide other workspaces' })
  await header.hover()
  await more.click()
  await hide.waitFor()
  const menuItems = await page.getByRole('menuitem').allTextContents()
  const hideDefault = page.getByRole('menuitem', { name: 'Hide default workspace' })
  await hideDefault.click()
  await tree.waitFor()
  await header.click({ button: 'right' })
  await hideDefault.waitFor()
  const contextItems = await page.getByRole('menuitem').allTextContents()
  await hideDefault.click()
  await second.waitFor()
  await tree.waitFor()
  await header.hover()
  await more.click()
  await hide.click()
  await tree.waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: 'Search sessions', exact: true }).click()
  const search = page.locator('input:focus')
  await search.fill(sessionIds[0]!)
  await recent.waitFor({ state: 'detached' })
  await page.getByRole('tree').getByRole('treeitem').first().waitFor()
  await search.press('Escape')
  await recent.waitFor()
  const searchRestored = await tree.isHidden()
  await header.hover()
  await more.click()
  await hide.click()
  await tree.waitFor()
  await header.hover()
  await recent.getByRole('button', { name: /new session/i }).click()
  const blank = tree.locator('[aria-selected="true"]').getByText('New Session', { exact: true })
  await blank.waitFor()
  const started = await blank.isVisible()
  await dismissModelOnboarding(page)
  // The Recent context menu forwards native actions (archive) through a fresh native resolution.
  await second.locator('.dsh-recent-open').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Archive session', exact: true }).click()
  await second.waitFor({ state: 'detached' })
  await nativeRow(sessionIds[1]!).waitFor({ state: 'detached' })
  // The inline archive button keeps delegating to the native action as well.
  const third = recentRow(sessionIds[2]!)
  await third.hover()
  await third.getByRole('button', { name: 'Archive session' }).click()
  await third.waitFor({ state: 'detached' })
  await nativeRow(sessionIds[2]!).waitFor({ state: 'detached' })
  const styleTags = await page.locator('style[data-plugin="dsh-recent"]').count()
  return { position, matchingTitle, menuItems, contextItems, searchRestored, started, sessionIds, titles, collapsed, expanded, independentSelection, independentHover, gap, savedExpansion, localPin, persistedPin, styleTags }
}

export const closeDsh: BrowserCommand<[], void> = async (context) => {
  const session = sessions.get(context.sessionId)
  if (!session)
    return

  sessions.delete(context.sessionId)
  try {
    await session.page?.close()
  }
  finally {
    await session.scaffold.close()
  }
}
