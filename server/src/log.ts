/**
 * Logs SEMPRE em stderr: no transporte stdio, stdout é o canal do protocolo MCP.
 */
export function log(...args: unknown[]): void {
  process.stderr.write(`[lousia] ${args.map((a) => (a instanceof Error ? (a.stack ?? a.message) : String(a))).join(' ')}\n`)
}

/** Rede de segurança: qualquer console.log acidental (nosso ou de dependências) vai para stderr. */
export function protectStdout(): void {
  console.log = (...args: unknown[]) => log(...args)
  console.info = (...args: unknown[]) => log(...args)
  console.debug = (...args: unknown[]) => log(...args)
}
