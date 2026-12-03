import { z } from 'zod'

/**
 * Contrato entre servidor e página.
 * O servidor é a fonte da verdade e manda SEMPRE a lousa inteira, já posicionada.
 */

export const MAX_NOS = 12

export const TIPOS_NO = ['ator', 'processo', 'dado', 'conceito', 'externo'] as const
export const ESTILOS_NOTA = ['palavra-chave', 'lista', 'formula'] as const

export const TAMANHOS_IMAGEM = ['pequena', 'media', 'grande'] as const
export const TAMANHOS_TEXTO = ['pequeno', 'medio', 'grande', 'titulo'] as const
/** Paleta fechada: os nomes de cor do tldraw (nada de hex). */
export const CORES = [
  'black',
  'grey',
  'light-violet',
  'violet',
  'blue',
  'light-blue',
  'yellow',
  'orange',
  'green',
  'light-green',
  'light-red',
  'red',
  'white',
] as const
/** No snapshot, um nó pode ser também uma imagem (criado por lousa_imagem / lousa_ilustracao). */
export const TIPOS_NO_VIEW = [...TIPOS_NO, 'imagem'] as const

export type TipoNo = (typeof TIPOS_NO)[number]
export type TipoNoView = (typeof TIPOS_NO_VIEW)[number]
export type EstiloNota = (typeof ESTILOS_NOTA)[number]
export type TamanhoImagem = (typeof TAMANHOS_IMAGEM)[number]
export type TamanhoTexto = (typeof TAMANHOS_TEXTO)[number]
export type Cor = (typeof CORES)[number]

/** Altura reservada para a legenda embaixo da imagem (dentro da caixa do nó). */
export const LEGENDA_H = 44
const LEGENDA_LINHA_H = 22
const LEGENDA_LETRA_W = 8.5

/** Altura reservada para a legenda: cresce com o número de linhas (legenda longa não invade o nó de baixo). */
export function alturaLegenda(texto: string, largura: number): number {
  const porLinha = Math.max(8, Math.floor(largura / LEGENDA_LETRA_W))
  const linhas = Math.max(1, Math.ceil(texto.length / porLinha))
  return Math.max(LEGENDA_H, linhas * LEGENDA_LINHA_H + 12)
}

export const ImagemSchema = z.object({
  /** Sempre servida pelo próprio servidor da lousa. */
  src: z.string().regex(/^\/imagens\/[a-f0-9]{64}\.(png|jpg|webp|gif|svg)$/),
  mime: z.string(),
  /** Tamanho de exibição da imagem (sem a legenda). */
  w: z.number().positive(),
  h: z.number().positive(),
})
export type Imagem = z.infer<typeof ImagemSchema>

const BoxSchema = z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() })
export type Box = z.infer<typeof BoxSchema>

export const IDIOMAS = ['en', 'es'] as const
export type Idioma = (typeof IDIOMAS)[number]

/** Modo idiomas: frase corrigida (o errado aparece riscado em vermelho, o certo em verde). */
export const CorrecaoSchema = z.object({
  id: z.string().max(32),
  errado: z.string().max(300),
  certo: z.string().max(300),
  explicacao: z.string().max(300).optional(),
  idioma: z.enum(IDIOMAS),
})
export type Correcao = z.infer<typeof CorrecaoSchema>

/** Modo idiomas: cartão de vocabulário (fica na coluna de anotações). */
export const VocabularioSchema = z.object({
  id: z.string().max(32),
  palavra: z.string().max(80),
  traducao: z.string().max(120),
  exemplo: z.string().max(300),
  idioma: z.enum(IDIOMAS),
})
export type Vocabulario = z.infer<typeof VocabularioSchema>

export const MAX_MARCACOES = 100
export const MAX_MARCACAO_BYTES = 50 * 1024
export const TIPOS_MARCACAO = ['desenho', 'texto', 'forma', 'seta', 'outro'] as const

/**
 * Algo que o USUÁRIO desenhou/escreveu à mão na página. Não entra no layout automático.
 * `cobre` = elementos inteiros dentro da marcação; `toca` = elementos que ela cruza.
 * `shape` = registro da forma no tldraw, para a página recriá-la ao recarregar.
 */
