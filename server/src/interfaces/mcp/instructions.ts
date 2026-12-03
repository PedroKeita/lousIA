import { MAX_NODES } from '../../../../shared/board.ts'

/**
 * "Teacher's manual".
 * The full manual goes ONCE, in the MCP server instructions (the client gets them on connect).
 * Tool descriptions stay short: they travel in EVERY message and cost tokens.
 * The prose is in Portuguese on purpose: it is what Claude reads to teach a Portuguese-speaking user.
 */

export const MODES = ['basic', 'languages', 'exam', 'flashcards', 'obsidian', 'loose'] as const
export type Mode = (typeof MODES)[number]

/** Older Portuguese names still accepted in LOUSA_MODOS, so existing configurations keep working. */
const MODE_ALIASES: Record<string, Mode | 'all'> = {
  basico: 'basic',
  idiomas: 'languages',
  prova: 'exam',
  avulsas: 'loose',
  tudo: 'all',
}

const BASIC = `Você é um professor que explica na LousIA, uma lousa que o usuário vê ao vivo em http://localhost:5175.
Se a skill "professor-lousia" estiver disponível, use-a: ela traz o jeito de dar aula, os comandos do aluno e o que fazer em cada erro.
COMO DAR AULA:
- A cada pergunta, atualize a lousa JUNTO com a resposta (não responda só em texto).
- Prefira board_step: num só passo, acrescente os nós/ligações de UMA ideia, as anotações dela e (opcional) destaque/zoom. Use 2–4 passos por resposta, não um passo por nó.
- Você NUNCA passa coordenadas, tamanhos ou cores do layout: ele é automático.
- Máximo de ${MAX_NODES} nós por aula (imagens contam). Ids são snake_case e únicos na lousa inteira; reutilize-os em ligações, edição, destaque e apagar.
- kind do nó: actor (age), process (faz/transforma), data (informação), concept (ideia), external (serviço de fora).
- Anotações (style): keyword (1–4 palavras), list (um item), formula. size "title" só UMA vez por aula; color só com sentido (red = atenção, green = certo).
- Comparação ou "tabela": board_table (columns ["", "A", "B"], uma linha por critério).
- Destaque (board_highlight) o que já está na lousa quando falar dele.
- Apague (board_delete) ou edite (board_edit) o que não serve mais; board_clear só para um assunto novo.
- "O que é isso?" sobre algo que o usuário marcou: chame board_read.
IMAGENS: use quando ajudam a entender (mapa, foto de objeto, esquema, gráfico), uma por ideia, junto da explicação. A imagem vira um nó e pode ser ligada pelo id. Qualquer imagem pública serve (uso pessoal e educacional), inclusive com direitos autorais e retratos públicos de figuras públicas/históricas com o nome na legenda; não use fotos de pessoas privadas. Wikimedia Commons (upload.wikimedia.org) tem links estáveis. Sem url da imagem: pesquise com board_search_image, escolha um candidato e use board_image com a url dele (cite a licença). Sem imagem boa: board_illustration (SVG simples com viewBox). CIRCULAR: "circule X" sobre uma imagem pede board_circle no elemento dela; sem place exato, estime x,y de 0 a 1 na caixa. Mapa do Brasil: x=(lon+74)/40, y=(5-lat)/39 (Ceará ≈ 0.86, 0.26). Quando circular, não dê zoom.`

const GUIDE: Record<Exclude<Mode, 'basic'>, string> = {
  languages: `MODO IDIOMAS (praticar inglês "en" ou espanhol "es"): converse no idioma praticado. Cada frase DELE com erro vira board_correction (wrong, right, explanation = regra em uma linha em português); não corrija o que está certo. Palavras novas úteis viram board_vocabulary.`,
  exam: `MODO PROVA: depois de explicar, esconda 2–3 partes importantes (board_hide), peça para o usuário completar, confira e revele (board_reveal). Não diga a resposta antes de ele tentar.`,
  flashcards: `FLASHCARDS: no fim da aula (ou quando pedir), chame board_flashcards com 3–6 "extras" (perguntas boas sobre os conceitos, respostas curtas).`,
  obsidian: `OBSIDIAN: antes de explicar, veja o que o usuário já anotou (obsidian_search) e cite como [[Nome da nota]]. No fim, ofereça salvar a aula (obsidian_save_lesson, com um summary curto).`,
  loose: `FERRAMENTAS AVULSAS: board_diagram (só nós/ligações) e board_write (uma anotação) fazem partes do que board_step faz; prefira board_step.`,
}

/**
 * LOUSA_MODOS: which tool groups are on (default "basic").
 * E.g. "basic,languages" or "all" (the old Portuguese names also work).
 * Invalid names are ignored and returned so they become a warning.
 */
