import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-agent/types'
import type {} from '@deepseek-ai/dsh-session-projection'
import type {} from './types'
import { z } from 'zod'
import { LAST_ACTIVITY_AT } from './constants'

export const inject = ['sessionProjections']

export async function apply(ctx: Context): Promise<void> {
  const timestamp = z.number()
  await ctx.sessionProjections.register({
    key: LAST_ACTIVITY_AT,
    stateVersion: 2,
    stateSchema: timestamp,
    init: () => 0,
    apply(time, event) {
      switch (event.type) {
        case 'turn/start':
        case 'step/start':
        case 'tool/call':
          return Math.max(time, event.time)
        case 'agent/inbox/spliced':
          return event.data.inserted.length ? Math.max(time, event.time) : time
        case 'user/message':
        case 'assistant/message':
        case 'tool/result':
          return event.surfaceOp === 'append' ? Math.max(time, event.time) : time
        default:
          return time
      }
    },
    wire: { viewSchema: timestamp, view: time => time },
  })
}
