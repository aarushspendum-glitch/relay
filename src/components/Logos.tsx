import type { ReactNode } from 'react'
import type { ProviderId } from '../../shared/types'

export function RelayLogo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="9" fill="#7b56e9" />
      <path d="M16 6.4 25.2 11.2 16 16 6.8 11.2 16 6.4Z" fill="#d7ccff" />
      <path d="M16 12.2 25.2 17 16 21.8 6.8 17 16 12.2Z" fill="#b9a6ff" />
      <path d="M16 18 25.2 22.8 16 27.6 6.8 22.8 16 18Z" fill="#f4f0ff" />
    </svg>
  )
}

export function RelayMark({ size = 72 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 88 88" aria-hidden>
      <defs>
        <linearGradient id="relayMark" x1="18" y1="8" x2="74" y2="82" gradientUnits="userSpaceOnUse">
          <stop stopColor="#b9a6ff" />
          <stop offset="1" stopColor="#7b56e9" />
        </linearGradient>
      </defs>
      <rect width="88" height="88" rx="24" fill="url(#relayMark)" />
      <path d="M44 18 68 30.5 44 43 20 30.5 44 18Z" fill="#efeaff" />
      <path d="M44 33.5 68 46 44 58.5 20 46 44 33.5Z" fill="#d9ceff" />
      <path d="M44 49 68 61.5 44 74 20 61.5 44 49Z" fill="#ffffff" />
    </svg>
  )
}

function Tile({
  size,
  bg,
  glow,
  children
}: {
  size: number
  bg: string
  glow: string
  children: ReactNode
}) {
  return (
    <span
      className="provider-tile"
      style={{
        width: size,
        height: size,
        background: bg,
        boxShadow: `0 0 18px ${glow}`
      }}
    >
      {children}
    </span>
  )
}

export function ProviderLogo({
  id,
  size = 28,
  grokBot = false
}: {
  id: ProviderId
  size?: number
  grokBot?: boolean
}) {
  const icon = Math.round(size * 0.62)
  if (id === 'chatgpt') {
    return (
      <Tile size={size} bg="#15282d" glow="rgba(89, 216, 177, 0.28)">
        <svg width={icon} height={icon} viewBox="0 0 32 32" aria-hidden>
          <path
            d="M21.8 13.2c.2-1.7-.7-3.3-2.2-4a4.4 4.4 0 0 0-4.7.5 4.4 4.4 0 0 0-4.3 1.6 4.4 4.4 0 0 0-.4 4.7 4.4 4.4 0 0 0 2.2 4c-.2 1.7.7 3.3 2.2 4a4.4 4.4 0 0 0 4.7-.5 4.4 4.4 0 0 0 4.3-1.6 4.4 4.4 0 0 0 .4-4.7 4.4 4.4 0 0 0-2.2-4Z"
            fill="none"
            stroke="#59d8b1"
            strokeWidth="1.8"
          />
          <path d="M16 11.2 19.6 13.2v4L16 19.2l-3.6-2v-4L16 11.2Z" fill="#59d8b1" />
        </svg>
      </Tile>
    )
  }
  if (id === 'claude') {
    return (
      <Tile size={size} bg="#2e1f25" glow="rgba(245, 145, 105, 0.28)">
        <svg width={icon} height={icon} viewBox="0 0 32 32" aria-hidden>
          <path
            d="M16 5.6c.5 3.8 1.4 6 2.7 7.3 1.3 1.3 3.5 2.2 7.3 2.7-3.8.5-6 1.4-7.3 2.7-1.3 1.3-2.2 3.5-2.7 7.3-.5-3.8-1.4-6-2.7-7.3-1.3-1.3-3.5-2.2-7.3-2.7 3.8-.5 6-1.4 7.3-2.7 1.3-1.3 2.2-3.5 2.7-7.3Z"
            fill="#f59169"
          />
        </svg>
      </Tile>
    )
  }
  if (grokBot) {
    return (
      <Tile size={size} bg="#172d42" glow="rgba(137, 211, 255, 0.28)">
        <svg width={icon} height={icon} viewBox="0 0 32 32" aria-hidden>
          <rect x="7" y="10" width="18" height="14" rx="5" fill="#89d3ff" />
          <circle cx="13" cy="17" r="1.7" fill="#172d42" />
          <circle cx="19" cy="17" r="1.7" fill="#172d42" />
          <path d="M16 6.5v3.2" stroke="#89d3ff" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="16" cy="5.6" r="1.5" fill="#89d3ff" />
          <path d="M11 24.2h10" stroke="#89d3ff" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </Tile>
    )
  }
  return (
    <Tile size={size} bg="#1c1d24" glow="rgba(255, 255, 255, 0.12)">
      <svg width={icon} height={icon} viewBox="0 0 32 32" aria-hidden>
        <path d="M8.2 23.4 16 8.4l7.8 15h-3.4L16 13.8l-4.4 9.6H8.2Z" fill="#f5f4fc" />
        <path d="M18.7 23.4h4.9L21.2 18l-2.5 5.4Z" fill="#f5f4fc" />
      </svg>
    </Tile>
  )
}