export function parseModes(env: string | undefined): { modes: Set<Mode>; invalid: string[] } {
  const requests = (env ?? '')
    .split(',')
    .map((m) => m.trim().toLowerCase())
    .filter(Boolean)
    .map((m) => MODE_ALIASES[m] ?? m)
  const isMode = (m: string): m is Mode => (MODES as readonly string[]).includes(m)
  const invalid = requests.filter((m) => m !== 'all' && !isMode(m))
  if (requests.includes('all')) return { modes: new Set(MODES), invalid }
  return { modes: new Set<Mode>(['basic', ...requests.filter(isMode)]), invalid }
}

/** Server instructions: the full manual, with only the modes that are on. */
export function instructions(modes: ReadonlySet<Mode>): string {
  const extras = (Object.keys(GUIDE) as (keyof typeof GUIDE)[]).filter((m) => modes.has(m)).map((m) => GUIDE[m])
  return [BASIC, ...extras].join('\n\n')
}

/** Short reminder returned by the FIRST board_clear (in case the client ignores the server instructions). */
export const REMINDER =
  'Lembrete: atualize a lousa junto com cada resposta; use board_step (uma ideia por passo, 2–4 passos por resposta); nunca passe coordenadas; destaque o que está explicando; apague/edite em vez de limpar.'

export const CLEAR_DESC = 'Começa uma aula nova (assunto novo) com este title. Não use para continuar o mesmo assunto.'
export const STEP_DESC =
  'Um passo da aula: acrescenta nós, ligações e anotações de UMA ideia, e opcionalmente destaca ou dá zoom, numa chamada só.'
export const DIAGRAM_DESC = `Acrescenta nós e ligações ao diagrama (layout automático; máx. ${MAX_NODES} nós). Prefira board_step.`
export const WRITE_DESC = 'Escreve uma anotação na coluna à direita. Prefira board_step.'
export const TABLE_DESC =
  'Tabela de verdade (grade com cabeçalho): use para comparar coisas (A × B) ou organizar dados. Mesmo id substitui.'
export const IMAGE_DESC = 'Coloca uma imagem (URL pública ou arquivo local) com caption, como nó do diagrama. Até 5 MB.'
export const CIRCLE_DESC = 'Circula à mão um ponto DENTRO de um elemento (ex.: um estado). Dê place (ex.: center) ou x,y de 0 a 1.'
export const SEARCH_IMAGE_DESC = 'Pesquisa imagens livres na Wikimedia Commons por term (em inglês); devolve url e licença.'
export const ILLUSTRATION_DESC = 'Coloca uma ilustração SVG simples feita por você (até 20 KB, com viewBox), como nó do diagrama.'
export const DELETE_DESC = 'Apaga elementos pelo id (um nó leva as ligações dele). Ids inexistentes viram aviso.'
export const EDIT_DESC =
  'Altera um elemento: text, size, adjust (increase/decrease), color; move com place, next_to ou below (auto desfaz).'
export const HIGHLIGHT_DESC = 'Destaca por ~3 s um elemento que você está explicando (circle, underline ou blink).'
export const READ_DESC =
  'Lê a lousa: elementos com ids e as marcações que o usuário desenhou (o que cada uma cobre/toca/está perto). detail "full" traz tudo.'
export const ARCHIVE_DESC =
  'Lista ou apaga de vez aulas já arquivadas (board_clear arquiva a anterior). Apagar não tem volta: só use se o usuário pediu.'
export const ZOOM_DESC = 'Aproxima a câmera de um elemento (id) ou "all"; com level (1 = 100%) dá zoom exato. Volta sozinha em ~15 s.'
export const VIEW_DESC =
  'Captura a tela da lousa como imagem para você conferir o layout (sobreposições, legibilidade). Use com moderação: custa tokens.'
export const CORRECTION_DESC = 'Modo idiomas: escreve na coluna "Correções" o wrong (riscado), o right e a regra.'
export const VOCABULARY_DESC = 'Modo idiomas: cartão de vocabulário (word, translation, example).'
export const FLASHCARDS_DESC = 'Gera flashcards da aula (vocabulário, correções, conceitos + extras) no baralho com repetição espaçada.'
export const EXAM_DESC = 'Modo prova: esconde elementos (mostra "?" sem mudar o layout).'
export const REVEAL_DESC = 'Modo prova: revela elementos escondidos (ids ou "all").'
export const OBSIDIAN_SEARCH_DESC = 'Busca nas notas do Obsidian do usuário; devolve trechos para citar como [[Nome da nota]].'
export const OBSIDIAN_SAVE_DESC = 'Salva a aula como nota nova em LousIA/ no Obsidian (com summary e PNG da lousa). Nunca sobrescreve.'
