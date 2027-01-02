import { randomBytes, timingSafeEqual } from 'node:crypto'
import { PAIRING_ALPHABET, PAIRING_CODE_LENGTH } from '../shared/bridge-protocol.ts'

export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString('hex')
}

export function generatePairingCode(random: (size: number) => Buffer = randomBytes): string {
  const alphabet = PAIRING_ALPHABET
  let code = ''
  while (code.length < PAIRING_CODE_LENGTH) {
    const buf = random(PAIRING_CODE_LENGTH)
    for (const value of buf) {
      if (code.length >= PAIRING_CODE_LENGTH) break
      if (value >= 256 - (256 % alphabet.length)) continue
      code += alphabet[value % alphabet.length]
    }
  }
  return code
}

export function tokensEqual(left: string, right: string): boolean {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}
