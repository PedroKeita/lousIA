import { useCallback, useEffect, useState } from 'react'
import { z } from 'zod'

const CardSchema = z.object({ id: z.string(), frente: z.string(), verso: z.string(), origem: z.string(), aula: z.string() })
const TodaySchema = z.object({ cards: z.array(CardSchema) })
type Card = z.infer<typeof CardSchema>
type Answer = 'errei' | 'dificil' | 'facil'

const REFRESH_MS = 60_000

async function fetchToday(): Promise<Card[]> {
  const res = await fetch('/api/flashcards/hoje')
  if (!res.ok) throw new Error(`servidor respondeu ${res.status}`)
  return TodaySchema.parse(await res.json()).cards
}

async function sendAnswer(id: string, answer: Answer): Promise<void> {
  const res = await fetch(`/api/flashcards/${id}/resposta`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resposta: answer }),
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
      setError(e instanceof Error ? e.message : 'não consegui salvar a resposta')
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
        Revisar{cards.length ? ` (${cards.length})` : ''}
      </button>
      {open && (
        <div className="revisao-fundo" onClick={() => setOpen(false)}>
          <div className="revisao" role="dialog" aria-modal="true" aria-label="Revisão de flashcards" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="revisao-fechar" onClick={() => setOpen(false)} aria-label="Fechar">
              ×
            </button>
            {error && <p className="revisao-erro">Erro: {error}</p>}
            {!current ? (
              <div className="revisao-vazia">
                <p>Nada para revisar hoje. 🎉</p>
                <a href="/api/flashcards.csv" download>
                  Exportar todos para o Anki (CSV)
                </a>
              </div>
            ) : (
              <>
                <p className="revisao-meta">
                  {cards.length} para hoje · {current.aula}
                </p>
                <p className="revisao-frente">{current.frente}</p>
                {flipped ? (
                  <>
                    <p className="revisao-verso">{current.verso}</p>
                    <div className="revisao-notas">
                      <button type="button" className="nota errei" disabled={sending} onClick={() => void reply('errei')}>
                        Errei
                      </button>
                      <button type="button" className="nota dificil" disabled={sending} onClick={() => void reply('dificil')}>
                        Difícil
                      </button>
                      <button type="button" className="nota facil" disabled={sending} onClick={() => void reply('facil')}>
                        Fácil
                      </button>
                    </div>
                  </>
                ) : (
                  <button type="button" className="revisao-mostrar" onClick={() => setFlipped(true)}>
                    Mostrar resposta
                  </button>
                )}
                <a className="revisao-exportar" href="/api/flashcards.csv" download>
                  Exportar para o Anki (CSV)
                </a>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}
