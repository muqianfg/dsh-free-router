// Settings slot pattern adapted from KouzakiUmi/dsh-unified-router (MIT).
window.__ModuleLoader__.load({
  id:'dsh-free-router',
  factory: require => {
    const React = require('react')
    const h = React.createElement
    const styles = `
.fr{--edge:color-mix(in srgb,currentColor 15%,transparent);--hint:color-mix(in srgb,currentColor 71%,transparent);--green:#117561;line-height:1.6;font-size:14px;max-width:1000px;margin:auto;padding:12px 4px 36px;overflow-wrap:anywhere}
.fr *{box-sizing:border-box}.fr .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.fr .between{justify-content:space-between}
.fr header{background:linear-gradient(113deg,#0f383a,#10594f);color:#fff;border-radius:18px;padding:22px;margin:12px 0 16px}
.fr header strong{font-size:29px;line-height:1.2;display:block}.fr header small{color:#bcdfd5}
.fr small{font-size:12px;color:var(--hint)}.fr .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:12px}
.fr article{border:1px solid var(--edge);padding:16px;border-radius:14px;display:flex;flex-direction:column;gap:8px}
.fr article b{font-size:16px}.fr button{font:inherit;color:inherit;border:1px solid var(--edge);background:transparent;cursor:pointer;padding:5px 11px;border-radius:9px}
.fr button.on,.fr button:hover:not(:disabled){color:white;background:#10715d;border-color:#10715d}
.fr button:disabled{opacity:.52;cursor:wait}.fr nav{margin:17px 0}.fr .hint{border-left:3px solid #309a83;padding:6px 12px;margin:12px 0;background:color-mix(in srgb,#27aa89 8%,transparent)}
.fr .item{padding:12px 2px;border-bottom:1px solid var(--edge)}.fr .pill{font-size:12px;padding:3px 8px;border-radius:12px;background:color-mix(in srgb,#24aa86 17%,transparent)}
.fr .actions{margin-top:auto;padding-top:6px;font-size:13px}.fr h2{margin:0;font-size:21px;font-weight:650}.fr p{margin:5px 0}.fr summary{cursor:pointer}`

    function verifiedText(value) {
      const list = Array.isArray(value?.results) ? value.results : []
      const yes = list.filter(r => r.verified === true && !r.queryFailed &&
        ['done','claimed','already-claimed'].includes(r.outcome?.kind))
      const amounts = yes.map(r => r.outcome.credit).filter(x => Number.isFinite(x) && x > 0)
      if (!list.length) return '未找到可核验的账号'
      return '平台确认已签 ' + yes.length + ' / ' + list.length + ' 个账号' +
        (amounts.length ? ' · 回执积分 ' + amounts.reduce((a,b) => a+b,0) : ' · 到账数量未确认') +
        (list.some(r => r.queryFailed) ? ' · 部分状态查询失败' : '')
    }
    const stamp = t => t ? new Date(t).toLocaleString('zh-CN',{hour12:false}) : '未知'
    function Settings({ ctx }) {
      const [view,setView] = React.useState(null)
      const [tab,setTab] = React.useState(0)
      const [busy,setBusy] = React.useState('')
      const [notice,setNotice] = React.useState('')
      const current = React.useRef(null)
      const cards = view?.cards || []
      const routes = view?.routes || []
      const log = view?.log || []
      const ids = [...new Set(routes.map(r => r.id))]
      const button = (label,click,on=false) => h('button',{ type:'button', className:on?'on':'',
        disabled:!!busy, onClick:click }, label)
      async function action(kind, card, background=false) {
        if (current.current) return
        const controller = new AbortController()
        current.current = controller
        if (!background) { setBusy('处理中…'); setNotice('') }
        const signal = controller.signal
        const rpc = async (target,method,payload) => {
          const res = await ctx.connection.rpc.call('/api',target,{method,payload},signal)
          if (!res?.ok) throw Error()
          return res.value
        }
        const upstream = (method,payload) => rpc('unified-router',method,payload)
        const timer = setTimeout(() => controller.abort(),60000)
        try {
          let result = ''
          const provider = card?.id
          if (kind === 'refresh') {
            await upstream('settings.refresh',{provider,wait:true,full:true})
            result = '已请求更新，请核对下方的目录与余额状态'
          }
          if (kind === 'auto') {
            const enabled = !card.auto
            await upstream('automation.setConfig',{provider,autoCheckin:enabled})
            result = enabled ? '已开启上游自动签到，可能立即执行' : '已关闭此渠道的自动签到'
          }
          if (kind === 'claim' || kind === 'verify') {
            const target = { provider, mode:'checkin' }
            if (kind === 'claim') await upstream('automation.run',target)
            result = verifiedText(await upstream('automation.query',target))
          }
          const data = kind === 'toggle'
            ? await rpc('free-router','toggle',{id:provider,on:!card.selected})
            : await rpc('free-router','view',{})
          if (signal.aborted) return
          setView(data)
          if (result) setNotice(card.title + ' · ' + result)
        } catch {
          if (current.current === controller) {
            setNotice('未能确认操作结果。请检查两个插件是否已加载，签到后可单独核验。')
            setView(null)
          }
        } finally {
          clearTimeout(timer)
          if (current.current === controller) { current.current = null; setBusy('') }
        }
      }
      React.useEffect(() => {
        void action('read')
        const timer = setInterval(() => {
          if (!document.hidden) void action('read',null,true)
        },30000)
        return () => { clearInterval(timer); current.current?.abort(); current.current = null }
      },[ctx])
      const panel = card => h('article',{key:card.id},
        h('div',{className:'row between'},h('b',null,card.title),
          h('span',{className:'pill'},card.count+' 个启用账号')),
        h('div',null,card.balances.length ? card.balances.join(' / ') : '暂无余额数据'),
        h('small',null,card.claim ? (card.date || '本周期')+' · 已签记录 '+card.checked+' · 待确认 '+card.pending
          : card.id === 'raccoon' ? '每日积分请在官方 App 领取' : '不支持签到'),
        h('div',null,card.reason || ('符合规则的模型 '+card.models.length+' 个')),
        h('small',null,'最早快照 '+stamp(card.at)),
        h('div',{className:'actions row'},
          card.id !== 'workbuddy' && button(card.selected?'移出路由':'允许路由',()=>action('toggle',card),card.selected),
          button('刷新',()=>action('refresh',card)),
          card.claim && button(card.auto?'关闭自动签到':'开启自动签到',()=>action('auto',card),card.auto),
          card.claim && button('签到并核验',()=>action('claim',card)),
          card.claim && button('仅核验',()=>action('verify',card))))
      const models = ids.length ? ids.map(id=>h('div',{key:id,className:'item'},h('b',null,id),
        ...routes.filter(r=>r.id===id).map((r,i)=>h('div',{key:r.route},
          (i+1)+' · '+r.title+'　'+(r.end?'额度到期或重置 '+stamp(r.end):'未提供到期时间')))))
        : h('p',null,'暂无可用模型。请在渠道页允许路由，并确认上游已开启模型提供方、目录和额度均有效。')
      const history = log.length ? log.map((row,i)=>h('div',{className:'row between item',key:i},
        h('div',null,h('b',null,row.model),' · '+(row.route||'未发送'),h('br'),h('small',null,stamp(row.at))),
        h('span',null,row.status+' · '+(row.tokens==null?'用量未知':row.tokens+' tokens'))))
        : h('p',null,'尚无通过 Free Router 发起的调用。')
      return h('section',{className:'fr'},h('style',null,styles),
        h('div',{className:'row between'},h('h2',null,'免费额度'),button('重读快照',()=>action('read'))),
        h('header',null,h('div',{className:'row between'},
          ...[[cards.filter(c=>c.selected).length,'允许渠道'],[ids.length,'可用模型'],
            [log.filter(r=>r.status==='完成').length,'完成调用 · 最近 200 条']].map(([n,title])=>
              h('div',{key:title},h('strong',null,view?.connected?n:'—'),h('small',null,title))))),
        h('div',{className:'hint'},view?.connected
          ? '仅保护 Free Router 路由。允许后，对话可能发送给该渠道。平台最终计费以官方账单为准。'
          : busy || '请在同一 Profile 加载 Unified Router，再重读快照。'),
        h('details',null,h('summary',null,'首次使用与签到说明'),
          h('p',null,'在 Unified Router 登录并启用所需的模型提供方。回来刷新渠道，允许可信平台参与路由。聊天时选 Free Router · 仅免费。'),
          h('p',null,'自动签到沿用上游任务，开启可能立即对本渠道账号执行。仅在平台允许时使用。已签记录来自上游账本，核验只统计平台确认的结果。第三方客户端有账号限制风险。')),
        h('nav',{className:'row'},...['渠道与签到','模型顺序','调用记录'].map((label,i)=>button(label,()=>setTab(i),tab===i))),
        h('div',{role:'status'},busy||notice),
        tab===0 ? h('div',{className:'grid'},...cards.map(panel)) : tab===1 ? models : history,
        h('small',null,'Free Router 0.1 · 基于 KouzakiUmi / dsh-unified-router · MIT'))
    }
    function apply(ctx) {
      ctx.slots.inject('settings.section', () => ctx.slots.register({
        name:'settings.section',id:'free-router',order:24,label:'免费额度 · Free Router',inject:()=>({ctx})
      },Settings))
    }
    return { name:'dsh-free-router',inject:['slots','connection'],apply,verifiedText }
  }
})
