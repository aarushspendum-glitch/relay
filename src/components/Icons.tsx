export function IconPlus() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

export function IconSearch() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
      <circle cx="7" cy="7" r="4.2" stroke="currentColor" strokeWidth="1.5" />
      <path d="m10.2 10.2 3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

export function IconImport() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M8 2.5v7.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="m5.2 7.2 2.8 2.8 2.8-2.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3 12.5h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

export function IconNotes() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M3.5 3.5h9v9h-9z" stroke="currentColor" strokeWidth="1.4" />
      <path d="M5.5 6.2h5M5.5 8.2h5M5.5 10.2h3.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}

export function IconChat() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M3.2 4.2h9.6v6.2H7.1L4.4 12.4V10.4H3.2V4.2Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  )
}

export function IconCloud() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M5.2 12.2h6.1A2.7 2.7 0 0 0 12 6.9a3.4 3.4 0 0 0-6.5-.7A2.5 2.5 0 0 0 5.2 12.2Z"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </svg>
  )
}

export function IconSettings() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M3 5h10M3 8h10M3 11h10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="6" cy="5" r="1.2" fill="currentColor" />
      <circle cx="10.2" cy="8" r="1.2" fill="currentColor" />
      <circle cx="7.2" cy="11" r="1.2" fill="currentColor" />
    </svg>
  )
}

export function IconSidebar() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <rect x="2.4" y="3" width="11.2" height="10" rx="1.6" stroke="currentColor" strokeWidth="1.4" />
      <path d="M6.2 3v10" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  )
}

export function IconPaperclip() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M6.1 8.7 9.8 5a2 2 0 1 1 2.8 2.8L7.4 13a3 3 0 0 1-4.2-4.2l5.4-5.4"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function IconChevron({ dir = 'down' }: { dir?: 'down' | 'right' }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden
      style={{ transform: dir === 'right' ? 'rotate(-90deg)' : undefined }}
    >
      <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function IconClose() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

export function IconCopy() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
      <rect x="5.2" y="5.2" width="7.2" height="7.2" rx="1.3" stroke="currentColor" strokeWidth="1.3" />
      <path d="M3.6 10.4V4.4A1.2 1.2 0 0 1 4.8 3.2h6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}

export function IconHandoff() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M3 8h8.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="m8.6 5.2 3.2 2.8-3.2 2.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function IconMore() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
      <circle cx="4" cy="8" r="1.15" fill="currentColor" />
      <circle cx="8" cy="8" r="1.15" fill="currentColor" />
      <circle cx="12" cy="8" r="1.15" fill="currentColor" />
    </svg>
  )
}

export function IconSplit() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
      <rect x="2.4" y="3" width="11.2" height="10" rx="1.5" stroke="currentColor" strokeWidth="1.3" />
      <path d="M8 3v10" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  )
}

export function IconReplay() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M4.2 8A3.8 3.8 0 1 0 8 4.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M4.2 4.4v3.2H7.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function IconSun() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
      <circle cx="8" cy="8" r="2.4" stroke="currentColor" strokeWidth="1.4" />
      <path d="M8 2.4v1.4M8 12.2v1.4M2.4 8h1.4M12.2 8h1.4M4 4l1 1M11 11l1 1M12 4l-1 1M5 11l-1 1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}

export function IconMoon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M10.6 2.8A5.4 5.4 0 1 0 13.2 11 4.4 4.4 0 0 1 10.6 2.8Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function IconSliders() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M3 5h10M3 11h10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="6.2" cy="5" r="1.3" fill="currentColor" />
      <circle cx="10" cy="11" r="1.3" fill="currentColor" />
    </svg>
  )
}

export function IconRoute() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
      <circle cx="4" cy="4.2" r="1.5" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="12" cy="11.8" r="1.5" stroke="currentColor" strokeWidth="1.3" />
      <path d="M5.4 5.2c2.4 0 2.4 5.6 5.2 5.6" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  )
}

export function IconDesktop() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
      <rect x="2.4" y="3.2" width="11.2" height="7.4" rx="1.2" stroke="currentColor" strokeWidth="1.3" />
      <path d="M6 13h4M8 10.6V13" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}

export function IconLink() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M6.4 9.6 9.6 6.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M7.2 5.2 8.4 4a2.3 2.3 0 0 1 3.2 3.2L10.4 8.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M8.8 10.8 7.6 12A2.3 2.3 0 0 1 4.4 8.8L5.6 7.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}
