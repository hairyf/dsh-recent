import type { RecentInspection } from '../__setup__/commands'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'

declare module 'vitest/browser' {
  interface BrowserCommands {
    launchDsh: () => Promise<{ baseUrl: string }>
    openDshPage: () => Promise<{ url: string }>
    inspectRecent: () => Promise<RecentInspection>
    getDshErrors: () => Promise<string[]>
    closeDsh: () => Promise<void>
  }
}

describe('recent on official DSH 0.4.0-rc.1', () => {
  let openedUrl = ''

  beforeAll(async () => {
    await commands.launchDsh()
    openedUrl = (await commands.openDshPage()).url
  })

  afterAll(async () => {
    await commands.closeDsh()
  })

  it('opens the authenticated DSH shell in Chromium', async () => {
    const url = new URL(openedUrl)
    expect(url.protocol).toMatch(/^https?:$/u)
    expect(url.pathname).toBe('/')
    expect(await commands.getDshErrors()).toEqual([])
  })

  it('keeps Recent interaction local while delegating native session actions', async () => {
    const state = await commands.inspectRecent()
    expect(state.position).toBe(true)
    expect(state.matchingTitle).toBe(true)
    expect(state.menuItems).toEqual(['Hide other workspaces', 'Hide default workspace'])
    expect(state.contextItems).toEqual(state.menuItems)
    expect(state.searchRestored).toBe(true)
    expect(state.started).toBe(true)
    // Newest first; only the fifteen most recent ordinary Sessions are listed, so the
    // oldest two seeded Sessions and the subagent Session are excluded.
    expect(state.sessionIds).toEqual([
      'recent-e2e-17',
      'recent-e2e-16',
      'recent-e2e-15',
      'recent-e2e-14',
      'recent-e2e-13',
      'recent-e2e-12',
      'recent-e2e-11',
      'recent-e2e-10',
      'recent-e2e-09',
      'recent-e2e-08',
      'recent-e2e-07',
      'recent-e2e-06',
      'recent-e2e-05',
      'recent-e2e-04',
      'recent-e2e-03',
    ])
    expect(state.titles).toHaveLength(15)
    expect(state.titles.every(title => title.length > 0)).toBe(true)
    expect(state.collapsed).toBe(true)
    expect(state.expanded).toBe(true)
    expect(state.independentSelection).toBe(true)
    expect(state.independentHover).toBe(true)
    expect(state.gap).toBe(2)
    expect(state.savedExpansion).toBe(true)
    expect(state.localPin).toBe(true)
    expect(state.persistedPin).toBe(true)
    expect(state.styleTags).toBe(1)
    expect(await commands.getDshErrors()).toEqual([])
  })
})
