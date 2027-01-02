import { randomUUID } from 'node:crypto'
import Database from 'better-sqlite3'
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
import { SCHEMA_SQL } from './schema'

const DEFAULT_SETTINGS: AppSettings = {
  selectorsUrl: '',
  maxAutoHops: 2,
  onboardingComplete: false,
  lightTheme: false
}

export class RelayStore {
  readonly db: Database.Database

  constructor(filename: string | ':memory:' = ':memory:') {
    this.db = new Database(filename)
    this.db.pragma('journal_mode = WAL')
    this.db.pragma('foreign_keys = ON')
    this.db.exec(SCHEMA_SQL)
  }

  close(): void {
    this.db.close()
  }

  listGroups(): Group[] {
    const rows = this.db
      .prepare(
        `SELECT id, name, primary_provider as primaryProvider, created_at as createdAt, updated_at as updatedAt
         FROM groups ORDER BY updated_at DESC`
      )
      .all() as Group[]
    return rows
  }

  getGroup(id: string): Group | null {
    return (
      (this.db
        .prepare(
          `SELECT id, name, primary_provider as primaryProvider, created_at as createdAt, updated_at as updatedAt
           FROM groups WHERE id = ?`
        )
        .get(id) as Group | undefined) ?? null
    )
  }

  createGroup(name = 'New group'): Group {
    const now = Date.now()
    const group: Group = {
      id: randomUUID(),
      name,
      primaryProvider: 'chatgpt',
      createdAt: now,
      updatedAt: now
    }
    const insertGroup = this.db.prepare(
      `INSERT INTO groups (id, name, primary_provider, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`
    )
    const insertMember = this.db.prepare(
      `INSERT INTO group_members (group_id, provider, enabled) VALUES (?, ?, 1)`
    )
    const insertBinding = this.db.prepare(
      `INSERT INTO group_bindings (group_id, provider, thread_url, thread_title, last_synced_message_id, enabled)
       VALUES (?, ?, NULL, NULL, NULL, 1)`
    )
    const tx = this.db.transaction(() => {
      insertGroup.run(group.id, group.name, group.primaryProvider, group.createdAt, group.updatedAt)
      for (const provider of PROVIDERS) {
        insertMember.run(group.id, provider)
        insertBinding.run(group.id, provider)
      }
    })
    tx()
    return group
  }

  renameGroup(id: string, name: string): void {
    this.db.prepare(`UPDATE groups SET name = ?, updated_at = ? WHERE id = ?`).run(name, Date.now(), id)
  }

  deleteGroup(id: string): void {
    this.db.prepare(`DELETE FROM groups WHERE id = ?`).run(id)
  }

  touchGroup(id: string): void {
    this.db.prepare(`UPDATE groups SET updated_at = ? WHERE id = ?`).run(Date.now(), id)
  }

  setPrimary(groupId: string, provider: ProviderId): void {
    this.db
      .prepare(`UPDATE groups SET primary_provider = ?, updated_at = ? WHERE id = ?`)
      .run(provider, Date.now(), groupId)
  }

  listMembers(groupId: string): GroupMember[] {
    const rows = this.db
      .prepare(`SELECT group_id as groupId, provider, enabled FROM group_members WHERE group_id = ?`)
      .all(groupId) as Array<{ groupId: string; provider: ProviderId; enabled: number }>
    return rows.map((row) => ({
      groupId: row.groupId,
      provider: row.provider,
      enabled: Boolean(row.enabled)
    }))
  }

  setMemberEnabled(groupId: string, provider: ProviderId, enabled: boolean): void {
    this.db
      .prepare(`UPDATE group_members SET enabled = ? WHERE group_id = ? AND provider = ?`)
      .run(enabled ? 1 : 0, groupId, provider)
    this.db
      .prepare(`UPDATE group_bindings SET enabled = ? WHERE group_id = ? AND provider = ?`)
      .run(enabled ? 1 : 0, groupId, provider)
  }

  listBindings(groupId: string): GroupBinding[] {
    const rows = this.db
      .prepare(
        `SELECT group_id as groupId, provider, thread_url as threadUrl, thread_title as threadTitle,
                last_synced_message_id as lastSyncedMessageId, enabled
         FROM group_bindings WHERE group_id = ?`
      )
      .all(groupId) as Array<{
      groupId: string
      provider: ProviderId
      threadUrl: string | null
      threadTitle: string | null
      lastSyncedMessageId: string | null
      enabled: number
    }>
    return rows.map((row) => ({
      groupId: row.groupId,
      provider: row.provider,
      threadUrl: row.threadUrl,
      threadTitle: row.threadTitle,
      lastSyncedMessageId: row.lastSyncedMessageId,
      enabled: Boolean(row.enabled)
    }))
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
    this.db
      .prepare(
        `UPDATE group_bindings
         SET thread_url = ?, thread_title = ?, last_synced_message_id = ?, enabled = ?
         WHERE group_id = ? AND provider = ?`
      )
      .run(
        patch.threadUrl !== undefined ? patch.threadUrl : current.threadUrl,
        patch.threadTitle !== undefined ? patch.threadTitle : current.threadTitle,
        patch.lastSyncedMessageId !== undefined ? patch.lastSyncedMessageId : current.lastSyncedMessageId,
        (patch.enabled !== undefined ? patch.enabled : current.enabled) ? 1 : 0,
        groupId,
        provider
      )
  }

