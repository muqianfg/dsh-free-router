import { Context } from '@deepseek-ai/cordis'
import LlmRuntime from '@deepseek-ai/dsh-llm'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { service } from '../lib/service.js'
import { routes, PlatformAdapter } from '../lib/host.js'
import { model } from '../lib/models.js'
import React from 'react'
import render, { act } from 'react-test-renderer'
const dir = mkdtempSync(tmpdir() + '/free-quota-')
const session = 'ui',
  messages = [{ role: 'user', content: [{ type: 'image', attachment: { id: 'old' } }] }],
  calls = []
const api = service({}, dir, {
  history: () => messages,
  factory: async () => ({
    async *chat(r, p) {
      calls.push([r, p])
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
    close: async () => {},
  }),
})
for (const channel of ['trae', 'workbuddy'])
  api.state.accounts.push({
    channel,
    id: randomUUID(),
    balance: channel === 'trae' ? 120 : 56,
    unit: '积分',
    capacity: 500,
    mask: 'account',
    enabled: true,
    source: 'live',
    status: 'active',
    at: Date.now(),
    models: [
      model(
        {
          id: 'sample',
          name: 'Test model',
          contextOptions: channel === 'trae' ? [500000, 1000000] : [],
          contextWindow: 500000,
          supportsImage: channel === 'workbuddy',
          isFree: true,
        },
        channel,
      ),
    ],
  })
const ctx = new Context()
ctx.plugin(LlmRuntime)
await new Promise((r) => setTimeout(r, 140))
const llm = ctx.get('llm')
const adapter = new PlatformAdapter(api)
const unreg = llm.registerAdapter(routes, adapter)
const list = await llm.listModels('free-quota-trae')
assert.equal(list.length, 1)
assert.equal(list[0].id, 'trae::sample')
assert.equal(list[0].name, 'Test model')
assert.equal(adapter.providerInfo('free-quota-workbuddy').name, 'WorkBuddy')
assert.equal(adapter.providerInfo('free-quota-trae').name, 'TRAE')
assert.equal((await llm.listModels('free-quota-workbuddy'))[0].id, 'workbuddy::sample')
assert.deepEqual(await llm.listModels('free-quota'), [])
const listeners = new Set()
const stream = () =>
  Array.fromAsync(
    llm.stream({
      model: snapshot.current.model,
      provider: snapshot.current.provider,
      messages,
      sessionId: session,
    }),
  )
const h = React.createElement
global.IS_REACT_ACT_ENVIRONMENT = true
let client
global.window = {
  __ModuleLoader__: { load: (source) => (client = source.factory(createRequire(import.meta.url))) },
  confirm: () => true,
}
await import('../lib/client.js')
const slots = {}
let snapshot = { current: { model: 'trae::sample', provider: 'free-quota-trae' } }
const sc = {
  slots: {
    inject: (id, fn) => fn(),
    register: (def, C) => {
      slots[def.name] = () => h(C, def.inject(session))
    },
  },
  effect: (fn) => fn(),
  inject: (k, fn) => fn(sc),
  modelDirectories: {
    directoryFor: () => ({
      store: {
        subscribe: (fn) => {
          listeners.add(fn)
          return () => listeners.delete(fn)
        },
        getSnapshot: () => snapshot,
      },
    }),
  },
  connection: {
    rpc: { call: async (_, route, o) => ({ ok: true, value: await api.action(o.method, o.payload) }) },
  },
}
client.apply(sc)
let ui, box, bar
const click = async (tree, str) => {
  const b = tree.root.findAllByType('button').find((x) => x.children.join('').includes(str))
  assert.ok(b, str)
  await act(async () => b.props.onClick())
}
const content = (tree) => JSON.stringify(tree.toJSON())
try {
  await act(async () => {
    ui = render.create(slots['settings.section']())
    bar = render.create(slots['conversation.input.right']())
    box = render.create(slots['conversation.input.dock']())
  })
  assert.match(content(ui), /TRAE/)
  assert.doesNotMatch(content(ui), /合并|归并|设为默认/)
  assert.match(content(bar), /120 积分/)
  const inline = bar.root.findByProps({ className: 'fq bar' })
  assert.ok(
    inline.children.findIndex((n) => n.props.className === 'tiers') <
      inline.children.findIndex((n) => n.props.className === 'credit'),
  )
  assert.equal(bar.root.findAllByProps({ className: 'meter' })[0].findByType('i').props.style.width, '24%')
  assert.match(content(box), /历史记录含/)
  for (const tab of ['模型列表', '每日签到', '调用记录', '平台与账号']) await click(ui, tab)
  await click(bar, '1M')
  assert.equal(
    bar.root.findAllByType('button').find((x) => x.children.join('') === '1M').props['aria-pressed'],
    true,
  )
  await stream().catch(() => {})
  assert.equal(calls.length, 0)
  await act(async () => {
    await new Promise((r) => setTimeout(r, 3800))
  })
  await click(box, '本次略过图片')
  const parts = await stream()
  assert.equal(parts.at(-1).reason.kind, 'stop')
  assert.equal(calls[0][1].context, 1000000)
  assert.equal(calls[0][0].messages[0].content[0].type, 'text')
  await act(async () => {
    snapshot = { current: { model: 'workbuddy::sample', provider: 'free-quota-workbuddy' } }
    for (const fn of listeners) fn()
  })
  assert.match(content(bar), /56 积分/)
  assert.doesNotMatch(content(bar), /120 积分|上下文档位|选择上下文/)
  assert.equal(box.toJSON(), null)
  await stream()
  assert.equal(calls[1][0].messages[0].content[0].type, 'image')
  console.log('OK DSH stream, UI tabs, 1M, history warning, one-time omission, switch to vision')
} finally {
  await act(async () => {
    ui?.unmount()
    box?.unmount()
    bar?.unmount()
  })
  unreg()
  await api.close()
  rmSync(dir, { recursive: true, force: true })
}
