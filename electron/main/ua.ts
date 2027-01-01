export function chromeUserAgent(original: string): string {
  const stripped = original
    .replace(/\sElectron\/\S+/g, '')
    .replace(/\srelay\/\S+/gi, '')
    .replace(/\sRelay\/\S+/g, '')
  if (/Chrome\/\d+/.test(stripped) && !/Electron/i.test(stripped)) return stripped
  return 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/192.168.2.1 Safari/537.36'
}
