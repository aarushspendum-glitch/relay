import type { ProviderId } from '../../shared/types'
import { CLAUDE_MARK_PATH, GROK_MARK_PATH, OPENAI_MARK_PATH } from './providerMarks'

export function RelayLogo({ size = 18 }: { size?: number }) {
  return (
    <svg className="relay-logo" width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect x="1.4" y="7.6" width="13.4" height="10.8" rx="3.3" className="relay-logo-sage" />
      <path d="M4.1 18.1 V23.6 L8.7 18.1 Z" className="relay-logo-sage" />
      <rect x="17.2" y="7.6" width="13.4" height="10.8" rx="3.3" className="relay-logo-terra" />
      <path d="M27.9 18.1 V23.6 L23.3 18.1 Z" className="relay-logo-terra" />
      <rect x="8.5" y="10.8" width="15" height="11.4" rx="3.4" className="relay-logo-center" />
      <path d="M13.5 21.9 L16 26.6 L18.5 21.9 Z" className="relay-logo-center" />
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
