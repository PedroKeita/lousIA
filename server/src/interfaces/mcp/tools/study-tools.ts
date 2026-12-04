import { z } from 'zod'
import { LANGUAGES } from '../../../../../shared/board.ts'
import { addVocabulary, addCorrection } from '../../../domain/board/language.ts'
import { hideElements, revealElements, type ExamResult } from '../../../domain/board/exam.ts'
import { type BoardState } from '../../../domain/board/lesson.ts'
import { lessonCards } from '../../../infrastructure/flashcards/deck.ts'
import { CORRECTION_DESC, FLASHCARDS_DESC, EXAM_DESC, REVEAL_DESC, VOCABULARY_DESC } from '../instructions.ts'
import { error, ok, respond, type ToolContext, type ToolResponse } from './context.ts'
import { ID, IDS } from './schemas.ts'
import { untitledLesson } from '../../../infrastructure/obsidian/note.ts'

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
        explanation: z.string().trim().min(1).max(300).optional().describe("the rule in one line, in the user's language"),
        language: LANGUAGE,
        id: ID.optional(),
      },
    },
    ({ wrong, right, explanation, language, id }) =>
      respond(
        store,
        (s) => addCorrection(s, { wrong, right, language, ...(explanation ? { explanation } : {}), ...(id ? { id } : {}) }),
        (s) => `Correction written (${language}); ${s.corrections.length} in this lesson.`,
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
        (s) => `Vocabulary "${word}" on the board; ${s.vocabulary.length} in this lesson.`,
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
      if (!deck) return error('Flashcards unavailable in this instance.')
      await store.settle()
      const s = store.getState()
      const cards = lessonCards(s, extras)
      if (cards.length === 0) {
        return error('This lesson has no vocabulary, corrections or linked concepts yet. Draw/explain something first, or pass "extras".')
      }
      const r = await deck.add(cards, s.title ?? untitledLesson())
      const countByType = (o: string) => cards.filter((c) => c.source === o).length
      return ok(
        `Flashcards: ${r.created} new (${countByType('vocabulary')} vocabulary, ${countByType('correction')} corrections, ${countByType('concept')} concepts, ${countByType('extra')} extras; ${r.existing} already existed). ` +
          `Deck: ${r.total} cards. To review, the user clicks "Review" on the board. Export to Anki: ${boardUrl()}/api/flashcards.csv`,
      )
    },
  )
}

function registerExam(ctx: ToolContext): void {
  ctx.register('exam')('board_hide', { description: EXAM_DESC, inputSchema: { ids: IDS } }, ({ ids }) =>
    applyExam(ctx, (s) => hideElements(s, ids), 'hide', 'Hidden'),
  )

  ctx.register('exam')(
    'board_reveal',
    {
      description: REVEAL_DESC,
      inputSchema: { ids: z.union([z.literal('all'), IDS]) },
    },
    ({ ids }) => applyExam(ctx, (s) => revealElements(s, ids), 'reveal', 'Revealed'),
  )
}

/** Hide/reveal: applies and answers with what changed plus a warning for unknown ids. */
async function applyExam({ store }: ToolContext, op: (s: BoardState) => ExamResult, verb: string, done: string): Promise<ToolResponse> {
  let info: ExamResult | null = null
  const result = await store.apply((s) => {
    info = op(s)
    return { ok: true, value: info.state }
  })
  if (!result.ok || !info) return error(`Could not ${verb}.`)
  await store.whenPublished()
  const r: ExamResult = info
  const parts = [r.changed.length ? `${done}: ${r.changed.join(', ')}.` : `Nothing to ${verb}.`]
  if (r.missing.length) parts.push(`Warning: these ids are not on the board: ${r.missing.join(', ')}.`)
  parts.push(`Hidden now: ${result.value.hidden.join(', ') || 'none'}.`)
  return ok(parts.join(' '))
}
