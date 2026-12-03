import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { abrirCofre, buscar, nomeSeguro, salvarNoCofre, termos } from '../../../../server/src/infrastructure/obsidian/vault.ts'
import { montarNota } from '../../../../server/src/infrastructure/obsidian/note.ts'
import { arquivoDoPedido } from '../../../../server/src/infrastructure/obsidian/png-export.ts'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { EMPTY_BOARD, type BoardState } from '../../../../server/src/domain/board/lesson.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'
import { tratarApi } from '../../../../server/src/interfaces/http/api.ts'
import { pngHeader } from '../../../fixtures/images.ts'

const DATA = new Date(2026, 11, 1, 15, 30)
const aula: BoardState = {
  ...EMPTY_BOARD,
  aulaId: '1',
  titulo: 'Fotossíntese',
  nos: [
    { id: 'luz', rotulo: 'Luz do sol', tipo: 'externo' },
    { id: 'folha', rotulo: 'Folha', tipo: 'processo' },
  ],
  ligacoes: [{ de: 'luz', para: 'folha', rotulo: 'energia' }],
  notas: [{ id: 'f', texto: '6CO2 + 6H2O → C6H12O6', estilo: 'formula', tamanho: 'medio' }],
  correcoes: [{ id: 'c', errado: 'I have 20 years', certo: 'I am 20 years old', idioma: 'en' }],
  vocabulario: [{ id: 'v', palavra: 'leaf', traducao: 'folha', exemplo: 'A green leaf.', idioma: 'en' }],
}

/** Link de pasta que funciona no Windows sem admin (junction) e no Linux/macOS. */
const linkDePasta = (alvo: string, link: string) => symlink(alvo, link, process.platform === 'win32' ? 'junction' : 'dir')

