import { describe, expect, it } from 'vitest'
import { winswXml } from '../../scripts/service/winsw.ts'

describe('winswXml', () => {
  const xml = winswXml({ root: 'C:\proj\lousAI & co', node: 'C:\Program Files\nodejs\node.exe' })

  it('runs the built server in keepalive mode from the project folder', () => {
    expect(xml).toContain('<executable>C:\Program Files\nodejs\node.exe</executable>')
    expect(xml).toContain('<arguments>dist\server.js</arguments>')
    expect(xml).toContain('<workingdirectory>C:\proj\lousAI &amp; co</workingdirectory>')
    expect(xml).toContain('<env name="LOUSA_KEEPALIVE" value="1"/>')
  })

  it('starts at boot and restarts on failure', () => {
    expect(xml).toContain('<startmode>Automatic</startmode>')
    expect(xml).toContain('<onfailure action="restart" delay="2 sec"/>')
  })
})
