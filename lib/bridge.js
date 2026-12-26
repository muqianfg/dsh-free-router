// Read-only variant of Unified Router's sharedTransport (MIT, Ebony-Vinyl).
import { randomUUID } from 'node:crypto'

export function bridge(host) {
  const peer = host.connection.createPeer({ principal: { kind:'owner' } })
  const api = host.connection.createSharedFetchHandler('/api')
  host.effect(() => () => peer.dispose())
  return async function snapshot(signal) {
    const rpcId = randomUUID()
    const timeout = AbortSignal.timeout(12000)
    const request = new Request('http://dsh.internal/api/unified-router', {
      method:'POST', headers:{ 'content-type':'application/json' },
      body: JSON.stringify({ type:'client-request', rpcId, method:'unified-router',
        payload:{ method:'settings.snapshot', payload:{ cursor:null } } }),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout
    })
    const response = await api.fetch(request, peer)
    if (!response.ok) throw Error('Unified Router 未连接')
    const body = await response.json()
    if (body.type !== 'server-response' || body.rpcId !== rpcId || body.result?.ok !== true ||
        !body.result.value?.entries) throw Error('上游快照不可用')
    return body.result.value.entries
  }
}

// Only configuration for this plugin crosses this boundary. Upstream writes
// go through the browser's own DSH connection with the original user context.
export function endpoint(host, run) {
  return {
    path:'/api/free-router', methods:['POST'], requestBody:'buffered',
    async fetch(req) {
      if (req.method !== 'POST' || req.headers.get('content-type')?.split(';')[0].trim() !== 'application/json')
        return new Response(null, { status:415 })
      let rpcId = ''
      const reply = result => Response.json({ type:'server-response', rpcId, result },
        { headers:{ 'cache-control':'no-store' } })
      try {
        const origin = req.headers.get('origin')
        if (origin && new URL(origin).host !== (req.headers.get('host') || new URL(req.url).host)) throw Error()
        if (host.connection.requestRejection?.(req) !== undefined) throw Error()
        const raw = await req.text()
        if (Buffer.byteLength(raw) > 4096) throw Error()
        const msg = JSON.parse(raw)
        if (msg.type !== 'client-request' || msg.method !== 'free-router' ||
            typeof msg.rpcId !== 'string' || msg.rpcId.length > 256) throw Error()
        rpcId = msg.rpcId
        const { method, payload } = msg.payload
        if (!['view','toggle'].includes(method)) throw Error()
        req.signal.throwIfAborted()
        return reply({ ok:true, value:await run(method, payload, req.signal) })
      } catch {
        return reply({ ok:false, error:{ code:'free-router/failed', message:'操作失败，请检查插件与本地权限。', details:{} } })
      }
    }
  }
}
