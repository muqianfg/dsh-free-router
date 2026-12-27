import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { service, safeUrl } from '../lib/service.js'
import { adapt, inspect, model, quota, key } from '../lib/models.js'
import { classify } from '../lib/pool.js'
import { privateContext } from '../lib/state.js'
const text = { type: 'text-delta', text: '这是图中内容', index: 0 },
  end = { type: 'finish', reason: { kind: 'stop' } }
const chunks = async (gen) => Array.fromAsync(gen)
const img = { type: 'image', attachment: { id: 'pic' } },
  past = [{ role: 'user', content: [img, { type: 'text', text: '昨天的问题' }] }]
function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'fq-test-'))
  let now = Date.UTC(2026, 11, 26, 2, 6)
  const calls = [],
    checks = [],
    sim = { history: past, verified: false, fail: null }
  const factory = async (_, path, a) => ({
    login: async (show) => {
      show('https://example.org', 'OK')
      return 'private-user'
    },
    refresh: async () => ({ source: 'remote', models: [{ id: 'one', isFree: true }], balance: 34 }),
    check: async (claim) => {
      checks.push(claim)
      return { verified: sim.verified, kind: 'done', queryFailed: sim.failed }
    },
    async *chat(req, p) {
      calls.push({ a, req, p })
      if (sim.fail) yield* sim.fail(a, req)
      yield text
      yield { type: 'usage', usage: { inputTokens: 10, outputTokens: 5 } }
      yield end
    },
    close: async () => {},
  })
  const build = () => service({}, dir, { clock: () => now, factory, history: () => sim.history })
  const api = build()
  t.after(async () => {
    await api.close()
    rmSync(dir, { recursive: true, force: true })
  })
  function add(channel, extra = {}) {
    const a = {
      id: randomUUID(),
      channel,
      enabled: true,
      mask: '***',
      balance: 10,
      at: now,
      attempt: now,
      status: 'active',
      source: 'live',
      models: [
        model(
          {
            id: 'M',
            name: 'Sample',
            isFree: true,
            contextWindow: 500000,
            contextOptions: [500000, 1000000],
            maxTokens: 10000,
            supportsImage: false,
            efforts: ['high'],
            ...extra,
          },
          channel,
        ),
      ],
    }
    api.state.accounts.push(a)
    return a
  }
  const sid = 'thread',
    id = 'trae::M'
  const view = () => api.action('view', { id, sid })
  const choose = (channel, params = {}, s = sid) =>
    api.action('params', { id: channel + '::M', sid: s, params, panel: true })
  const stream = (messages = [], other = {}) =>
    chunks(api.stream({ provider: 'free-quota', model: id, sessionId: sid, messages, ...other }))
  const resolve = async (mode, vision) =>
    api.action('resolve', { id, sid, mode, vision, tag: (await view()).warn.tag })
  return {
    add,
    choose,
    stream,
    view,
    api,
    dir,
    calls,
    checks,
    sim,
    resolve,
    build,
    advance: (ms) => {
      now += ms
    },
  }
}
test('identical IDs stay platform-specific, with one entry per account pool', async (t) => {
  const f = setup(t)
  f.add('trae')
  f.add('trae')
  f.add('workbuddy', { supportsImage: true })
  f.add('codearts', { id: 'm' })
  assert.deepEqual(
    f.api.list().map((c) => [c.provider, c.name]),
    [
      ['free-quota-trae', 'Sample'],
      ['free-quota-workbuddy', 'Sample'],
      ['free-quota-codearts', 'Sample'],
    ],
  )
  assert.equal((await f.view()).current.accounts.length, 2)
  await assert.rejects(f.stream([], { model: 'M' }), /重新选择/)
  await assert.rejects(f.api.action('alias', { channel: 'codearts', raw: 'm', alias: 'M' }), /未知操作/)
  await f.stream(past, { model: 'workbuddy::M' })
  assert.equal(f.calls[0].req.model, 'M')
  assert.equal(f.calls[0].a.channel, 'workbuddy')
  await f.api.action('models', { channel: 'trae', all: true, on: false })
  await assert.rejects(f.stream(), /重新选择/)
  assert.equal(f.api.list().length, 2)
})
test('account totals are not added to packages or mixed units, manual account and age are respected', async (t) => {
  const f = setup(t),
    a = f.add('trae'),
    b = f.add('trae')
  a.windows = [
    { name: 'A', balance: 10 },
    { name: 'B', balance: 9 },
  ]
  b.balance = 4.25
  f.add('workbuddy')
  assert.equal((await f.view()).balance.total, 14.25)
  b.unit = '次'
  assert.equal((await f.view()).balance.total, null)
  await f.api.action('configure', { channel: 'trae', policy: 'manual', preferred: a.id })
  assert.equal((await f.view()).balance.total, 10)
  a.balance = null
  assert.equal((await f.view()).balance.total, null)
  a.balance = 0
  assert.equal((await f.view()).balance.total, 0)
  f.advance(180001)
  assert.equal((await f.view()).balance.stale, true)
})
test('upgrades old per-model preferences without reviving aliases or routing ambiguous sessions', async (t) => {
  const f = setup(t),
    a = f.add('trae'),
    s = f.api.state
  const k = key(a.channel, 'M')
  s.defaults = { [key('merged')]: k }
  s.aliases = { [k]: 'merged' }
  s.params[key('merged', k)] = { context: 500000 }
  s.sessions[key('thread', 'merged')] = { k, params: { context: 1000000 } }
  await f.api.action('filter', { on: false })
  const upgraded = f.build()
  try {
    assert.equal(upgraded.list()[0].id, 'trae::M')
    assert.equal((await upgraded.action('view', { id: 'trae::M', sid: 'thread' })).params.context, 1000000)
    assert.equal((await upgraded.action('view', { id: 'trae::M', sid: 'other' })).params.context, 500000)
    assert.equal(upgraded.state.aliases, undefined)
    assert.equal(upgraded.state.accounts[0].id, a.id)
  } finally {
    await upgraded.close()
  }
})
test('explicit session retains tiers across restart and rejects unsupported options', async (t) => {
  const f = setup(t)
  f.add('trae')
  f.add('workbuddy', { contextOptions: [] })
  await f.choose('trae', { context: 1000000, effort: 'high', output: 8000 })
  await f.choose('workbuddy', { context: 500000 }, 'other')
  await assert.rejects(f.choose('workbuddy', { context: 1000000 }), /上下文/)
  await assert.rejects(f.choose('trae', { output: 30000 }), /输出/)
  await assert.rejects(f.choose('trae', { effort: 'unknown' }), /思考/)
  await f.stream()
  assert.equal(f.calls[0].p.context, 1000000)
  assert.equal(f.calls[0].req.maxTokens, 8000)
  assert.equal(f.calls[0].req.reasoningEffort, 'high')
  const reopened = f.build()
  assert.equal((await reopened.action('view', { id: 'trae::M', sid: 'thread' })).params.context, 1000000)
  assert.equal((await reopened.action('view', { id: 'workbuddy::M', sid: 'new' })).params.context, 500000)
  await reopened.close()
})
test('image warning includes history and retry is one use, original remains intact', async (t) => {
  const f = setup(t)
  f.add('trae')
  assert.equal((await f.view()).info.images, 1)
  await assert.rejects(f.stream(past), /1 张图片/)
  assert.equal(f.calls.length, 0)
  await f.resolve('ignore')
  await f.stream(past)
  assert.equal(inspect(f.calls[0].req.messages).images, 0)
  assert.equal(past[0].content[0].type, 'image')
  await assert.rejects(f.stream(past), /图片/)
  await f.resolve('ignore')
  await assert.rejects(f.stream(past.concat(past)), /2 张图片/)
  await f.resolve('cancel')
  assert.equal(f.calls.length, 1)
})
test('confirmation expires and tools and image confirmations can coexist', async (t) => {
  const f = setup(t)
  f.add('trae', { tools: false })
  const send = () => f.stream(past, { tools: [{ name: 'demo' }] })
  await assert.rejects(send(), /工具/)
  await f.resolve('tools')
  await assert.rejects(send(), /图片/)
  await f.resolve('ignore')
  f.advance(300001)
  await assert.rejects(send(), /工具/)
  await f.resolve('tools')
  await assert.rejects(send(), /图片/)
  await f.resolve('ignore')
  await send()
  assert.equal(f.calls[0].req.tools, undefined)
})
test('explicit captioning sends only the image and instruction to the selected vision model', async (t) => {
  const f = setup(t)
  f.add('trae')
  f.add('workbuddy', { id: 'vision', supportsImage: true })
  await assert.rejects(f.stream(past), /图片/)
  await f.resolve('describe', (await f.view()).vision[0])
  await f.stream(past)
  assert.deepEqual(
    f.calls.map((x) => x.req.model),
    ['vision', 'M'],
  )
  assert.doesNotMatch(JSON.stringify(f.calls[0].req), /昨天的问题/)
  assert.match(JSON.stringify(f.calls[1].req), /这是图中内容/)
  assert.doesNotMatch(readFileSync(join(f.dir, 'settings.json'), 'utf8'), /昨天的问题|这是图中内容/)
})
test('offloaded images ignored, nested content detected, large inputs stop', async (t) => {
  const m = [
    {
      content: [
        { ...img, offloaded: true },
        { type: 'tool_result', content: [img] },
      ],
    },
  ]
  assert.equal(inspect(m).images, 1)
  assert.equal(inspect(adapt(m)).images, 0)
  const f = setup(t)
  f.add('trae', { contextWindow: 100, contextOptions: [] })
  await assert.rejects(f.stream([{ content: 'x'.repeat(240) }]), /超过/)
  assert.equal(f.calls.length, 0)
})
test('same-channel retry only before output, cooldown and no automatic switch', async (t) => {
  const f = setup(t),
    a = f.add('trae'),
    b = f.add('trae')
  f.add('workbuddy')
  await f.choose('trae')
  f.sim.fail = async function* (x) {
    if (x === a) throw Error('quota_exhausted')
  }
  await f.stream()
  await f.stream()
  assert.deepEqual(
    f.calls.map((x) => x.a.id),
    [a.id, b.id, b.id],
  )
  f.sim.fail = async function* () {
    throw Error('rate_limited_account')
  }
  await assert.rejects(f.stream(), /限流/)
  assert.ok(f.calls.every((x) => x.a.channel === 'trae'))
  f.advance(310000)
  f.sim.fail = async function* () {
    yield text
    throw Error('quota_exhausted')
  }
  const n = f.calls.length
  await assert.rejects(f.stream(), /额度/)
  assert.equal(f.calls.length, n + 1)
})
test('generic 429, expired credentials and restrictions do not trigger retry', async (t) => {
  const f = setup(t)
  f.add('trae')
  f.add('trae')
  f.sim.fail = async function* () {
    throw Error('429')
  }
  await assert.rejects(f.stream(), /限流/)
  assert.equal(f.calls.length, 1)
  assert.equal(classify(Error('401')), 'auth_expired')
  assert.equal(classify(Error('account_restricted')), 'account_restricted')
})
test('account lock release, manual account choice, balance, token counts, usage cap', async (t) => {
  const f = setup(t)
  const a = f.add('trae'),
    b = f.add('trae')
  b.balance = 100
  await f.api.action('configure', { channel: 'trae', policy: 'balance' })
  await f.stream()
  assert.equal(f.calls[0].a, b)
  await f.api.action('configure', { channel: 'trae', policy: 'manual', preferred: a.id })
  const gen = f.api.stream({ model: 'trae::M', sessionId: 'thread', messages: [] })
  await gen.next()
  await assert.rejects(f.stream(), /忙碌/)
  await gen.return()
  await f.stream()
  assert.equal(f.calls.at(-1).a, a)
  assert.equal(f.api.state.usage[0].tokens, 15)
  f.api.state.usage = Array(200).fill({})
  await f.stream()
  assert.equal(f.api.state.usage.length, 200)
})
test('stale prices, balances, applicable windows and display-only filter', async (t) => {
  const f = setup(t),
    a = f.add('trae', { isFree: false })
  a.windows = [
    { models: ['N'], balance: 100 },
    { models: ['M'], balance: 0 },
  ]
  assert.equal(quota(a, 'M').length, 1)
  await assert.rejects(f.stream(), /额度/)
  a.models[0].free = true
  await f.api.action('filter', { on: true })
  assert.equal(f.api.list().length, 1)
  f.advance(180001)
  assert.equal(f.api.list().length, 0)
  await f.stream()
  assert.equal(f.calls.length, 1)
  assert.equal(model({ id: 't', billing: { credits: 'x0.34' } }).label, '0.34×')
})
test('check-in defaults off, verifiable only, no duplicate automatic claims', async (t) => {
  const f = setup(t),
    a = f.add('workbuddy')
  await f.api.tick()
  assert.deepEqual(f.checks, [])
  f.api.state.settings.workbuddy = { auto: true, refresh: false }
  await f.api.tick()
  await f.api.tick()
  assert.deepEqual(f.checks, [true])
  assert.equal(a.check.verified, false)
  f.sim.verified = true
  f.sim.failed = true
  await f.api.action('verify', { account: a.id })
  assert.equal(a.check.verified, false)
  f.sim.failed = false
  await f.api.action('verify', { account: a.id })
  assert.equal(a.check.verified, true)
  assert.deepEqual(f.checks, [true, false, false])
})
test('private accounts and masked login, URLs, health and removal', async (t) => {
  const f = setup(t)
  assert.throws(() => safeUrl('javascript:alert(1)'))
  assert.throws(() => safeUrl('http://example.org'))
  const ctx = privateContext({}, f.dir).ctx
  await ctx.credentials.set('TEST', 'fake')
  if (process.platform !== 'win32') assert.equal(statSync(join(f.dir, 'credentials.json')).mode & 511, 384)
  await ctx.credentials.unset('TEST')
  await ctx.close()
  const health = await f.api.action('health')
  assert.equal(health.channels.length, 9)
  await f.api.action('login', { channel: 'trae' })
  await new Promise((r) => setImmediate(r))
  const v = await f.api.action('view')
  assert.doesNotMatch(JSON.stringify(v), /private-user/)
  assert.equal(v.models.length, 1)
  await f.api.action('remove', { account: f.api.state.accounts[0].id })
  assert.equal(f.api.list().length, 0)
})
test('offline backup requires opt-in, never replaces existing profiles and disables restored accounts', async (t) => {
  const { execFileSync } = await import('node:child_process')
  const f = setup(t),
    a = f.add('trae')
  await f.choose('trae')
  const { mkdirSync, writeFileSync } = await import('node:fs')
  const path = join(f.dir, 'accounts', 'trae', a.id)
  mkdirSync(path, { recursive: true })
  writeFileSync(join(path, 'credentials.json'), '{"dummy":"fixture"}')
  const out = mkdtempSync(join(tmpdir(), 'fq-backup-'))
  t.after(() => rmSync(out, { recursive: true, force: true }))
  const run = (cmd, dir, flag = '--accept-plaintext') =>
    execFileSync(process.execPath, ['backup.mjs', cmd, join(out, 'file.json'), 'web', flag], {
      env: { ...process.env, DSH_FREE_QUOTA_DATA_DIR: dir },
      stdio: 'pipe',
    })
  assert.throws(() => run('export', f.dir, ''))
  run('export', f.dir)
  const root = join(out, 'new')
  run('import', root)
  assert.throws(() => run('import', root))
  assert.equal(JSON.parse(readFileSync(join(root, 'settings.json'))).accounts[0].enabled, false)
  assert.match(readFileSync(join(root, 'accounts', 'trae', a.id, 'credentials.json'), 'utf8'), /fixture/)
})

test('provider and model must agree, legacy chat still uses the original platform', async (t) => {
  const f = setup(t)
  f.add('trae')
  f.add('workbuddy')
  await assert.rejects(f.stream([], { provider: 'free-quota-workbuddy', model: 'trae::M' }), /重新选择/)
  assert.equal(f.calls.length, 0)
  await f.stream([], { provider: 'free-quota-trae' })
  await f.stream([], { provider: 'free-quota', model: 'workbuddy::M' })
  assert.deepEqual(
    f.calls.map((c) => c.req.provider),
    ['trae', 'workbuddy'],
  )
})
test('remaining credit meter needs comparable capacity for every included account', async (t) => {
  const f = setup(t),
    a = f.add('trae')
  assert.equal((await f.view()).balance.capacity, null)
  a.capacity = 50
  assert.equal((await f.view()).balance.capacity, 50)
  const b = f.add('trae')
  assert.equal((await f.view()).balance.capacity, null)
  b.windows = [{ balance: 10, limit: 20, unit: '积分' }]
  assert.equal((await f.view()).balance.capacity, 70)
  b.windows.push({ balance: 0, limit: 80, unit: '积分' })
  assert.equal((await f.view()).balance.capacity, null)
})
