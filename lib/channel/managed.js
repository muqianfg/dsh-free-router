// Uses only the managed account and transport libraries, without a second DSH provider.
import { createManagedChannelManager } from '../../vendor/channels/lib/managed-channel.js'
import { privateContext } from '../state.js'
import { scopedStream } from './index.js'
import { join } from 'node:path'
export async function connect(host, dir, a) {
  const id = a.channel
  const { default: spec } = await import('../../vendor/channels/lib/managed-providers/' + id + '.js')
  const { ctx, adapters } = privateContext(host, dir)
  const manager = createManagedChannelManager(ctx, spec, {
    stateFile: join(dir, 'enabled.json'),
    catalogFile: join(dir, 'catalog.json'),
    modelSettingsFile: join(dir, 'params.json'),
  })
  const call = (method, extra = {}, signal) =>
    manager.call('managed.' + method, { provider: id, ...extra }, signal)
  const registered = async (signal) => {
    if (!adapters.size) await call('setEnabled', { enabled: true }, signal)
  }
  return {
    async login(show, signal, input) {
      if (id === 'qwenwork' && !input.agreed) throw Error('请先阅读并确认千问办公平台政策')
      const timer = setInterval(() => {
        try {
          const s = manager.getLoginState()
          if (s.loginUrl) show(s.loginUrl, s.loginUserCode)
        } catch {}
      }, 350)
      try {
        const result = await call(
          'login',
          id === 'quwork'
            ? { sms: { phone: input.phone, code: input.code, agreed: input.agreed === true } }
            : {},
          signal,
        )
        if (!result.signedIn) throw Error('auth_expired')
        a.remote = result.id
        if (id === 'qwenwork')
          await call('updateAccount', { accountId: a.remote, patch: { dataPolicyAgreed: true } }, signal)
        return result.uid || result.id
      } finally {
        clearInterval(timer)
      }
    },
    async refresh(signal) {
      const result = await call('refreshModels', {}, signal)
      await registered(signal)
      const data = await call('snapshot', {}, signal)
      const acc = data.accounts.find((x) => x.id === a.remote)
      if (!acc?.signedIn) throw Error('auth_expired')
      return {
        models: result.models,
        source: result.source,
        windows: acc.windows,
        balance: acc.balance,
        unit: acc.unit,
        quotaError: !!acc.error,
      }
    },
    async check(claim, signal) {
      const payload = { accountId: a.remote }
      if (claim) await call('checkin', payload, signal)
      const r = await call('checkinStatus', payload, signal)
      return {
        verified: ['done', 'already-claimed', 'claimed'].includes(r.outcome),
        kind: r.outcome,
        credit: r.credit,
      }
    },
    async *chat(o, p) {
      await registered(o.signal)

      const models = await call('models', {}, o.signal)
      const current = models.models.find((m) => m.id === o.model)
      if (!current) throw Error('model_unavailable')
      if (!current.enabled) await call('setModelEnabled', { modelId: o.model, enabled: true }, o.signal)
      if (p.context || current.params?.contextWindow)
        await call(
          'setModelParams',
          { modelId: o.model, params: { contextWindow: p.context || null } },
          o.signal,
        )
      const route = adapters.keys().next().value || id
      yield* scopedStream(adapters.get(route), route, o)
    },
    async close() {
      manager.dispose()
      await ctx.close()
    },
  }
}
