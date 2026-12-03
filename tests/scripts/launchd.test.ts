import { describe, expect, it } from 'vitest'
import { launchdPlist } from '../../scripts/service/launchd.ts'

describe('launchdPlist', () => {
  it('runs the built server at login and restarts it when it crashes', () => {
    const plist = launchdPlist({ root: '/Users/ana/lousAI', node: '/opt/homebrew/bin/node' })
    expect(plist).toContain('<key>Label</key><string>dev.lousia.server</string>')
    expect(plist).toContain('<array><string>/opt/homebrew/bin/node</string><string>dist/server.js</string></array>')
    expect(plist).toContain('<key>WorkingDirectory</key><string>/Users/ana/lousAI</string>')
    expect(plist).toContain('<key>LOUSA_KEEPALIVE</key><string>1</string>')
    expect(plist).toContain('<key>RunAtLoad</key><true/>')
    expect(plist).toContain('<key>SuccessfulExit</key><false/>')
  })

  it('escapes XML in paths (spaces need nothing special)', () => {
    const plist = launchdPlist({ root: '/Users/ana/R&D <lousa>', node: '/usr/local/bin/node' })
    expect(plist).toContain('<string>/Users/ana/R&amp;D &lt;lousa&gt;</string>')
  })
})
