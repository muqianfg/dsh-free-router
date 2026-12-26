// Channel IDs and snapshot schema adapted from KouzakiUmi/dsh-unified-router, MIT.
export const channels = [
  ['workbuddy', 'WorkBuddy', 'workbuddy', true],
  ['qodercn', 'Qoder 中国版', 'pack', true],
  ['trae', 'TRAE', 'pack', true],
  ['codearts', 'CodeArts', 'managed', true],
  ['qwenwork', '千问办公', 'managed', false],
  ['minimax-code', 'MiniMax Code', 'managed', true],
  ['quwork', 'QuWork', 'managed', true, 'unified-router-quwork'],
  ['raccoon', '小浣熊', 'pack', false]
].map(([id, title, kind, claim, route = id]) => ({ id, title, kind, claim, route }))

export const rows = value => Array.isArray(value) ? value : []
export const done = kind => ['claimed', 'already-claimed', 'done'].includes(kind)
export const modelId = id => typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:/@+-]{0,254}$/.test(id)

export function readChannel(entries, spec) {
  const { id, kind } = spec
  const pack = kind === 'pack'
  const get = key => entries[id + '/' + key]
  const quota = get(pack ? 'credits.balances' : kind + '.snapshot')
  const catalog = get(pack ? 'model.list' : kind + '.models')
  const status = pack ? entries['provider.status'] : quota
  const active = pack ? status?.value?.statuses?.[id]?.closed === false : quota?.value?.enabled === true
  const list = get('account.list')
  const balances = rows(quota?.value?.accounts)
  const accounts = pack ? rows(list?.value?.accounts).filter(a => a.provider === id).map(a => {
    const wallet = balances.find(b => b.accountId === a.id)
    return { ...a, balance: wallet?.balance?.total, updatedAt: wallet?.updatedAt,
      error: wallet?.error, windows: rows(wallet?.balance?.packages).map(p => ({
        name: p.name, unit: p.unit, balance: p.remaining, resetsAt: p.expiresAt, active: p.active
      })) }
  }) : balances
  const check = entries['daily/checkin.status']?.value?.providers?.[id]
  return { ...spec, accounts, catalog, check,
    active: active && status?.confirmedSwitches?.[id] !== false,
    evidence: pack ? [status, list, quota, catalog] : [quota, catalog] }
}
