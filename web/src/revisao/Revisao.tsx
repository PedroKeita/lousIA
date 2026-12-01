import { useCallback, useEffect, useState } from 'react'
import { z } from 'zod'

const CardSchema = z.object({ id: z.string(), frente: z.string(), verso: z.string(), origem: z.string(), aula: z.string() })
const HojeSchema = z.object({ cards: z.array(CardSchema) })
type Card = z.infer<typeof CardSchema>
type Resposta = 'errei' | 'dificil' | 'facil'

const ATUALIZAR_MS = 60_000

async function buscarHoje(): Promise<Card[]> {
  const res = await fetch('/api/flashcards/hoje')
  if (!res.ok) throw new Error(`servidor respondeu ${res.status}`)
  return HojeSchema.parse(await res.json()).cards
}

async function enviarResposta(id: string, resposta: Resposta): Promise<void> {
  const res = await fetch(`/api/flashcards/${id}/resposta`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resposta }),
  })
  if (!res.ok) throw new Error(`servidor respondeu ${res.status}`)
}

/** Botão "Revisar (N)" + painel com os flashcards que vencem hoje (SM-2 no servidor). */
export function Revisao() {
  const [cards, setCards] = useState<Card[]>([])
  const [aberta, setAberta] = useState(false)
  const [virado, setVirado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const atualizar = useCallback(() => {
    buscarHoje()
      .then((c) => {
        setCards(c)
        setErro(null)
      })
      .catch((e: unknown) => setErro(e instanceof Error ? e.message : 'erro ao buscar os cards'))
  }, [])

  useEffect(() => {
    atualizar()
    const timer = setInterval(atualizar, ATUALIZAR_MS)
    return () => clearInterval(timer)
  }, [atualizar])

  const atual = cards[0]

  const responder = async (resposta: Resposta) => {
    if (!atual || enviando) return
    setEnviando(true)
    try {
      await enviarResposta(atual.id, resposta)
      setCards((c) => c.slice(1))
      setVirado(false)
      setErro(null)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'não consegui salvar a resposta')
    } finally {
      setEnviando(false)
    }
  }

  const abrir = () => {
    atualizar()
    setVirado(false)
    setAberta(true)
  }

  return (
    <>
      <button type="button" className="revisar-botao" onClick={abrir} aria-haspopup="dialog">
        Revisar{cards.length ? ` (${cards.length})` : ''}
      </button>
      {aberta && (
        <div className="revisao-fundo" onClick={() => setAberta(false)}>
          <div className="revisao" role="dialog" aria-modal="true" aria-label="Revisão de flashcards" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="revisao-fechar" onClick={() => setAberta(false)} aria-label="Fechar">
              ×
            </button>
            {erro && <p className="revisao-erro">Erro: {erro}</p>}
            {!atual ? (
              <div className="revisao-vazia">
                <p>Nada para revisar hoje. 🎉</p>
                <a href="/api/flashcards.csv" download>
                  Exportar todos para o Anki (CSV)
                </a>
              </div>
            ) : (
              <>
                <p className="revisao-meta">
                  {cards.length} para hoje · {atual.aula}
                </p>
                <p className="revisao-frente">{atual.frente}</p>
                {virado ? (
                  <>
                    <p className="revisao-verso">{atual.verso}</p>
                    <div className="revisao-notas">
                      <button type="button" className="nota errei" disabled={enviando} onClick={() => void responder('errei')}>
                        Errei
                      </button>
                      <button type="button" className="nota dificil" disabled={enviando} onClick={() => void responder('dificil')}>
                        Difícil
                      </button>
                      <button type="button" className="nota facil" disabled={enviando} onClick={() => void responder('facil')}>
                        Fácil
                      </button>
                    </div>
                  </>
                ) : (
                  <button type="button" className="revisao-mostrar" onClick={() => setVirado(true)}>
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
