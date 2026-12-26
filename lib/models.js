import { digest } from './state.js'
export const provider = 'free-quota'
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
export function registry(state, now = Date.now()) {
  const groups = new Map()
  for (const a of state.accounts) {
    if (!a.enabled || state.settings[a.channel]?.enabled === false) continue
    for (const m of a.models || []) {
      const k = key(a.channel, m.id)
      if (state.disabled.includes(k)) continue
      const id = state.aliases[k] || m.id
      if (!groups.has(id)) groups.set(id, { id, name: state.aliases[k] ? id : m.name, choices: [] })
      const choices = groups.get(id).choices
      let c = choices.find((x) => x.channel === a.channel && x.id === m.id)
      const stale = a.source !== 'live' || now - a.at > 180000 || a.at > now
      if (!c) {
        c = { ...m, k, accounts: [], stale, at: a.at }
        choices.push(c)
      }
      c.accounts.push({
        id: a.id,
        mask: a.mask,
        windows: quota(a, m.id),
        status: a.status,
        at: a.at,
        source: a.source,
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
  return [...groups.values()].map((g) => ({
    ...g,
    choices: g.choices.map((c) => (c.stale ? { ...c, label: '价格暂不可用', free: false, rate: null } : c)),
  }))
}
export function selection(state, group, sid) {
  const session = state.sessions[key(sid, group.id)]
  const k =
    session?.k || state.defaults[key(group.id)] || (group.choices.length === 1 ? group.choices[0].k : null)
  const choice = group.choices.find((c) => c.k === k)
  return { choice, params: session?.params || state.params[key(group.id, k)] || {}, k }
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
export function choose(state, group, sid, k, input) {
  const c = group.choices.find((c) => c.k === k)
  if (!c) throw Error('请重新选择平台')
  const params = paramsFor(c, input ?? state.params[key(group.id, k)] ?? {})
  state.defaults[key(group.id)] = k
  state.params[key(group.id, k)] = params
  if (sid) state.sessions[key(sid, group.id)] = { k, params }
}
export function listModels(state, now = Date.now()) {
  return registry(state, now).flatMap((g) => {
    const choices = g.choices.filter((c) => !state.onlyFree || c.free)
    if (!choices.length) return []
    const count = new Set(choices.map((c) => c.channel)).size
    return [
      {
        provider,
        id: g.id,
        name: g.name + ' · ' + count + ' 个平台',
        description: g.id,
        inputModalities: ['text', 'image'],
      },
    ]
  })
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
