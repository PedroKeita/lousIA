import { describe, expect, it } from 'vitest'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { EMPTY_BOARD, limpar, type BoardState } from '../../../../server/src/domain/board/lesson.ts'
import { acrescentarDiagrama } from '../../../../server/src/domain/board/diagram.ts'
import { startBoardServer, startRelay } from '../../../../server/src/interfaces/http/server.ts'
import { createServer } from 'node:http'
import { WebSocketServer } from 'ws'

const ok = (r: { ok: boolean; value?: BoardState; error?: string }): BoardState => {
  if (!r.ok) throw new Error(r.error)
  return r.value!
}
/** Porta livre de verdade (o sistema escolhe), para os testes não colidirem entre si. */
async function portaLivre(): Promise<number> {
  const srv = createServer()
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r))
  const porta = (srv.address() as { port: number }).port
  await new Promise<void>((r) => srv.close(() => r()))
  return porta
}

const esperar = async (cond: () => boolean, ms = 3000) => {
  const fim = Date.now() + ms
  while (!cond()) {
    if (Date.now() > fim) throw new Error('tempo esgotado esperando a sincronia')
    await new Promise((r) => setTimeout(r, 20))
  }
}

describe('relay ↔ principal', () => {
  it('BUG: relay com lousa velha NÃO atropela a aula do principal; operações do relay se somam a ela', async () => {
    const porta = await portaLivre()
    const principal = new BoardStore()
    const aula = ok(
      acrescentarDiagrama(
        limpar(EMPTY_BOARD, 'Reprodução'),
        [
          { id: 'assexuada', rotulo: 'Assexuada', tipo: 'conceito' },
          { id: 'sexuada', rotulo: 'Sexuada', tipo: 'conceito' },
        ],
        [],
      ),
    )
    await principal.replace(aula)
    const modo = await startBoardServer(principal, porta, null)
    expect(modo.mode).toBe('principal')

    // relay iniciado com uma lousa VAZIA/velha (ex.: outra instância aberta há horas)
    const relay = new BoardStore()
    const parar = startRelay(relay, porta)
    try {
      await esperar(() => relay.getState().nos.length === 2) // adotou a aula do principal
      expect(principal.getState().nos.map((n) => n.id)).toEqual(['assexuada', 'sexuada'])

      // o Claude (no relay) acrescenta um nó: o principal recebe a soma, não a lousa velha
      await relay.apply((s) =>
        acrescentarDiagrama(s, [{ id: 'clones', rotulo: 'Clones', tipo: 'dado' }], [{ de: 'assexuada', para: 'clones' }]),
      )
      await esperar(() => principal.getState().nos.length === 3)
      expect(principal.getState().nos.map((n) => n.id)).toEqual(['assexuada', 'sexuada', 'clones'])

      // marcações que a página manda ao principal chegam ao relay (para lousa_ler responder lá)
      await principal.definirMarcacoes(principal.getState().aulaId, [
        { id: 'shape:x', tipo: 'desenho', cobre: ['assexuada'], toca: [], perto: [], ancora: ['assexuada'], criadaEm: 1, shape: {} },
      ])
      await esperar(() => relay.getState().marcacoes.length === 1)
      expect(relay.getState().marcacoes[0].cobre).toEqual(['assexuada'])
    } finally {
      parar()
    }
  })

  it('BUG: a última operação de um relay que encerra logo em seguida não se perde', async () => {
    const porta = await portaLivre()
    const principal = new BoardStore()
    await principal.replace(limpar(EMPTY_BOARD, 'Aula'))
    await startBoardServer(principal, porta, null)
    const relay = new BoardStore()
    const parar = startRelay(relay, porta)
    await esperar(() => relay.getState().titulo === 'Aula')
    await relay.apply((s) => acrescentarDiagrama(s, [{ id: 'ultimo', rotulo: 'Último', tipo: 'conceito' }], []))
    await relay.publicado() // é o que as ferramentas fazem antes de responder
    parar() // a instância fecha imediatamente (ex.: o Claude Desktop foi fechado)
    await esperar(() => principal.getState().nos.some((n) => n.id === 'ultimo'))
  })

  /** Principal "de versão antiga": manda snapshots SEM o estado e guarda o que recebe. */
  async function principalAntigo(porta: number) {
    const http = createServer()
    const wss = new WebSocketServer({ server: http, path: '/ws' })
    const recebidos: unknown[] = []
    wss.on('connection', (ws) => {
      ws.send(
        JSON.stringify({
          type: 'snapshot',
          version: 1,
          board: {
            aulaId: '0',
            titulo: null,
            nos: [],
            ligacoes: [],
            notas: [],
            areas: { titulo: { x: 0, y: 0, w: 1, h: 1 }, diagrama: { x: 0, y: 0, w: 1, h: 1 }, notas: { x: 0, y: 0, w: 1, h: 1 } },
          },
        }),
      )
      ws.on('message', (d) => recebidos.push(JSON.parse(String(d))))
    })
    await new Promise<void>((r) => http.listen(porta, '127.0.0.1', r))
    const fechar = () =>
      new Promise<void>((r) => {
        for (const c of wss.clients) c.terminate()
        wss.close()
        http.close(() => r())
      })
    return { recebidos, fechar }
  }

  it('BUG: com um principal de versão antiga (sem estado no snapshot), o relay ainda publica', async () => {
    const porta = await portaLivre()
    const antigo = await principalAntigo(porta)
    const relay = new BoardStore()
    const parar = startRelay(relay, porta)
    try {
      await new Promise((r) => setTimeout(r, 300))
      await relay.apply((s) => ({ ok: true, value: limpar(s, 'Aula do Desktop') }))
      await esperar(() => antigo.recebidos.some((m) => (m as { type: string }).type === 'publish'))
    } finally {
      parar()
      await antigo.fechar()
    }
  })

  it('BUG: quando o principal fecha, o relay assume a porta e a lousa continua no ar', async () => {
    const porta = await portaLivre()
    const antigo = await principalAntigo(porta)
    const relay = new BoardStore()
    await relay.replace(limpar(EMPTY_BOARD, 'Aula'))
    let virou = false
    const modo = await startBoardServer(relay, porta, null, null, { pastaExportes: null }, () => (virou = true))
    expect(modo.mode).toBe('relay')
    await antigo.fechar()
    await esperar(() => virou, 5000)
    const r = await fetch(`http://127.0.0.1:${porta}/api/flashcards/hoje`)
    expect(r.status).toBe(503) // quem responde agora é a LousIA (sem baralho neste teste)
  })

  it('BUG: várias operações rápidas no relay não se perdem com ecos atrasados do principal', async () => {
    const porta = await portaLivre()
    const principal = new BoardStore()
    await principal.replace(limpar(EMPTY_BOARD, 'Fotossíntese'))
    await startBoardServer(principal, porta, null)
    const relay = new BoardStore()
    const parar = startRelay(relay, porta)
    try {
      await esperar(() => relay.getState().titulo === 'Fotossíntese')
      // sem esperar entre as operações (como o Claude chamando ferramentas em sequência)
      await relay.apply((s) => ({ ok: true, value: limpar(s, 'Fotossíntese 2') }))
      await relay.apply((s) =>
        acrescentarDiagrama(
          s,
          [
            { id: 'luz', rotulo: 'Luz', tipo: 'externo' },
            { id: 'folha', rotulo: 'Folha', tipo: 'processo' },
          ],
          [],
        ),
      )
      await relay.apply((s) =>
        acrescentarDiagrama(s, [{ id: 'glicose', rotulo: 'Glicose', tipo: 'dado' }], [{ de: 'folha', para: 'glicose' }]),
      )
      await relay.apply((s) => acrescentarDiagrama(s, [{ id: 'sol', rotulo: 'Sol', tipo: 'externo' }], [{ de: 'sol', para: 'luz' }]))
      await new Promise((r) => setTimeout(r, 600)) // deixa os ecos chegarem
      const ids = ['luz', 'folha', 'glicose', 'sol']
      expect(relay.getState().nos.map((n) => n.id)).toEqual(ids)
      await esperar(() => principal.getState().nos.length === 4)
      expect(principal.getState().nos.map((n) => n.id)).toEqual(ids)
    } finally {
      parar()
    }
  })
})
