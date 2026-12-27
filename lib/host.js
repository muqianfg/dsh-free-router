import { LlmAdapter } from '@deepseek-ai/dsh-llm'
import { home } from './state.js'
import { service } from './service.js'
import { provider, providerFor } from './models.js'
import { channels } from './channel/index.js'
export const name = 'dsh-free-quota'
const route = 'free-quota'
export function rpc(host, api) {
  return {
    path: '/api/' + route,
    methods: ['POST'],
    requestBody: 'buffered',
    async fetch(req) {
      let rpcId = ''
      const reply = (result) =>
        Response.json(
          { type: 'server-response', rpcId, result },
          { headers: { 'cache-control': 'no-store' } },
        )
      try {
        const origin = req.headers.get('origin'),
          url = new URL(req.url)
        if (
          req.method !== 'POST' ||
          req.headers.get('content-type')?.split(';')[0] !== 'application/json' ||
          (origin && new URL(origin).host !== (req.headers.get('host') || url.host)) ||
          host.connection.requestRejection?.(req) !== undefined
        )
          return new Response(null, { status: 403 })
        const body = await req.text()
        if (Buffer.byteLength(body) > 16384) throw Error()
        const msg = JSON.parse(body)
        if (
          msg.type !== 'client-request' ||
          msg.method !== route ||
          typeof msg.rpcId !== 'string' ||
          msg.rpcId.length > 256
        )
          throw Error()
        rpcId = msg.rpcId
        const { method, payload } = msg.payload
        return reply({ ok: true, value: await api.action(method, payload) })
      } catch (e) {
        const message =
          /^(无效|当前平台|上下文档位|请重新选择|已有登录|账号已|确认已|输出上限|不支持此操作|模型目录已)/.test(
            e.message,
          )
            ? e.message
            : '操作未完成，请检查登录状态、账号占用及数据目录。'
        return reply({ ok: false, error: { code: 'free-quota/error', message, details: {} } })
      }
    },
  }
}
// Empty provider catalogs do not add a menu section. Keep the previous
// provider registered for in-flight chats without publishing duplicate rows.
const titles = new Map(channels.map((c) => [providerFor(c.id), c.title]))
export const routes = [...titles.keys(), provider]
export class PlatformAdapter extends LlmAdapter {
  constructor(api) {
    super()
    this.api = api
  }
  providerInfo(id) {
    return { id, name: titles.get(id) || '免费额度' }
  }
  async listModels(id) {
    return this.api.list().filter((m) => m.provider === id)
  }
  async resolveModel(owner, id) {
    const row = this.api.list().find((m) => m.id === id && (owner === provider || m.provider === owner))
    // Preserve images for the preflight check, including legacy sessions.
    return { provider: owner, id, name: row?.name || id, inputModalities: ['text', 'image'] }
  }
  stream(opts) {
    return this.api.stream(opts)
  }
}
export function apply(ctx) {
  ctx.inject(['connection', 'llm'], (host) => {
    let reg,
      signature = ''
    function changed() {
      const next = JSON.stringify(api.list())
      if (next !== signature) {
        signature = next
        reg?.replace?.(routes)
      }
    }
    const api = service(host, home(host), {
      changed,
      history: (id) => host.get('sessions')?.get(id)?.deriveMessages() || [],
    })
    reg = host.llm.registerAdapter(routes, new PlatformAdapter(api))
    host.effect(() => host.connection.fetch.register(rpc(host, api)))
    host.effect(() => {
      const run = () => void api.tick().catch(() => host.logger?.warn?.('免费额度任务未完成'))
      const timer = setInterval(run, 60000)
      timer.unref?.()
      run()
      return async () => {
        clearInterval(timer)
        await api.close()
      }
    })
  })
}
