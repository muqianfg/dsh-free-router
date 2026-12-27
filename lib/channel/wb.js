// WorkBuddy Connect 0.3.21, Sun Zhengnan, MIT. See NOTICE.md.
import { WorkBuddyCredentialStore, WorkBuddyLoginClient } from '../../vendor/wb/lib/auth.js'
import {
  WorkBuddyUpstreamClient,
  prepareChatBody,
  prepareInternationalChatBody,
} from '../../vendor/wb/lib/upstream.js'
import { WORKBUDDY_VARIANTS } from '../../vendor/wb/lib/variants.js'
import { createWorkBuddyShim } from '../../vendor/wb/lib/shim.js'
import { WorkBuddyCatalog } from '../../vendor/wb/lib/catalog.js'
import { createWorkBuddyAdapter } from '../../vendor/wb/lib/adapter.js'
import { scopedStream } from './index.js'
import { setTimeout as delay } from 'node:timers/promises'
import { save, load } from '../state.js'
import { join } from 'node:path'
export function connect(host, dir, a) {
  const variant = WORKBUDDY_VARIANTS.find((v) => v.id === a.channel)
  const api = new WorkBuddyUpstreamClient(),
    login = new WorkBuddyLoginClient()
  const store = new WorkBuddyCredentialStore({ variant, dataDir: dir, refresh: (c) => api.refreshToken(c) })
  const cat = new WorkBuddyCatalog({ region: variant.region, initial: [] })
  const file = join(dir, 'catalog.json')
  let models = load(file, []),
    shim,
    built
  cat.set(models, 'saved')
  async function withCredential(fn) {
    const c = await store.resolve()
    if (!c) throw Error('auth_expired')
    try {
      return await fn(c)
    } catch (e) {
      if (!/http 401/i.test(e.message)) throw e
      return fn(await store.forceRefresh(c))
    }
  }
  return {
    async login(show, signal) {
      const attempt = await login.begin(variant.region)
      try {
        show(attempt.authUrl)
        for (;;) {
          await delay(2400, null, { signal })
          const outcome = await login.poll(attempt)
          signal.throwIfAborted()
          if (outcome.status !== 'complete') continue
          const { tokens, account } = outcome
          const region = tokens.domain
            ? tokens.domain.endsWith('workbuddy.ai')
              ? 'global'
              : 'cn'
            : variant.region
          if (region !== variant.region) throw Error('账号地区不匹配')
          await store.save({
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            expiresAtMs: Date.now() + Math.max(0, tokens.expiresInSec) * 1000,
            domain: tokens.domain,
            region,
            uid: account.uid,
            enterpriseId: account.enterpriseId,
            nickname: account.nickname,
            source: 'login',
          })
          return account.uid
        }
      } finally {
        login.forget(attempt.state)
      }
    },
    async refresh(signal) {
      models = await withCredential((c) => api.fetchModels(c, signal))
      save(file, models)
      cat.set(models, 'live', Date.now())
      built?.invalidate()
      const wallet = await withCredential((c) => api.fetchCredits(c)).catch(() => null)
      return {
        models: cat.all(),
        source: 'live',
        windows: wallet?.accounts?.map((p) => ({
          name: p.packageName,
          balance: p.remain,
          limit: p.size,
          unit: '积分',
          resetsAt: p.cycleEndTime || p.packageEndTime,
        })),
        balance: wallet?.total,
        capacity: wallet?.totalSize,
      }
    },
    async check(claim, signal) {
      if (claim) await withCredential((c) => api.checkIn(c, signal))
      const status = await withCredential((c) => api.checkInStatus(c, signal))
      return {
        verified: status.claimed === true,
        credit: status.todayCredit || null,
        kind: status.claimed ? 'done' : claim ? 'pending' : 'not-claimed',
      }
    },
    async *chat(o, params) {
      if (!built) {
        shim = createWorkBuddyShim({
          store,
          client: api,
          catalog: cat,
          accountEpoch: () => 0,
          prepareBody: variant.region === 'global' ? prepareInternationalChatBody : prepareChatBody,
          defaultEffortFor: (id) => cat.current().find((m) => m.id === id)?.reasoning?.defaultEffort,
          onSessionDead: () => {
            a.status = 'needs_relogin'
          },
          onAccountRestricted: () => {
            a.status = 'restricted'
          },
        })
        if (!(await shim.ready)) throw Error('upstream_changed')
        built = createWorkBuddyAdapter({
          shim,
          catalog: cat,
          providerId: a.channel,
          displayName: variant.displayName,
          modelIdentity: variant.modelIdentity,
          resolveAttachments: () => host.get('attachments'),
        })
      }
      cat.set(
        models.map((m) => (m.id === o.model && params.context ? { ...m, contextWindow: params.context } : m)),
        'live',
      )
      built.invalidate()
      yield* scopedStream(built.adapter, a.channel, o)
    },
    async close() {
      await shim?.close()
    },
  }
}
