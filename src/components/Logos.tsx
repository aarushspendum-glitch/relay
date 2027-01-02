import type { ReactNode } from 'react'
import type { ProviderId } from '../../shared/types'
import { CLAUDE_MARK_PATH, GROK_MARK_PATH, OPENAI_MARK_PATH } from './providerMarks'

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
  brand,
  children
}: {
  size: number
  brand: 'chatgpt' | 'claude' | 'grok'
  children: ReactNode
}) {
  return (
    <span
      className={`provider-tile ${brand}`}
      style={{
        width: size,
        height: size,
        borderRadius: Math.max(7, Math.round(size * 0.28))
      }}
    >
      {children}
    </span>
  )
}

function BrandMark({
  path,
  size,
  fillRule = 'evenodd'
}: {
  path: string
  size: number
  fillRule?: 'evenodd' | 'nonzero'
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden
      focusable="false"
      shapeRendering="geometricPrecision"
    >
      <path d={path} fill="currentColor" fillRule={fillRule} />
    </svg>
  )
}

export function ProviderLogo({
  id,
  size = 28
}: {
  id: ProviderId
  size?: number
  grokBot?: boolean
}) {
  const icon = Math.max(12, Math.round(size * 0.68))
  if (id === 'chatgpt') {
    return (
      <Tile size={size} brand="chatgpt">
        <BrandMark path={OPENAI_MARK_PATH} size={icon} />
      </Tile>
    )
  }
  if (id === 'claude') {
    return (
      <Tile size={size} brand="claude">
        <BrandMark path={CLAUDE_MARK_PATH} size={icon} fillRule="nonzero" />
      </Tile>
    )
  }
  return (
    <Tile size={size} brand="grok">
      <BrandMark path={GROK_MARK_PATH} size={icon} />
    </Tile>
  )
}
