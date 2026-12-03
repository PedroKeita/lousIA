import { describe, expect, it } from 'vitest'
import { diagnose, report, type Facts } from '../../scripts/doctor.ts'

const healthy: Facts = {
  nodeVersion: 'v22.12.0',
  hasNodeModules: true,
  hasServerBuild: true,
  hasPageBuild: true,
  envFile: 'missing',
  port: 5175,
  health: { kind: 'lousia', version: '0.2.0' },
  obsidian: null,
  imageFolders: [],
}

const statuses = (f: Facts) => diagnose(f).map((c) => c.status)

describe('diagnose', () => {
  it('a ready machine passes every check', () => {
    expect(statuses(healthy).every((s) => s === 'ok')).toBe(true)
  })

  it('an old Node, no install and no build fail with a fix', () => {
    const checks = diagnose({ ...healthy, nodeVersion: 'v20.11.0', hasNodeModules: false, hasPageBuild: false })
    const failed = checks.filter((c) => c.status === 'fail')
    expect(failed.map((c) => c.hint)).toEqual(['instale o Node.js 22 ou mais novo (veja .nvmrc)', 'rode npm install', 'rode npm run build'])
  })

  it('a free port only warns (Claude may start the server); a port taken by something else fails', () => {
    expect(diagnose({ ...healthy, health: { kind: 'free' } }).find((c) => c.label.includes('5175'))?.status).toBe('warn')
    expect(diagnose({ ...healthy, health: { kind: 'other' } }).find((c) => c.label.includes('5175'))?.status).toBe('fail')
  })

  it('checks the Obsidian vault and the image folders that are configured', () => {
    const checks = diagnose({
      ...healthy,
      envFile: 'invalid',
      obsidian: { path: '/notes', exists: false },
      imageFolders: [
        { path: '/img/a', exists: true },
        { path: '/img/b', exists: false },
      ],
    })
    expect(checks.filter((c) => c.status !== 'ok').map((c) => c.label)).toEqual([
      '.env',
      'cofre do Obsidian não encontrado: /notes',
      'pasta de imagens não encontrada: /img/b',
    ])
  })
})

describe('report', () => {
  it('prints one line per check, with the hint below', () => {
    expect(
      report([
        { status: 'ok', label: 'a' },
        { status: 'fail', label: 'b', hint: 'fix b' },
      ]),
    ).toBe('✔ a\n✘ b\n    → fix b')
  })
})
