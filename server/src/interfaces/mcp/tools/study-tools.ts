import { z } from 'zod'
import { IDIOMAS } from '../../../../../shared/board.ts'
import { acrescentarVocabulario, corrigir } from '../../../domain/board/language.ts'
import { esconder, revelar, type ResultadoProva } from '../../../domain/board/exam.ts'
import { type BoardState } from '../../../domain/board/lesson.ts'
import { cardsDaAula } from '../../../infrastructure/flashcards/deck.ts'
import { CORRECAO_DESC, FLASHCARDS_DESC, PROVA_DESC, REVELAR_DESC, VOCABULARIO_DESC } from '../instructions.ts'
import { erro, ok, respond, type ToolContext, type ToolResponse } from './context.ts'
import { ID, IDS } from './schemas.ts'

/** Optional study modes: languages (corrections, vocabulary), flashcards and exam (hide/reveal). */
export function registerStudyTools(ctx: ToolContext): void {
  registerLanguage(ctx)
  registerFlashcards(ctx)
  registerExam(ctx)
}

function registerLanguage({ register, store }: ToolContext): void {
  const IDIOMA = z.enum(IDIOMAS)

  register('idiomas')(
    'lousa_correcao',
    {
      description: CORRECAO_DESC,
      inputSchema: {
        errado: z.string().trim().min(1).max(300),
        certo: z.string().trim().min(1).max(300),
        explicacao: z.string().trim().min(1).max(300).optional().describe('regra em 1 linha, em português'),
        idioma: IDIOMA,
        id: ID.optional(),
      },
    },
    ({ errado, certo, explicacao, idioma, id }) =>
      respond(
        store,
        (s) => corrigir(s, { errado, certo, idioma, ...(explicacao ? { explicacao } : {}), ...(id ? { id } : {}) }),
        (s) => `Correção escrita (${idioma}); ${s.correcoes.length} nesta aula.`,
      ),
  )

  register('idiomas')(
    'lousa_vocabulario',
    {
      description: VOCABULARIO_DESC,
      inputSchema: {
        palavra: z.string().trim().min(1).max(80),
        traducao: z.string().trim().min(1).max(120),
        exemplo: z.string().trim().min(1).max(300),
        idioma: IDIOMA,
        id: ID.optional(),
      },
    },
    ({ palavra, traducao, exemplo, idioma, id }) =>
      respond(
        store,
        (s) => acrescentarVocabulario(s, { palavra, traducao, exemplo, idioma, ...(id ? { id } : {}) }),
        (s) => `Vocabulário "${palavra}" na lousa; ${s.vocabulario.length} nesta aula.`,
      ),
  )
}

function registerFlashcards({ register, store, deck, boardUrl }: ToolContext): void {
  register('flashcards')(
    'lousa_flashcards',
    {
      description: FLASHCARDS_DESC,
      inputSchema: {
        extras: z
          .array(z.object({ frente: z.string().trim().min(1).max(300), verso: z.string().trim().min(1).max(800) }))
          .max(20)
          .default([]),
      },
    },
    async ({ extras }) => {
      if (!deck) return erro('Flashcards indisponíveis nesta instância.')
      await store.aguardar()
      const s = store.getState()
      const cards = cardsDaAula(s, extras)
      if (cards.length === 0) {
        return erro('Esta aula ainda não tem vocabulário, correções nem conceitos ligados. Desenhe/explique algo antes, ou passe "extras".')
      }
      const r = await deck.acrescentar(cards, s.titulo ?? 'Sem título')
      const porTipo = (o: string) => cards.filter((c) => c.origem === o).length
      return ok(
        `Flashcards: ${r.novos} novo(s) (${porTipo('vocabulario')} vocabulário, ${porTipo('correcao')} correções, ${porTipo('conceito')} conceitos, ${porTipo('extra')} extras; ${r.existentes} já existiam). ` +
          `Baralho: ${r.total} cards. Para revisar, o usuário clica em "Revisar" na lousa. Exportar para o Anki: ${boardUrl()}/api/flashcards.csv`,
      )
    },
  )
}

function registerExam(ctx: ToolContext): void {
  ctx.register('prova')('lousa_prova', { description: PROVA_DESC, inputSchema: { ids: IDS } }, ({ ids }) =>
    applyExam(ctx, (s) => esconder(s, ids), 'esconder'),
  )

  ctx.register('prova')(
    'lousa_revelar',
    {
      description: REVELAR_DESC,
      inputSchema: { ids: z.union([z.literal('tudo'), IDS]) },
    },
    ({ ids }) => applyExam(ctx, (s) => revelar(s, ids), 'revelar'),
  )
}

/** Hide/reveal: applies and answers with what changed plus a warning for unknown ids. */
async function applyExam({ store }: ToolContext, op: (s: BoardState) => ResultadoProva, verbo: string): Promise<ToolResponse> {
  let info: ResultadoProva | null = null
  const result = await store.apply((s) => {
    info = op(s)
    return { ok: true, value: info.state }
  })
  if (!result.ok || !info) return erro(`Não consegui ${verbo}.`)
  await store.publicado()
  const r: ResultadoProva = info
  const partes = [r.alterados.length ? `${verbo[0].toUpperCase()}${verbo.slice(1)}: ${r.alterados.join(', ')}.` : `Nada para ${verbo}.`]
  if (r.inexistentes.length) partes.push(`Aviso: estes ids não existem na lousa: ${r.inexistentes.join(', ')}.`)
  partes.push(`Escondidos agora: ${result.value.ocultos.join(', ') || 'nenhum'}.`)
  return ok(partes.join(' '))
}