export const MarcacaoSchema = z.object({
  id: z.string().min(1).max(80),
  tipo: z.enum(TIPOS_MARCACAO),
  texto: z.string().max(500).optional(),
  cobre: z.array(z.string().max(32)).max(50),
  toca: z.array(z.string().max(32)).max(50),
  /** Elemento mais próximo quando o traço está ao lado/ao redor sem encostar. */
  perto: z.array(z.string().max(32)).max(5).default([]),
  /** Ids associados NO MOMENTO do desenho (não se perdem quando o layout move os elementos). */
  ancora: z.array(z.string().max(32)).max(50).default([]),
  /** Quando o usuário desenhou (ms desde 1970), para saber qual é a mais recente. */
  criadaEm: z.number().nonnegative().default(0),
  shape: z.record(z.string(), z.unknown()).refine((s) => JSON.stringify(s).length <= MAX_MARCACAO_BYTES, 'marcação grande demais'),
})
export type Marcacao = z.infer<typeof MarcacaoSchema>

export const MAX_COLUNAS = 5
export const MAX_LINHAS_TABELA = 12
export const MAX_CELULA = 120
export const MAX_TABELAS = 4

/** Tabela de verdade (grade com cabeçalho), ex.: comparação "present perfect × past simple". */
export const TabelaSchema = z.object({
  id: z.string().max(32),
  titulo: z.string().max(80).optional(),
  /** Cabeçalho: uma entrada por coluna. */
  colunas: z.array(z.string().max(MAX_CELULA)).min(2).max(MAX_COLUNAS),
  /** Cada linha tem exatamente uma célula por coluna. */
  linhas: z
    .array(z.array(z.string().max(MAX_CELULA)).max(MAX_COLUNAS))
    .min(1)
    .max(MAX_LINHAS_TABELA),
})
export type Tabela = z.infer<typeof TabelaSchema>

/** Na view a tabela já vem posicionada e medida: x,y do canto, largura de cada coluna e altura de cada linha (cabeçalho = linha 0). */
export const TabelaViewSchema = TabelaSchema.extend({
  x: z.number(),
  y: z.number(),
  larguras: z.array(z.number().positive()),
  alturas: z.array(z.number().positive()),
})
export type TabelaView = z.infer<typeof TabelaViewSchema>

export const BoardViewSchema = z.object({
  /** Muda a cada `lousa_limpar`: a página apaga tudo quando ele muda. */
  aulaId: z.string(),
  titulo: z.string().nullable(),
  nos: z.array(
    z.object({
      id: z.string(),
      /** Para imagens, é a legenda. */
      rotulo: z.string(),
      tipo: z.enum(TIPOS_NO_VIEW),
      x: z.number(),
      y: z.number(),
      w: z.number(),
      h: z.number(),
      imagem: ImagemSchema.optional(),
      /** Ausente = cor padrão do tipo. */
      cor: z.enum(CORES).optional(),
    }),
  ),
  ligacoes: z.array(z.object({ de: z.string(), para: z.string(), rotulo: z.string().optional(), bend: z.number() })),
  notas: z.array(
    z.object({
      id: z.string(),
      texto: z.string(),
      estilo: z.enum(ESTILOS_NOTA),
      tamanho: z.enum(TAMANHOS_TEXTO).default('medio'),
      /** Ausente = cor padrão do estilo. */
      cor: z.enum(CORES).optional(),
      /** Posição fixa escolhida pelo Claude (fora da coluna automática). Ausente = empilhada na coluna. */
      x: z.number().optional(),
      y: z.number().optional(),
    }),
  ),
  correcoes: z.array(CorrecaoSchema).default([]),
  vocabulario: z.array(VocabularioSchema).default([]),
  /** Modo prova: ids escondidos (a página mostra "?" no lugar, sem mudar o layout). */
  ocultos: z.array(z.string()).default([]),
  /** `correcoes` só tem largura quando há correções na aula. */
  areas: z.object({ titulo: BoxSchema, diagrama: BoxSchema, notas: BoxSchema, correcoes: BoxSchema.optional() }),
  marcacoes: z.array(MarcacaoSchema).max(MAX_MARCACOES).default([]),
  tabelas: z.array(TabelaViewSchema).max(MAX_TABELAS).default([]),
})
export type BoardView = z.infer<typeof BoardViewSchema>

