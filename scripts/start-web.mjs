import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

if (!existsSync(join(root, 'dist', 'index.html'))) {
  const built = spawnSync('npm', ['run', 'build:web'], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' })
  if (built.status !== 0) process.exit(built.status ?? 1)
}

const started = spawnSync(process.execPath, ['server/index.ts'], {
  cwd: root,
  stdio: 'inherit',
  env: process.env
})
process.exit(started.status ?? 0)
