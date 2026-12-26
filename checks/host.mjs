import { Context } from '@deepseek-ai/cordis'
import LlmRuntime, { LlmAdapter } from '@deepseek-ai/dsh-llm'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { service } from '../lib/service.js'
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
    mask: 'account',
    enabled: true,
    source: 'live',
    status: 'active',
    at: Date.now(),
    models: [
      model(
        {
          id: 'sample',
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
class A extends LlmAdapter {
  listModels() {
    return api.list()
  }
  stream(o) {
    return api.stream(o)
  }
  async resolveModel(_, id) {
    return { provider: 'free-quota', id, name: id, inputModalities: ['text', 'image'] }
  }
}
const unreg = llm.registerAdapter(['free-quota'], new A())
const list = await llm.listModels('free-quota')
assert.equal(list.length, 2)
assert.deepEqual(
  list.map((m) => m.id),
  ['trae::sample', 'workbuddy::sample'],
)
const listeners = new Set()
const stream = () =>
  Array.fromAsync(
    llm.stream({ model: snapshot.current.model, provider: 'free-quota', messages, sessionId: session }),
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
let snapshot = { current: { model: 'trae::sample', provider: 'free-quota' } }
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
    snapshot = { current: { model: 'workbuddy::sample', provider: 'free-quota' } }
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
