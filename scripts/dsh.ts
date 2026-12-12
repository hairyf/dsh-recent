import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { name } from '../package.json'

const root = resolve(import.meta.dirname, '..')
const home = resolve(process.env.DSH_DEV_HOME || join(root, '.cache/dsh'))
const profile = process.env.DSH_DEV_PROFILE || 'web'
const port = process.env.DSH_DEV_PORT || '3092'
const cli = process.env.DSH_DEV_CLI || fileURLToPath(import.meta.resolve('@deepseek-ai/dsh/lib/bin.js'))
const node = process.env.DSH_DEV_NODE || process.execPath
const tsdown = fileURLToPath(import.meta.resolve('tsdown/run'))
const build = !process.argv.includes('--no-build')
const watch = build && !process.argv.includes('--once')
const controller = new AbortController()

// A launch from Desktop must not inherit its profile, session or runtime paths.
const env: NodeJS.ProcessEnv = { ...process.env, DSH_HOME: home }
for (const key of ['DSH_PROFILE', 'DSH_PROFILE_DIR', 'DSH_INSTALL_DIR', 'DSH_NODE_EXECUTABLE', 'DSH_WEB_URL', 'DSH_SESSION_ID'])
  delete env[key]

async function run(command: string, args: string[], quiet = false): Promise<void> {
  const child = spawn(command, args, {
    cwd: root,
    env,
    signal: controller.signal,
    stdio: quiet ? ['inherit', 'ignore', 'inherit'] : 'inherit',
    windowsHide: true,
  })
  const [code, signal] = await once(child, 'close')
  if (code !== 0)
    throw new Error(`${command} ${args.join(' ')} exited with ${signal ?? code}`)
}

async function ensureLinked(): Promise<void> {
  const dir = join(home, 'profiles', profile)
  // --from-default-profile replaces an existing profile; only use it for new names.
  if (profile !== 'web' && !existsSync(dir))
    await run(node, [cli, '--profile', profile, '--from-default-profile', 'web', '--dump-config'], true)

  const manifest = join(dir, 'package.json')
  if (existsSync(manifest)) {
    const { dependencies } = JSON.parse(readFileSync(manifest, 'utf8')) as { dependencies?: Record<string, string> }
    const spec = dependencies?.[name]
    if (spec?.startsWith('link:') && resolve(dir, spec.slice(5)) === root && existsSync(join(dir, 'node_modules', name)))
      return
  }
  const link = `link:${root.replaceAll('\\', '/')}`
  console.log(`[dev:dsh] linking ${name} to profile ${profile}`)
  await run(node, [cli, 'plugin', '--profile', profile, 'add', '--ignore-scripts', '--ignore-workspace', link])
}

async function main(): Promise<void> {
  if (build)
    await run(process.execPath, [tsdown])
  else if (!existsSync(join(root, 'dist/index.js')) || !existsSync(join(root, 'dist/client.cjs')))
    throw new Error('Missing build artifacts. Run pnpm run build or omit --no-build.')

  await ensureLinked()
  const args = [cli, '--profile', profile, '--port', port]
  if (process.argv.includes('--no-open'))
    args.push('--no-open')
  console.log(`[dev:dsh] starting ${profile} on port ${port} (DSH_HOME=${home})`)
  const server = run(node, args)
  // Do not remove the just-built files while the Host is loading the linked bundle.
  if (watch)
    await Promise.race([server, run(process.execPath, [tsdown, '--watch', '--no-clean'])])
  else
    await server
}

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => controller.abort())

try {
  await main()
}
catch (error) {
  if (!controller.signal.aborted)
    throw error
}
finally {
  controller.abort()
}
