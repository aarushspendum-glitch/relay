import { createRelayServer } from './bridge-server.ts'

const port = Number(process.env.PORT || 8787)
const server = await createRelayServer({ port, host: '0.0.0.0' })
console.log(`Relay web app and bridge listening on http://127.0.0.1:${server.port}`)
