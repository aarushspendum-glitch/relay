import { PROVIDERS, type ProviderId, type ProviderStatus } from '../../shared/types'
import type { ExtensionConnectionStatus } from '../../shared/web-types'
import { ProviderLogo } from './Logos'
import { displayName, yourAiAction } from '../ui'

export function ExtensionSetupCard({
  status,
  providers,
  compact = false,
  onSignIn,
  onRefresh
}: {
  status: ExtensionConnectionStatus
  providers: ProviderStatus[]
  compact?: boolean
  onSignIn: (provider: ProviderId) => void
  onRefresh: () => void
}) {
  const connected = status.connected
  return (
    <section className={`extension-setup ${compact ? 'compact' : ''}`} aria-live="polite">
      <div className="extension-setup-head">
        <div>
          <strong>{connected ? 'Extension connected' : 'Extension not detected'}</strong>
          <p>
            {connected
              ? 'Relay can use the ChatGPT, Claude, and Grok sessions already signed in to Chrome.'
              : 'Install the Relay Chrome extension to sign in and get live replies. You can still import ZIPs, edit notes, and change settings now.'}
          </p>
        </div>
        <span className={`extension-pill ${connected ? 'on' : ''}`}>
          {connected ? 'Extension connected' : 'Extension not detected'}
        </span>
      </div>

      <div className="extension-providers">
        {PROVIDERS.map((id) => {
          const current = providers.find((item) => item.id === id)?.status ?? 'unknown'
          const action = yourAiAction(current)
          return (
            <div key={id} className="extension-provider">
              <ProviderLogo id={id} size={18} />
              <div>
                <strong>{displayName(id)}</strong>
                <div className="hint">{action === 'connected' ? 'Signed in' : action === 'verify' ? 'Verification needed' : 'Sign in'}</div>
              </div>
              {action === 'connected' ? (
                <span className="connected-pill">Signed in</span>
              ) : (
                <button type="button" className="primary compact" onClick={() => onSignIn(id)} disabled={!connected}>
                  {action === 'verify' ? 'Verify' : 'Sign in'}
                </button>
              )}
            </div>
          )
        })}
      </div>

      {!connected && (
        <div className="extension-install">
          <a className="primary compact" href="/relay-chrome-extension.zip" download="relay-chrome-extension.zip">
            Download Chrome Extension (.zip)
          </a>
          <ol>
            <li>Unzip the download.</li>
            <li>
              Open <code>chrome://extensions</code>.
            </li>
            <li>Turn on Developer mode, then choose Load unpacked and select the unzipped folder.</li>
            <li>If this Relay site is not on localhost, open the Relay extension and choose Connect this Relay site.</li>
          </ol>
        </div>
      )}

      <button type="button" className="ghost compact" onClick={onRefresh}>
        Check connection
      </button>
    </section>
  )
}
