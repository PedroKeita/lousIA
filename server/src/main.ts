import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { DEFAULT_PORT } from '../../shared/board.ts'
import { BoardStore } from './application/board-store.ts'
import { startBoardServer } from './interfaces/http/server.ts'
import { VERSION } from './interfaces/http/health.ts'
import { registerTools } from './interfaces/mcp/tools.ts'
import { MODES, instructions, parseModes } from './interfaces/mcp/instructions.ts'
import { log, protectStdout, startFileLog } from './infrastructure/log.ts'
import { Storage } from './infrastructure/storage/persistence.ts'
import { isArchiveEnabled } from './infrastructure/storage/archive-settings.ts'
import { Deck } from './infrastructure/flashcards/deck.ts'
import { lookup } from 'node:dns'
import { runBridge } from './interfaces/bridge/bridge.ts'
import { loadEnvFile } from './infrastructure/env-file.ts'
import { readEnv } from './infrastructure/config/env.ts'

// before anything reads process.env (the port below is read at load time)
loadEnvFile()

const RECOMMENDED_IMAGE_HOSTS = ['upload.wikimedia.org', 'commons.wikimedia.org'] // Wikimedia images and search

protectStdout()

const port = Number(process.env.LOUSA_PORT ?? DEFAULT_PORT)
if (!Number.isInteger(port) || port <= 0 || port > 65535) {
  log(`LOUSA_PORT inválida: ${process.env.LOUSA_PORT}`)
  process.exit(1)
}

/** Built page: <root>/web/dist (works both from dist/server.js and from server/src/main.ts). */
function findStaticDir(): string | null {
  const here = dirname(fileURLToPath(import.meta.url))
  for (const candidate of [join(here, '..', 'web', 'dist'), join(here, '..', '..', 'web', 'dist')]) {
    if (existsSync(join(candidate, 'index.html'))) return candidate
  }
  return null
}

/**
 * This process is started by Claude Desktop (without LOUSA_KEEPALIVE): it only bridges to the primary board.
 * Since Desktop stops and relaunches this process for every conversation, the primary board runs in the background
 * (a separate process, with LOUSA_KEEPALIVE=1) and survives that.
 */
async function main(): Promise<void> {
  if (process.env.LOUSA_KEEPALIVE !== '1') return runBridge()
  const store = new BoardStore()
  const storage = new Storage()
  const logFile = await startFileLog(storage.dir)
  if (logFile) log(`log em arquivo: ${logFile}`)
  const saved = await storage.load()
  if (saved) {
    await store.replace(saved)
    log(`lousa restaurada de ${storage.file}`)
  }
  // the teacher's manual goes ONCE in the server instructions (not in every tool description)
  const { modes, invalid } = parseModes(readEnv('LOUSA_MODES'))
  if (invalid.length) log(`LOUSA_MODES: ignorando modos desconhecidos (${invalid.join(', ')}). Válidos: ${MODES.join(', ')}, all`)
  log(`modos ligados: ${[...modes].join(', ')}`)
  const archiveEnabled = isArchiveEnabled()
  log(archiveEnabled ? 'histórico de aulas ligado (LOUSA_ARCHIVE=1)' : 'histórico de aulas desligado (padrão)')
  let boardUrl = `http://localhost:${port}`
  const deck = new Deck(storage.dir)
  const exportsDir = join(storage.dir, 'exportes')
  // a factory: stdio (Desktop, direct) and the /mcp endpoint (bridge) use the same tools and the same state
  const createMcp = () => {
    const server = new McpServer({ name: 'lousia', version: VERSION }, { instructions: instructions(modes) })
    registerTools(
      server,
      store,
      () => boardUrl,
      undefined,
      archiveEnabled ? (s) => storage.archiveLesson(s) : undefined,
      deck,
      { exportsDir, modes },
      archiveEnabled
        ? {
            list: () => storage.listArchive(),
            delete: (fileName) => storage.deleteArchived(fileName),
            deleteAll: () => storage.deleteAllArchived(),
          }
        : null,
    )
    return server
  }
  const mcp = createMcp()

  // MCP first: Claude must not wait for the board to list the tools.
  await mcp.connect(new StdioServerTransport())
  log('MCP conectado via stdio')

  // When Claude closes, stdin closes: shut down so the port is not left taken.
  // In `npm run dev` there is no MCP client on stdin, so LOUSA_KEEPALIVE=1 keeps the board up.
  if (process.env.LOUSA_KEEPALIVE !== '1') {
    process.stdin.on('close', () => {
      log('cliente MCP desconectou; encerrando')
      void Promise.all([store.whenPublished(), storage.flush()]).finally(() => process.exit(0))
    })
  }

  // On some machines a process's FIRST DNS lookup takes several seconds (afterwards the OS caches it).
  // Warms up the recommended image source so the first board_image does not run past its 10 s limit.
  for (const host of RECOMMENDED_IMAGE_HOSTS) lookup(host, { all: true }, () => {})

  try {
    // only the primary writes the file: the relay publishes the state and the primary adopts it
    const saveToDisk = () => {
      store.subscribe(() => storage.save(store.getState()))
      storage.save(store.getState())
    }
    const mode = await startBoardServer(store, port, findStaticDir(), deck, { exportsDir, createMcp }, saveToDisk)
    boardUrl = mode.url
    if (mode.mode === 'principal') store.subscribe(() => storage.save(store.getState()))
  } catch (err) {
    log('não foi possível subir a lousa (as ferramentas seguem funcionando)', err)
  }
}

main().catch((err) => {
  log('falha fatal', err)
  process.exit(1)
})
