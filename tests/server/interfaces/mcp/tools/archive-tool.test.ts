import { describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { registrarHistorico, type Historico } from '../../../../../server/src/interfaces/mcp/tools/archive-tool.ts'

function falso(): { historico: Historico; apagados: string[] } {
  const apagados: string[] = []
  const itens = [{ nome: '2026-12-01_10-00-00_fotossintese.json', titulo: 'Fotossíntese', salvoEm: '2026-12-01T13:00:00Z' }]
  return {
    apagados,
    historico: {
      listar: async () => itens,
      apagar: async (nome) => {
        apagados.push(nome)
        return nome === itens[0].nome
      },
      apagarTudo: async () => {
        apagados.push('*')
        return itens.length
      },
    },
  }
}

async function conectar(historico: Historico) {
  const mcp = new McpServer({ name: 't', version: '0' })
  registrarHistorico(mcp, historico)
  const [a, b] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 't', version: '0' })
  await Promise.all([mcp.connect(a), client.connect(b)])
  return client
}

const texto = (r: unknown) => (r as { content: { text: string }[] }).content[0].text

describe('lousa_historico', () => {
  it('lista as aulas arquivadas com o nome que serve para apagar', async () => {
    const { historico } = falso()
    const client = await conectar(historico)
    const r = await client.callTool({ name: 'lousa_historico', arguments: { acao: 'listar' } })
    expect(texto(r)).toMatch(/Fotossíntese.*2026-12-01_10-00-00_fotossintese\.json/)
  })

  it('apaga uma aula pelo nome da listagem', async () => {
    const f = falso()
    const client = await conectar(f.historico)
    const r = await client.callTool({
      name: 'lousa_historico',
      arguments: { acao: 'apagar', arquivo: '2026-12-01_10-00-00_fotossintese.json' },
    })
    expect(texto(r)).toMatch(/apagada de vez/)
    expect(f.apagados).toEqual(['2026-12-01_10-00-00_fotossintese.json'])
  })

  it('apagar sem arquivo nem tudo é recusado (não apaga nada por engano)', async () => {
    const f = falso()
    const client = await conectar(f.historico)
    const r = await client.callTool({ name: 'lousa_historico', arguments: { acao: 'apagar' } })
    expect((r as { isError?: boolean }).isError).toBe(true)
    expect(f.apagados).toEqual([])
  })

  it('tudo: true apaga o histórico inteiro', async () => {
    const f = falso()
    const client = await conectar(f.historico)
    const r = await client.callTool({ name: 'lousa_historico', arguments: { acao: 'apagar', tudo: true } })
    expect(texto(r)).toMatch(/Apagadas 1 aulas/)
    expect(f.apagados).toEqual(['*'])
  })

  it('arquivo que não existe: avisa', async () => {
    const f = falso()
    const client = await conectar(f.historico)
    const r = await client.callTool({ name: 'lousa_historico', arguments: { acao: 'apagar', arquivo: 'nada.json' } })
    expect((r as { isError?: boolean }).isError).toBe(true)
  })
})
