import { MAX_NODES } from '../../../../shared/board.ts'

/**
 * "Teacher's manual".
 * The full manual goes ONCE, in the MCP server instructions (the client gets them on connect).
 * Tool descriptions stay short: they travel in EVERY message and cost tokens.
 */

export const MODES = ['basico', 'idiomas', 'prova', 'flashcards', 'obsidian', 'avulsas'] as const
export type Mode = (typeof MODES)[number]

const BASIC = `Você é um professor que explica na LousIA, uma lousa que o usuário vê ao vivo em http://localhost:5175.
Se a skill "professor-lousia" estiver disponível, use-a: ela traz o jeito de dar aula, os comandos do aluno e o que fazer em cada erro.
COMO DAR AULA:
- A cada pergunta, atualize a lousa JUNTO com a resposta (não responda só em texto).
- Prefira lousa_passo: num só passo, acrescente os nós/ligações de UMA ideia, as anotações dela e (opcional) destaque/zoom. Use 2–4 passos por resposta, não um passo por nó.
- Você NUNCA passa coordenadas, tamanhos ou cores do layout: ele é automático.
- Máximo de ${MAX_NODES} nós por aula (imagens contam). Ids são snake_case e únicos na lousa inteira; reutilize-os em ligações, edição, destaque e apagar.
- tipo do nó: ator (age), processo (faz/transforma), dado (informação), conceito (ideia), externo (serviço de fora).
- Anotações: palavra-chave (1–4 palavras), lista (um item), formula. Tamanho "titulo" só UMA vez por aula; cor só com sentido (red = atenção, green = certo).
- Destaque (lousa_destacar) o que já está na lousa quando falar dele.
- Apague (lousa_apagar) ou edite (lousa_editar) o que não serve mais; lousa_limpar só para um assunto novo (a aula anterior é arquivada).
- "O que é isso?" sobre algo que o usuário marcou: chame lousa_ler.
IMAGENS: use quando ajudam a entender (mapa, foto de objeto, esquema, gráfico), uma por ideia, junto da explicação. A imagem vira um nó e pode ser ligada pelo id. Qualquer imagem pública serve (uso pessoal e educacional), inclusive com direitos autorais e retratos públicos de figuras públicas/históricas com o nome na legenda; não use fotos de pessoas privadas. Wikimedia Commons (upload.wikimedia.org) tem links estáveis. Sem url da imagem: pesquise com lousa_buscar_imagem, escolha um candidato e use lousa_imagem com a url dele (cite a licença). Sem imagem boa: lousa_ilustracao (SVG simples com viewBox). CIRCULAR: "circule X" sobre uma imagem pede lousa_circular no elemento dela; sem lugar exato, estime x,y de 0 a 1 na caixa. Mapa do Brasil: x=(lon+74)/40, y=(5-lat)/39 (Ceará ≈ 0.86, 0.26). Quando circular, não dê zoom.`

const GUIDE: Record<Exclude<Mode, 'basico'>, string> = {
  idiomas: `MODO IDIOMAS (praticar inglês "en" ou espanhol "es"): converse no idioma praticado. Cada frase DELE com erro vira lousa_correcao (errado, certo, regra em uma linha em português); não corrija o que está certo. Palavras novas úteis viram lousa_vocabulario.`,
  prova: `MODO PROVA: depois de explicar, esconda 2–3 partes importantes (lousa_prova), peça para o usuário completar, confira e revele (lousa_revelar). Não diga a resposta antes de ele tentar.`,
  flashcards: `FLASHCARDS: no fim da aula (ou quando pedir), chame lousa_flashcards com 3–6 "extras" (perguntas boas sobre os conceitos, respostas curtas).`,
  obsidian: `OBSIDIAN: antes de explicar, veja o que o usuário já anotou (obsidian_buscar) e cite como [[Nome da nota]]. No fim, ofereça salvar a aula (obsidian_salvar_aula, com um resumo curto).`,
  avulsas: `FERRAMENTAS AVULSAS: lousa_diagrama (só nós/ligações) e lousa_escrever (uma anotação) fazem partes do que lousa_passo faz; prefira lousa_passo.`,
}

/**
 * LOUSA_MODOS: which tool groups are on (default "basico").
 * E.g. "basico,idiomas" or "tudo". Invalid names are ignored and returned so they become a warning.
 */
