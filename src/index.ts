import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-session-projection'
import type {} from './types'
import { z } from 'zod'
import { LAST_TURN_AT } from './constants'

export const inject = ['sessionProjections']

export async function apply(ctx: Context): Promise<void> {
  const timestamp = z.number()
  await ctx.sessionProjections.register({
    key: LAST_TURN_AT,
    stateVersion: 1,
    stateSchema: timestamp,
    init: () => 0,
    // Notification-driven turns need not contain a human prompt.
    apply: (time, event) => event.type === 'turn/start' ? Math.max(time, event.time) : time,
    wire: { viewSchema: timestamp, view: time => time },
  })
}
