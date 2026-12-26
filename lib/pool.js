import { key, quota } from './models.js'
const hints = {
  manual_missing: '请在设置中重新指定本平台的可用账号',
  quota_exhausted: '所选平台额度已用尽，请手动换平台或等待重置',
  rate_limited_account: '账号限流，请稍后再试或手动切换平台',
  rate_limited_model: '平台或模型限流，请稍后再试',
  auth_expired: '登录已失效，请到免费额度面板重新登录',
  account_restricted: '账号受到平台限制，请联系平台处理',
  model_unavailable: '平台没有此模型，请刷新目录',
  bad_request: '参数不受支持，请检查上下文和思考档位',
  network: '网络异常，请检查连接后重试',
  upstream_changed: '渠道暂时不可用，请检查渠道健康状态',
  busy: '当前平台账号忙碌或冷却中，请稍后再试',
  aborted: '请求已取消',
}
export const hint = (kind) => hints[kind] || hints.upstream_changed
export function classify(e) {
  if (e?.name === 'AbortError') return 'aborted'
  const s = [e?.code, e?.kind, e?.status, e?.message].join(' ').toLowerCase()
  for (const k of Object.keys(hints)) if (s.includes(k)) return k
  if (/restricted|封禁|被限|suspended/.test(s)) return 'account_restricted'
  if (/401|invalid_credential|missing_credential|session_dead|授权过期|登录已失效|not signed in/.test(s))
    return 'auth_expired'
  if (/额度(已)?耗尽|insufficient_quota|积分不足/.test(s)) return 'quota_exhausted'
  if (/429|rate.limit/.test(s)) return 'rate_limited_model'
  if (/quota_exceeded|^quota /.test(s)) return 'quota_exhausted'
  if (/400|invalid_request/.test(s)) return 'bad_request'
  if (/timed?out|econn|fetch failed/.test(s)) return 'network'
  return 'upstream_changed'
}
export class Pool {
  locks = new Set()
  until = new Map()
  cursor = new Map()
  constructor(now = Date.now) {
    this.now = now
  }
  reset(id) {
    for (const k of this.until.keys()) if (JSON.parse(k)[0] === id) this.until.delete(k)
  }
  async *run({ accounts, choice, params, options, driver, record, policy, preferred, active = () => true }) {
    const { channel, id } = choice
    const eligible = accounts.filter(
      (a) => a.channel === channel && a.enabled && a.models.some((m) => m.id === id),
    )
    const enabled = eligible.filter((a) => !['needs_relogin', 'restricted'].includes(a.status))
    if (!enabled.length)
      throw Error(eligible.some((a) => a.status === 'restricted') ? 'account_restricted' : 'auth_expired')
    const slot = key(channel, id)
    const available = (a) => quota(a, id)
    const balance = (a) => Math.max(-1, ...available(a).map((w) => w.balance ?? -1))
    const empty = (a) => {
      const windows = available(a)
      return (
        a.source === 'live' &&
        this.now() - a.at < 180000 &&
        windows.length > 0 &&
        windows.every(
          (w) => w.balance != null && w.balance <= 0 && (!w.resetsAt || Number(w.resetsAt) > this.now()),
        )
      )
    }
    let ordered = enabled
    if (policy === 'balance') ordered = [...enabled].sort((a, b) => balance(b) - balance(a))
    else if (policy === 'manual') ordered = enabled.filter((a) => a.id === preferred)
    else {
      const n = (this.cursor.get(slot) || 0) % enabled.length
      ordered = enabled.slice(n).concat(enabled.slice(0, n))
    }
    if (!ordered.length) throw Error('manual_missing')
    let last = 'busy'
    for (const account of ordered) {
      options.signal?.throwIfAborted()
      if (!account.enabled || !active(account)) continue
      if (empty(account) && choice.free !== true) {
        last = 'quota_exhausted'
        continue
      }
      if (
        this.locks.has(account.id) ||
        [key(account.id), key(account.id, id)].some((k) => this.until.get(k) > this.now())
      )
        continue
      this.locks.add(account.id)
      this.cursor.set(slot, enabled.indexOf(account) + 1)
      let emitted = false,
        finished = false,
        status = 'aborted',
        tokens = null
      try {
        const d = await driver(account)
        if (!active(account) || !account.enabled) throw Error('busy')
        const request = { ...options, model: id, provider: channel }
        if (params.output) request.maxTokens = params.output
        else if (choice.maxOutput && request.maxTokens > choice.maxOutput) throw Error('bad_request')
        if (params.effort) request.reasoningEffort = params.effort
        for await (const part of d.chat(request, params)) {
          options.signal?.throwIfAborted()
          if (part.type === 'finish' && part.reason?.kind === 'error')
            throw part.reason.failure || Error('upstream_changed')
          if (part.type === 'usage') {
            const u = part.usage || {}
            const n =
              u.totalTokens ??
              u.inputTokens + u.outputTokens + (u.cacheReadTokens || 0) + (u.cacheWriteTokens || 0)
            if (Number.isSafeInteger(n) && n >= 0) tokens = n
          }
          if (part.type === 'finish') finished = true
          if (part.type === 'finish') status = part.reason?.kind === 'aborted' ? 'aborted' : 'ok'
          emitted = true
          yield part
        }
        if (!finished && !options.signal?.aborted) throw Error('upstream_changed')
        return
      } catch (e) {
        status = options.signal?.aborted ? 'aborted' : classify(e)
        last = status
        if (status === 'auth_expired') account.status = 'needs_relogin'
        if (status === 'account_restricted') account.status = 'restricted'
        if (['quota_exhausted', 'rate_limited_account'].includes(status)) {
          const quota = status === 'quota_exhausted'
          const k = quota ? key(account.id) : key(account.id, id)
          const reset =
            e?.resetAt ??
            e?.resetsAt ??
            e?.retryAt ??
            (Number.isFinite(e?.providerRetryAfterMs) ? this.now() + e.providerRetryAfterMs : undefined)
          const ms = typeof reset === 'number' ? reset : Date.parse(reset)
          this.until.set(k, ms > this.now() ? ms : this.now() + (quota ? 300000 : 60000))
          if (!emitted) continue
        }
        throw Error(status)
      } finally {
        this.locks.delete(account.id)
        record({ at: this.now(), model: options.model, channel, account: account.mask, status, tokens })
      }
    }
    throw Error(last)
  }
}
