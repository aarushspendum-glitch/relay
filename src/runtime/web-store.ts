import { PROVIDERS, type ProviderId } from '../../shared/types'
import type {
  AppSettings,
  Group,
  GroupBinding,
  GroupMember,
  MemoryItem,
  Message,
  MessageRole,
  MessageSource
} from '../../shared/types'

export const DEFAULT_SETTINGS: AppSettings = {
  selectorsUrl: '',
  maxAutoHops: 2,
  onboardingComplete: false,
  lightTheme: false
}

export interface WebStoreSnapshot {
  groups: Group[]
  members: GroupMember[]
  bindings: GroupBinding[]
  messages: Message[]
  memory: MemoryItem[]
  settings: AppSettings
  fingerprints: Array<{ fingerprint: string; groupId: string | null; createdAt: number }>
}

export interface WebStoreBackend {
  load(): Promise<WebStoreSnapshot | null>
  save(snapshot: WebStoreSnapshot): Promise<void>
}

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function emptySnapshot(): WebStoreSnapshot {
  return {
    groups: [],
    members: [],
    bindings: [],
    messages: [],
    memory: [],
    settings: { ...DEFAULT_SETTINGS },
    fingerprints: []
  }
}

export class MemoryBackend implements WebStoreBackend {
  private snapshot: WebStoreSnapshot | null = null

  async load(): Promise<WebStoreSnapshot | null> {
    return this.snapshot ? structuredClone(this.snapshot) : null
  }

  async save(snapshot: WebStoreSnapshot): Promise<void> {
    this.snapshot = structuredClone(snapshot)
  }
}

const DB_NAME = 'relay-web'
const STORE_NAME = 'state'
const STATE_KEY = 'snapshot'
const SETTINGS_KEY = 'relay.settings'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'))
  })
}

export class IndexedDbBackend implements WebStoreBackend {
  async load(): Promise<WebStoreSnapshot | null> {
    try {
      const db = await openDb()
      const snapshot = await new Promise<WebStoreSnapshot | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly')
        const request = tx.objectStore(STORE_NAME).get(STATE_KEY)
        request.onsuccess = () => resolve((request.result as WebStoreSnapshot | undefined) ?? null)
        request.onerror = () => reject(request.error ?? new Error('IndexedDB read failed'))
      })
      db.close()
      const settings = readLocalSettings()
      if (snapshot && settings) snapshot.settings = { ...snapshot.settings, ...settings }
      return snapshot
    } catch {
      return readLocalSnapshot()
    }
  }

  async save(snapshot: WebStoreSnapshot): Promise<void> {
    writeLocalSettings(snapshot.settings)
    try {
      const db = await openDb()
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite')
        tx.objectStore(STORE_NAME).put(snapshot, STATE_KEY)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'))
      })
      db.close()
    } catch {
      writeLocalSnapshot(snapshot)
    }
  }
}

function readLocalSettings(): Partial<AppSettings> | null {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return null
    return JSON.parse(raw) as Partial<AppSettings>
  } catch {
    return null
  }
}

function writeLocalSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
    localStorage.setItem('relay.lightTheme', settings.lightTheme ? '1' : '0')
  } catch {
    // ignore unavailable storage
  }
}

function readLocalSnapshot(): WebStoreSnapshot | null {
  try {
    const raw = localStorage.getItem('relay.snapshot')
    return raw ? (JSON.parse(raw) as WebStoreSnapshot) : null
  } catch {
    return null
  }
}

function writeLocalSnapshot(snapshot: WebStoreSnapshot): void {
  try {
    localStorage.setItem('relay.snapshot', JSON.stringify(snapshot))
  } catch {
    // ignore quota errors
  }
}

export class WebStore {
  private snapshot: WebStoreSnapshot = emptySnapshot()

  constructor(private backend: WebStoreBackend) {}

  async init(): Promise<void> {
    const loaded = await this.backend.load()
    this.snapshot = loaded ?? emptySnapshot()
    if (this.snapshot.groups.length === 0) {
      this.createGroup('Relay')
      await this.persist()
    }
  }

  private async persist(): Promise<void> {
    await this.backend.save(this.snapshot)
  }

  listGroups(): Group[] {
    return [...this.snapshot.groups].sort((a, b) => b.updatedAt - a.updatedAt)
  }

  getGroup(id: string): Group | null {
    return this.snapshot.groups.find((group) => group.id === id) ?? null
  }

  createGroup(name = 'New group'): Group {
    const now = Date.now()
    const group: Group = {
      id: newId(),
      name,
      primaryProvider: 'chatgpt',
      createdAt: now,
      updatedAt: now
    }
    this.snapshot.groups.push(group)
    for (const provider of PROVIDERS) {
      this.snapshot.members.push({ groupId: group.id, provider, enabled: true })
      this.snapshot.bindings.push({
        groupId: group.id,
        provider,
        threadUrl: null,
        threadTitle: null,
        lastSyncedMessageId: null,
        enabled: true
      })
    }
    void this.persist()
    return group
  }

  renameGroup(id: string, name: string): void {
    const group = this.getGroup(id)
    if (!group) return
    group.name = name
    group.updatedAt = Date.now()
    void this.persist()
  }

