/**
 * SM-2 spaced repetition (SuperMemo 2), simplified to 3 buttons.
 * missed → grade 1 (starts over), hard → 3, easy → 5.
 */

export const ANSWERS = ['missed', 'hard', 'easy'] as const
export type Answer = (typeof ANSWERS)[number]

export interface Schedule {
  /** Days until the next review. */
  interval: number
  /** Ease factor (EF), at least 1.3. */
  ease: number
  /** Correct answers in a row. */
  repetitions: number
  /** Date (YYYY-MM-DD) of the next review. */
  next: string
}

const GRADE: Record<Answer, number> = { missed: 1, hard: 3, easy: 5 }
const INITIAL_EF = 2.5
const MIN_EF = 1.3
const DAY_MS = 86_400_000

/** Local date in the YYYY-MM-DD format. */
export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** New card: due today. */
export function initialSchedule(today: Date): Schedule {
  return { interval: 0, ease: INITIAL_EF, repetitions: 0, next: dayKey(today) }
}

/** Applies an answer and returns the new schedule (does not change the previous one). */
export function review(a: Schedule, answer: Answer, today: Date): Schedule {
  const q = GRADE[answer]
  const ease = Math.max(MIN_EF, a.ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)))
  if (q < 3) return { interval: 1, ease: ease, repetitions: 0, next: dayKey(new Date(today.getTime() + DAY_MS)) }
  const repetitions = a.repetitions + 1
  const interval = repetitions === 1 ? 1 : repetitions === 2 ? 6 : Math.round(a.interval * ease)
  return {
    interval: interval,
    ease: Number(ease.toFixed(3)),
    repetitions: repetitions,
    next: dayKey(new Date(today.getTime() + interval * DAY_MS)),
  }
}

export const expiresAt = (a: Schedule, today: Date) => a.next <= dayKey(today)
