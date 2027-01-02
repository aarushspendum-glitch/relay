import type { ProviderId, RelayApi, SidebarChat } from '../../shared/types'
import { isBridgeMethod, type BridgeMethod } from '../../shared/bridge-protocol'
import type { WebStoreSnapshot } from './web-store'

export interface HostSnapshot extends WebStoreSnapshot {}

export async function executeHostMethod(api: RelayApi, method: string, payload: unknown): Promise<unknown> {
  if (!isBridgeMethod(method)) throw new Error(`Unknown bridge method ${method}`)
  const body = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {}
  switch (method as BridgeMethod) {
    case 'listGroups':
      return api.listGroups()
    case 'createGroup':
      return api.createGroup(typeof body.name === 'string' ? body.name : undefined)
    case 'renameGroup':
      await api.renameGroup(String(body.id || ''), String(body.name || ''))
      return true
    case 'deleteGroup':
      await api.deleteGroup(String(body.id || ''))
      return true
    case 'getGroupState':
      return api.getGroupState(String(body.id || ''))
    case 'setPrimary':
      await api.setPrimary(String(body.groupId || ''), body.provider as ProviderId)
      return true
    case 'setMemberEnabled':
      await api.setMemberEnabled(String(body.groupId || ''), body.provider as ProviderId, Boolean(body.enabled))
      return true
    case 'sendMessage':
      await api.sendMessage(String(body.groupId || ''), String(body.content || ''))
      return true
    case 'listMemory':
      return api.listMemory(String(body.groupId || ''))
    case 'upsertMemory':
      return api.upsertMemory(
        String(body.groupId || ''),
        String(body.content || ''),
        typeof body.id === 'string' ? body.id : undefined
      )
    case 'deleteMemory':
      await api.deleteMemory(String(body.id || ''))
      return true
    case 'getProviderStatuses':
      return api.getProviderStatuses()
    case 'listSidebarChats':
      return api.listSidebarChats(body.provider as ProviderId)
    case 'importSidebarChat':
      return api.importSidebarChat(
        body.provider as ProviderId,
        body.chat as SidebarChat,
        typeof body.groupId === 'string' ? body.groupId : undefined
      )
    case 'getSettings':
      return api.getSettings()
    case 'updateSettings':
      return api.updateSettings((body.patch as Record<string, unknown>) || {})
    case 'snapshot':
      return buildHostSnapshot(api)
    default:
      throw new Error(`Unknown bridge method ${method}`)
  }
}

export async function buildHostSnapshot(api: RelayApi): Promise<HostSnapshot> {
  const groups = await api.listGroups()
  const members = []
  const bindings = []
  const messages = []
  const memory = []
  for (const group of groups) {
    const state = await api.getGroupState(group.id)
    members.push(...state.members)
    bindings.push(...state.bindings)
    messages.push(...state.messages)
    memory.push(...state.memory)
  }
  return {
    groups,
    members,
    bindings,
    messages,
    memory,
    settings: await api.getSettings(),
    fingerprints: []
  }
}
