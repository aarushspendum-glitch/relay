import type { ProviderId } from '../../shared/types'

export function RelayLogo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="9" fill="#8b7cff" />
      <path d="M8 11.5c0-1.4 1.1-2.5 2.5-2.5h7c1.4 0 2.5 1.1 2.5 2.5v4c0 1.4-1.1 2.5-2.5 2.5H14l-3.2 2.6c-.5.4-1.3 0-1.3-.6V18H10.5C9.1 18 8 16.9 8 15.5v-4Z" fill="#0b0c10" />
      <path d="M14 16.5c0-1.4 1.1-2.5 2.5-2.5h7c1.4 0 2.5 1.1 2.5 2.5v4c0 1.4-1.1 2.5-2.5 2.5H22v1.4c0 .6-.8 1-1.3.6L17.5 23h-1c-1.4 0-2.5-1.1-2.5-2.5v-4Z" fill="#5eead4" />
    </svg>
  )
}

export function ProviderLogo({ id, size = 16 }: { id: ProviderId; size?: number }) {
  if (id === 'chatgpt') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
        <circle cx="16" cy="16" r="15" fill="#10a37f" />
        <path d="M16 7.2 22.8 11v10L16 24.8 9.2 21V11L16 7.2Z" fill="none" stroke="#06281f" strokeWidth="1.8" />
        <path d="M16 11.2 20.2 13.6v4.8L16 20.8l-4.2-2.4v-4.8L16 11.2Z" fill="#eafff8" />
      </svg>
    )
  }
  if (id === 'claude') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="9" fill="#d97757" />
        <path d="M16 6.5 18.2 13l6.8.2-5.4 4.2 1.9 6.6L16 20.4 10.5 24l1.9-6.6L7 13.2 13.8 13 16 6.5Z" fill="#fff4ee" />
      </svg>
    )
  }
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="9" fill="#111318" stroke="#e8eaed" />
      <path d="M9 22 16 8l7 14h-3.1L16 13.2 12.1 22H9Z" fill="#e8eaed" />
      <circle cx="16" cy="23.2" r="1.5" fill="#e8eaed" />
    </svg>
  )
}
