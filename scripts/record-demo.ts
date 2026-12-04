/**
 * `npm run record:demo`: records `npm run demo` on the board and saves docs/demo.gif for the README.
 * Runs on its own port and a temporary data folder, so the board you use every day is not touched.
 * Needs Chrome (or Edge: RECORD_CHANNEL=msedge) and ffmpeg on the PATH. Films with screenshots, so Playwright
 * downloads nothing.
 */
import { spawn, execFileSync } from 'node:child_process'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, type Page } from 'playwright-core'
import { LESSON_DONE } from './demo.ts'

const PORT = Number(process.env.RECORD_PORT ?? 5185)
const VIEWPORT = { width: 1280, height: 720 }
const GIF_WIDTH = 960
const GIF_FPS = 10
const STARTUP_TIMEOUT_MS = 30_000
/** Time on the finished board before the recording stops. */
const HOLD_MS = 3000

const root = fileURLToPath(new URL('..', import.meta.url))
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

async function waitForServer(): Promise<void> {
  const deadline = Date.now() + STARTUP_TIMEOUT_MS
  while (Date.now() < deadline) {
    const ok = await fetch(`http://127.0.0.1:${PORT}/health`).then(
      (r) => r.ok,
      () => false,
    )
    if (ok) return
    await sleep(300)
  }
  throw new Error(`the demo server did not start on port ${PORT}`)
}

/**
 * Films the page as a sequence of screenshots until `done` settles (no extra video binary needed).
 * Returns the frame rate actually reached, so the GIF plays at real speed.
 */
async function film(page: Page, dir: string, done: Promise<void>): Promise<number> {
  let finished = false
  void done.then(
    () => (finished = true),
    () => (finished = true),
  )
  const start = Date.now()
  let frames = 0
  while (!finished) {
    await page.screenshot({ path: join(dir, `${String(frames).padStart(5, '0')}.png`) })
    frames += 1
  }
  return frames / ((Date.now() - start) / 1000)
}

/** Two-pass palette: much better colours than ffmpeg's default GIF palette. */
function toGif(framesDir: string, inputFps: number, gif: string): void {
  const filters = `fps=${GIF_FPS},scale=${GIF_WIDTH}:-1:flags=lanczos`
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      '-framerate',
      inputFps.toFixed(3),
      '-i',
      join(framesDir, '%05d.png'),
      '-vf',
      `${filters},split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`,
      gif,
    ],
    { stdio: 'inherit' },
  )
}

async function main(): Promise<void> {
  const work = await mkdtemp(join(tmpdir(), 'lousia-record-'))
  // slower pauses than the default demo, so each step reads well in the GIF
  const env = {
    ...process.env,
    LOUSA_PORT: String(PORT),
    LOUSA_DATA_DIR: join(work, 'data'),
    DEMO_PAUSE_MS: process.env.DEMO_PAUSE_MS ?? '1800',
    DEMO_HOLD_MS: String(HOLD_MS + 5000),
    DEMO_START_DELAY_MS: '4000',
  }
  const demo = spawn(process.execPath, ['--import', 'tsx', 'scripts/demo.ts'], { cwd: root, env, stdio: ['ignore', 'pipe', 'inherit'] })
  const lessonDone = new Promise<void>((resolve, reject) => {
    demo.stdout.on('data', (chunk: Buffer) => {
      process.stdout.write(chunk)
      if (chunk.toString().includes(LESSON_DONE)) resolve()
    })
    demo.on('exit', (code) => reject(new Error(`the demo ended before the lesson finished (code ${code})`)))
  })
  lessonDone.catch(() => {}) // also awaited below; avoids an unhandled rejection when cleanup kills the demo

  const browser = await chromium.launch({ channel: process.env.RECORD_CHANNEL ?? 'chrome' })
  try {
    await waitForServer()
    const page = await browser.newPage({ viewport: VIEWPORT })
    await page.goto(`http://127.0.0.1:${PORT}/`)
    const frames = join(work, 'frames')
    await mkdir(frames, { recursive: true })
    const fps = await film(
      page,
      frames,
      lessonDone.then(() => sleep(HOLD_MS)),
    )
    await mkdir(join(root, 'docs'), { recursive: true })
    toGif(frames, fps, join(root, 'docs', 'demo.gif'))
    console.log('docs/demo.gif recorded')
  } finally {
    demo.kill()
    await browser.close()
    await rm(work, { recursive: true, force: true })
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
