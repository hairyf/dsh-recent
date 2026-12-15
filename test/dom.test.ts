// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { markDefaultWorkspaces, observeNativeSelection, observeRecentMount } from '../src/client/dom'

it('only hands selection back for native navigation, not hover or row actions', () => {
  const root = document.createElement('div')
  root.innerHTML = '<div></div><div><div role="treeitem" aria-selected="true"><button>Pin</button></div></div>'
  const row = root.querySelector<HTMLElement>('[role="treeitem"]')!
  const onSelect = vi.fn()
  const dispose = observeNativeSelection(root.firstElementChild as HTMLElement, onSelect)
  row.dispatchEvent(new Event('pointerenter'))
  row.querySelector('button')!.click()
  expect(onSelect).not.toHaveBeenCalled()
  row.click()
  row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
  dispose()
  row.click()
  expect(onSelect).toHaveBeenCalledTimes(2)
})

it('marks only the official workspace by identity across rerenders and undoes the mark', async () => {
  document.body.innerHTML = `<div class="dsh-recent"></div><div><div role="tree">
    <div><span><div role="treeitem" aria-expanded="true" data-row-key="workspace:automatic">Renamed</div></span></div>
    <div><span><div role="treeitem" aria-expanded="false" data-row-key="workspace:agent">代理工作区</div></span></div>
    <div><span><div role="treeitem" aria-expanded="false" data-row-key="workspace:ordinary">Default workspace</div></span></div>
  </div></div>`
  const mount = document.querySelector<HTMLElement>('.dsh-recent')!
  const tree = document.querySelector('[role="tree"]')!
  const group = tree.firstElementChild!
  const agent = tree.children[1]!
  const dispose = markDefaultWorkspaces(mount, new Set(['automatic', 'agent']))!
  expect(agent.hasAttribute('data-dsh-recent-default')).toBe(true)
  expect(group.hasAttribute('data-dsh-recent-default')).toBe(true)
  expect(tree.lastElementChild!.hasAttribute('data-dsh-recent-default')).toBe(false)
  const next = document.createElement('div')
  next.innerHTML = group.innerHTML
  group.replaceWith(next)
  await vi.waitFor(() => expect(next.hasAttribute('data-dsh-recent-default')).toBe(true))
  expect(group.hasAttribute('data-dsh-recent-default')).toBe(false)
  dispose()
  expect(agent.hasAttribute('data-dsh-recent-default')).toBe(false)
  expect(next.hasAttribute('data-dsh-recent-default')).toBe(false)
  document.body.replaceChildren()
})

it('precedes the official session tree, yields to search and cleans up its observer', async () => {
  const tree = (): HTMLElement => {
    const node = document.createElement('div')
    node.setAttribute('role', 'tree')
    node.setAttribute('aria-label', 'Sessions')
    return node
  }
  const search = document.createElement('div')
  search.setAttribute('role', 'tree')
  search.setAttribute('aria-label', 'Search results')
  const first = tree()
  const body = document.createElement('div')
  body.append(first)
  document.body.append(search, body)
  const mounted = vi.fn()
  const dispose = observeRecentMount('Sessions', mounted)
  expect(body.previousElementSibling?.className).toBe('dsh-recent')
  expect(document.querySelectorAll('.dsh-recent')).toHaveLength(1)
  first.setAttribute('aria-label', 'Search results')
  await vi.waitFor(() => expect(document.querySelector('.dsh-recent')).toBeNull())
  const second = tree()
  first.replaceWith(second)
  await vi.waitFor(() => expect(body.previousElementSibling?.className).toBe('dsh-recent'))
  expect(document.querySelectorAll('.dsh-recent')).toHaveLength(1)
  second.remove()
  await vi.waitFor(() => expect(mounted).toHaveBeenLastCalledWith(null))
  dispose()
  const calls = mounted.mock.calls.length
  body.append(tree())
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(mounted).toHaveBeenCalledTimes(calls)
  expect(document.querySelector('.dsh-recent')).toBeNull()
  document.body.replaceChildren()
})
