import { z } from 'zod'
import { cardsDaAula } from '../../../infrastructure/flashcards/deck.ts'
import { dataIso, montarNota } from '../../../infrastructure/obsidian/note.ts'
import { pedirPng } from '../../../infrastructure/obsidian/png-export.ts'
import { buscar, salvarNoCofre } from '../../../infrastructure/obsidian/vault.ts'
import { OBSIDIAN_BUSCAR_DESC, OBSIDIAN_SALVAR_DESC } from '../instructions.ts'
import { erro, ok, type ToolContext } from './context.ts'

/** Optional Obsidian mode: search the user's vault and save the lesson as a note (with a board PNG). */
export function registerObsidianTools({ register, store, openVault, exportsDir, pngWaitMs, now }: ToolContext): void {
  register('obsidian')(
    'obsidian_buscar',
    {
      description: OBSIDIAN_BUSCAR_DESC,
      inputSchema: { consulta: z.string().trim().min(2).max(200) },
      annotations: { readOnlyHint: true },
    },
    async ({ consulta }) => {
      const cofre = await openVault()
      if (!cofre.ok) return erro(cofre.error)
      const achados = await buscar(cofre.value, consulta)
      if (achados.length === 0)
        return ok(`Nenhuma nota do cofre fala de "${consulta}". Explique do zero (e talvez salve a aula depois com obsidian_salvar_aula).`)
      const texto = achados
        .map((a, i) => `${i + 1}. [[${a.nota}]] (${a.caminho})\n${a.trechos.map((t) => `   > ${t}`).join('\n')}`)
        .join('\n\n')
      return ok(`Notas do usuário sobre "${consulta}" (cite como [[Nome da nota]]):\n\n${texto}`)
    },
  )

  register('obsidian')(
    'obsidian_salvar_aula',
    {
      description: OBSIDIAN_SALVAR_DESC,
      inputSchema: { resumo: z.string().trim().max(4000).optional().describe('3–8 linhas em Markdown') },
    },
    async ({ resumo }) => {
      const cofre = await openVault()
      if (!cofre.ok) return erro(cofre.error)
      await store.aguardar()
      const s = store.getState()
      if (s.titulo === null && s.nos.length === 0 && s.notas.length === 0 && s.correcoes.length === 0 && s.vocabulario.length === 0) {
        return erro('A lousa está vazia: não há aula para salvar.')
      }
      const png = exportsDir ? await pedirPng(store, exportsDir, pngWaitMs) : null
      const data = now()
      const r = await salvarNoCofre(
        cofre.value,
        `${dataIso(data)} - ${s.titulo ?? 'Aula'}`,
        (anexo) => montarNota(s, { data, resumo, cards: cardsDaAula(s), anexo }),
        png,
      )
      if (!r.ok) return erro(r.error)
      const imagem = r.value.anexo ? ` com a imagem da lousa (${r.value.anexo})` : ' (sem imagem: a página da lousa não estava aberta)'
      return ok(`Aula salva no Obsidian em ${r.value.nota}${imagem}.`)
    },
  )
}
