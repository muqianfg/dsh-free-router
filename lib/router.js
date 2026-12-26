import { summarize } from './policy.js'
import { modelId } from './channels.js'
export const provider = 'free-router'

export function createEngine({ llm, store, snapshot, clock = Date.now, warn = () => {} }) {
  const locks = new Set()
  async function inspect(signal) {
    const entries = await snapshot(signal)
    return summarize(entries, store.read(), clock())
  }
  async function available(candidates, signal) {
    const catalogs = new Map()
    await Promise.all([...new Set(candidates.map(c => c.route))].map(async route => {
      try { catalogs.set(route, new Set((await llm.listModels(route)).map(m => m.id))) } catch {}
    }))
    signal?.throwIfAborted()
    return candidates.filter(c => catalogs.get(c.route)?.has(c.id))
  }
  async function view(signal) {
    const { log } = store.read()
    let result
    try { result = await inspect(signal) }
    catch { return { connected:false, cards:[], routes:[], log } }
    const routes = (await available(result.candidates, signal)).map(c =>
      ({ ...c, end:Number.isFinite(c.end) ? c.end : null }))
    return { connected:true, cards:result.cards, routes, log }
  }
  async function listModels() {
    const { routes } = await view()
    return [...new Set(routes.map(c => c.id))].map(id => ({ provider, id, name:id }))
  }
  async function* stream(options) {
    const { model, signal } = options
    let route = '', status = '拦截', tokens = null
    const at = clock()
    try {
      signal?.throwIfAborted()
      if (!modelId(model) || options.provider !== provider) throw Error('无效的模型请求')
      const initial = await inspect(signal)
      const matching = initial.candidates.filter(c => c.id === model)
      const live = await available(matching, signal)
      const latest = await inspect(signal)
      signal?.throwIfAborted()
      const chosen = latest.candidates.find(c => c.id === model && !locks.has(c.route) &&
        live.some(x => x.route === c.route))
      if (!chosen) throw Error('没有可用的免费渠道，请检查额度、目录、并发占用和路由授权。')
      route = chosen.route
      locks.add(route)
      status = '中断'
      // Never replay a request on a different provider after dispatch.
      for await (const part of llm.stream({ ...options, provider:route })) {
        signal?.throwIfAborted()
        if (part.type === 'usage') {
          const u = part.usage || {}
          const count = u.totalTokens ?? (u.inputTokens + u.outputTokens + (u.cacheReadTokens ?? 0) + (u.cacheWriteTokens ?? 0))
          if (Number.isSafeInteger(count) && count >= 0) tokens = count
        }
        if (part.type === 'finish') status = part.reason?.kind === 'error' ? '失败'
          : part.reason?.kind === 'aborted' ? '取消' : '完成'
        yield part
      }
    } catch (error) {
      if (signal?.aborted) status = '取消'
      else if (route) status = '失败'
      if (signal?.aborted) throw error
      throw Error(route ? '上游请求失败，未自动重放。' : '免费路由已拦截，请检查授权、实时目录和额度。')
    } finally {
      if (route) locks.delete(route)
      try { store.record({ at, model:modelId(model) ? model : '—', route, status, tokens }) }
      catch { warn('Free Router 本地历史写入失败') }
    }
  }
  return { view, listModels, stream }
}
