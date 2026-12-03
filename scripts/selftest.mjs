// Runs the self-test (test/selftest.ts) and stops the server when it ends.
//
//   node scripts/selftest.mjs            print the test's own lines
//   node scripts/selftest.mjs --all      print every log line
//
// `modlock dev --no-game -- selftest` keeps its server running after the test
// is done, and a second one started on top fights it for ports. This runs it
// with --json, where closing standard input stops the server cleanly (so
// modlock also takes its MODLOCK DEV block back out of gameinfo.gi), and
// closes it on "[selftest] done", "giving up", or after a time limit.
//
// Don't run it while you're playing: it is a second dev session.
import { spawn } from 'node:child_process'
import { join } from 'node:path'

const all = process.argv.includes('--all')
const limitSeconds = 420
const modlock = join(process.env.LOCALAPPDATA ?? '', 'Programs', 'modlock', 'modlock.exe')
const project = join(import.meta.dirname, '..')
const interesting = /\[(selftest|spawner|look|orbs|tornado|chaos meteor|invoker|npcs|ai)]|ticker failed|error|refused|panic/i

const child = spawn(modlock, ['dev', '--json', '--no-game', '--watch=false', '--', 'selftest'], {
  cwd: project,
  stdio: ['pipe', 'pipe', 'pipe'],
})

let stopping = false
const stop = (why) => {
  if (stopping) return
  stopping = true
  console.log(`-- stopping the server (${why})`)
  child.stdin.end()
  // If closing stdin isn't enough, end it after a grace period.
  setTimeout(() => child.kill(), 15000).unref()
}
const timer = setTimeout(() => stop(`${limitSeconds}s limit`), limitSeconds * 1000)

/** text pulls the human-readable part out of one output line (JSON event or plain). */
function text(line) {
  try {
    const event = JSON.parse(line)
    return event.host?.log?.text ?? event.message ?? event.text ?? JSON.stringify(event)
  } catch {
    return line
  }
}

let buffered = ''
const onData = (chunk) => {
  buffered += chunk.toString()
  const lines = buffered.split(/\r?\n/)
  buffered = lines.pop() ?? ''
  for (const raw of lines) {
    const line = text(raw).trim()
    if (!line) continue
    if (all || interesting.test(line)) console.log(line.replace(/^\[invoker-deadlock\] /, ''))
    if (line.includes('[selftest] done') || line.includes('giving up')) stop('test finished')
  }
}
child.stdout.on('data', onData)
child.stderr.on('data', onData)
child.on('exit', (code) => {
  clearTimeout(timer)
  console.log(`-- modlock exited (${code})`)
  process.exit(stopping ? 0 : (code ?? 1))
})
