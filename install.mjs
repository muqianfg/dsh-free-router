import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'

import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
process.chdir(root)
const [major, minor] = process.versions.node.split('.').map(Number)
if (major < 22 || (major === 22 && minor < 19)) throw Error('请升级 Node.js 到 22.19 或以上')
const profile = process.argv[2] || 'web'
if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$/.test(profile) || profile.toLowerCase() === 'desktop')
  throw Error('请输入有效的普通 Profile 名称。Desktop 请使用桌面版自带的 CLI。')
function run(program, args) {
  // Only literals and the validated profile name enter cmd.exe. No user path is interpolated.
  const result = spawnSync(program, args, { stdio: 'inherit', shell: process.platform === 'win32' })
  if (result.error || result.status !== 0) {
    console.error(program + ' 执行失败。请确认已安装并加入 PATH，检查上方提示。')
    process.exit(1)
  }
}
run('dsh', ['--version'])
run('pnpm', ['--version'])
if (!existsSync(join(root, 'vendor', '.generated'))) await import('./build.mjs')
run('dsh', ['plugin', '--profile', profile, 'add', './'])
console.log('安装完成，请保留目录。重启 DSH 后进入 设置 → 能力 → 免费额度。')