/** Faixa do zoom exato da câmera (1 = 100%). */
export const NIVEL_ZOOM_MIN = 0.25
export const NIVEL_ZOOM_MAX = 4

export const ESTILOS_DESTAQUE = ['circular', 'sublinhar', 'piscar'] as const
export type EstiloDestaque = (typeof ESTILOS_DESTAQUE)[number]

/**
 * Comandos efêmeros (não mudam o estado da lousa): a página executa e esquece.
 * `alvo` é o id de um elemento ou "tudo".
 */
export const ComandoSchema = z.discriminatedUnion('type', [
  /** `nivel` = zoom exato (1 = 100%); ausente = só aproxima o alvo. */
  z.object({ type: z.literal('camera'), alvo: z.string(), nivel: z.number().min(NIVEL_ZOOM_MIN).max(NIVEL_ZOOM_MAX).optional() }),
  z.object({ type: z.literal('destaque'), id: z.string(), estilo: z.enum(ESTILOS_DESTAQUE) }),
  /** Pede à página um PNG da lousa, enviado de volta por POST /api/exportar/<pedido>. */
  z.object({ type: z.literal('exportar_png'), pedido: z.string().regex(/^[a-f0-9]{16}$/) }),
  /** Círculo temporário num ponto DENTRO de um elemento (x,y de 0 a 1 na caixa dele; raio também relativo). */
  z.object({
    type: z.literal('circular'),
    id: z.string(),
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    raio: z.number().min(0.02).max(0.5),
  }),
])
export type Comando = z.infer<typeof ComandoSchema>

/** Servidor → página: a lousa inteira, ou um comando. */
export const SnapshotMsgSchema = z.object({
  type: z.literal('snapshot'),
  version: z.number(),
  board: BoardViewSchema,
  /** Estado semântico do principal: os relays ADOTAM antes de operar (validado no servidor). A página ignora. */
  state: z.unknown().optional(),
})
export const ServerMsgSchema = z.union([SnapshotMsgSchema, ComandoSchema])
export type ServerMsg = z.infer<typeof ServerMsgSchema>

/** Outra instância do servidor (porta ocupada) → servidor principal. */
export const PublishMsgSchema = z.object({
  type: z.literal('publish'),
  board: BoardViewSchema,
  /** Estado semântico do relay (validado no servidor): o principal adota e salva. */
  state: z.unknown().optional(),
})
export type PublishMsg = z.infer<typeof PublishMsgSchema>
/** Relay → principal: repassa um comando para as páginas. */
export const RelayCmdMsgSchema = z.object({ type: z.literal('relay'), comando: ComandoSchema })
export type RelayCmdMsg = z.infer<typeof RelayCmdMsgSchema>
/** Página → servidor: as marcações atuais do usuário (lista completa, substitui a anterior). */
export const MarcacoesMsgSchema = z.object({
  type: z.literal('marcacoes'),
  aulaId: z.string(),
  itens: z.array(MarcacaoSchema).max(MAX_MARCACOES),
})
export type MarcacoesMsg = z.infer<typeof MarcacoesMsgSchema>
/** Página → servidor: o usuário apagou elementos da lousa à mão (sem isso, o próximo snapshot os traria de volta). */
export const ApagarMsgSchema = z.object({ type: z.literal('apagar'), aulaId: z.string(), ids: z.array(z.string().max(32)).min(1).max(50) })
export type ApagarMsg = z.infer<typeof ApagarMsgSchema>
export const InboundMsgSchema = z.union([PublishMsgSchema, RelayCmdMsgSchema, MarcacoesMsgSchema, ApagarMsgSchema])

export const WS_PATH = '/ws'
export const DEFAULT_PORT = 5175
