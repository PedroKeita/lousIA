import { describe, expect, it } from 'vitest'
import { systemdUnit } from '../../scripts/service/systemd.ts'

describe('systemdUnit', () => {
  it('runs the built server as a user service that restarts on failure', () => {
    const unit = systemdUnit({ root: '/home/ana/projetos/lousAI', node: '/usr/bin/node' })
    expect(unit).toContain('WorkingDirectory=/home/ana/projetos/lousAI')
    expect(unit).toContain('ExecStart=/usr/bin/node dist/server.js')
    expect(unit).toContain('Environment=LOUSA_KEEPALIVE=1')
    expect(unit).toContain('Restart=on-failure')
    expect(unit).toContain('WantedBy=default.target')
  })

  it('quotes paths with spaces', () => {
    const unit = systemdUnit({ root: '/home/ana/meus projetos/lousAI', node: '/opt/node 22/bin/node' })
    expect(unit).toContain('WorkingDirectory="/home/ana/meus projetos/lousAI"')
    expect(unit).toContain('ExecStart="/opt/node 22/bin/node" dist/server.js')
  })

  it('doubles % and $ so systemd keeps them literal', () => {
    const unit = systemdUnit({ root: '/home/ana/50%/$HOME', node: '/usr/bin/node' })
    expect(unit).toContain('WorkingDirectory=/home/ana/50%%/$$HOME')
  })
})
