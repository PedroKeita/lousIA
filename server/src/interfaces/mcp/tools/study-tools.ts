import { z } from 'zod'
import { LANGUAGES } from '../../../../../shared/board.ts'
import { addVocabulary, addCorrection } from '../../../domain/board/language.ts'
import { hideElements, revealElements, type ExamResult } from '../../../domain/board/exam.ts'
import { type BoardState } from '../../../domain/board/lesson.ts'
import { lessonCards } from '../../../infrastructure/flashcards/deck.ts'
import { CORRECTION_DESC, FLASHCARDS_DESC, EXAM_DESC, REVEAL_DESC, VOCABULARY_DESC } from '../instructions.ts'
import { error, ok, respond, type ToolContext, type ToolResponse } from './context.ts'
import { ID, IDS } from './schemas.ts'

/** Optional study modes: languages (corrections, vocabulary), flashcards and exam (hide/reveal). */
export function registerStudyTools(ctx: ToolContext): void {
  registerLanguage(ctx)
  registerFlashcards(ctx)
  registerExam(ctx)
}

function registerLanguage({ register, store }: ToolContext): void {
  const LANGUAGE = z.enum(LANGUAGES)

  register('idiomas')(
    'lousa_correcao',
    {
      description: CORRECTION_DESC,
      inputSchema: {
        errado: z.string().trim().min(1).max(300),
        certo: z.string().trim().min(1).max(300),
        explicacao: z.string().trim().min(1).max(300).optional().describe('regra em 1 linha, em português'),
        idioma: LANGUAGE,
        id: ID.optional(),
      },
    },
    ({ errado, certo, explicacao, idioma, id }) =>
      respond(
        store,
        (s) => addCorrection(s, { errado, certo, idioma, ...(explicacao ? { explicacao } : {}), ...(id ? { id } : {}) }),
        (s) => `Correção escrita (${idioma}); ${s.correcoes.length} nesta aula.`,
      ),
  )

  register('idiomas')(
    'lousa_vocabulario',
    {
      description: VOCABULARY_DESC,
      inputSchema: {
        palavra: z.string().trim().min(1).max(80),
        traducao: z.string().trim().min(1).max(120),
        exemplo: z.string().trim().min(1).max(300),
        idioma: LANGUAGE,
        id: ID.optional(),
      },
    },
    ({ palavra, traducao, exemplo, idioma, id }) =>
      respond(
        store,
        (s) => addVocabulary(s, { palavra, traducao, exemplo, idioma, ...(id ? { id } : {}) }),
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
      if (!deck) return error('Flashcards indisponíveis nesta instância.')
      await store.settle()
      const s = store.getState()
      const cards = lessonCards(s, extras)
      if (cards.length === 0) {
        return error(
          'Esta aula ainda não tem vocabulário, correções nem conceitos ligados. Desenhe/explique algo antes, ou passe "extras".',
        )
      }
      const r = await deck.add(cards, s.titulo ?? 'Sem título')
      const countByType = (o: string) => cards.filter((c) => c.origem === o).length
      return ok(
        `Flashcards: ${r.novos} novo(s) (${countByType('vocabulario')} vocabulário, ${countByType('correcao')} correções, ${countByType('conceito')} conceitos, ${countByType('extra')} extras; ${r.existentes} já existiam). ` +
          `Baralho: ${r.total} cards. Para revisar, o usuário clica em "Revisar" na lousa. Exportar para o Anki: ${boardUrl()}/api/flashcards.csv`,
      )
    },
  )
}

function registerExam(ctx: ToolContext): void {
  ctx.register('prova')('lousa_prova', { description: EXAM_DESC, inputSchema: { ids: IDS } }, ({ ids }) =>
    applyExam(ctx, (s) => hideElements(s, ids), 'esconder'),
  )

  ctx.register('prova')(
    'lousa_revelar',
    {
      description: REVEAL_DESC,
      inputSchema: { ids: z.union([z.literal('tudo'), IDS]) },
    },
    ({ ids }) => applyExam(ctx, (s) => revealElements(s, ids), 'revelar'),
  )
}

/** Hide/reveal: applies and answers with what changed plus a warning for unknown ids. */
async function applyExam({ store }: ToolContext, op: (s: BoardState) => ExamResult, verb: string): Promise<ToolResponse> {
  let info: ExamResult | null = null
  const result = await store.apply((s) => {
    info = op(s)
    return { ok: true, value: info.state }
  })
  if (!result.ok || !info) return error(`Não consegui ${verb}.`)
  await store.whenPublished()
  const r: ExamResult = info
  const parts = [r.alterados.length ? `${verb[0].toUpperCase()}${verb.slice(1)}: ${r.alterados.join(', ')}.` : `Nada para ${verb}.`]
  if (r.inexistentes.length) parts.push(`Aviso: estes ids não existem na lousa: ${r.inexistentes.join(', ')}.`)
  parts.push(`Escondidos agora: ${result.value.ocultos.join(', ') || 'nenhum'}.`)
  return ok(parts.join(' '))
}
