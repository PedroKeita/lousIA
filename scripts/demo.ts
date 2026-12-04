/**
 * Plays Claude's part and teaches a REST API lesson in small parts, with pauses.
 * If a board is already up (the service or `npm run dev`), it connects to its /mcp endpoint and teaches there
 * (that board needs LOUSA_MODES=all for every step). Otherwise it starts its own server over stdio.
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js'
import { DEFAULT_PORT } from '../shared/board.ts'
import { fileURLToPath } from 'node:url'

const PAUSE_MS = Number(process.env.DEMO_PAUSE_MS ?? 1200)
/** Keeps the server up after the lesson (record:demo films the finished board). */
const HOLD_MS = Number(process.env.DEMO_HOLD_MS ?? 0)
export const LESSON_DONE = 'demo: lesson finished'
/** Waits before the first step (record:demo opens the page in the meantime). */
const START_DELAY_MS = Number(process.env.DEMO_START_DELAY_MS ?? 0)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

type Call = [name: string, args: Record<string, unknown>]

const JSON_SVG = `<svg viewBox="0 0 220 140" xmlns="http://www.w3.org/2000/svg">
  <rect x="8" y="8" width="204" height="124" rx="14" fill="#fff7e6" stroke="#e8590c" stroke-width="4"/>
  <text x="26" y="52" font-family="monospace" font-size="22" fill="#e8590c">{</text>
  <text x="44" y="80" font-family="monospace" font-size="18" fill="#333">"nome": "Ana",</text>
  <text x="44" y="104" font-family="monospace" font-size="18" fill="#333">"idade": 21</text>
  <text x="26" y="126" font-family="monospace" font-size="22" fill="#e8590c">}</text>
</svg>`

const LESSON: Call[] = [
  ['board_clear', { title: 'Como funciona uma API REST' }],
  [
    'board_step',
    {
      nodes: [
        { id: 'cliente', label: 'Cliente', kind: 'actor' },
        { id: 'api', label: 'Servidor da API', kind: 'process' },
      ],
      edges: [{ from: 'cliente', to: 'api', label: 'requisição HTTP' }],
    },
  ],
  ['board_step', { notes: [{ text: 'HTTP', style: 'keyword' }] }],
  // real image (Wikimedia Commons). Offline, the tool returns an error and the demo goes on.
  [
    'board_image',
    {
      id: 'modelo',
      source: 'https://upload.wikimedia.org/wikipedia/commons/c/c9/Client-server-model.svg',
      caption: 'Modelo cliente-servidor',
      size: 'small',
    },
  ],
  ['board_step', { nodes: [], edges: [{ from: 'modelo', to: 'cliente', label: 'exemplo' }] }],
  // board_step: a whole idea (node + edge + note + highlight) in one call — fewer tokens
  [
    'board_step',
    {
      nodes: [{ id: 'rotas', label: 'Rotas / recursos', kind: 'concept' }],
      edges: [{ from: 'api', to: 'rotas', label: 'roteia' }],
      notes: [{ text: 'GET lê · POST cria · PUT atualiza · DELETE apaga', style: 'list' }],
      highlight: 'rotas',
    },
  ],
  [
    'board_step',
    { nodes: [{ id: 'banco', label: 'Banco de dados', kind: 'data' }], edges: [{ from: 'rotas', to: 'banco', label: 'consulta' }] },
  ],
  [
    'board_step',
    {
      nodes: [{ id: 'json', label: 'Resposta JSON', kind: 'data' }],
      edges: [
        { from: 'rotas', to: 'json', label: 'gera' },
        { from: 'json', to: 'cliente', label: 'status + corpo' },
      ],
    },
  ],
  // SVG drawn "by Claude" (needs no internet)
  ['board_image', { id: 'json_icone', caption: 'Corpo em JSON', size: 'small', svg: JSON_SVG }],
  ['board_step', { nodes: [], edges: [{ from: 'json', to: 'json_icone', label: 'formato' }] }],
  ['board_step', { notes: [{ id: 'status', text: '2xx = sucesso, 4xx = erro', style: 'formula' }] }],
  // highlight and zoom: the teacher points at what is being explained
  ['board_highlight', { id: 'rotas', style: 'circle' }],
  ['board_zoom', { target: 'rotas' }],
  ['board_step', { notes: [{ id: 'stateless', text: 'Sem estado (stateless)', style: 'keyword', size: 'large', color: 'red' }] }],
  ['board_highlight', { id: 'stateless', style: 'underline' }],
  // a real table: comparisons go in rows and columns, not in loose notes
  [
    'board_step',
    {
      tables: [
        {
          id: 'verbos',
          title: 'Verbos HTTP',
          columns: ['', 'Lê', 'Muda'],
          rows: [
            ['GET', 'sim', 'não'],
            ['POST', 'não', 'cria'],
            ['DELETE', 'não', 'apaga'],
          ],
        },
      ],
    },
  ],
  // circle a point INSIDE an element (on a map it would be a state)
  ['board_highlight', { id: 'json_icone', place: 'center', radius: 0.3 }],
  // edit instead of deleting and recreating
  ['board_edit', { id: 'status', text: '2xx = sucesso, 4xx = erro do cliente, 5xx = erro do servidor' }],
  ['board_edit', { id: 'banco', color: 'red' }],
  // delete what is no longer useful (the image takes its edge with it)
  ['board_delete', { ids: ['modelo'] }],
  ['board_zoom', { target: 'all' }],
  ['board_highlight', { id: 'json', style: 'blink' }],
  ['board_read', {}],
  // exam mode: hides 2 parts, the user tries to fill them in, then reveals
  ['board_hide', { ids: ['rotas', 'status'] }],
  ['board_reveal', { ids: ['rotas'] }],
  ['board_reveal', { ids: 'all' }],
  // languages mode: the user practises English; each mistake becomes a correction, each new word becomes vocabulary
  ['board_clear', { title: 'English practice: talking about yourself' }],
  [
    'board_correction',
    { wrong: 'I have 20 years', right: 'I am 20 years old', explanation: 'Idade usa "to be" em inglês, não "to have".', language: 'en' },
  ],
  [
    'board_correction',
    {
      wrong: "She don't like coffee",
      right: "She doesn't like coffee",
      explanation: "He/she/it no presente: does/doesn't.",
      language: 'en',
    },
  ],
  [
    'board_vocabulary',
    { word: 'however', translation: 'porém, contudo', example: 'It was late; however, we kept studying.', language: 'en' },
  ],
  [
    'board_vocabulary',
    { word: 'to look forward to', translation: 'estar ansioso por', example: 'I look forward to our next class.', language: 'en' },
  ],
  ['board_highlight', { id: 'correction_1', style: 'circle' }],
  // end of the lesson: becomes flashcards (spaced repetition behind the page's "Revisar" button)
  ['board_flashcards', { extras: [{ front: 'Como dizer a idade em inglês?', back: 'I am 20 (years old) — com "to be".' }] }],
]

