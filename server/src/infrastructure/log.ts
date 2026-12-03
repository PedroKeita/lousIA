/**
 * Logs ALWAYS go to stderr: on the stdio transport, stdout is the MCP protocol channel.
 */
export function log(...args: unknown[]): void {
  process.stderr.write(`[lousia] ${args.map((a) => (a instanceof Error ? (a.stack ?? a.message) : String(a))).join(' ')}\n`)
}

/** Safety net: any accidental console.log (ours or from dependencies) goes to stderr. */
export function protectStdout(): void {
  console.log = (...args: unknown[]) => log(...args)
  console.info = (...args: unknown[]) => log(...args)
  console.debug = (...args: unknown[]) => log(...args)
}
