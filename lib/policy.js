import { live, quotaRowActive, dayInChina, nextChinaMidnight } from './evidence.js'
import { channels, done, modelId, readChannel, rows } from './channels.js'

const maxAge = 180_000
const time = value => typeof value === 'number' ? value : Date.parse(value)
const positive = n => Number.isFinite(n) && n > 0
const fresh = (entry, now) => entry && !entry.stale && !entry.error && live(entry.at, now, maxAge)

function usableWindow(w, model, at, now) {
  if (!w || w.active === false || w.aside || w.estimate || !positive(w.balance)) return null
  if ((rows(w.models).length && !w.models.includes(model)) || rows(w.notModels).includes(model)) return null
  const daily = w.period === 'day' || w.name === '免费日额度'
  if (daily && dayInChina(at) !== dayInChina(now)) return null
  const until = w.resetsAt ? time(w.resetsAt) : Infinity
  if (!(until > now)) return null
  return daily ? Math.min(until, nextChinaMidnight(now)) : until
}

function deadline(account, model, now) {
  if (!quotaRowActive(account) || account.freeTierExhausted || account.cooldownUntil > now ||
      account.accountRateLimitResetAtMs > now || account.modelRateLimits?.[model] > now ||
      !live(account.updatedAt, now, maxAge) || (account.expiresAt && !(account.expiresAt > now))) return null
  const windows = rows(account.windows)
  // A total must never resurrect exhausted or model-inapplicable windows.
  if (!windows.length) return positive(account.balance) ? Infinity : null
  const ends = windows.map(w => usableWindow(w, model, account.updatedAt, now)).filter(Boolean)
  return ends.length ? Math.min(...ends) : null
}

function free(m, pack) {
  if (!modelId(m.id) || m.disabled || m.enabled === false || m.stale || m.dead ||
      m.subscriptionOnly || m.busyLevel === 'unavailable' || m.free === false || m.isFree === false) return false
  if (m.rate != null && (m.rate.label !== '免费' || (m.rate.multiplier ?? 0) !== 0)) return false
  return pack ? m.isFree === true && m.disabled === false : m.free === true && m.enabled === true
}

function gate(channel, accounts, now) {
  if (!channel.active) return '提供方未开启'
  if (!accounts.length) return '没有已启用的账号'
  if (channel.evidence.some(e => !fresh(e, now))) return '快照缺失或已过期'
  if (channel.catalog.value?.source !== 'remote' || channel.catalog.value.issue) return '缺少实时目录'
  if (channel.kind !== 'pack' && accounts.some(a => a.signedIn !== true)) return '请重新登录'
  if (channel.id === 'qwenwork' && accounts.some(a => a.dataPolicyAgreed !== true)) return '请确认平台授权'
  if (accounts.some(a => a.freeTierExhausted)) return '免费额度耗尽'
  return ''
}

function displayBalance(a) {
  if (Number.isFinite(a.balance)) return a.balance + ' ' + (a.unit || '积分')
  return rows(a.windows).filter(w => !w.estimate && !w.aside && Number.isFinite(w.balance))
    .map(w => [w.name, w.balance, w.unit].filter(x => x || x === 0).join(' ')).join(' · ') || '未知'
}

export function summarize(entries, config, now = Date.now()) {
  const candidates = []
  const cards = channels.map(spec => {
    const channel = readChannel(entries, spec)
    const accounts = channel.accounts.filter(a => a.enabled === true)
    const flags = entries['automation/automation.status']
    const selected = config.allowed.includes(spec.id)
    let reason = gate(channel, accounts, now)
    if (spec.id === 'workbuddy') reason = '仅签到 · 上游可能自动转付费'
    if (spec.id === 'raccoon' && (!fresh(flags, now) || flags.value?.config?.raccoonUnifiedModels !== false)) reason = '须关闭免费与订阅合并'
    if (spec.id === 'trae' && (!fresh(flags, now) || flags.value?.config?.traeMaxMode !== false)) reason = '须关闭 Max 模式'
    const models = []
    if (!reason) {
      const catalog = rows(channel.catalog.value.models)
      for (const m of catalog) {
        if (!free(m, spec.kind === 'pack') || catalog.filter(other => other.id === m.id).length !== 1) continue
        // The upstream owns account selection. Require evidence for every enabled account.
        const deadlines = accounts.map(a => deadline(a, m.id, now))
        if (deadlines.includes(null)) continue
        const end = Math.min(...deadlines)
        models.push(m.id)
        if (selected) candidates.push({ id: m.id, route: spec.route, title: spec.title, end })
      }
      if (!models.length) reason = '没有同时满足免费标记和额度条件的模型'
    }
    const check = channel.check
    const checkRows = rows(check?.accounts)
    return { ...spec, selected, reason, models, count: accounts.length,
      balances: accounts.map(displayBalance), auto: check?.enabled === true,
      date: check?.date || '', checked: checkRows.filter(a => done(a.kind)).length,
      pending: checkRows.filter(a => a.kind === 'pending').length,
      at: Math.min(...channel.evidence.map(e => e?.at || 0)) }
  })
  candidates.sort((a,b) => a.end - b.end || a.route.localeCompare(b.route))
  return { cards, candidates }
}
