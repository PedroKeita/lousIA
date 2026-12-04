import { z } from 'zod'
import { lessonCards } from '../../../infrastructure/flashcards/deck.ts'
import { dataIso, buildNote, untitledLesson } from '../../../infrastructure/obsidian/note.ts'
import { requestPng } from '../../../infrastructure/obsidian/png-export.ts'
import { searchVault, saveToVault } from '../../../infrastructure/obsidian/vault.ts'
import { OBSIDIAN_SEARCH_DESC, OBSIDIAN_SAVE_DESC } from '../instructions.ts'
import { error, ok, type ToolContext } from './context.ts'

/** Optional Obsidian mode: search the user's vault and save the lesson as a note (with a board PNG). */
export function registerObsidianTools({ register, store, openVault, exportsDir, pngWaitMs, now }: ToolContext): void {
  register('obsidian')(
    'obsidian_search',
    {
      description: OBSIDIAN_SEARCH_DESC,
      inputSchema: { query: z.string().trim().min(2).max(200) },
      annotations: { readOnlyHint: true },
    },
    async ({ query }) => {
      const vault = await openVault()
      if (!vault.ok) return error(vault.error)
      const matches = await searchVault(vault.value, query)
      if (matches.length === 0)
        return ok(
          `No note in the vault mentions "${query}". Explain from scratch (and maybe save the lesson later with obsidian_save_lesson).`,
        )
      const text = matches
        .map((a, i) => `${i + 1}. [[${a.note}]] (${a.path})\n${a.excerpts.map((t) => `   > ${t}`).join('\n')}`)
        .join('\n\n')
      return ok(`The user's notes on "${query}" (cite as [[Note name]]):\n\n${text}`)
    },
  )

  register('obsidian')(
    'obsidian_save_lesson',
    {
      description: OBSIDIAN_SAVE_DESC,
      inputSchema: { summary: z.string().trim().max(4000).optional().describe('3–8 lines of Markdown') },
    },
    async ({ summary }) => {
      const vault = await openVault()
      if (!vault.ok) return error(vault.error)
      await store.settle()
      const s = store.getState()
      if (s.title === null && s.nodes.length === 0 && s.notes.length === 0 && s.corrections.length === 0 && s.vocabulary.length === 0) {
        return error('The board is empty: there is no lesson to save.')
      }
      const png = exportsDir ? await requestPng(store, exportsDir, pngWaitMs) : null
      const data = now()
      const r = await saveToVault(
        vault.value,
        `${dataIso(data)} - ${s.title ?? untitledLesson()}`,
        (attachment) => buildNote(s, { data, summary, cards: lessonCards(s), attachment }),
        png,
      )
      if (!r.ok) return error(r.error)
      const image = r.value.attachment ? ` with the board image (${r.value.attachment})` : ' (no image: the board page was not open)'
      return ok(`Lesson saved in Obsidian at ${r.value.note}${image}.`)
    },
  )
}
