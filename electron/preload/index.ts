import { contextBridge, ipcRenderer } from 'electron'
import type { ProviderId, RelayApi, SidebarChat, SignInViewport } from '../../shared/types'

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_event: unknown, payload: T) => cb(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api: RelayApi = {
  platform: process.platform,
  listGroups: () => ipcRenderer.invoke('groups:list'),
  createGroup: (name) => ipcRenderer.invoke('groups:create', name),
  renameGroup: (id, name) => ipcRenderer.invoke('groups:rename', id, name),
  deleteGroup: (id) => ipcRenderer.invoke('groups:delete', id),
  getGroupState: (id) => ipcRenderer.invoke('groups:state', id),
  setPrimary: (groupId, provider) => ipcRenderer.invoke('groups:primary', groupId, provider),
  setMemberEnabled: (groupId, provider, enabled) =>
    ipcRenderer.invoke('groups:member', groupId, provider, enabled),
  sendMessage: (groupId, content) => ipcRenderer.invoke('chat:send', groupId, content),
  listMemory: (groupId) => ipcRenderer.invoke('memory:list', groupId),
  upsertMemory: (groupId, content, id) => ipcRenderer.invoke('memory:upsert', groupId, content, id),
  deleteMemory: (id) => ipcRenderer.invoke('memory:delete', id),
  getProviderStatuses: () => ipcRenderer.invoke('providers:status'),
  showProvider: (provider: ProviderId) => ipcRenderer.invoke('providers:show', provider),
  inspectProvider: (provider: ProviderId) => ipcRenderer.invoke('providers:inspect', provider),
  hideProvider: () => ipcRenderer.invoke('providers:hide'),
  reportSignInViewport: (rect: SignInViewport) => ipcRenderer.invoke('providers:viewport', rect),
  listSidebarChats: (provider) => ipcRenderer.invoke('import:sidebar', provider),
  importSidebarChat: (provider, chat: SidebarChat, groupId) =>
    ipcRenderer.invoke('import:chat', provider, chat, groupId),
  importArchive: () => ipcRenderer.invoke('import:zip'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  resetProviderSession: (provider) => ipcRenderer.invoke('providers:reset', provider),
  onProviderStatus: (cb) => subscribe('providers:status', cb),
  onChunk: (cb) => subscribe('chat:chunk', cb),
  onComplete: (cb) => subscribe('chat:complete', cb),
  onError: (cb) => subscribe('chat:error', cb),
  onMessagesChanged: (cb) => subscribe('messages:changed', cb),
  onInspecting: (cb) => subscribe('providers:inspecting', cb),
  onToast: (cb) => subscribe('ui:toast', cb)
}

contextBridge.exposeInMainWorld('relay', api)
