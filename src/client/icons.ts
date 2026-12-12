import type { ReactElement } from 'react'
import { createElement } from 'react'

/** A clock with a rewind arrow, on the same 16px grid as workspace icons. */
export function RecentIcon(): ReactElement {
  return createElement('svg', {
    viewBox: '0 0 16 16',
    width: 14,
    height: 14,
    fill: 'none',
    stroke: 'currentColor',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  }, createElement('path', { d: 'M1.75 2.75V7H6 M1.85 7a6.25 6.25 0 1 1 .47 3.6 M8 4.5V8l2.5 1.6' }))
}
