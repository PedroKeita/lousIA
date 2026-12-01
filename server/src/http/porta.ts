import { createServer } from 'node:http'

/** Porta livre escolhida pelo sistema (para testes que sobem servidores reais). */
export async function portaLivreTeste(): Promise<number> {
  const srv = createServer()
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r))
  const porta = (srv.address() as { port: number }).port
  await new Promise<void>((r) => srv.close(() => r()))
  return porta
}
