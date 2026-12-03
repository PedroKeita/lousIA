/**
 * SM-2 spaced repetition (SuperMemo 2), simplified to 3 buttons.
 * missed → grade 1 (starts over), hard → 3, easy → 5.
 */

export const ANSWERS = ['errei', 'dificil', 'facil'] as const
export type Answer = (typeof ANSWERS)[number]

export interface Schedule {
  /** Days until the next review. */
  intervalo: number
  /** Ease factor (EF), at least 1.3. */
  facilidade: number
  /** Acertos seguidos. */
  repeticoes: number
  /** Date (YYYY-MM-DD) of the next review. */
  proxima: string
}

const NOTE: Record<Answer, number> = { errei: 1, dificil: 3, facil: 5 }
const INITIAL_EF = 2.5
const MIN_EF = 1.3
const DAY_MS = 86_400_000

/** Local date in the YYYY-MM-DD format. */
export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Card novo: vence hoje. */
export function initialSchedule(today: Date): Schedule {
  return { intervalo: 0, facilidade: INITIAL_EF, repeticoes: 0, proxima: dayKey(today) }
}

/** Applies an answer and returns the new schedule (does not change the previous one). */
export function review(a: Schedule, answer: Answer, today: Date): Schedule {
  const q = NOTE[answer]
  const ease = Math.max(MIN_EF, a.facilidade + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)))
  if (q < 3) return { intervalo: 1, facilidade: ease, repeticoes: 0, proxima: dayKey(new Date(today.getTime() + DAY_MS)) }
  const repetitions = a.repeticoes + 1
  const interval = repetitions === 1 ? 1 : repetitions === 2 ? 6 : Math.round(a.intervalo * ease)
  return {
    intervalo: interval,
    facilidade: Number(ease.toFixed(3)),
    repeticoes: repetitions,
    proxima: dayKey(new Date(today.getTime() + interval * DAY_MS)),
  }
}

export const expiresAt = (a: Schedule, today: Date) => a.proxima <= dayKey(today)
