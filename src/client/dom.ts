import { WORKSPACE_ROW_PREFIX } from './constants'

/** A click on the same Session does not change mainView. Track its originating list instead. */
export function observeNativeSelection(mount: HTMLElement, onSelect: () => void): () => void {
  const tree = mount.nextElementSibling
  const activate = (event: Event): void => {
    if (event instanceof KeyboardEvent && event.key !== 'Enter' && event.key !== ' ')
      return
    if (event.target instanceof Element && !event.target.closest('button') && event.target.closest('[role="treeitem"][aria-selected]'))
      onSelect()
  }
  tree?.addEventListener('click', activate, true)
  tree?.addEventListener('keydown', activate, true)
  return () => {
    tree?.removeEventListener('click', activate, true)
    tree?.removeEventListener('keydown', activate, true)
  }
}

/** Match by registry identity, never by the visible label of a folder. */
export function markDefaultWorkspaces(mount: HTMLElement, ids: ReadonlySet<string>): (() => void) | undefined {
  const tree = mount.nextElementSibling?.querySelector<HTMLElement>('[role="tree"]')
  if (!tree || !ids.size)
    return
  const keys = new Set([...ids].map(id => WORKSPACE_ROW_PREFIX + id))
  let marked = new Set<HTMLElement>()
  const sync = (): void => {
    const next = new Set<HTMLElement>()
    for (const row of tree.querySelectorAll<HTMLElement>('[role="treeitem"][aria-expanded]')) {
      if (!keys.has(row.dataset.rowKey ?? ''))
        continue
      let group = row
      while (group.parentElement && group.parentElement !== tree && group.parentElement.getAttribute('role') !== 'group')
        group = group.parentElement
      next.add(group)
      if (!marked.has(group))
        group.setAttribute('data-dsh-recent-default', '')
    }
    for (const group of marked) {
      if (!next.has(group))
        group.removeAttribute('data-dsh-recent-default')
    }
    marked = next
  }
  const observer = new MutationObserver(sync)
  observer.observe(tree, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-row-key'] })
  sync()
  return () => {
    observer.disconnect()
    for (const group of marked)
      group.removeAttribute('data-dsh-recent-default')
  }
}

/** DSH replaces the browsing tree with search results. Never patch the search list. */
export function observeRecentMount(label: string, onMount: (mount: HTMLElement | null) => void): () => void {
  let scroller: HTMLElement | undefined
  let tree: HTMLElement | undefined
  let mount: HTMLDivElement | undefined
  const observer = new MutationObserver(sync)

  function watch(root: HTMLElement): void {
    if (scroller === root)
      return
    observer.disconnect()
    scroller = root
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-label', 'role'] })
    // Detect a replaced sidebar without observing every change in the conversation.
    for (let parent = root.parentElement; parent; parent = parent.parentElement)
      observer.observe(parent, { childList: true })
  }

  function sync(): void {
    if (!scroller?.isConnected)
      watch(document.body)
    if (tree?.isConnected && tree.getAttribute('role') === 'tree' && tree.getAttribute('aria-label') === label && mount?.nextElementSibling === tree.parentElement)
      return
    const next = [...(scroller ?? document.body).querySelectorAll<HTMLElement>('[role="tree"][aria-label]')]
      .find(node => node.getAttribute('aria-label') === label)
    const body = next?.parentElement
    const container = body?.parentElement
    if (!mount && !next)
      return
    mount?.remove()
    tree = next
    mount = undefined
    // Share the native scroller without disturbing AnimatedRows or its parent's drop marker.
    if (body && container && body !== document.body) {
      watch(container)
      mount = document.createElement('div')
      mount.className = 'dsh-recent'
      body.before(mount)
    }
    onMount(mount ?? null)
  }
  sync()
  return () => {
    observer.disconnect()
    mount?.remove()
  }
}
