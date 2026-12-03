import { join } from 'node:path'
import { pino, type Logger } from 'pino'
import roll from 'pino-roll'

/** Rotation: a new file per day or at 5 MB, keeping the last 7. */
const ROTATION = { frequency: 'daily', size: '5m', limit: { count: 7 }, mkdir: true } as const

let fileLogger: Logger | null = null

const text = (args: readonly unknown[]) => args.map((a) => (a instanceof Error ? (a.stack ?? a.message) : String(a))).join(' ')

/**
 * Logs ALWAYS go to stderr: on the stdio transport, stdout is the MCP protocol channel.
 * Once `startFileLog` ran, each line also goes as JSON (pino) to a rotating file, so a service
 * running in the background (Windows service, systemd, PM2) keeps a history you can read later.
 */
export function log(...args: unknown[]): void {
  const message = text(args)
  process.stderr.write(`[lousia] ${message}\n`)
  if (!fileLogger) return
  const error = args.find((a) => a instanceof Error)
  if (error) fileLogger.error({ err: error }, message)
  else fileLogger.info(message)
}

/** Starts the rotating JSON log in `<dir>/logs/lousia.<date>.<n>.log`. Never throws: without it, only stderr. */
export async function startFileLog(dir: string): Promise<string | null> {
  try {
    const file = join(dir, 'logs', 'lousia')
    const stream = await roll({ file, ...ROTATION, dateFormat: 'yyyy-MM-dd', extension: '.log' })
    fileLogger = pino({ base: { pid: process.pid } }, stream)
    return `${file}.*.log`
  } catch (err) {
    process.stderr.write(`[lousia] log em arquivo desligado: ${text([err])}\n`)
    return null
  }
}

/** Safety net: any accidental console.log (ours or from dependencies) goes to stderr. */
export function protectStdout(): void {
  console.log = (...args: unknown[]) => log(...args)
  console.info = (...args: unknown[]) => log(...args)
  console.debug = (...args: unknown[]) => log(...args)
}
