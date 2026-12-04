/** Settings renamed to English; the older Portuguese names still work so existing setups keep running. */
const LEGACY_NAMES = {
  LOUSA_DATA_DIR: 'LOUSA_DADOS_DIR',
  LOUSA_MODES: 'LOUSA_MODOS',
  LOUSA_ORIGINS: 'LOUSA_ORIGENS',
  LOUSA_IMAGE_DIRS: 'LOUSA_PASTAS_IMAGENS',
} as const

export type SettingName = keyof typeof LEGACY_NAMES

type Env = Readonly<Record<string, string | undefined>>

/** The setting's value (English name first, then the legacy name); empty counts as unset. */
export function readEnv(name: SettingName, env: Env = process.env): string | undefined {
  return env[name] || env[LEGACY_NAMES[name]] || undefined
}