  deleteGroup(id: string): void {
    this.snapshot.groups = this.snapshot.groups.filter((group) => group.id !== id)
    this.snapshot.members = this.snapshot.members.filter((member) => member.groupId !== id)
    this.snapshot.bindings = this.snapshot.bindings.filter((binding) => binding.groupId !== id)
    this.snapshot.messages = this.snapshot.messages.filter((message) => message.groupId !== id)
    this.snapshot.memory = this.snapshot.memory.filter((item) => item.groupId !== id)
    void this.persist()
  }

  touchGroup(id: string): void {
    const group = this.getGroup(id)
    if (group) group.updatedAt = Date.now()
  }

  setPrimary(groupId: string, provider: ProviderId): void {
    const group = this.getGroup(groupId)
    if (!group) return
    group.primaryProvider = provider
    group.updatedAt = Date.now()
    void this.persist()
  }

  listMembers(groupId: string): GroupMember[] {
    return this.snapshot.members.filter((member) => member.groupId === groupId)
  }

  setMemberEnabled(groupId: string, provider: ProviderId, enabled: boolean): void {
    const member = this.snapshot.members.find((item) => item.groupId === groupId && item.provider === provider)
    if (member) member.enabled = enabled
    const binding = this.snapshot.bindings.find((item) => item.groupId === groupId && item.provider === provider)
    if (binding) binding.enabled = enabled
    void this.persist()
  }

  listBindings(groupId: string): GroupBinding[] {
    return this.snapshot.bindings.filter((binding) => binding.groupId === groupId)
  }

  getBinding(groupId: string, provider: ProviderId): GroupBinding | null {
    return this.listBindings(groupId).find((binding) => binding.provider === provider) ?? null
  }

  updateBinding(
    groupId: string,
    provider: ProviderId,
    patch: Partial<Pick<GroupBinding, 'threadUrl' | 'threadTitle' | 'lastSyncedMessageId' | 'enabled'>>
  ): void {
    const current = this.getBinding(groupId, provider)
    if (!current) return
    if (patch.threadUrl !== undefined) current.threadUrl = patch.threadUrl
    if (patch.threadTitle !== undefined) current.threadTitle = patch.threadTitle
    if (patch.lastSyncedMessageId !== undefined) current.lastSyncedMessageId = patch.lastSyncedMessageId
    if (patch.enabled !== undefined) current.enabled = patch.enabled
    void this.persist()
  }

  listMessages(groupId: string): Message[] {
    return this.snapshot.messages
      .filter((message) => message.groupId === groupId)
      .sort((a, b) => a.createdAt - b.createdAt)
  }

  addMessage(input: {
    groupId: string
    role: MessageRole
    provider?: ProviderId | null
    content: string
    source?: MessageSource
    externalId?: string | null
    id?: string
    createdAt?: number
  }): Message {
    const message: Message = {
      id: input.id ?? newId(),
      groupId: input.groupId,
      role: input.role,
      provider: input.provider ?? null,
      content: input.content,
      createdAt: input.createdAt ?? Date.now(),
      source: input.source ?? 'relay',
      externalId: input.externalId ?? null
    }
    this.snapshot.messages.push(message)
    this.touchGroup(input.groupId)
    void this.persist()
    return message
  }

  updateMessageContent(id: string, content: string): void {
    const message = this.snapshot.messages.find((item) => item.id === id)
    if (message) message.content = content
    void this.persist()
  }

  listMemory(groupId: string): MemoryItem[] {
    return this.snapshot.memory
      .filter((item) => item.groupId === groupId)
      .sort((a, b) => b.updatedAt - a.updatedAt)
  }

  upsertMemory(groupId: string, content: string, id?: string): MemoryItem {
    const now = Date.now()
    if (id) {
      const existing = this.snapshot.memory.find((item) => item.id === id)
      if (existing) {
        existing.content = content
        existing.updatedAt = now
        void this.persist()
        return existing
      }
    }
    const item: MemoryItem = {
      id: id ?? newId(),
      groupId,
      content,
      pinned: true,
      updatedAt: now
    }
    this.snapshot.memory.push(item)
    void this.persist()
    return item
  }

  deleteMemory(id: string): void {
    this.snapshot.memory = this.snapshot.memory.filter((item) => item.id !== id)
    void this.persist()
  }

  getSettings(): AppSettings {
    return { ...this.snapshot.settings }
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    this.snapshot.settings = { ...this.snapshot.settings, ...patch }
    void this.persist()
    return this.getSettings()
  }

  hasFingerprint(fingerprint: string): boolean {
    return this.snapshot.fingerprints.some((item) => item.fingerprint === fingerprint)
  }

  rememberFingerprint(fingerprint: string, groupId: string | null): void {
    if (this.hasFingerprint(fingerprint)) return
    this.snapshot.fingerprints.push({ fingerprint, groupId, createdAt: Date.now() })
    void this.persist()
  }

  exportSnapshot(): WebStoreSnapshot {
    return structuredClone(this.snapshot)
  }

  replaceSnapshot(snapshot: WebStoreSnapshot): void {
    this.snapshot = structuredClone(snapshot)
    if (this.snapshot.groups.length === 0) this.createGroup('Relay')
    void this.persist()
  }
}
