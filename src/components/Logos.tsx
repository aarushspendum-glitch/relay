import type { ProviderId } from '../../shared/types'

export function RelayLogo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="10" fill="#ececec" />
      <path
        d="M8.2 11.2c0-1.5 1.2-2.7 2.7-2.7h6.4c1.5 0 2.7 1.2 2.7 2.7v3.8c0 1.5-1.2 2.7-2.7 2.7h-3.1l-3.1 2.4c-.5.4-1.2 0-1.2-.6v-1.8h-.1c-1.5 0-2.6-1.2-2.6-2.7v-3.8Z"
        fill="#171717"
      />
      <path
        d="M14.2 16.6c0-1.5 1.2-2.7 2.7-2.7h6.4c1.5 0 2.7 1.2 2.7 2.7v3.8c0 1.5-1.2 2.7-2.7 2.7h-1.1v1.7c0 .6-.7 1-1.2.6l-3-2.3h-1.1c-1.5 0-2.7-1.2-2.7-2.7v-3.8Z"
        fill="#10a37f"
      />
    </svg>
  )
}

export function ProviderLogo({ id, size = 18 }: { id: ProviderId; size?: number }) {
  if (id === 'chatgpt') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
        <circle cx="16" cy="16" r="16" fill="#10a37f" />
        <path
          d="M21.7 13.1c.2-1.6-.6-3.2-2.1-3.9a4.3 4.3 0 0 0-4.6.5 4.3 4.3 0 0 0-4.2 1.5 4.3 4.3 0 0 0-.4 4.6 4.3 4.3 0 0 0 2.1 3.9c-.2 1.6.6 3.2 2.1 3.9a4.3 4.3 0 0 0 4.6-.5 4.3 4.3 0 0 0 4.2-1.5 4.3 4.3 0 0 0 .4-4.6 4.3 4.3 0 0 0-2.1-3.9Z"
          fill="none"
          stroke="#fff"
          strokeWidth="1.6"
        />
        <path d="M16 11.4 19.4 13.3v3.9L16 19.1l-3.4-1.9v-3.9L16 11.4Z" fill="#fff" />
      </svg>
    )
  }
  if (id === 'claude') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="10" fill="#d97757" />
        <path
          d="M16 6.4c.4 3.4 1.2 5.4 2.4 6.6 1.2 1.2 3.2 2 6.6 2.4-3.4.4-5.4 1.2-6.6 2.4-1.2 1.2-2 3.2-2.4 6.6-.4-3.4-1.2-5.4-2.4-6.6-1.2-1.2-3.2-2-6.6-2.4 3.4-.4 5.4-1.2 6.6-2.4 1.2-1.2 2-3.2 2.4-6.6Z"
          fill="#fff7f2"
        />
      </svg>
    )
  }
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="10" fill="#0d0d0d" />
      <path d="M8.4 23.2 16 8.6l7.6 14.6h-3.3L16 13.8l-4.3 9.4H8.4Z" fill="#f4f4f4" />
      <path d="M18.8 23.2h4.8L21.2 18l-2.4 5.2Z" fill="#f4f4f4" />
    </svg>
  )
}
