import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { DEFAULT_PORT } from '../../shared/board.ts'
import { BoardStore } from './application/board-store.ts'
import { PortInUseError, startBoardServer } from './interfaces/http/server.ts'
import { VERSION } from './interfaces/http/health.ts'
import { registerTools } from './interfaces/mcp/tools.ts'
import { MODES, instructions, parseModes, DIAGRAM_INSTRUCTIONS, DIAGRAM_TOOLS } from './interfaces/mcp/instructions.ts'
import { BoardRegistry, MAIN_BOARD } from './application/board-registry.ts'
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
  log(`invalid LOUSA_PORT: ${process.env.LOUSA_PORT}`)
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
 * Started by Claude (without LOUSA_KEEPALIVE), this process is only a bridge to the board server.
 * The board server is the process with LOUSA_KEEPALIVE=1: the service, `npm run dev`, or the one the bridge
 * starts in the background — so it survives Claude Desktop relaunching the bridge for every conversation.
 */
async function main(): Promise<void> {
  if (process.env.LOUSA_KEEPALIVE !== '1') return runBridge()
  const store = new BoardStore()
  const storage = new Storage()
  const logFile = await startFileLog(storage.dir)
  if (logFile) log(`log file: ${logFile}`)
  const saved = await storage.load()
  if (saved) {
    await store.replace(saved)
    log(`board restored from ${storage.file}`)
  }
  // the teacher's manual goes ONCE in the server instructions (not in every tool description)
  const { modes, invalid } = parseModes(readEnv('LOUSA_MODES'))
  if (invalid.length) log(`LOUSA_MODES: ignoring unknown modes (${invalid.join(', ')}). Valid: ${MODES.join(', ')}, all`)
  log(`modes on: ${[...modes].join(', ')}`)
  const archiveEnabled = isArchiveEnabled()
  log(archiveEnabled ? 'lesson archive on (LOUSA_ARCHIVE=1)' : 'lesson archive off (default)')
  let boardUrl = `http://localhost:${port}`
  const deck = new Deck(storage.dir)
  const exportsDir = join(storage.dir, 'exportes')
  // a factory: stdio and the /mcp endpoint (bridge, mcp-remote, Claude Code) use the same tools and the same state
  // one board per id (/mcp?board=<id>), each with its own file under boards/
  const boards = new BoardRegistry(store, (id) => new Storage(join(storage.dir, 'boards', id)), log)
  const createMcp = (opts: { board?: string; mode?: 'diagram' | null } = {}) => {
    const boardId = opts.board ?? MAIN_BOARD
    const diagram = opts.mode === 'diagram'
    const server = new McpServer(
      { name: 'lousia', version: VERSION },
      { instructions: diagram ? DIAGRAM_INSTRUCTIONS : instructions(modes) },
    )
    registerTools(
      server,
      boards.get(boardId).store,
      () => (boardId === MAIN_BOARD ? boardUrl : `${boardUrl}/board/${boardId}`),
      undefined,
      archiveEnabled ? (s) => storage.archiveLesson(s) : undefined,
      deck,
      { exportsDir, modes, ...(diagram ? { only: DIAGRAM_TOOLS } : {}) },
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
  log('MCP connected over stdio')

  // On some machines a process's FIRST DNS lookup takes several seconds (afterwards the OS caches it).
  // Warms up the recommended image source so the first board_image does not run past its 10 s limit.
  for (const host of RECOMMENDED_IMAGE_HOSTS) lookup(host, { all: true }, () => {})

  try {
    boardUrl = await startBoardServer(boards, port, findStaticDir(), deck, { exportsDir, createMcp })
  } catch (err) {
    // a second server on the same port would only confuse things: say why and stop
    log(err instanceof PortInUseError ? err.message : 'could not start the board', err instanceof PortInUseError ? '' : err)
    process.exit(1)
  }
  store.subscribe(() => storage.save(store.getState()))
}

main().catch((err) => {
  log('fatal error', err)
  process.exit(1)
})
