import { useState } from 'react'
import type { RemoteRelayStatus } from '../../shared/web-types'

export function ConnectPhoneCard({
  status,
  compact = false,
  onStart,
  onStop,
  onRefresh
}: {
  status: RemoteRelayStatus
  compact?: boolean
  onStart: (serverUrl: string) => Promise<void>
  onStop: () => Promise<void>
  onRefresh: () => Promise<void>
}) {
  const [serverUrl, setServerUrl] = useState(status.serverUrl)
  const qr = status.pairingUrl
    ? `${status.serverUrl}/api/bridge/qr.svg?text=${encodeURIComponent(status.pairingUrl)}`
    : ''

  return (
    <section className={`pair-card ${compact ? 'compact' : ''}`}>
      <div className="pair-card-head">
        <div>
          <strong>{status.hosting ? 'Phone pairing is on' : 'Connect Phone'}</strong>
          <p>
            Keep Relay open on this computer. Your phone can send ChatGPT, Claude, and Grok prompts through this session
            at no extra API cost.
          </p>
        </div>
        <span className={`extension-pill ${status.hosting ? 'on' : ''}`}>
          {status.hosting ? (status.paired ? 'Phone connected' : 'Waiting for phone') : 'Off'}
        </span>
      </div>
      <label className="field">
        Relay server URL
        <input value={serverUrl} onChange={(event) => setServerUrl(event.target.value)} placeholder="https://your-relay-app" />
      </label>
      {status.hosting && status.pairingCode && (
        <div className="pair-host-ready">
          <div className="pair-code" aria-label="Pairing code">
            {status.pairingCode}
          </div>
          {qr && <img className="pair-qr" src={qr} alt="Pairing QR code" width={196} height={196} />}
          {status.pairingUrl && (
            <p className="muted">
              One-tap link: <a href={status.pairingUrl}>{status.pairingUrl}</a>
            </p>
          )}
        </div>
      )}
      {status.error && <p className="pair-error">{status.error}</p>}
      <div className="pair-actions">
        {status.hosting ? (
          <>
            <button type="button" className="ghost" onClick={() => void onRefresh()}>
              New code
            </button>
            <button type="button" className="ghost" onClick={() => void onStop()}>
              Disconnect phone
            </button>
          </>
        ) : (
          <button type="button" className="primary" onClick={() => void onStart(serverUrl)}>
            Connect Phone
          </button>
        )}
      </div>
    </section>
  )
}
