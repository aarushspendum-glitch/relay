import { useState } from 'react'
import { normalizePairingCode } from '../../shared/bridge-protocol'

export function PairDesktopCard({
  compact = false,
  error,
  onPair
}: {
  compact?: boolean
  error?: string | null
  onPair: (code: string) => Promise<void>
}) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [localError, setLocalError] = useState('')

  async function submit() {
    const next = normalizePairingCode(code)
    if (next.length !== 6) {
      setLocalError('Enter the 6-character code from your computer')
      return
    }
    setBusy(true)
    setLocalError('')
    try {
      await onPair(next)
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={`pair-card ${compact ? 'compact' : ''}`} aria-live="polite">
      <div className="pair-card-head">
        <div>
          <strong>Pair with your computer</strong>
          <p>
            Open Relay on your Mac app or Chrome, choose Connect Phone, then enter the 6-character code or scan the QR
            link. Prompts run through the accounts already signed in there, with no extra API fees.
          </p>
        </div>
      </div>
      <label className="field">
        Pairing code
        <input
          value={code}
          onChange={(event) => setCode(event.target.value.toUpperCase())}
          inputMode="text"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          maxLength={8}
          placeholder="ABC123"
          aria-label="Pairing code"
        />
      </label>
      {(localError || error) && <p className="pair-error">{localError || error}</p>}
      <button type="button" className="primary" disabled={busy} onClick={() => void submit()}>
        {busy ? 'Pairing…' : 'Pair Desktop'}
      </button>
    </section>
  )
}
