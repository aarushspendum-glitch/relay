import type { ProviderId } from '../../shared/types'
import { CLAUDE_MARK_PATH, GROK_MARK_PATH, OPENAI_MARK_PATH } from './providerMarks'

export function RelayLogo({ size = 18 }: { size?: number }) {
  return (
    <svg className="relay-logo" width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect x="1.6" y="8.6" width="12" height="12" rx="3.4" fill="currentColor" />
      <rect x="11.2" y="13.5" width="9.6" height="2.6" rx="1.3" fill="currentColor" />
      <rect x="18.4" y="8.6" width="12" height="12" rx="3.4" className="relay-logo-accent" />
      <path d="M22.2 11.6 27.1 14.6 22.2 17.6 23.8 14.6Z" className="relay-logo-cut" />
    </svg>
  )
}

export function RelayMark({ size = 56 }: { size?: number }) {
  return <RelayLogo size={size} />
}

function BrandMark({
  path,
  size,
  fill,
  fillRule = 'evenodd'
}: {
  path: string
  size: number
  fill: string
  fillRule?: 'evenodd' | 'nonzero'
}) {
  return (
    <svg
      className="provider-logo"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden
      focusable="false"
      shapeRendering="geometricPrecision"
    >
      <path d={path} fill={fill} fillRule={fillRule} />
    </svg>
  )
}

export function ProviderLogo({
  id,
  size = 18,
  grokBot = false
}: {
  id: ProviderId
  size?: number
  grokBot?: boolean
}) {
  if (id === 'chatgpt') {
    return <BrandMark path={OPENAI_MARK_PATH} size={size} fill="currentColor" />
  }
  if (id === 'claude') {
    return <BrandMark path={CLAUDE_MARK_PATH} size={size} fill="#D97757" fillRule="nonzero" />
  }
  if (grokBot) {
    return (
      <svg className="provider-logo" width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
        <rect x="5" y="8" width="14" height="11" rx="3.5" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="9.4" cy="13.4" r="1.15" fill="currentColor" />
        <circle cx="14.6" cy="13.4" r="1.15" fill="currentColor" />
        <path d="M12 4.4v2.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="12" cy="3.6" r="1.05" fill="currentColor" />
      </svg>
    )
  }
  return <BrandMark path={GROK_MARK_PATH} size={size} fill="currentColor" />
}
