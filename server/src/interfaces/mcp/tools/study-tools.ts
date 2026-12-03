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

  register('languages')(
    'board_correction',
    {
      description: CORRECTION_DESC,
      inputSchema: {
        wrong: z.string().trim().min(1).max(300),
        right: z.string().trim().min(1).max(300),
        explanation: z.string().trim().min(1).max(300).optional().describe('regra em 1 linha, em português'),
        language: LANGUAGE,
        id: ID.optional(),
      },
    },
    ({ wrong, right, explanation, language, id }) =>
      respond(
        store,
        (s) => addCorrection(s, { wrong, right, language, ...(explanation ? { explanation } : {}), ...(id ? { id } : {}) }),
        (s) => `Correção escrita (${language}); ${s.corrections.length} nesta aula.`,
      ),
  )

  register('languages')(
    'board_vocabulary',
    {
      description: VOCABULARY_DESC,
      inputSchema: {
        word: z.string().trim().min(1).max(80),
        translation: z.string().trim().min(1).max(120),
        example: z.string().trim().min(1).max(300),
        language: LANGUAGE,
        id: ID.optional(),
      },
    },
    ({ word, translation, example, language, id }) =>
      respond(
        store,
        (s) => addVocabulary(s, { word, translation, example, language, ...(id ? { id } : {}) }),
        (s) => `Vocabulário "${word}" na lousa; ${s.vocabulary.length} nesta aula.`,
      ),
  )
}

function registerFlashcards({ register, store, deck, boardUrl }: ToolContext): void {
  register('flashcards')(
    'board_flashcards',
    {
      description: FLASHCARDS_DESC,
      inputSchema: {
        extras: z
          .array(z.object({ front: z.string().trim().min(1).max(300), back: z.string().trim().min(1).max(800) }))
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
      const r = await deck.add(cards, s.title ?? 'Sem título')
      const countByType = (o: string) => cards.filter((c) => c.source === o).length
      return ok(
        `Flashcards: ${r.created} novo(s) (${countByType('vocabulary')} vocabulário, ${countByType('correction')} correções, ${countByType('concept')} conceitos, ${countByType('extra')} extras; ${r.existing} já existiam). ` +
          `Baralho: ${r.total} cards. Para revisar, o usuário clica em "Revisar" na lousa. Exportar para o Anki: ${boardUrl()}/api/flashcards.csv`,
      )
    },
  )
}

function registerExam(ctx: ToolContext): void {
  ctx.register('exam')('board_hide', { description: EXAM_DESC, inputSchema: { ids: IDS } }, ({ ids }) =>
    applyExam(ctx, (s) => hideElements(s, ids), 'esconder'),
  )

  ctx.register('exam')(
    'board_reveal',
    {
      description: REVEAL_DESC,
      inputSchema: { ids: z.union([z.literal('all'), IDS]) },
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
  const parts = [r.changed.length ? `${verb[0].toUpperCase()}${verb.slice(1)}: ${r.changed.join(', ')}.` : `Nada para ${verb}.`]
  if (r.missing.length) parts.push(`Aviso: estes ids não existem na lousa: ${r.missing.join(', ')}.`)
  parts.push(`Escondidos agora: ${result.value.hidden.join(', ') || 'nenhum'}.`)
  return ok(parts.join(' '))
}
