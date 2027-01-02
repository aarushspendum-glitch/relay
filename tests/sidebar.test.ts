import { describe, expect, it } from 'vitest'
import { SIDEBAR_DEFAULT, readSidebarWidth } from '../src/sidebar'

function memoryStorage(value: string | null) {
  return {
    getItem(key: string) {
      return key === 'relay.sidebarWidth' ? value : null
    }
  }
}

describe('sidebar width', () => {
  it('defaults to 240 when storage is missing or empty', () => {
    expect(SIDEBAR_DEFAULT).toBe(240)
    expect(readSidebarWidth(memoryStorage(null))).toBe(240)
    expect(readSidebarWidth(memoryStorage(''))).toBe(240)
  })

  it('keeps a stored width and clamps values outside the allowed range', () => {
    expect(readSidebarWidth(memoryStorage('240'))).toBe(240)
    expect(readSidebarWidth(memoryStorage('180'))).toBe(208)
    expect(readSidebarWidth(memoryStorage('400'))).toBe(300)
  })
})
