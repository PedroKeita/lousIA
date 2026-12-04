import { useCallback, useEffect, useState } from 'react'
import { z } from 'zod'
import { UI_TEXT } from '../app/i18n.ts'

const CardSchema = z.object({ id: z.string(), front: z.string(), back: z.string(), source: z.string(), lesson: z.string() })
const TodaySchema = z.object({ cards: z.array(CardSchema) })
type Card = z.infer<typeof CardSchema>
type Answer = 'missed' | 'hard' | 'easy'

const REFRESH_MS = 60_000

async function fetchToday(): Promise<Card[]> {
  const res = await fetch('/api/flashcards/today')
  if (!res.ok) throw new Error(`servidor respondeu ${res.status}`)
  return TodaySchema.parse(await res.json()).cards
}

async function sendAnswer(id: string, answer: Answer): Promise<void> {
  const res = await fetch(`/api/flashcards/${id}/answer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ answer: answer }),
  })
  if (!res.ok) throw new Error(`servidor respondeu ${res.status}`)
}

/** "Revisar (N)" button + panel with the flashcards due today (SM-2 on the server). */
export function Review() {
  const [cards, setCards] = useState<Card[]>([])
  const [open, setOpen] = useState(false)
  const [flipped, setFlipped] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  const refresh = useCallback(() => {
    fetchToday()
      .then((c) => {
        setCards(c)
        setError(null)
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'erro ao buscar os cards'))
  }, [])

  useEffect(() => {
    refresh()
    const timer = setInterval(refresh, REFRESH_MS)
    return () => clearInterval(timer)
  }, [refresh])

  const current = cards[0]

  const reply = async (answer: Answer) => {
    if (!current || sending) return
    setSending(true)
    try {
      await sendAnswer(current.id, answer)
      setCards((c) => c.slice(1))
      setFlipped(false)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : UI_TEXT.saveFailed)
    } finally {
      setSending(false)
    }
  }

  const openReview = () => {
    refresh()
    setFlipped(false)
    setOpen(true)
  }

  return (
    <>
      <button type="button" className="revisar-botao" onClick={openReview} aria-haspopup="dialog">
        {UI_TEXT.review}
        {cards.length ? ` (${cards.length})` : ''}
      </button>
      {open && (
        <div className="revisao-fundo" onClick={() => setOpen(false)}>
          <div className="revisao" role="dialog" aria-modal="true" aria-label={UI_TEXT.reviewDialog} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="revisao-fechar" onClick={() => setOpen(false)} aria-label={UI_TEXT.close}>
              ×
            </button>
            {error && (
              <p className="revisao-erro">
                {UI_TEXT.error}: {error}
              </p>
            )}
            {!current ? (
              <div className="revisao-vazia">
                <p>{UI_TEXT.nothingToReview}</p>
                <a href="/api/flashcards.csv" download>
                  {UI_TEXT.exportAll}
                </a>
              </div>
            ) : (
              <>
                <p className="revisao-meta">
                  {cards.length} {UI_TEXT.dueToday} · {current.lesson}
                </p>
                <p className="revisao-frente">{current.front}</p>
                {flipped ? (
                  <>
                    <p className="revisao-verso">{current.back}</p>
                    <div className="revisao-notas">
                      <button type="button" className="nota errei" disabled={sending} onClick={() => void reply('missed')}>
                        {UI_TEXT.missed}
                      </button>
                      <button type="button" className="nota dificil" disabled={sending} onClick={() => void reply('hard')}>
                        {UI_TEXT.hard}
                      </button>
                      <button type="button" className="nota facil" disabled={sending} onClick={() => void reply('easy')}>
                        {UI_TEXT.easy}
                      </button>
                    </div>
                  </>
                ) : (
                  <button type="button" className="revisao-mostrar" onClick={() => setFlipped(true)}>
                    {UI_TEXT.showAnswer}
                  </button>
                )}
                <a className="revisao-exportar" href="/api/flashcards.csv" download>
                  {UI_TEXT.exportAnki}
                </a>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}
