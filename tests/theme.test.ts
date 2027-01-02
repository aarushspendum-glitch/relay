import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { RelayStore } from '../electron/db/store'
import { nextLightTheme, themeName } from '../shared/theme'

const dirs: string[] = []
const stores: RelayStore[] = []

afterEach(() => {
  while (stores.length) stores.pop()?.close()
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true })
})

describe('display mode switcher', () => {
  it('toggles cleanly between light and dark', () => {
    expect(nextLightTheme(false)).toBe(true)
    expect(nextLightTheme(true)).toBe(false)
    expect(themeName(false)).toBe('dark')
    expect(themeName(true)).toBe('light')
  })

  it('persists the light theme across store restarts', () => {
    const dir = mkdtempSync(join(tmpdir(), 'relay-theme-'))
    dirs.push(dir)
    const filename = join(dir, 'relay.db')
    const first = new RelayStore(filename)
    stores.push(first)
    expect(first.getSettings().lightTheme).toBe(false)
    expect(first.updateSettings({ lightTheme: true }).lightTheme).toBe(true)
    first.close()
    stores.pop()

    const second = new RelayStore(filename)
    stores.push(second)
    expect(second.getSettings().lightTheme).toBe(true)
    expect(second.updateSettings({ lightTheme: nextLightTheme(true) }).lightTheme).toBe(false)
  })
})
