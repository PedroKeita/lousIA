import { z } from 'zod'
import { lessonCards } from '../../../infrastructure/flashcards/deck.ts'
import { dataIso, buildNote } from '../../../infrastructure/obsidian/note.ts'
import { requestPng } from '../../../infrastructure/obsidian/png-export.ts'
import { searchVault, saveToVault } from '../../../infrastructure/obsidian/vault.ts'
import { OBSIDIAN_SEARCH_DESC, OBSIDIAN_SAVE_DESC } from '../instructions.ts'
import { error, ok, type ToolContext } from './context.ts'

/** Optional Obsidian mode: search the user's vault and save the lesson as a note (with a board PNG). */
export function registerObsidianTools({ register, store, openVault, exportsDir, pngWaitMs, now }: ToolContext): void {
  register('obsidian')(
    'obsidian_buscar',
    {
      description: OBSIDIAN_SEARCH_DESC,
      inputSchema: { consulta: z.string().trim().min(2).max(200) },
      annotations: { readOnlyHint: true },
    },
    async ({ consulta }) => {
      const vault = await openVault()
      if (!vault.ok) return error(vault.error)
      const matches = await searchVault(vault.value, consulta)
      if (matches.length === 0)
        return ok(`Nenhuma nota do cofre fala de "${consulta}". Explique do zero (e talvez salve a aula depois com obsidian_salvar_aula).`)
      const text = matches
        .map((a, i) => `${i + 1}. [[${a.nota}]] (${a.caminho})\n${a.trechos.map((t) => `   > ${t}`).join('\n')}`)
        .join('\n\n')
      return ok(`Notas do usuário sobre "${consulta}" (cite como [[Nome da nota]]):\n\n${text}`)
    },
  )

  register('obsidian')(
    'obsidian_salvar_aula',
    {
      description: OBSIDIAN_SAVE_DESC,
      inputSchema: { resumo: z.string().trim().max(4000).optional().describe('3–8 linhas em Markdown') },
    },
    async ({ resumo }) => {
      const vault = await openVault()
      if (!vault.ok) return error(vault.error)
      await store.settle()
      const s = store.getState()
      if (s.titulo === null && s.nos.length === 0 && s.notas.length === 0 && s.correcoes.length === 0 && s.vocabulario.length === 0) {
        return error('A lousa está vazia: não há aula para salvar.')
      }
      const png = exportsDir ? await requestPng(store, exportsDir, pngWaitMs) : null
      const data = now()
      const r = await saveToVault(
        vault.value,
        `${dataIso(data)} - ${s.titulo ?? 'Aula'}`,
        (attachment) => buildNote(s, { data, resumo, cards: lessonCards(s), anexo: attachment }),
        png,
      )
      if (!r.ok) return error(r.error)
      const image = r.value.anexo ? ` com a imagem da lousa (${r.value.anexo})` : ' (sem imagem: a página da lousa não estava aberta)'
      return ok(`Aula salva no Obsidian em ${r.value.nota}${image}.`)
    },
  )
}
