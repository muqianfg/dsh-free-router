// One entry per platform. Every account gets its own isolated transport and lock.
export const channels = [
  ['workbuddy', 'WorkBuddy', 'wb', true],
  ['trae', 'TRAE', 'pack', true],
  ['workbuddy-global', 'WorkBuddy 国际版', 'wb', true],
  ['qodercn', 'Qoder 中国版', 'pack', true],
  ['codearts', 'CodeArts', 'managed', true],
  ['qwenwork', '千问办公', 'managed', false],
  ['minimax-code', 'MiniMax Code', 'managed', true],
  ['quwork', 'QuWork', 'managed', true],
  ['raccoon', '小浣熊', 'pack', false],
].map(([id, title, driver, claim]) => ({ id, title, driver, claim }))
export function spec(id) {
  const s = channels.find((c) => c.id === id)
  if (!s) throw Error('无此渠道')
  return s
}
export async function open(host, dir, account) {
  const { driver } = spec(account.channel)
  const { connect } = await import('./' + driver + '.js')
  return connect(host, dir, account)
}
export function scopedStream(adapter, provider, o) {
  if (!adapter) throw Error('model_unavailable')
  return adapter.stream({ ...o, provider })
}
