import { LlmAdapter } from '@deepseek-ai/dsh-llm'
import { home } from './state.js'
import { service } from './service.js'
import { provider } from './models.js'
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
export function apply(ctx) {
  ctx.inject(['connection', 'llm'], (host) => {
    let reg,
      signature = ''
    function changed() {
      const next = JSON.stringify(api.list())
      if (next !== signature) {
        signature = next
        reg?.replace?.([provider])
      }
    }
    const api = service(host, home(host), {
      changed,
      history: (id) => host.get('sessions')?.get(id)?.deriveMessages() || [],
    })
    class Adapter extends LlmAdapter {
      providerInfo() {
        return { id: provider, name: '免费额度' }
      }
      listModels() {
        return Promise.resolve(api.list())
      }
      // Keep media intact until the session-specific compatibility check runs.
      async resolveModel(_, id) {
        return {
          provider,
          id,
          name: api.list().find((m) => m.id === id)?.name || id,
          inputModalities: ['text', 'image'],
        }
      }
      stream(opts) {
        return api.stream(opts)
      }
    }
    reg = host.llm.registerAdapter([provider], new Adapter())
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