const HEALTH_TIMEOUT_MS = 1500

/** The board that is already up, if any (one server per port: a second one would just fail). */
async function runningBoard(port: number): Promise<URL | null> {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) })
    const body = (await res.json()) as { name?: string }
    return body.name === 'lousia' ? new URL(`http://127.0.0.1:${port}/mcp`) : null
  } catch {
    return null
  }
}

/** No board up: start this project's server over stdio, with every mode on (the demo uses all of them). */
function ownServer(): Transport {
  return new StdioClientTransport({
    command: process.execPath,
    args: ['--import', 'tsx', 'server/src/main.ts'],
    // LOUSA_KEEPALIVE=1 runs the board server itself, not the bridge (which needs a build)
    env: { ...process.env, LOUSA_MODES: process.env.LOUSA_MODES ?? process.env.LOUSA_MODOS ?? 'all', LOUSA_KEEPALIVE: '1' } as Record<
      string,
      string
    >,
    stderr: 'inherit',
  })
}

async function main(): Promise<void> {
  const port = Number(process.env.LOUSA_PORT ?? DEFAULT_PORT)
  const running = await runningBoard(port)
  if (running) process.stdout.write(`demo: using the board already running at ${running.origin} (it needs LOUSA_MODES=all)\n`)
  const client = new Client({ name: 'lousia-demo', version: '0.1.0' })
  await client.connect(running ? new StreamableHTTPClientTransport(running) : ownServer())

  const { tools } = await client.listTools()
  process.stdout.write(`tools: ${tools.map((t) => t.name).join(', ')}\n`)

  await sleep(START_DELAY_MS)
  for (const [name, args] of LESSON) {
    const res = await client.callTool({ name, arguments: args })
    const text = (res.content as { type: string; text?: string }[]).map((c) => c.text ?? '').join(' ')
    process.stdout.write(`${res.isError ? '✗' : '✓'} ${name}: ${text}\n`)
    await sleep(PAUSE_MS)
  }

  process.stdout.write(`${LESSON_DONE}\n`)
  await sleep(HOLD_MS)
  await client.close()
}

// only when run directly (record-demo imports LESSON_DONE)
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  main().catch((err) => {
    process.stderr.write(`${err instanceof Error ? err.stack : String(err)}\n`)
    process.exit(1)
  })