  listMessages(groupId: string): Message[] {
    return this.db
      .prepare(
        `SELECT id, group_id as groupId, role, provider, content, created_at as createdAt, source, external_id as externalId
         FROM messages WHERE group_id = ? ORDER BY created_at ASC, rowid ASC`
      )
      .all(groupId) as Message[]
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
      id: input.id ?? randomUUID(),
      groupId: input.groupId,
      role: input.role,
      provider: input.provider ?? null,
      content: input.content,
      createdAt: input.createdAt ?? Date.now(),
      source: input.source ?? 'relay',
      externalId: input.externalId ?? null
    }
    this.db
      .prepare(
        `INSERT INTO messages (id, group_id, role, provider, content, created_at, source, external_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        message.id,
        message.groupId,
        message.role,
        message.provider,
        message.content,
        message.createdAt,
        message.source,
        message.externalId
      )
    this.touchGroup(input.groupId)
    return message
  }

  updateMessageContent(id: string, content: string): void {
    this.db.prepare(`UPDATE messages SET content = ? WHERE id = ?`).run(content, id)
  }

  listMemory(groupId: string): MemoryItem[] {
    const rows = this.db
      .prepare(
        `SELECT id, group_id as groupId, content, pinned, updated_at as updatedAt
         FROM group_memory WHERE group_id = ? ORDER BY updated_at DESC`
      )
      .all(groupId) as Array<{
      id: string
      groupId: string
      content: string
      pinned: number
      updatedAt: number
    }>
    return rows.map((row) => ({
      id: row.id,
      groupId: row.groupId,
      content: row.content,
      pinned: Boolean(row.pinned),
      updatedAt: row.updatedAt
    }))
  }

  upsertMemory(groupId: string, content: string, id?: string): MemoryItem {
    const now = Date.now()
    if (id) {
      this.db
        .prepare(`UPDATE group_memory SET content = ?, updated_at = ? WHERE id = ?`)
        .run(content, now, id)
      const existing = this.listMemory(groupId).find((item) => item.id === id)
      if (existing) return existing
    }
    const item: MemoryItem = {
      id: id ?? randomUUID(),
      groupId,
      content,
      pinned: true,
      updatedAt: now
    }
    this.db
      .prepare(
        `INSERT INTO group_memory (id, group_id, content, pinned, updated_at) VALUES (?, ?, ?, 1, ?)`
      )
      .run(item.id, item.groupId, item.content, item.updatedAt)
    return item
  }

  deleteMemory(id: string): void {
    this.db.prepare(`DELETE FROM group_memory WHERE id = ?`).run(id)
  }

  getSettings(): AppSettings {
    const rows = this.db.prepare(`SELECT key, value FROM settings`).all() as Array<{
      key: string
      value: string
    }>
    const map = Object.fromEntries(rows.map((row) => [row.key, row.value]))
    return {
      selectorsUrl: map.selectorsUrl ?? DEFAULT_SETTINGS.selectorsUrl,
      maxAutoHops: map.maxAutoHops ? Number(map.maxAutoHops) : DEFAULT_SETTINGS.maxAutoHops,
      onboardingComplete: map.onboardingComplete === '1',
      lightTheme: map.lightTheme === '1'
    }
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    const current = this.getSettings()
    const next = { ...current, ...patch }
    const upsert = this.db.prepare(
      `INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    )
    upsert.run('selectorsUrl', next.selectorsUrl)
    upsert.run('maxAutoHops', String(next.maxAutoHops))
    upsert.run('onboardingComplete', next.onboardingComplete ? '1' : '0')
    upsert.run('lightTheme', next.lightTheme ? '1' : '0')
    return next
  }

  hasFingerprint(fingerprint: string): boolean {
    const row = this.db.prepare(`SELECT fingerprint FROM import_fingerprints WHERE fingerprint = ?`).get(fingerprint)
    return Boolean(row)
  }

  rememberFingerprint(fingerprint: string, groupId: string | null): void {
    this.db
      .prepare(
        `INSERT OR IGNORE INTO import_fingerprints (fingerprint, group_id, created_at) VALUES (?, ?, ?)`
      )
      .run(fingerprint, groupId, Date.now())
  }
}
