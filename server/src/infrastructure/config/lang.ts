/** Language of what LousIA writes for the student (Obsidian notes, flashcards): LOUSA_LANG, English by default. */
export type ContentLang = 'en' | 'pt-BR'

export function contentLang(env: Readonly<Record<string, string | undefined>> = process.env): ContentLang {
  return /^pt([-_]br)?$/i.test(env.LOUSA_LANG?.trim() ?? '') ? 'pt-BR' : 'en'
}
