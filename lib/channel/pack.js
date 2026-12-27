import { mountBackend } from '../../vendor/channels/lib/backend.js'
import { privateContext } from '../state.js'
import { scopedStream } from './index.js'
import { setTimeout as delay } from 'node:timers/promises'
import { join } from 'node:path'
export function connect(host, dir, a) {
  const id = a.channel
  const { ctx, adapters } = privateContext(host, dir)
  let rpc
  mountBackend(
    ctx,
    (fn) => {
      rpc = fn
    },
    {
      catalogDir: dir,
      qoderCatalogFile: join(dir, 'catalog.json'),
      isRaccoonUnifiedModels: () => false,
      isTraeMaxMode: () => false,
      routingMode: () => 'manual',
    },
  )
  async function call(method, params = {}, signal) {
    const r = await rpc(method, { provider: id, ...params }, signal)
    if (!r?.ok) throw Error(r?.error?.message || 'upstream_changed')
    return r.value
  }
  return {
    async login(show, signal) {
      const first = await call('account.create', { method: 'browser' }, signal)
      a.remote = first.accountId
      show(first.loginUrl)
      for (;;) {
        await delay(2000, null, { signal })
        const r = await call('login.poll', { accountId: a.remote }, signal)
        if (r.done) {
          if (!r.success) throw Error('auth_expired')
          break
        }
      }
      return a.remote
    },
    async refresh(signal) {
      await call('provider.setEnabled', { enabled: true }, signal)
      const meta = await call('model.refresh', {}, signal)
      const catalog = await call('model.list', {}, signal)
      const wallet = await call('credits.balances', {}, signal).catch(() => null)
      const account = wallet?.accounts?.find((row) => row.accountId === a.remote)
      return {
        models: catalog.models.filter((m) => !m.dead),
        source: meta.source || catalog.source,
        windows: account?.balance?.packages
          ?.filter((p) => p.active !== false)
          .map((p) => ({
            ...p,
            balance: p.remaining,
            limit: id === 'raccoon' || p.unlimited ? null : p.total,
            unit: /^credits?$/i.test(p.unit) ? '积分' : p.unit,
            resetsAt: p.expiresAt || p.deductionEndTime,
          })),
        balance: account?.balance?.total,
        quotaError: !account?.balance || !!account.error,
      }
    },
    async check(claim, signal) {
      if (claim) await call('credits.claimAll', { accountIds: [a.remote] }, signal)
      const data = await call('credits.status', { accountId: a.remote }, signal)
      const s = data.accounts?.find((x) => x.accountId === a.remote)?.status
      if (!s || typeof s.todayCheckedIn !== 'boolean') throw Error('upstream_changed')
      return {
        verified: s.todayCheckedIn,
        kind: s.todayCheckedIn ? 'already-claimed' : claim ? 'pending' : 'not-claimed',
      }
    },
    async *chat(o, p) {
      await call('provider.setEnabled', { enabled: true }, o.signal)
      const row = (await call('model.list', {}, o.signal)).models.find((m) => m.id === o.model)
      if (!row) throw Error('model_unavailable')
      if (row.disabled) await call('model.setDisabled', { modelId: o.model, disabled: false }, o.signal)
      if (p.context || a.overrides?.includes(o.model)) {
        await call(
          'model.setParams',
          { modelId: o.model, params: { contextWindow: p.context || null }, contextOnly: true },
          o.signal,
        )
        a.overrides = (a.overrides || []).filter((id) => id !== o.model)
        if (p.context) a.overrides.push(o.model)
      }
      yield* scopedStream(adapters.get(id), id, o)
    },
    close: () => ctx.close(),
  }
}
