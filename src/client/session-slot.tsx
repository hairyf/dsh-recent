import type { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import type { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {
  HostObservable,
  KeyedStandardSource,
  PropsRenderFactories,
  SnapshotSelectorHook,
  StoredEntry,
} from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ComponentClass, ComponentType, ReactElement, ReactNode } from 'react'
import type { SESSION_HOVER_SLOT, SESSION_LEADING_SLOT, SESSION_TRAILING_SLOT } from './constants'
import type { RecentStandardProps } from './types'
import { Component, createElement, useSyncExternalStore } from 'react'

type SessionRowSlot = typeof SESSION_LEADING_SLOT | typeof SESSION_TRAILING_SLOT | typeof SESSION_HOVER_SLOT

interface SessionSlotSeatProps {
  slot: SessionRowSlot
  sessionId: SessionId
  standard: RecentStandardProps
  locale: LocaleRuntime
  renderFactorySlot: PropsRenderFactories['renderFactorySlot']
  slots: SlotRegistry
}

interface SlotEntryBoundaryProps {
  slot: string
  children: ReactNode
}

interface SlotEntryBoundaryState {
  failed: boolean
}

let slotEntryBoundaryClass: ComponentClass<SlotEntryBoundaryProps, SlotEntryBoundaryState> | undefined

/** One misbehaving row decoration must not take its row or siblings down. */
function slotEntryBoundary(): ComponentClass<SlotEntryBoundaryProps, SlotEntryBoundaryState> {
  if (slotEntryBoundaryClass === undefined) {
    slotEntryBoundaryClass = class extends Component<SlotEntryBoundaryProps, SlotEntryBoundaryState> {
      state: SlotEntryBoundaryState = { failed: false }

      static getDerivedStateFromError(): SlotEntryBoundaryState {
        return { failed: true }
      }

      componentDidCatch(error: unknown): void {
        console.warn(`dsh-recent: session row slot entry failed (${this.props.slot})`, error)
      }

      render(): ReactNode {
        return this.state.failed ? null : this.props.children
      }
    }
  }
  return slotEntryBoundaryClass
}

interface SlotEntriesSource {
  subscribe: (listener: () => void) => () => void
  getSnapshot: () => readonly StoredEntry[]
}

const slotSources = new WeakMap<SlotRegistry, Map<string, SlotEntriesSource>>()

function slotEntriesSource(slots: SlotRegistry, slot: SessionRowSlot): SlotEntriesSource {
  let bySlot = slotSources.get(slots)
  if (bySlot === undefined) {
    bySlot = new Map()
    slotSources.set(slots, bySlot)
  }
  let source = bySlot.get(slot)
  if (source === undefined) {
    let version = -1
    let entries: readonly StoredEntry[] = []
    source = {
      subscribe: listener => slots.subscribe(slot, listener),
      getSnapshot() {
        const nextVersion = slots.getVersion(slot)
        if (nextVersion !== version) {
          version = nextVersion
          entries = slots.entriesOfSlot(slot)
            .map((entry, index) => ({ entry, index, order: entry.options.order ?? 0 }))
            .sort((a, b) => a.order - b.order || a.index - b.index)
            .map(item => item.entry)
        }
        return entries
      },
    }
    bySlot.set(slot, source)
  }
  return source
}

const localeStores = new WeakMap<object, { subscribe: (listener: () => void) => () => void, getRevision: () => number }>()

function localeRevisionStore(locale: LocaleRuntime): { subscribe: (listener: () => void) => () => void, getRevision: () => number } {
  let store = localeStores.get(locale)
  if (store === undefined) {
    store = {
      subscribe: listener => locale.subscribe(listener),
      getRevision: () => locale.getSnapshot().revision,
    }
    localeStores.set(locale, store)
  }
  return store
}

const selectorHookCache = new WeakMap<object, SnapshotSelectorHook<unknown>>()

function observableHook<T>(source: HostObservable<T>): SnapshotSelectorHook<T> {
  let hook = selectorHookCache.get(source)
  if (hook === undefined) {
    const subscribe: (listener: () => void) => () => void = listener => source.subscribe(listener)
    const getSnapshot: () => T = () => source.getSnapshot()
    hook = <S,>(selector: (value: T) => S, _equal?: (left: S, right: S) => boolean): S => {
      return selector(useSyncExternalStore(subscribe, getSnapshot))
    }
    selectorHookCache.set(source, hook as SnapshotSelectorHook<unknown>)
  }
  return hook as SnapshotSelectorHook<T>
}

const absentSource: HostObservable<undefined> = {
  getSnapshot: () => undefined,
  subscribe: () => () => {},
}

type KeyedHook = (
  keyOrSelector: string | ((value: unknown) => unknown),
  memberOrSelectorOrEqual?: string | ((value: unknown) => unknown) | ((left: unknown, right: unknown) => boolean),
  equal?: (left: unknown, right: unknown) => boolean,
) => unknown

const identity = (value: unknown): unknown => value

function keyedObservableHook(resolver: KeyedStandardSource): KeyedHook {
  return (keyOrSelector, second, equal) => {
    if (typeof keyOrSelector !== 'string')
      return observableHook(absentSource)(keyOrSelector, second as ((left: unknown, right: unknown) => boolean) | undefined)
    if (typeof second === 'string') {
      const source = resolver(keyOrSelector, second)
      const useValue = observableHook(source ?? absentSource)
      return useValue(identity)
    }
    const source = resolver(keyOrSelector)
    const useValue = observableHook(source ?? absentSource)
    return useValue((second as ((value: unknown) => unknown) | undefined) ?? identity, equal)
  }
}

function isObservable(value: unknown): value is HostObservable<unknown> {
  if (typeof value !== 'object' || value === null)
    return false
  const candidate = value as Partial<HostObservable<unknown>>
  return typeof candidate.getSnapshot === 'function' && typeof candidate.subscribe === 'function'
}

function hookPropName(name: string): string {
  return `use${name[0]?.toUpperCase() ?? ''}${name.slice(1)}`
}

function bindInjectSources(face: Record<string, unknown>): Record<string, unknown> {
  const hooks = face.hooks
  const keyedHooks = face.keyedHooks
  if (hooks === undefined && keyedHooks === undefined)
    return face
  const bound: Record<string, unknown> = { ...face }
  delete bound.hooks
  delete bound.keyedHooks
  if (typeof hooks === 'object' && hooks !== null) {
    for (const [name, source] of Object.entries(hooks)) {
      if (isObservable(source))
        bound[hookPropName(name)] = observableHook(source)
    }
  }
  if (typeof keyedHooks === 'object' && keyedHooks !== null) {
    for (const [name, resolver] of Object.entries(keyedHooks)) {
      if (typeof resolver === 'function')
        bound[hookPropName(name)] = keyedObservableHook(resolver as KeyedStandardSource)
    }
  }
  return bound
}

const rootInjectCache = new WeakMap<StoredEntry, Record<string, unknown>>()

function rootInjectProps(entry: StoredEntry): Record<string, unknown> {
  let props = rootInjectCache.get(entry)
  if (props === undefined) {
    const inject = entry.inject as ((...args: unknown[]) => Record<string, unknown> | undefined) | undefined
    props = inject === undefined ? {} : bindInjectSources(inject() ?? {})
    rootInjectCache.set(entry, props)
  }
  return props
}

function translate(locale: LocaleRuntime, namespace: string): (key: string, params?: Record<string, unknown>) => string {
  const bound = locale.bind(namespace)
  return (key, params) => bound(key, params)
}

function renderEntry(
  entry: StoredEntry,
  sessionId: SessionId,
  standard: RecentStandardProps,
  locale: LocaleRuntime,
  renderFactorySlot: PropsRenderFactories['renderFactorySlot'],
): ReactNode {
  const Entry = entry.component as ComponentType<Record<string, unknown>> | null | undefined
  if (!Entry)
    return null
  const props: Record<string, unknown> = {
    ...standard,
    renderFactorySlot,
    ...rootInjectProps(entry),
    sessionId,
  }
  if (entry.locale !== undefined)
    props.t = translate(locale, entry.locale)
  return createElement(Entry, props)
}

const entryKeys = new WeakMap<StoredEntry, number>()
let nextEntryKey = 0

function entryKey(entry: StoredEntry): number {
  let key = entryKeys.get(entry)
  if (key === undefined) {
    key = nextEntryKey++
    entryKeys.set(entry, key)
  }
  return key
}

const anchorStyle = { display: 'contents' } as const

export function SessionSlotSeat({ slot, sessionId, standard, locale, renderFactorySlot, slots }: SessionSlotSeatProps): ReactElement {
  const source = slotEntriesSource(slots, slot)
  const entries = useSyncExternalStore(source.subscribe, source.getSnapshot)
  const revision = localeRevisionStore(locale)
  useSyncExternalStore(revision.subscribe, revision.getRevision)
  const Boundary = slotEntryBoundary()
  return (
    <>
      {entries.map(entry => (
        <Boundary key={entryKey(entry)} slot={slot}>
          <span data-plugin={entry.module ?? ''} data-slot-item="" style={anchorStyle}>
            {renderEntry(entry, sessionId, standard, locale, renderFactorySlot)}
          </span>
        </Boundary>
      ))}
    </>
  )
}
