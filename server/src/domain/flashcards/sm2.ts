/**
 * Repetição espaçada SM-2 (SuperMemo 2), simplificada para 3 botões.
 * errei → nota 1 (recomeça), difícil → 3, fácil → 5.
 */

export const RESPOSTAS = ['errei', 'dificil', 'facil'] as const
export type Resposta = (typeof RESPOSTAS)[number]

export interface Agenda {
  /** Dias até a próxima revisão. */
  intervalo: number
  /** Facilidade (EF), mínimo 1.3. */
  facilidade: number
  /** Acertos seguidos. */
  repeticoes: number
  /** Data (AAAA-MM-DD) da próxima revisão. */
  proxima: string
}

const NOTA: Record<Resposta, number> = { errei: 1, dificil: 3, facil: 5 }
const EF_INICIAL = 2.5
const EF_MINIMO = 1.3
const DIA_MS = 86_400_000

/** Data local no formato AAAA-MM-DD. */
export function dia(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Card novo: vence hoje. */
export function agendaInicial(hoje: Date): Agenda {
  return { intervalo: 0, facilidade: EF_INICIAL, repeticoes: 0, proxima: dia(hoje) }
}

/** Aplica uma resposta e devolve a nova agenda (não muda a anterior). */
export function revisar(a: Agenda, resposta: Resposta, hoje: Date): Agenda {
  const q = NOTA[resposta]
  const facilidade = Math.max(EF_MINIMO, a.facilidade + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)))
  if (q < 3) return { intervalo: 1, facilidade, repeticoes: 0, proxima: dia(new Date(hoje.getTime() + DIA_MS)) }
  const repeticoes = a.repeticoes + 1
  const intervalo = repeticoes === 1 ? 1 : repeticoes === 2 ? 6 : Math.round(a.intervalo * facilidade)
  return { intervalo, facilidade: Number(facilidade.toFixed(3)), repeticoes, proxima: dia(new Date(hoje.getTime() + intervalo * DIA_MS)) }
}

export const venceAte = (a: Agenda, hoje: Date) => a.proxima <= dia(hoje)
