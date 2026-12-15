import type {} from '@deepseek-ai/dsh-session-projection/types'
import type { LAST_ACTIVITY_AT, TURN_STARTED_AT } from './constants'

declare module '@deepseek-ai/dsh-session-projection/types' {
  interface SessionProjectionMap {
    [LAST_ACTIVITY_AT]: number
    [TURN_STARTED_AT]: number
  }
}
