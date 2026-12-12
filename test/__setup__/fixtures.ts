import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type {} from '@deepseek-ai/dsh-session-persistence'
import type {} from '@deepseek-ai/dsh-session-title'
import { mkdir, realpath } from 'node:fs/promises'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { buildSessionHeader, SessionId, SessionSeq } from '@deepseek-ai/dsh-session'
import * as JsonlPersistence from '@deepseek-ai/dsh-session-persistence-jsonl'

export interface RecentSessionFixture {
  sessionId: string
  title: string
}

export interface RecentSessionFixtures {
  workspacePath: string
  /** Ordinary nonblank Sessions, newest first. */
  sessions: RecentSessionFixture[]
  subagentSessionId?: string
}

/** Seed an isolated DSH_HOME. Optional demo titles are ordered newest first. */
export async function seedRecentSessions(home: string, demoTitles?: readonly string[]): Promise<RecentSessionFixtures> {
  const workspaceDirectory = join(home, demoTitles ? 'dsh-recent' : 'recent-e2e-workspace')
  await mkdir(workspaceDirectory, { recursive: true })
  const workspacePath = await realpath(workspaceDirectory)
  const ctx = new Context()
  // The official base profile uses DSH_HOME/sessions and defaults to Zstandard.
  const persistence = ctx.plugin(JsonlPersistence, { root: join(home, 'sessions') })
  await persistence.await()

  const sessions: RecentSessionFixture[] = []
  const subagentSessionId = demoTitles ? undefined : 'recent-e2e-subagent'
  const now = Date.now()

  try {
    // Only header-observable shapes are seeded: the official cold list derives
    // `blank` from the projection cache, which a seeded Session never writes,
    // so a seeded blank Session would be indistinguishable from a normal one.
    for (let index = 0; index < (demoTitles?.length ?? 13); index++) {
      const subagent = subagentSessionId !== undefined && index === 12
      const number = String(index + 1).padStart(2, '0')
      const sessionId = subagent ? subagentSessionId : `recent-${demoTitles ? 'demo' : 'e2e'}-${number}`
      const id = SessionId(sessionId)
      if (demoTitles && await ctx.sessionPersistence.stat(id))
        continue
      const title = demoTitles?.[index] ?? (subagent ? 'Recent E2E subagent' : `Recent E2E ${number}`)
      const createdAt = demoTitles ? now - (index + 1) * 180_000 : Date.UTC(2026, 0, 1) + index * 1000
      const header = buildSessionHeader(id, {
        createdAt,
        cwd: workspacePath,
        ...(subagent ? { origin: 'subagent', delegationDepth: 1, parentSession: SessionId('recent-e2e-12') } as const : {}),
      })
      const events: SessionEvent[] = []
      const next = (): Pick<SessionEvent, 'seq' | 'time'> => ({ seq: SessionSeq(events.length), time: createdAt + events.length })
      if (!subagent) {
        events.push({ ...next(), type: 'turn/start', data: { turn: 1 } })
        const message = createUserMessage({
          content: [{ type: 'text', text: demoTitles ? title : `Fixture message for ${title}` }],
          source: { kind: 'user' },
        })
        events.push({ ...next(), type: 'user/message', data: message, surfaceOp: 'append' })
        events.push({ ...next(), type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } })
      }
      events.push({ ...next(), type: 'session/title', data: { title, messageSeqs: [], source: { kind: 'user' } } })

      const handle = await ctx.sessionPersistence.create(header)
      try {
        await handle.append(events)
        await handle.flush()
      }
      finally {
        await handle.close()
      }
      if (!subagent)
        sessions.push({ sessionId, title })
    }
  }
  finally {
    await persistence.dispose()
  }

  // WorkspaceRegistry bootstraps registrations from canonical cwd headers.
  return { workspacePath, sessions: demoTitles ? sessions : sessions.reverse(), subagentSessionId }
}
