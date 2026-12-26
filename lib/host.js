import { LlmAdapter } from '@deepseek-ai/dsh-llm'
import { bridge, endpoint } from './bridge.js'
import { createEngine, provider } from './router.js'
import { createStore, statePath } from './state.js'

export const name = 'dsh-free-router'
export function apply(ctx) {
  ctx.inject(['connection','llm'], host => {
    const store = createStore(statePath(host))
    const engine = createEngine({ llm:host.llm, store, snapshot:bridge(host), warn:m => host.logger?.warn?.(m) })
    class FreeAdapter extends LlmAdapter {
      providerInfo() { return { id:provider, name:'Free Router · 仅免费' } }
      listModels() { return engine.listModels() }
      stream(options) { return engine.stream(options) }
    }
    const registration = host.llm.registerAdapter([provider], new FreeAdapter())
    let signature = ''
    host.effect(() => host.connection.fetch.register(endpoint(host, async (method, payload, signal) => {
      if (method === 'toggle') store.toggle(payload.id, payload.on)
      const view = await engine.view(signal)
      const next = JSON.stringify(view.routes.map(c => [c.id,c.route]))
      if (signature !== next) {
        signature = next
        registration?.replace?.([provider])
      }
      return view
    })))
  })
}
