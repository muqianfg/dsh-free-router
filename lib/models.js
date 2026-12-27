import { spec } from './channel/index.js'
import { digest } from './state.js'
// Reserved for existing 0.2.1 chat selections. New menus use DSH's own provider groups.
export const provider = 'free-quota'
export const providerFor = (channel) => provider + '-' + channel
export const array = (x) => (Array.isArray(x) ? x : [])
const num = (n) => (Number.isSafeInteger(n) && n > 0 ? n : undefined)
const string = (x) => (typeof x === 'string' ? x.slice(0, 220) : '')
export const safeId = (id) =>
  typeof id === 'string' &&
  id.length > 0 &&
  id.length < 250 &&
  !/[\x00-\x1f]/.test(id) &&
  !Object.hasOwn(Object.prototype, id)
export const key = (...args) => JSON.stringify(args)
const unique = (a) => [...new Set(a)]
export function model(row, channel) {
  const context = num(row.defaultContextWindow) || num(row.contextWindow) || num(row.context)
  const windows = unique(
    [context, ...array(row.supportedContextWindows), ...array(row.contextOptions)].map(num).filter(Boolean),
  ).sort((a, b) => a - b)
  const value = row.billing?.credits ?? row.rateBadge?.multiplier ?? row.rate?.multiplier ?? row.rate
  const rate =
    typeof value === 'string' && /^[x×]?[0-9]+(\.[0-9]+)?[x×]?$/i.test(value)
      ? Number(value.replace(/[x×]/gi, ''))
      : value
  const rawLabel = string(
    row.rateLabel ||
      row.rateBadge?.label ||
      row.rateBadge?.text?.zh ||
      row.rate?.label ||
      row.rateBadge?.text,
  )
  const free =
    row.rateUnknown || row.billing?.rateUnknown
      ? null
      : (row.free ?? row.billing?.free ?? row.isFree ?? (rate === 0 || rawLabel === '免费' ? true : null))
  const image =
    row.supportsImages ??
    row.supportsImage ??
    row.attachment ??
    row.vision ??
    row.inputModalities?.includes('image')
  return {
    id: row.id,
    name: string(row.name) || row.id,
    channel,
    context,
    windows,
    maxOutput: num(row.maxTokens) || num(row.output) || num(row.maxOutputLength),
    image: typeof image === 'boolean' ? image : null,
    tools: typeof row.tools === 'boolean' ? row.tools : null,
    efforts: unique(
      array(row.efforts ?? row.reasoning?.supportedEfforts)
        .map((e) => string(e?.id ?? e))
        .filter(Boolean),
    ),
    free: free === true,
    rate: Number.isFinite(rate) ? rate : null,
    label:
      free === true
        ? '免费'
        : row.rateUnknown || row.billing?.rateUnknown
          ? '价格未知'
          : rawLabel || (Number.isFinite(rate) ? rate + '×' : row.subscriptionOnly ? '限订阅' : '价格未知'),
  }
}
export function quota(account, id) {
  const windows = array(account.windows).filter(
    (w) =>
      (!w.models?.length || w.models.includes(id)) &&
      !w.notModels?.includes(id) &&
      !w.aside &&
      w.active !== false,
  )
  // An unrelated package must never be counted toward this model.
  return windows.length
    ? windows
    : account.windows?.length
      ? []
      : Number.isFinite(account.balance)
        ? [{ name: '余额', balance: account.balance, unit: account.unit || '积分' }]
        : []
}
// An upstream ID is only unique within its platform. Never parse a user-supplied
// route into an endpoint. Dispatch always looks it up in the active catalog.
export function routeId(channel, raw) {
  const id = channel + '::' + raw
  return id.length <= 256 ? id : channel + ':hash:' + digest(raw)
}
export function registry(state, now = Date.now()) {
  const entries = new Map()
  for (const a of state.accounts) {
    const cfg = state.settings[a.channel] || {}
    if (!a.enabled || cfg.enabled === false) continue
    for (const m of a.models || []) {
      const k = key(a.channel, m.id)
      if (state.disabled.includes(k)) continue
      let c = entries.get(k)
      const stale = a.source !== 'live' || !Number.isFinite(a.at) || now - a.at > 180000 || a.at > now
      if (!c) {
        c = {
          ...m,
          k,
          channel: a.channel,
          route: routeId(a.channel, m.id),
          platform: spec(a.channel).title,
          accounts: [],
          stale,
          at: a.at,
        }
        entries.set(k, c)
      }
      c.accounts.push({
        id: a.id,
        mask: a.mask,
        windows: quota(a, m.id),
        balance: a.balance,
        capacity: a.capacity,
        unit: a.unit || '积分',
        status: a.status,
        at: a.at,
        source: a.source,
        error: a.error,
        included: a.status === 'active' && (cfg.policy !== 'manual' || cfg.preferred === a.id),
      })
      if (c.label !== m.label || stale) {
        c.label = '按账号或刷新状态确认'
        c.free = false
        c.rate = null
      }
      if (c.image !== m.image) c.image = null
      if (c.tools !== m.tools) c.tools = null
      c.windows = c.windows.filter((n) => m.windows.includes(n))
      c.efforts = c.efforts.filter((n) => m.efforts.includes(n))
      if (c.maxOutput !== m.maxOutput)
        c.maxOutput = c.maxOutput && m.maxOutput ? Math.min(c.maxOutput, m.maxOutput) : undefined
      if (c.context !== m.context) c.context = undefined
      c.stale ||= stale
      c.at = Math.min(c.at, a.at)
    }
  }
  return [...entries.values()].map((c) =>
    c.stale ? { ...c, label: '价格暂不可用', free: false, rate: null } : c,
  )
}
// A platform-reported account total takes precedence over overlapping packages.
// Avoid adding plan windows, unknown balances, or quantities in different units.
export function remaining(c, now = Date.now()) {
  const accounts = c.accounts.filter((a) => a.included)
  const stale = accounts.some(
    (a) => a.source !== 'live' || !Number.isFinite(a.at) || now - a.at > 180000 || a.at > now || a.error,
  )
  const amounts = accounts.map((a) => {
    if (Number.isFinite(a.balance)) return { value: a.balance, unit: a.unit }
    const w = a.windows.length === 1 ? a.windows[0] : null
    if (w && Number.isFinite(w.balance)) return { value: w.balance, unit: w.unit || a.unit }
    return null
  })
  const unit = amounts[0]?.unit
  const total =
    unit &&
    amounts.every((x) => x?.unit === unit) &&
    (amounts.length === 1 || (unit === '积分' && accounts.every((a) => Number.isFinite(a.balance))))
      ? amounts.reduce((sum, x) => sum + x.value, 0)
      : null
  // The bar uses the same scope as the number. Never infer a capacity from a
  // remaining balance, or add together limits of overlapping packages.
  const limits = accounts.map((a, i) => {
    const w = a.windows.length === 1 ? a.windows[0] : null
    const limit =
      a.capacity ?? (w && w.balance === amounts[i]?.value && (!w.unit || w.unit === unit) ? w.limit : null)
    return Number.isFinite(limit) && limit > 0 && limit >= amounts[i]?.value ? limit : null
  })
  const capacity = total != null && limits.every((n) => n != null) ? limits.reduce((a, b) => a + b, 0) : null
  return {
    total,
    capacity,
    unit,
    stale,
    count: accounts.length,
    details: accounts.some(
      (a) => a.windows.some((w) => Number.isFinite(w.balance)) || Number.isFinite(a.balance),
    ),
  }
}
export function selection(state, c, sid) {
  return state.sessions[key(sid, c.route)]?.params || state.params[c.k] || {}
}
export function paramsFor(choice, input = {}) {
  const { context, output, effort } = input
  if (context && !choice.windows.includes(context)) throw Error('上下文档位已改变，请重新选择')
  if (output && (!num(output) || !choice.maxOutput || output > choice.maxOutput))
    throw Error('请重新选择输出上限')
  if (effort && !choice.efforts.includes(effort)) throw Error('当前平台不支持此思考档位')
  if (output && (context || choice.context) && output >= (context || choice.context))
    throw Error('输出上限必须小于上下文')
  return { context: context || null, output: output || null, effort: effort || null }
}
export function setParams(state, c, sid, input) {
  const params = paramsFor(c, input)
  state.params[c.k] = params
  if (sid) state.sessions[key(sid, c.route)] = { k: c.k, params }
}
export function listModels(state, now = Date.now()) {
  return registry(state, now)
    .filter((c) => !state.onlyFree || c.free)
    .map((c) => ({
      provider: providerFor(c.channel),
      id: c.route,
      name: c.name,
      description: [c.platform, c.id, c.label, c.image === true ? '支持图片' : ''].join(' · '),
      badge: {
        text: (c.image === true ? '▧ ' : '') + c.label.replace(/^([0-9.]+)×$/, '×$1'),
        tone: c.free ? 'success' : 'neutral',
      },
      inputModalities: ['text', 'image'],
    }))
}
export function inspect(messages = []) {
  let chars = 0,
    images = 0,
    other = 0
  const refs = []
  function visit(content) {
    if (typeof content === 'string') {
      chars += content.length
      return
    }
    for (const b of array(content)) {
      if (!b || b.offloaded) continue
      if (b.type === 'image') {
        images++
        refs.push(b.attachment?.id ?? b.attachment ?? b)
      } else if (['audio', 'video', 'file'].includes(b.type)) {
        other++
        refs.push(b.attachment ?? b)
      } else if (Array.isArray(b.content)) visit(b.content)
      else chars += typeof b.text === 'string' ? b.text.length : JSON.stringify(b).length
    }
  }
  for (const m of messages) visit(m.content)
  return { images, other, estimate: Math.ceil(chars / 2) + images * 1000, stamp: digest(refs) }
}
export function adapt(messages, descriptions = []) {
  let index = 0
  const convert = (content) =>
    !Array.isArray(content)
      ? content
      : content.map((b) => {
          if (b.offloaded) return b
          if (b.type === 'image')
            return { type: 'text', text: descriptions[index++] || '[图片已按用户选择略过]' }
          if (['audio', 'video', 'file'].includes(b.type))
            return { type: 'text', text: '[附件已按用户选择略过]' }
          if (Array.isArray(b.content)) return { ...b, content: convert(b.content) }
          return b
        })
  return messages.map((m) => ({ ...m, content: convert(m.content) }))
}
