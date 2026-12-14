import type {} from '@deepseek-ai/dsh-session-projection/types'
import type { LAST_TURN_AT } from './constants'

declare module '@deepseek-ai/dsh-session-projection/types' {
  interface SessionProjectionMap {
    [LAST_TURN_AT]: number
  }
}
