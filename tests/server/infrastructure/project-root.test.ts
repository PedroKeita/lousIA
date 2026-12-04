import { describe, expect, it } from 'vitest'
import { join } from 'node:path'
import { homeDir, isInstalledPackage } from '../../../server/src/infrastructure/project-root.ts'

describe('homeDir', () => {
  it('uses .lousa-cache inside a clone of the repo', () => {
    expect(isInstalledPackage('/home/ana/code/lousIA')).toBe(false)
    expect(homeDir('/home/ana/code/lousIA', '/home/ana')).toBe(join('/home/ana/code/lousIA', '.lousa-cache'))
  })

  it('uses ~/.lousia when installed as a package, so updates keep the data', () => {
    const root = String.raw`C:\Users\ana\AppData\Roaming\npm\node_modules\lousia`
    expect(isInstalledPackage(root)).toBe(true)
    expect(homeDir(root, String.raw`C:\Users\ana`)).toBe(join(String.raw`C:\Users\ana`, '.lousia'))
  })
})
