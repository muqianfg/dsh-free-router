import { readFileSync, writeFileSync, renameSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { randomUUID, createHash } from 'node:crypto'

export function home(ctx) {
  const profile = ctx.get?.('profileContext')?.name || 'web'
  if (!/^[\p{L}\d_-][\p{L}\d._-]{0,100}$/u.test(profile)) throw Error('无效配置名')
  return (
    process.env.DSH_FREE_QUOTA_DATA_DIR ||
    join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'profiles', profile, '.dsh-free-quota')
  )
}
export const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
export function load(path, initial) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch (e) {
    if (e.code === 'ENOENT') return initial
    throw Error('本地数据损坏，请从备份恢复')
  }
}
export function save(path, value) {
  const temp = path + '.' + randomUUID()
  try {
    writeFileSync(temp, JSON.stringify(value), { mode: 0o600, flag: 'wx' })
    renameSync(temp, path)
  } finally {
    rmSync(temp, { force: true })
  }
}
export function createStore(dir) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const file = join(dir, 'settings.json')
  const state = load(file, {
    schema: 1,
    accounts: [],
    aliases: {},
    disabled: [],
    settings: {},
    defaults: {},
    sessions: {},
    params: {},
    usage: [],
    onlyFree: false,
  })
  if (state.schema !== 1) throw Error('请升级插件以读取配置')
  return { dir, state, flush: () => save(file, state) }
}
// Isolated, file-backed implementation of the DSH credential service contract.
// Only values created by this plugin live here. No default/global credential fallback.
export function privateContext(host, dir) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const file = join(dir, 'credentials.json')
  const values = load(file, {}),
    adapters = new Map(),
    cleanup = []
  const credentials = {
    resolve: async (key) =>
      Object.hasOwn(values, key) ? { value: values[key], source: 'local' } : undefined,
    describe: async (key) => ({ source: Object.hasOwn(values, key) ? 'local' : 'missing' }),
    set: async (key, value) => {
      if (!/^[\w.-]+$/.test(key) || typeof value !== 'string') throw Error('无效凭据')
      save(file, { ...values, [key]: value })
      values[key] = value
    },
    unset: async (key) => {
      delete values[key]
      save(file, values)
    },
    list: async () => Object.keys(values),
  }
  const llm = {
    registerAdapter(ids, adapter) {
      for (const id of ids) adapters.set(id, adapter)
      return () => {
        for (const id of ids) if (adapters.get(id) === adapter) adapters.delete(id)
      }
    },
    listModels: async (id) => adapters.get(id)?.listModels(id) ?? [],
    listProviders: () => [...adapters.keys()].map((id) => ({ id, name: id })),
    emitAdaptersUpdated() {},
  }
  const ctx = {
    credentials,
    llm,
    profileContext: { home: dir, name: 'free-quota' },
    logger: { debug() {}, info() {}, warn() {}, error() {} },
    get(key) {
      if (key === 'attachments') return host.get?.(key)
      return this[key]
    },
    emit() {},
    on() {
      return () => {}
    },
    provide(name, v) {
      this[name] = v
    },
    effect(fn) {
      const end = fn()
      if (typeof end === 'function') cleanup.push(end)
      return end
    },
    async close() {
      for (const fn of cleanup.splice(0).reverse()) await fn()
      adapters.clear()
    },
  }
  ctx.inject = (keys, fn) => {
    if (keys.every((k) => k === 'connection' || ctx.get(k))) return fn(ctx)
  }
  ctx.reflect = { provide: (key, v) => ctx.provide(key, v), get: (key) => ctx.get(key) }
  return { ctx, adapters }
}