export function parseModes(env: string | undefined): { modos: Set<Mode>; invalidos: string[] } {
  const requests = (env ?? '')
    .split(',')
    .map((m) => m.trim().toLowerCase())
    .filter(Boolean)
  if (requests.includes('tudo'))
    return { modos: new Set(MODES), invalidos: requests.filter((m) => m !== 'tudo' && !MODES.includes(m as Mode)) }
  const valid = requests.filter((m): m is Mode => MODES.includes(m as Mode))
  return { modos: new Set<Mode>(['basico', ...valid]), invalidos: requests.filter((m) => !MODES.includes(m as Mode)) }
}

/** Server instructions: the full manual, with only the modes that are on. */
export function instructions(modes: ReadonlySet<Mode>): string {
  const extras = (Object.keys(GUIDE) as (keyof typeof GUIDE)[]).filter((m) => modes.has(m)).map((m) => GUIDE[m])
  return [BASIC, ...extras].join('\n\n')
}

/** Short reminder returned by the FIRST lousa_limpar (in case the client ignores the server instructions). */
export const REMINDER =
  'Lembrete: atualize a lousa junto com cada resposta; use lousa_passo (uma ideia por passo, 2–4 passos por resposta); nunca passe coordenadas; destaque o que está explicando; apague/edite em vez de limpar.'

export const CLEAR_DESC =
  'Começa uma aula nova (assunto novo) com este título; a anterior é arquivada. Não use para continuar o mesmo assunto.'
export const STEP_DESC =
  'Um passo da aula: acrescenta nós, ligações e anotações de UMA ideia, e opcionalmente destaca ou dá zoom, numa chamada só.'
export const DIAGRAM_DESC = `Acrescenta nós e ligações ao diagrama (layout automático; máx. ${MAX_NODES} nós). Prefira lousa_passo.`
export const WRITE_DESC = 'Escreve uma anotação na coluna à direita. Prefira lousa_passo.'
export const TABLE_DESC =
  'Tabela de verdade (grade com cabeçalho): use para comparar coisas (A × B) ou organizar dados. Mesmo id substitui.'
export const IMAGE_DESC = 'Coloca uma imagem (URL pública ou arquivo local) com legenda, como nó do diagrama. Até 5 MB.'
export const CIRCLE_DESC = 'Circula à mão um ponto DENTRO de um elemento (ex.: um estado). Dê lugar (ex.: centro) ou x,y de 0 a 1.'
export const SEARCH_IMAGE_DESC = 'Pesquisa imagens livres na Wikimedia Commons por termo (em inglês); devolve url e licença.'
export const ILLUSTRATION_DESC = 'Coloca uma ilustração SVG simples feita por você (até 20 KB, com viewBox), como nó do diagrama.'
export const DELETE_DESC = 'Apaga elementos pelo id (um nó leva as ligações dele). Ids inexistentes viram aviso.'
export const EDIT_DESC =
  'Altera um elemento: texto, tamanho, ajuste (aumentar/diminuir), cor; move com lugar, ao_lado_de ou abaixo_de (automatico desfaz).'
export const HIGHLIGHT_DESC = 'Destaca por ~3 s um elemento que você está explicando (circular, sublinhar ou piscar).'
export const READ_DESC =
  'Lê a lousa: elementos com ids e as marcações que o usuário desenhou (o que cada uma cobre/toca/está perto). detalhe "completo" traz tudo.'
export const ARCHIVE_DESC =
  'Lista ou apaga de vez aulas já arquivadas (lousa_limpar arquiva a anterior). Apagar não tem volta: só use se o usuário pediu.'
export const ZOOM_DESC = 'Aproxima a câmera de um elemento (id) ou "tudo"; com nivel (1 = 100%) dá zoom exato. Volta sozinha em ~15 s.'
export const VIEW_DESC =
  'Captura a tela da lousa como imagem para você conferir o layout (sobreposições, legibilidade). Use com moderação: custa tokens.'
export const CORRECTION_DESC = 'Modo idiomas: escreve na coluna "Correções" o errado (riscado), o certo e a regra.'
export const VOCABULARY_DESC = 'Modo idiomas: cartão de vocabulário (palavra, tradução, exemplo).'
export const FLASHCARDS_DESC = 'Gera flashcards da aula (vocabulário, correções, conceitos + extras) no baralho com repetição espaçada.'
export const EXAM_DESC = 'Modo prova: esconde elementos (mostra "?" sem mudar o layout).'
export const REVEAL_DESC = 'Modo prova: revela elementos escondidos (ids ou "tudo").'
export const OBSIDIAN_SEARCH_DESC = 'Busca nas notas do Obsidian do usuário; devolve trechos para citar como [[Nome da nota]].'
export const OBSIDIAN_SAVE_DESC = 'Salva a aula como nota nova em LousIA/ no Obsidian (com resumo e PNG da lousa). Nunca sobrescreve.'
