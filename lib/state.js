import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { channels } from './channels.js'

export function statePath(host) {
  const profile = host.get?.('profileContext')?.name ?? 'default'
  if (!/^[\p{L}\p{N}_-][\p{L}\p{N}._-]{0,127}$/u.test(profile)) throw Error('无效的 Profile')
  return join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'state', profile, 'dsh-free-router')
}

export function createStore(dir) {
  const path = join(dir, 'state.json')
  let data = { allowed: [], log: [] }
  try {
    const saved = JSON.parse(readFileSync(path, 'utf8'))
    if (!Array.isArray(saved.log) || !Array.isArray(saved.allowed)) throw Error()
    data = { allowed: channels.filter(c => c.id !== 'workbuddy' && saved.allowed.includes(c.id)).map(c => c.id),
      log: saved.log.slice(0, 200) }
  } catch (e) {
    if (e.code !== 'ENOENT') throw Error('Free Router 本地记录无法读取，已停止加载以保护原文件')
  }
  function save(next) {
    mkdirSync(dir, { recursive:true, mode:0o700 })
    const tmp = path + '.' + randomUUID()
    writeFileSync(tmp, JSON.stringify(next), { flag:'wx', mode:0o600 })
    renameSync(tmp, path)
    data = next
  }
  return {
    read: () => structuredClone(data),
    toggle(id, on) {
      if (!channels.some(c => c.id === id) || id === 'workbuddy' || typeof on !== 'boolean') throw Error()
      const allowed = data.allowed.filter(k => k !== id)
      if (on) allowed.push(id)
      save({ ...data, allowed })
    },
    record(entry) { save({ ...data, log: [entry, ...data.log].slice(0, 200) }) }
  }
}
