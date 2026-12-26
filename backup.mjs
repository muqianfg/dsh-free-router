// Offline migration between installations of this plugin only.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, lstatSync, existsSync, rmSync } from 'node:fs'
import { join, resolve, dirname, relative, sep, isAbsolute } from 'node:path'
import { home } from './lib/state.js'
import { spec } from './lib/channel/index.js'
const [operation, filename, profile = 'web', accept] = process.argv.slice(2)
if (
  !['export', 'import'].includes(operation) ||
  !filename ||
  !/^[-\w]+$/.test(profile) ||
  accept !== '--accept-plaintext'
)
  throw Error(
    '请先停止 DSH。备份包含明文账号凭据，请勿上传，只能导入自己保存的可信文件。确认后运行 node backup.mjs export（或 import） 文件名.json web --accept-plaintext',
  )
const root = resolve(home({ get: () => ({ name: profile }) }))
const target = resolve(filename)
const rel = relative(root, target)
if (!rel || (!isAbsolute(rel) && !rel.startsWith('..' + sep) && rel !== '..'))
  throw Error('文件必须放在数据目录外')
function validateAccount(a) {
  spec(a.channel)
  if (typeof a.id !== 'string' || !/^[a-f0-9-]{36}$/.test(a.id)) throw Error('无效账号目录')
  return 'accounts/' + a.channel + '/' + a.id
}
function check(state) {
  if (state.schema !== 1 || !Array.isArray(state.accounts)) throw Error('不支持此版本')
  return new Set(state.accounts.map(validateAccount))
}
if (operation === 'export') {
  const state = JSON.parse(readFileSync(join(root, 'settings.json'), 'utf8'))
  const paths = check(state),
    files = []
  function walk(name) {
    const path = join(root, name),
      stat = lstatSync(path)
    if (stat.isDirectory()) for (const item of readdirSync(path)) walk(name + '/' + item)
    else if (stat.isFile() && name.endsWith('.json'))
      files.push([name, JSON.parse(readFileSync(path, 'utf8'))])
  }
  for (const path of paths) walk(path)
  state.sessions = {}
  state.usage = []
  writeFileSync(target, JSON.stringify({ format: 'free-quota-1', state, files }), { flag: 'wx', mode: 0o600 })
  console.log('已导出。文件含明文凭据，请勿发给他人或上传到仓库。')
} else {
  if (existsSync(root)) throw Error('数据目录已存在，请导入到一个未使用的 Profile')
  const { format, state, files } = JSON.parse(readFileSync(target, 'utf8'))
  if (format !== 'free-quota-1' || !Array.isArray(files)) throw Error('不支持的格式')
  const paths = check(state)
  for (const [name] of files) {
    const parts = name.split('/')
    if (
      !paths.has(parts.slice(0, 3).join('/')) ||
      !name.endsWith('.json') ||
      parts.some((x) => !/^[-.\w]+$/.test(x) || x === '.' || x === '..' || x.endsWith('.'))
    )
      throw Error('无效备份路径')
  }
  for (const cfg of Object.values(state.settings)) {
    cfg.auto = false
    cfg.refresh = false
  }
  for (const a of state.accounts) {
    a.enabled = false
    a.source = 'saved'
  }
  mkdirSync(dirname(root), { recursive: true, mode: 0o700 })
  mkdirSync(root, { mode: 0o700 })
  try {
    for (const [name, data] of [...files, ['settings.json', state]]) {
      const out = join(root, name)
      mkdirSync(dirname(out), { recursive: true, mode: 0o700 })
      writeFileSync(out, JSON.stringify(data), { flag: 'wx', mode: 0o600 })
    }
  } catch (e) {
    rmSync(root, { recursive: true, force: true })
    throw e
  }
  console.log('已恢复。请逐一启用账号并刷新，必要时重新登录。自动签到和定时刷新已关闭。')
}
