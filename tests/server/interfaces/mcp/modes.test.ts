import { describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { BoardStore } from '../../../../server/src/application/board-store.ts'
import { registerTools } from '../../../../server/src/interfaces/mcp/tools.ts'
import { instrucoes, lerModos, type Modo } from '../../../../server/src/interfaces/mcp/instructions.ts'

async function conectar(modos: Set<Modo>) {
  const mcp = new McpServer({ name: 't', version: '0' }, { instructions: instrucoes(modos) })
  const historico = { listar: async () => [], apagar: async () => false, apagarTudo: async () => 0 }
  registerTools(mcp, new BoardStore(), () => 'x', undefined, undefined, null, { pastaExportes: null, modos }, historico)
  const [a, b] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 't', version: '0' })
  await Promise.all([mcp.connect(a), client.connect(b)])
  return client
}

describe('LOUSA_MODOS', () => {
  it('padrão = só o básico; "tudo" liga todos; inválidos viram aviso', () => {
    expect([...lerModos(undefined).modos]).toEqual(['basico'])
    expect([...lerModos(' Idiomas , prova ').modos].sort()).toEqual(['basico', 'idiomas', 'prova'])
    expect(lerModos('tudo').modos.size).toBe(6)
    expect(lerModos('basico,klingon').invalidos).toEqual(['klingon'])
  })

  it('modo básico: só as ferramentas de aula, e bem menos tokens', async () => {
    const client = await conectar(lerModos(undefined).modos)
    const { tools } = await client.listTools()
    expect(tools.map((t) => t.name).sort()).toEqual(
      [
        'lousa_apagar',
        'lousa_destacar',
        'lousa_editar',
        'lousa_buscar_imagem',
        'lousa_circular',
        'lousa_ilustracao',
        'lousa_imagem',
        'lousa_ler',
        'lousa_limpar',
        'lousa_passo',
        'lousa_historico',
        'lousa_tabela',
        'lousa_ver',
        'lousa_zoom',
      ].sort(),
    )
    expect(JSON.stringify(tools).length).toBeLessThanOrEqual(2600 * 3.5) // ~2.600 tokens (com lousa_tabela; lousa_diagrama e lousa_escrever ficaram no modo "avulsas")
    expect(client.getInstructions()).not.toMatch(/MODO IDIOMAS|MODO PROVA|OBSIDIAN/)
  })

  it('ligar um modo registra só as ferramentas dele e o trecho dele no manual', async () => {
    const client = await conectar(lerModos('idiomas').modos)
    const nomes = (await client.listTools()).tools.map((t) => t.name)
    expect(nomes).toEqual(expect.arrayContaining(['lousa_correcao', 'lousa_vocabulario']))
    expect(nomes).not.toContain('lousa_prova')
    expect(nomes).not.toContain('obsidian_buscar')
    expect(client.getInstructions()).toMatch(/MODO IDIOMAS/)
    expect(client.getInstructions()).not.toMatch(/MODO PROVA/)
  })
})
