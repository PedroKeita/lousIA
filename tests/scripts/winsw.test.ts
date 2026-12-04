import { describe, expect, it } from 'vitest'
import { sha256, winswXml, WINSW_SHA256 } from '../../scripts/service/winsw.ts'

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

describe('WinSW download check', () => {
  it('pins a SHA-256 and hashes bytes the same way sha256sum does', () => {
    expect(WINSW_SHA256).toMatch(/^[a-f0-9]{64}$/)
    expect(sha256(new TextEncoder().encode('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })
})
