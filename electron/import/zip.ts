import {
  dedupeConversations,
  parseArchiveZip as parseArchiveZipShared,
  parseChatGPTConversations,
  parseClaudeConversations
} from '../../shared/archive'
import type { ImportedConversation } from '../../shared/types'

export { dedupeConversations, parseChatGPTConversations, parseClaudeConversations }

export async function parseArchiveZip(buffer: Buffer | ArrayBuffer | Uint8Array): Promise<ImportedConversation[]> {
  return parseArchiveZipShared(buffer as ArrayBuffer | Uint8Array)
}
