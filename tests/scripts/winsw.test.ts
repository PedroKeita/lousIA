import { describe, expect, it } from 'vitest'
import { winswXml } from '../../scripts/service/winsw.ts'

describe('winswXml', () => {
  const xml = winswXml({ root: String.raw`C:\proj\lousAI & co`, node: String.raw`C:\Program Files\nodejs\node.exe` })

  it('runs the built server in keepalive mode from the project folder', () => {
    expect(xml).toContain(String.raw`<executable>C:\Program Files\nodejs\node.exe</executable>`)
    expect(xml).toContain(String.raw`<arguments>dist\server.js</arguments>`)
    expect(xml).toContain(String.raw`<workingdirectory>C:\proj\lousAI &amp; co</workingdirectory>`)
    expect(xml).toContain(String.raw`<logpath>C:\proj\lousAI &amp; co\.lousa-cache\logs\service</logpath>`)
    expect(xml).toContain('<env name="LOUSA_KEEPALIVE" value="1"/>')
  })

  it('starts at boot and restarts on failure', () => {
    expect(xml).toContain('<startmode>Automatic</startmode>')
    expect(xml).toContain('<onfailure action="restart" delay="2 sec"/>')
  })
})

describe('winswXml encoding', () => {
  it('declares UTF-8 so accents in the description are read correctly', () => {
    expect(winswXml({ root: String.raw`C:\a`, node: 'n' }).startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true)
  })
})
