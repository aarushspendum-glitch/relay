import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import JSZip from 'jszip'

const root = join(__dirname, '..')

describe('chrome extension manifest and packaging', () => {
  it('declares a Manifest V3 extension with provider scripts and Relay icons', () => {
    const manifest = JSON.parse(readFileSync(join(root, 'chrome-extension/manifest.json'), 'utf8')) as {
      manifest_version: number
      background: { service_worker: string }
      action: { default_popup: string }
      content_scripts: Array<{ js: string[]; matches: string[] }>
      icons: Record<string, string>
    }
    expect(manifest.manifest_version).toBe(3)
    expect(manifest.background.service_worker).toBe('service-worker.js')
    expect(manifest.action.default_popup).toBe('popup.html')
    expect(manifest.content_scripts.some((entry) => entry.js.includes('relay-bridge.js'))).toBe(true)
    expect(manifest.content_scripts.some((entry) => entry.matches.includes('https://*/*') || entry.matches.includes('http://*/*'))).toBe(
      false
    )
    expect(manifest.content_scripts.some((entry) => entry.matches.some((match) => match.includes('localhost')))).toBe(true)
    expect(manifest.content_scripts.some((entry) => entry.matches.some((match) => match.includes('chatgpt.com')))).toBe(
      true
    )
    expect(manifest.content_scripts.some((entry) => entry.matches.some((match) => match.includes('claude.ai')))).toBe(true)
    expect(manifest.content_scripts.some((entry) => entry.matches.some((match) => match.includes('grok.com')))).toBe(true)
    expect(existsSync(join(root, 'chrome-extension', manifest.icons['128']))).toBe(true)
    expect(existsSync(join(root, 'chrome-extension/popup.html'))).toBe(true)
  })

  it('builds a zip that contains the unpacked extension files', async () => {
    const result = spawnSync('node', ['scripts/build-extension.mjs'], { cwd: root, encoding: 'utf8' })
    expect(result.status).toBe(0)
    const zipPath = join(root, 'public/relay-chrome-extension.zip')
    expect(existsSync(zipPath)).toBe(true)
    const zip = await JSZip.loadAsync(readFileSync(zipPath))
    expect(zip.file('manifest.json')).toBeTruthy()
    expect(zip.file('service-worker.js')).toBeTruthy()
    expect(zip.file('relay-bridge.js')).toBeTruthy()
    expect(zip.file('origins.js')).toBeTruthy()
    expect(zip.file('popup.html')).toBeTruthy()
    expect(zip.file('providers/common.js')).toBeTruthy()
    expect(zip.file('icons/icon-128.png')).toBeTruthy()
  })
})