describe('Obsidian', () => {
  let tmp: string
  let cofre: string
  let fora: string

  beforeEach(async () => {
    tmp = await mkdtemp(join(tmpdir(), 'lousa-obsidian-'))
    cofre = join(tmp, 'Cofre')
    fora = join(tmp, 'Fora')
    await mkdir(join(cofre, 'Biologia'), { recursive: true })
    await mkdir(join(cofre, '.obsidian'), { recursive: true })
    await mkdir(fora, { recursive: true })
    await writeFile(join(cofre, 'Biologia', 'Fotossíntese.md'), '# Fotossíntese\nAcontece nos cloroplastos, com luz e clorofila.\n')
    await writeFile(join(cofre, 'Biologia', 'Respiração celular.md'), 'O oposto da fotossíntese: libera energia da glicose.\n')
    await writeFile(join(cofre, 'Diário.md'), 'Hoje estudei matemática.\n')
    await writeFile(join(cofre, '.obsidian', 'fotossintese.md'), 'config — não deve aparecer')
    await writeFile(join(fora, 'Segredo fotossíntese.md'), 'FORA DO COFRE')
  })
  afterEach(() => rm(tmp, { recursive: true, force: true }))

  it('abrirCofre: erro claro sem LOUSA_OBSIDIAN ou com caminho inexistente', async () => {
    expect((await abrirCofre(undefined)).ok).toBe(false)
    const r = await abrirCofre(join(tmp, 'nao-existe'))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/LOUSA_OBSIDIAN/)
    expect((await abrirCofre(cofre)).ok).toBe(true)
  })

  it('buscar: título pesa mais, trechos e caminho relativo; ignora .obsidian', async () => {
    const r = await buscar(cofre, 'fotossíntese')
    expect(r.map((a) => a.nota)).toEqual(['Fotossíntese', 'Respiração celular'])
    expect(r[0].caminho).toBe('Biologia/Fotossíntese.md')
    expect(r[0].trechos[0]).toMatch(/cloroplastos/)
    expect(await buscar(cofre, 'xyzw')).toEqual([])
    expect(termos('Fotossíntese, ação!')).toEqual(['fotossintese', 'acao'])
  })

  it('buscar NUNCA lê fora do cofre (link para pasta de fora é ignorado)', async () => {
    await linkDePasta(fora, join(cofre, 'atalho'))
    const r = await buscar(cofre, 'fotossíntese segredo')
    expect(r.map((a) => a.nota)).not.toContain('Segredo fotossíntese')
    expect(JSON.stringify(r)).not.toMatch(/FORA DO COFRE/)
  })

  it('salvarNoCofre: grava em LousIA/, nunca sobrescreve, nome seguro', async () => {
    const a = await salvarNoCofre(cofre, '2026-12-01 - Fotossíntese: luz?', () => 'um', null)
    const b = await salvarNoCofre(cofre, '2026-12-01 - Fotossíntese: luz?', () => 'dois', null)
    expect(a).toEqual({ ok: true, value: { nota: 'LousIA/2026-12-01 - Fotossíntese luz.md', anexo: null } })
    expect(b.ok && b.value.nota).toBe('LousIA/2026-12-01 - Fotossíntese luz (2).md')
    expect(await readFile(join(cofre, 'LousIA', '2026-12-01 - Fotossíntese luz.md'), 'utf8')).toBe('um')
    expect(nomeSeguro('a/b\\c<>:"|?*')).toBe('a b c')
  })

  it('salvarNoCofre recusa se a pasta LousIA aponta para fora do cofre', async () => {
    await linkDePasta(fora, join(cofre, 'LousIA'))
    const r = await salvarNoCofre(cofre, 'Aula', () => 'x', null)
    expect(r.ok).toBe(false)
    expect(await readdir(fora)).toEqual(['Segredo fotossíntese.md'])
  })

  it('montarNota: frontmatter, seções e flashcards no formato frente::verso', () => {
    const nota = montarNota(aula, {
      data: DATA,
      resumo: 'Plantas fazem glicose com luz.',
      cards: [{ frente: 'O que é clorofila?', verso: 'Pigmento verde', origem: 'extra' }],
      anexo: '2026-12-01 - Fotossíntese.png',
    })
    expect(nota).toMatch(/^---\ntitulo: "Fotossíntese"\ndata: 2026-12-01\n/)
    expect(nota).toMatch(/!\[\[2026-12-01 - Fotossíntese\.png\]\]/)
    expect(nota).toMatch(/## Resumo\n\nPlantas fazem glicose com luz\./)
    expect(nota).toMatch(/- Luz do sol → Folha \(energia\)/)
    expect(nota).toMatch(/- `6CO2 \+ 6H2O → C6H12O6`/)
    expect(nota).toMatch(/- \[en\] ~~I have 20 years~~ → \*\*I am 20 years old\*\*/)
    expect(nota).toMatch(/- \[en\] \*\*leaf\*\* = folha/)
    expect(nota).toMatch(/O que é clorofila\?::Pigmento verde/)
  })

  describe('ferramentas via cliente MCP real', () => {
    let client: Client
    let store: BoardStore
    let exportes: string

    const montar = async (comPagina: boolean) => {
      store = new BoardStore()
      await store.replace(aula)
      exportes = join(tmp, 'exportes')
      await mkdir(exportes, { recursive: true })
      // "página" simulada: atende o pedido de PNG gravando o arquivo como o servidor principal faria
      if (comPagina) {
        store.onComando((c) => {
          if (c.type === 'exportar_png') void writeFile(arquivoDoPedido(exportes, c.pedido), pngHeader(10, 10))
        })
      }
      const mcp = new McpServer({ name: 't', version: '0' })
      registerTools(mcp, store, () => 'http://localhost:5175', undefined, undefined, null, {
        pastaExportes: exportes,
        cofre: () => abrirCofre(cofre),
        esperaPngMs: 500,
        agora: () => DATA,
      })
      const [a, b] = InMemoryTransport.createLinkedPair()
      client = new Client({ name: 't', version: '0' })
      await Promise.all([mcp.connect(a), client.connect(b)])
    }
    const call = async (name: string, args: Record<string, unknown>) =>
      (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text: string }[] }

    it('obsidian_buscar devolve notas com [[nome]] e trechos', async () => {
      await montar(false)
      const r = await call('obsidian_buscar', { consulta: 'fotossíntese' })
      expect(r.content[0].text).toMatch(/1\. \[\[Fotossíntese\]\] \(Biologia\/Fotossíntese\.md\)\n   > .*cloroplastos/)
    })

    it('obsidian_salvar_aula grava a nota + PNG da lousa', async () => {
      await montar(true)
      const r = await call('obsidian_salvar_aula', { resumo: 'Resumo curto.' })
      expect(r.isError).toBeFalsy()
      expect(r.content[0].text).toMatch(
        /LousIA\/2026-12-01 - Fotossíntese\.md com a imagem da lousa \(LousIA\/anexos\/2026-12-01 - Fotossíntese\.png\)/,
      )
      const nota = await readFile(join(cofre, 'LousIA', '2026-12-01 - Fotossíntese.md'), 'utf8')
      expect(nota).toMatch(/!\[\[2026-12-01 - Fotossíntese\.png\]\]/)
      expect(nota).toMatch(/## Flashcards/)
      expect((await readFile(join(cofre, 'LousIA', 'anexos', '2026-12-01 - Fotossíntese.png')))[1]).toBe(0x50)
    })

    it('lousa_ver devolve a captura da lousa como imagem PNG', async () => {
      await montar(true)
      const r = (await client.callTool({ name: 'lousa_ver', arguments: {} })) as {
        isError?: boolean
        content: { type: string; data?: string; mimeType?: string }[]
      }
      expect(r.isError).toBeFalsy()
      expect(r.content[0].type).toBe('image')
      expect(r.content[0].mimeType).toBe('image/png')
      expect(Buffer.from(r.content[0].data ?? '', 'base64')[1]).toBe(0x50)
    })

    it('lousa_ver sem página aberta avisa em vez de inventar a imagem', async () => {
      await montar(false)
      const r = (await client.callTool({ name: 'lousa_ver', arguments: {} })) as { isError?: boolean; content: { text: string }[] }
      expect(r.isError).toBe(true)
      expect(r.content[0].text).toMatch(/página da lousa não estava aberta/)
    })

    it('sem página aberta: salva sem imagem e avisa', async () => {
      await montar(false)
      const r = await call('obsidian_salvar_aula', {})
      expect(r.content[0].text).toMatch(/sem imagem: a página da lousa não estava aberta/)
    })
  })

  describe('POST /api/exportar/<pedido>', () => {
    let server: Server
    let porta: number
    let exportes: string
    beforeEach(async () => {
      exportes = join(tmp, 'exp')
      server = createServer((req, res) => void tratarApi(req, res, null, porta, { pastaExportes: exportes }))
      await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
      porta = (server.address() as AddressInfo).port
    })
    afterEach(() => new Promise<void>((r) => server.close(() => r())))

    const enviar = (body: Uint8Array, headers: Record<string, string>) =>
      fetch(`http://127.0.0.1:${porta}/api/exportar/0123456789abcdef`, { method: 'POST', headers, body: new Blob([body as BlobPart]) })

    it('aceita PNG da página e grava para a ferramenta; recusa outra origem e o que não é PNG', async () => {
      const origem = { Origin: `http://localhost:${porta}`, 'Content-Type': 'image/png' }
      expect((await enviar(pngHeader(5, 5), { ...origem, Origin: 'https://malicioso.example' })).status).toBe(403)
      expect((await enviar(new TextEncoder().encode('<html>'), origem)).status).toBe(400)
      expect((await enviar(pngHeader(5, 5), origem)).status).toBe(200)
      expect((await readFile(arquivoDoPedido(exportes, '0123456789abcdef')))[0]).toBe(0x89)
    })
  })
})
