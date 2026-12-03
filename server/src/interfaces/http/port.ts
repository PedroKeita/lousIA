import { createServer } from 'node:http'

/** Free port chosen by the OS (for tests that start real servers). */
export async function freeTestPort(): Promise<number> {
  const srv = createServer()
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r))
  const port = (srv.address() as { port: number }).port
  await new Promise<void>((r) => srv.close(() => r()))
  return port
}
