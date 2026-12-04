/** Page text in English or Portuguese, following the browser's first language. */
export type UiLang = 'en' | 'pt-BR'

export function detectLang(languages: readonly string[]): UiLang {
  return languages[0]?.toLowerCase().startsWith('pt') ? 'pt-BR' : 'en'
}

const TEXT = {
  en: {
    connecting: 'connecting…',
    connected: 'live',
    disconnected: 'server off: reconnecting…',
    notesHeader: 'Notes',
    correctionsHeader: 'Corrections',
    review: 'Review',
    reviewDialog: 'Flashcard review',
    close: 'Close',
    error: 'Error',
    saveFailed: 'could not save the answer',
    nothingToReview: 'Nothing to review today. 🎉',
    exportAll: 'Export all to Anki (CSV)',
    exportAnki: 'Export to Anki (CSV)',
    dueToday: 'for today',
    showAnswer: 'Show answer',
    missed: 'Missed',
    hard: 'Hard',
    easy: 'Easy',
  },
  'pt-BR': {
    connecting: 'conectando…',
    connected: 'ao vivo',
    disconnected: 'servidor desligado: reconectando…',
    notesHeader: 'Anotações',
    correctionsHeader: 'Correções',
    review: 'Revisar',
    reviewDialog: 'Revisão de flashcards',
    close: 'Fechar',
    error: 'Erro',
    saveFailed: 'não consegui salvar a resposta',
    nothingToReview: 'Nada para revisar hoje. 🎉',
    exportAll: 'Exportar todos para o Anki (CSV)',
    exportAnki: 'Exportar para o Anki (CSV)',
    dueToday: 'para hoje',
    showAnswer: 'Mostrar resposta',
    missed: 'Errei',
    hard: 'Difícil',
    easy: 'Fácil',
  },
} as const satisfies Record<UiLang, Record<string, string>>

export type UiText = (typeof TEXT)[UiLang]

export const textFor = (lang: UiLang): UiText => TEXT[lang]

const browserLanguages = (): readonly string[] =>
  typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : [navigator.language]

/** The page's language, decided once on load. */
export const UI_LANG: UiLang = detectLang(browserLanguages())
export const UI_TEXT: UiText = textFor(UI_LANG)
