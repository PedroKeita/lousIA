/** Minimal types for pino-roll (the package ships none): only the options LousIA uses. */
declare module 'pino-roll' {
  import type { DestinationStream } from 'pino'
  interface RollOptions {
    file: string
    frequency?: 'daily' | 'hourly' | number
    size?: string
    limit?: { count: number }
    mkdir?: boolean
    dateFormat?: string
    extension?: string
  }
  export default function roll(options: RollOptions): Promise<DestinationStream>
}
