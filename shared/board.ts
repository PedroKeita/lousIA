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
export const CORES = ['black', 'grey', 'light-violet', 'violet', 'blue', 'light-blue', 'yellow', 'orange', 'green', 'light-green', 'light-red', 'red', 'white'] as const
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
  shape: z.record(z.string(), z.unknown()).refine((s) => JSON.stringify(s).length <= MAX_MARCACAO_BYTES, 'marcação grande demais'),
})
export type Marcacao = z.infer<typeof MarcacaoSchema>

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
    }),
  ),
  areas: z.object({ titulo: BoxSchema, diagrama: BoxSchema, notas: BoxSchema }),
  marcacoes: z.array(MarcacaoSchema).max(MAX_MARCACOES).default([]),
})
export type BoardView = z.infer<typeof BoardViewSchema>

export const ESTILOS_DESTAQUE = ['circular', 'sublinhar', 'piscar'] as const
export type EstiloDestaque = (typeof ESTILOS_DESTAQUE)[number]

/**
 * Comandos efêmeros (não mudam o estado da lousa): a página executa e esquece.
 * `alvo` é o id de um elemento ou "tudo".
 */
export const ComandoSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('camera'), alvo: z.string() }),
  z.object({ type: z.literal('destaque'), id: z.string(), estilo: z.enum(ESTILOS_DESTAQUE) }),
])
export type Comando = z.infer<typeof ComandoSchema>

/** Servidor → página: a lousa inteira, ou um comando. */
export const SnapshotMsgSchema = z.object({ type: z.literal('snapshot'), version: z.number(), board: BoardViewSchema })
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
export const MarcacoesMsgSchema = z.object({ type: z.literal('marcacoes'), aulaId: z.string(), itens: z.array(MarcacaoSchema).max(MAX_MARCACOES) })
export type MarcacoesMsg = z.infer<typeof MarcacoesMsgSchema>
export const InboundMsgSchema = z.union([PublishMsgSchema, RelayCmdMsgSchema, MarcacoesMsgSchema])

export const WS_PATH = '/ws'
export const DEFAULT_PORT = 5175
