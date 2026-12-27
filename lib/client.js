window.__ModuleLoader__.load({
  id: 'dsh-free-quota',
  factory: (require) => {
    const R = require('react'),
      h = R.createElement,
      { useState, useEffect, useRef } = R
    const css = `
 .fq{font:inherit;font-size:13px;line-height:1.6;color:inherit;min-width:0;overflow-wrap:anywhere;--t:color-mix(in srgb,currentColor 12%,transparent);--wash:color-mix(in srgb,currentColor 4%,transparent)}
 .fq *{box-sizing:border-box}.fq .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:6px 0}.fq .grow{flex:1;min-width:90px}
 .fq button,.fq input,.fq select{max-width:100%;color:inherit;font:inherit;padding:5px 10px;border:1px solid var(--t);border-radius:8px;background:var(--wash)}
 .fq option{color:CanvasText;background:Canvas}.fq input[type=checkbox]{accent-color:#168578}.fq button,.fq summary{cursor:pointer}.fq button:hover{border-color:#168578}
 .fq button.main{background:#107467;color:white}.fq button:disabled{opacity:.46;cursor:default}
 .fq summary{font-weight:600}.fq .card{padding:12px 14px;border:1px solid var(--t);border-radius:12px;margin:8px 0}
 .fq .sub{font-size:12px;opacity:.75}.fq .alert{border-left:3px solid #dc9321;background:#e5a52815;padding:8px 12px;margin:8px 0;border-radius:4px}
 .fq .line{padding:8px 0;border-top:1px solid var(--t)}.fq a{color:inherit;text-decoration:underline}
 .fq.bar{display:inline-flex;align-items:center;gap:9px;white-space:nowrap;flex:0 1 auto;font-size:13px;line-height:1.2;font-variant-numeric:tabular-nums}
 .fq.bar .credit,.fq.bar .tiers{display:inline-flex;align-items:center;border-radius:999px;background:transparent;border:1px solid var(--t);height:29px}
 .fq.bar .credit{padding:0 10px;gap:8px;max-width:13em;font-weight:600}
 .fq.bar .credit span{overflow:hidden;text-overflow:ellipsis}
 .fq.bar .credit[data-stale=true]{border-style:dashed}
 .fq.bar .credit:hover,.fq.bar .credit:focus-visible{background:var(--wash)}
 .fq.bar .meter{display:block;flex:none;width:34px;height:6px;background:#8883;border-radius:99px;overflow:hidden}
 .fq.bar .meter i{display:block;height:100%;border-radius:inherit}
 .fq.bar .detail .meter{width:100%;height:7px;margin:8px 0 12px}
 .fq.bar .tiers{padding:2px;gap:1px}
 .fq.bar .tiers button{height:23px;border:1px solid transparent;border-radius:999px;padding:0 8px;background:none;font-weight:500;opacity:.78}
 .fq.bar .tiers button[aria-pressed=true]{background:#3b82f618;border-color:#3b82f66b;color:light-dark(#286fe3,#91bbff);font-weight:600;opacity:1}
 .fq.bar .tiers button:hover{background:var(--wash)}
 .fq.bar .compact{padding:3px 5px;border-radius:999px;height:27px}
 .fq.bar .tiers+.compact{display:none}
 .fq.bar .detail{position:fixed;margin:0;inset:auto;padding:14px;width:min(333px,calc(100vw - 24px));max-height:min(440px,65vh);overflow:auto;background:Canvas;color:CanvasText;border:1px solid var(--t);border-radius:16px;box-shadow:0 8px 34px #0002;white-space:normal;font-size:13px;line-height:1.55}
 .fq.bar .detail .row{justify-content:space-between}.fq.bar .detail .headline{font-size:22px;font-weight:600}
 .fq.bar .detail .headline small{font-size:13px;opacity:.7;font-weight:400}
 @media(max-width:760px){.fq.bar{gap:4px;font-size:12px}.fq.bar .tiers,.fq.bar .credit{height:26px}.fq.bar .tiers button{padding:0 5px;height:20px}.fq.bar .credit{padding:0 6px;max-width:9em;gap:4px}.fq.bar .credit .meter{display:none}}
 @media(max-width:400px){.fq.bar .tiers:has(button:nth-child(3)){display:none}.fq.bar .tiers:has(button:nth-child(3))+.compact{display:inline-block}}
 .fq.dock{max-height:40vh;overflow:auto;padding:0 8px}.fq .tag{border-radius:6px;background:var(--wash);padding:2px 6px}
 .fq h3{font-size:17px;margin:8px 0}.fq label{display:inline-flex;gap:5px;align-items:center;flex-wrap:wrap}
 `
    // The DSH menu owns keyboard navigation, search and selection. Only decorate
    // this plugin's groups, leaving other providers' label renderers untouched.
    const marks = {
      workbuddy: ['W', '#397af6'],
      trae: ['T', '#179e70'],
      qodercn: ['Q', '#8264cc'],
      codearts: ['C', '#d5536b'],
      qwenwork: ['千', '#755bef'],
      'minimax-code': ['M', '#d96736'],
      quwork: ['Q', '#2b9c9b'],
      raccoon: ['浣', '#d78427'],
      'workbuddy-global': ['W', '#397af6'],
    }
    const menuCss =
      `
      [data-menu-group]:has([data-provider-id^="free-quota-"]) [data-menu-group-heading]{display:flex;gap:7px;align-items:center;font-weight:600}
      [data-menu-group]:has([data-provider-id^="free-quota-"]) [data-menu-group-heading]::before{display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;border-radius:5px;color:white;font-size:11px}
      [role="menuitemradio"]:has([data-provider-id^="free-quota-"]){padding-inline-start:32px;min-height:35px}
      [role="menuitemradio"][aria-checked="true"]:has([data-provider-id^="free-quota-"]){background:#3b82f617;color:light-dark(#256ce4,#91bbff)}
      [role="menuitemradio"] [data-provider-id^="free-quota-"],[role="menuitemradio"] [data-provider-id^="free-quota-"] [data-slot="conversation.input.model.label"]>span:has([data-tone]){display:flex;width:100%;justify-content:space-between;align-items:center}
      [role="group"]:has(>[role="menu"] [data-provider-id^="free-quota-"]){min-width:min(338px,calc(100vw - 32px))}
      [data-menu-group]+[data-menu-group]:has([data-provider-id^="free-quota-"]){border-top:1px solid #8882;margin-top:4px;padding-top:5px}
      [role="menuitemradio"] [data-provider-id^="free-quota-"] [data-tone]{background:none;padding:0 4px}
      button[aria-haspopup="menu"] [data-provider-id^="free-quota-"] [data-tone]{display:none!important}
    ` +
      Object.entries(marks)
        .map(
          ([id, [letter, color]]) =>
            `[data-menu-group]:has([data-provider-id="free-quota-${id}"]) [data-menu-group-heading]::before{content:"${letter}";background:${color}}`,
        )
        .join('\n')
    function Meter({ balance: b }) {
      if (!Number.isFinite(b.capacity) || b.capacity <= 0 || !Number.isFinite(b.total)) return null
      const pct = Math.max(0, Math.min(100, (100 * b.total) / b.capacity))
      return h(
        'span',
        { className: 'meter', 'aria-hidden': true },
        h('i', {
          style: { width: pct + '%', background: pct <= 10 ? '#d85346' : pct <= 30 ? '#db9a29' : '#28a475' },
        }),
      )
    }
    const row = (...kids) => h('div', { className: 'row' }, ...kids),
      sub = (...kids) => h('div', { className: 'sub' }, ...kids)
    const alert = (...kids) => h('div', { className: 'alert', role: 'alert' }, ...kids)
    const btn = (label, onClick, primary = false, disabled = false) =>
      h('button', { type: 'button', onClick, className: primary ? 'main' : '', disabled }, label)
    const link = (url, label) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, label)
    const check = (label, checked, fn) =>
      h(
        'label',
        null,
        h('input', { type: 'checkbox', checked, onChange: (e) => fn(e.target.checked) }),
        label,
      )
    const select = (label, value, choices, fn) =>
      h(
        'label',
        null,
        label,
        h(
          'select',
          { value: value ?? '', onChange: (e) => fn(e.target.value) },
          choices.map(([v, t]) => h('option', { key: v, value: v }, t)),
        ),
      )
    const search = (q, set) =>
      h('input', {
        type: 'search',
        placeholder: '搜索模型名称或 ID',
        value: q,
        onChange: (e) => set(e.target.value),
      })
    const key = (...a) => JSON.stringify(a),
      size = (n) =>
        !n ? '未知' : n % 1e6 === 0 ? n / 1e6 + 'M' : n % 1000 === 0 ? n / 1000 + 'K' : String(n)
    const title = (id) =>
      ({
        workbuddy: 'WorkBuddy',
        'workbuddy-global': 'WorkBuddy 国际版',
        qodercn: 'Qoder 中国版',
        trae: 'TRAE',
        codearts: 'CodeArts',
        quwork: 'QuWork',
        qwenwork: '千问办公',
        'minimax-code': 'MiniMax Code',
        raccoon: '小浣熊',
      })[id] || id
    const when = (n) => (n ? new Date(n).toLocaleString('zh-CN', { hour12: false }) : '尚未刷新')
    const day = (n) => new Date(n + 28800000).toISOString().slice(0, 10)
    const status = (s) =>
      ({
        active: '可用',
        restricted: '受限制',
        needs_relogin: '需重新登录',
        ok: '成功',
        aborted: '已取消',
        quota_exhausted: '额度用尽',
        rate_limited_account: '账号限流',
        rate_limited_model: '模型限流',
        auth_expired: '登录失效',
        account_restricted: '受限制',
        upstream_changed: '渠道异常',
        bad_request: '参数错误',
        network: '网络错误',
        model_unavailable: '模型不可用',
        done: '平台已确认',
        pending: '等待平台确认',
        failed: '核验失败',
        ineligible: '不符合领取条件',
        'not-claimed': '未领取',
      })[s] || s
    const wallet = (a) =>
      a.windows?.length
        ? a.windows
            .map(
              (w) =>
                w.name +
                ' ' +
                (w.balance ?? '未知') +
                (w.unit || '') +
                (w.resetsAt ? ' · 到期或重置 ' + when(w.resetsAt) : ''),
            )
            .join(' / ')
        : a.balance != null
          ? a.balance + (a.unit || '')
          : '额度未知'
    const meta = (a) =>
      (a.source === 'live' ? '在线' : '缓存') +
      ' · ' +
      when(a.at) +
      (a.source !== 'live' || Date.now() - a.at > 180000 ? ' · 可能已过期' : '')
    const cap = (label, b) => label + (b === true ? '支持' : b === false ? '不支持' : '未知')
    const caps = (c) =>
      [
        c.label,
        '上下文 ' + (c.windows.map(size).join(' / ') || '未知'),
        cap('图片', c.image),
        cap('工具', c.tools),
        '输出 ' + size(c.maxOutput),
        c.efforts.join('/'),
      ]
        .filter(Boolean)
        .join(' · ')
    const matches = (m, q) =>
      ((m.platform || '') + ' ' + m.name + ' ' + m.id).toLowerCase().includes(q.trim().toLowerCase())
    function useApi(ctx) {
      const [data, set] = useState(),
        [error, err] = useState(''),
        [busy, wait] = useState(false)
      const sending = useRef(false),
        version = useRef(0)
      async function run(method = 'view', args = {}) {
        if (sending.current) return
        const write = method !== 'view',
          n = ++version.current
        if (write) {
          sending.current = true
          wait(true)
          err('')
        }
        try {
          const r = await ctx.connection.rpc.call('/api', 'free-quota', {
            method,
            payload: args,
          })
          if (!r?.ok) throw Error(r?.error?.message || '连接失败')
          if (n === version.current) set(r.value)
          return true
        } catch (e) {
          if (n === version.current) err(e.message || '连接失败')
          return false
        } finally {
          if (write) {
            sending.current = false
            wait(false)
          }
        }
      }
      const pending = data?.channels?.some((c) => c.login?.pending)
      useEffect(() => {
        run()
        const t = setInterval(() => run(), pending ? 1400 : 30000)
        return () => {
          clearInterval(t)
          version.current++
        }
      }, [pending])
      return {
        data,
        run,
        busy,
        notice: error
          ? alert(
              error,
              btn('关闭', () => err('')),
            )
          : busy
            ? sub('处理中…')
            : null,
      }
    }
    function Channel({ c, data, run }) {
      const channel = c.id,
        cfg = data.settings[channel] || {},
        login = c.login,
        [q, set] = useState('')
      const update = (p) => run('configure', { channel, ...p })
      const models = [...new Map(c.accounts.flatMap((a) => a.models.map((m) => [m.id, m]))).values()]
      const add = () => {
        const input = { channel }
        if (channel === 'qwenwork') {
          if (
            !window.confirm(
              '请先在千问办公官网阅读数据使用政策。继续表示你同意该政策，并授权插件在请求中声明同意。',
            )
          )
            return
          input.agreed = true
        }
        if (channel === 'quwork') {
          if (
            !window.confirm(
              '仅限本人授权账号。继续表示同意 QuWork 服务条款和隐私政策。手机号、短信验证码及安装标识会提交给平台，未注册号码可能自动注册。',
            )
          )
            return
          input.phone = window.prompt('请输入在 QuWork Chat 登录页获取验证码的手机号')
          if (!input.phone) return
          input.code = window.prompt('请输入本次短信验证码，仅提交一次')
          if (!input.code) return
          input.agreed = true
        }
        run('login', input)
      }
      return h(
        'details',
        { className: 'card' },
        h(
          'summary',
          null,
          c.title,
          ' · ',
          cfg.enabled === false ? '已停用' : c.accounts.length + ' 个账号',
          ' · ',
          models.length + ' 个模型',
          c.health ? ' · ' + c.health : '',
          c.accounts.some((a) => a.error) ? ' · 有异常' : '',
        ),
        row(
          check('启用平台', cfg.enabled !== false, (enabled) => update({ enabled })),
          check('每 3 分钟刷新', cfg.refresh !== false, (refresh) => update({ refresh })),
          btn(
            c.accounts.length ? '添加或重新登录' : '登录',
            add,
            true,
            login?.pending || cfg.enabled === false,
          ),
        ),
        channel === 'quwork' &&
          row(
            link('https://quwork.cn/chat/login', '前往 QuWork Chat 获取短信'),
            link('https://quwork.cn/terms', '服务条款'),
            link('https://quwork.cn/privacy', '隐私政策'),
          ),
        login &&
          row(
            login.status,
            login.url && link(login.url, '打开平台授权页 ↗'),
            login.code && h('strong', null, login.code),
            login.pending && btn('取消登录', () => run('cancel', { channel })),
          ),
        c.accounts.length > 0 &&
          row(
            select(
              '账号选择',
              cfg.policy || 'rotate',
              [
                ['rotate', '轮询'],
                ['balance', '余额优先'],
                ['manual', '手动指定'],
              ],
              (policy) => update({ policy }),
            ),
            cfg.policy === 'manual' &&
              select(
                '指定账号',
                cfg.preferred,
                [['', '请选择'], ...c.accounts.map((a) => [a.id, a.mask])],
                (preferred) => preferred && update({ preferred }),
              ),
          ),
        c.accounts.map((a) =>
          h(
            'div',
            { key: a.id, className: 'line' },
            row(
              check(a.mask, a.enabled, (enabled) => run('account', { account: a.id, enabled })),
              a.busy ? '使用中' : a.enabled ? status(a.status) : '已停用',
              btn(
                '刷新目录与额度',
                () => run('refresh', { account: a.id }),
                false,
                a.busy || !a.enabled || cfg.enabled === false,
              ),
              btn(
                '移除',
                () => window.confirm('移除此账号及插件本地凭据？') && run('remove', { account: a.id }),
                false,
                a.busy,
              ),
            ),
            wallet(a),
            sub(meta(a)),
            a.error && alert(a.error),
          ),
        ),
        models.length > 0 &&
          h(
            'details',
            null,
            h('summary', null, '模型开关'),
            row(
              search(q, set),
              ...[true, false].map((on) =>
                btn(on ? '全部打开' : '全部关闭', () => run('models', { channel, all: true, on })),
              ),
            ),
            models
              .filter((m) => matches(m, q))
              .map((m) => {
                const k = key(channel, m.id)
                return h(
                  'div',
                  { key: k, className: 'line' },
                  row(
                    check(m.name, !data.disabled.includes(k), (on) =>
                      run('models', { channel, raw: m.id, on }),
                    ),
                  ),
                  sub(m.id),
                )
              }),
          ),
      )
    }
    function Daily({ c, data, run }) {
      const channel = c.id,
        cfg = data.settings[channel] || {},
        time = cfg.time ?? 605,
        fmt = (v) => String(v).padStart(2, '0')
      return h(
        'div',
        { className: 'card' },
        h('strong', null, c.title),
        row(
          check('自动签到', !!cfg.auto, (auto) => {
            if (!auto || window.confirm('若已到设定时间，可能立即提交签到。确认开启？'))
              run('configure', { channel, auto })
          }),
          h('input', {
            type: 'time',
            value: fmt(Math.floor(time / 60)) + ':' + fmt(time % 60),
            onChange: (e) => {
              if (e.target.value) run('configure', { channel, time: e.target.valueAsNumber / 60000 })
            },
          }),
        ),
        channel === 'quwork' && sub('需要在 QuWork 官网完成微信确认。'),
        !c.accounts.length && sub('尚未登录'),
        c.accounts.map((a) =>
          h(
            'div',
            { key: a.id, className: 'line' },
            row(
              a.mask,
              ...['claim', 'verify'].map((m) =>
                btn(
                  m === 'claim' ? '签到并核验' : '仅核验',
                  () => run(m, { account: a.id }),
                  false,
                  a.busy || !a.enabled || cfg.enabled === false,
                ),
              ),
            ),
            a.check
              ? sub(
                  when(a.check.at),
                  ' · ',
                  status(a.check.kind),
                  a.check.credit != null ? ' · ' + a.check.credit + ' 积分' : '',
                  a.check.error,
                )
              : sub('暂无核验记录'),
          ),
        ),
      )
    }
    function Settings({ ctx }) {
      const { data: d, run, notice } = useApi(ctx),
        [tab, go] = useState(0),
        [q, set] = useState('')
      const count = d?.channels.reduce((n, c) => n + c.accounts.length, 0)
      return h(
        'section',
        { className: 'fq' },
        h('style', null, css),
        h('h3', null, '免费额度 · Free Quota'),
        notice,
        !d
          ? sub('正在读取本地配置…')
          : h(
              R.Fragment,
              null,
              row(
                '8 个平台 · ' +
                  count +
                  ' 个账号 · ' +
                  d.models.length +
                  ' 个模型 · 今日记录 ' +
                  d.usage.filter((a) => day(a.at) === day(Date.now())).length +
                  ' 条',
                btn('渠道健康检查', () => run('health')),
              ),
              !count && alert('展开平台并登录，刷新目录后回到聊天，在对应的平台分组下选择模型。'),
              sub(
                '第三方接入可能触发账号限制，仅使用本人获授权账号。免费标记以上次刷新为准，最终计费以平台账单为准。登录凭据保存在本机，请勿上传数据目录。',
              ),
              row(
                ...['平台与账号', '模型列表', '每日签到', '调用记录'].map((label, i) =>
                  btn(label, () => go(i), i === tab),
                ),
              ),
              tab === 0 && d.channels.map((c) => h(Channel, { key: c.id, c, data: d, run })),
              tab === 1 &&
                h(
                  R.Fragment,
                  null,
                  row(
                    search(q, set),
                    check('只显示已确认免费的模型', d.onlyFree, (on) => run('filter', { on })),
                  ),
                  sub('每个平台的模型单独列出。筛选只影响目录显示。'),
                  d.models
                    .filter((c) => matches(c, q) && (!d.onlyFree || c.free))
                    .map((c) =>
                      h(
                        'div',
                        { key: c.route, className: 'card' },
                        h('strong', null, c.platform + ' · ' + c.name),
                        sub(c.id),
                        sub(caps(c)),
                        sub(meta({ at: c.at, source: c.stale ? 'saved' : 'live' })),
                      ),
                    ),
                ),
              tab === 2 &&
                h(
                  R.Fragment,
                  null,
                  sub('北京时间，DSH 运行期间生效。仅以平台查询结果为准。'),
                  d.channels.filter((c) => c.claim).map((c) => h(Daily, { key: c.id, c, data: d, run })),
                ),
              tab === 3 &&
                h(
                  R.Fragment,
                  null,
                  sub('仅保留最近 200 条请求记录，不保存会话内容。'),
                  !d.usage.length && sub('暂无调用'),
                  d.usage.map((a, i) =>
                    h(
                      'div',
                      { className: 'line', key: i },
                      row(a.model, title(a.channel), status(a.status)),
                      sub(when(a.at) + ' · ' + a.account + ' · Token ' + (a.tokens ?? '未知')),
                    ),
                  ),
                ),
            ),
      )
    }
    // The alerts and inline controls share a single polling request per conversation.
    const panels = new WeakMap()
    function panelStore(ctx, id, sid) {
      if (!panels.has(ctx)) panels.set(ctx, new Map())
      const stores = panels.get(ctx),
        slot = key(sid, id)
      if (stores.has(slot)) return stores.get(slot)
      const listeners = new Set()
      let timer,
        reading = false,
        seq = 0,
        state = { busy: false, error: '', data: null }
      const update = (patch) => {
        state = { ...state, ...patch }
        for (const notify of listeners) notify()
      }
      async function run(method = 'view', args = {}) {
        const write = method !== 'view'
        if (state.busy || (!write && reading)) return false
        const n = ++seq
        if (write) update({ busy: true, error: '' })
        else reading = true
        try {
          const r = await ctx.connection.rpc.call('/api', 'free-quota', {
            method,
            payload: { id, sid, panel: true, ...args },
          })
          if (!r?.ok) throw Error(r?.error?.message || '连接失败')
          if (seq === n)
            update({
              data: r.value,
              error: write || state.connectionError ? '' : state.error,
              connectionError: false,
            })
          return true
        } catch (e) {
          if (seq === n) update({ error: e.message || '连接失败', connectionError: !write })
          return false
        } finally {
          if (write) update({ busy: false })
          else reading = false
        }
      }
      const store = {
        get: () => state,
        run,
        clear: () => update({ error: '' }),
        subscribe(fn) {
          listeners.add(fn)
          if (listeners.size === 1) {
            stores.set(slot, store)
            run()
            timer = setInterval(() => run(), 3000)
          }
          return () => {
            listeners.delete(fn)
            if (!listeners.size) {
              clearInterval(timer)
              if (stores.get(slot) === store) stores.delete(slot)
            }
          }
        },
      }
      stores.set(slot, store)
      return store
    }
    function summary(b) {
      const amount =
        b.total == null
          ? b.details
            ? '分项额度'
            : '额度未知'
          : b.total > 0 && b.total < 0.000001
            ? '<0.000001 ' + b.unit
            : b.total.toLocaleString('zh-CN', { maximumFractionDigits: 6 }) + ' ' + b.unit
      return amount
    }
    function Toolbar({ data: d, run, busy, locked }) {
      const panel = useRef(null),
        anchor = useRef(null),
        uid = R.useId()
      const c = d?.current,
        p = d?.params || {},
        info = d?.info
      const disabled = busy || locked
      const place = R.useCallback(() => {
        const el = panel.current,
          button = anchor.current
        if (!el || !button || !el.matches(':popover-open')) return
        const r = button.getBoundingClientRect()
        el.style.left =
          Math.max(12, Math.min(innerWidth - el.offsetWidth - 12, r.right - el.offsetWidth / 2)) + 'px'
        const top = r.top - 8 - el.offsetHeight
        el.style.top =
          Math.max(8, top > 8 ? top : Math.min(innerHeight - el.offsetHeight - 8, r.bottom + 8)) + 'px'
      }, [])
      useEffect(() => {
        if (!window.addEventListener) return
        window.addEventListener('resize', place)
        window.addEventListener('scroll', place, true)
        return () => {
          window.removeEventListener('resize', place)
          window.removeEventListener('scroll', place, true)
        }
      }, [place])
      R.useLayoutEffect(() => {
        place()
      }, [d, busy, place])
      if (!c) return null
      function switchTo(next, params) {
        if (disabled) return
        const issues = [],
          before = p.context || c?.context,
          after = params.context || next.context
        if (before && (!after || after < before))
          issues.push('上下文从 ' + size(before) + ' 变为 ' + size(after))
        if (after && after !== before && params.context) issues.push('切换上下文档位可能影响计费')
        if (after && info.estimate + (params.output || 0) > after)
          issues.push('当前内容可能超过所选窗口，请先压缩或新建会话')
        if (info.images && next.image !== true)
          issues.push('本会话含 ' + info.images + ' 张图片，目标模型不能确认支持图片，发送前会暂停')

        if (!next.free) issues.push(next.label + '，可能扣费')
        if (issues.length && !window.confirm(issues.join('。') + '。确认使用 ' + title(next.channel) + '？'))
          return
        return run('params', { params })
      }
      const active = p.context || c.context
      const change = (t) => {
        if (!disabled && t !== active) switchTo(c, { ...p, context: t === c.context ? null : t })
      }
      const tiers = c.windows.length > 1
      const label = summary(d.balance)
      return h(
        'div',
        { className: 'fq bar' },
        h('style', null, css),
        tiers &&
          c.windows.length <= 3 &&
          h(
            'div',
            { className: 'tiers', role: 'group', 'aria-label': '上下文档位' },
            c.windows.map((t) =>
              h(
                'button',
                {
                  type: 'button',
                  key: t,
                  disabled,
                  'aria-pressed': active === t,
                  title: '上下文 ' + t.toLocaleString() + ' Token',
                  onClick: () => change(t),
                },
                size(t),
              ),
            ),
          ),
        tiers &&
          h(
            'select',
            {
              className: 'compact',
              'aria-label': '选择上下文',
              disabled,
              value: c.windows.includes(active) ? active : '',
              onChange: (e) => change(Number(e.target.value)),
            },
            !c.windows.includes(active) && h('option', { value: '', disabled: true }, '上下文'),
            c.windows.map((t) => h('option', { key: t, value: t }, size(t))),
          ),
        h(
          'button',
          {
            type: 'button',
            ref: anchor,
            className: 'credit',
            popoverTarget: uid,
            title:
              c.platform +
              ' · ' +
              label +
              (d.balance.stale ? ' · 缓存可能已过期' : '') +
              ' · 点击查看明细和刷新',
            'data-stale': !!d.balance.stale,
            'aria-label': c.platform + ' 剩余额度 ' + label + (d.balance.stale ? '（缓存）' : ''),
            'aria-haspopup': 'dialog',
            'aria-controls': uid,
          },
          h(Meter, { balance: d.balance }),
          h('span', null, label),
        ),
        h(
          'div',
          {
            className: 'detail',
            popover: 'auto',
            id: uid,
            ref: panel,
            role: 'dialog',
            'aria-label': '积分与模型设置',
            onBeforeToggle: (e) => {
              if (e.nativeEvent?.newState === 'open') requestAnimationFrame(place)
            },
            onToggle: place,
          },
          row(
            h('strong', null, c.platform),
            btn(busy ? '读取中…' : '刷新额度', () => run('refreshBalance'), false, disabled),
          ),
          h(
            'div',
            { className: 'headline' },
            label,
            d.balance.capacity != null &&
              h('small', null, ' / ' + d.balance.capacity.toLocaleString('zh-CN') + ' ' + d.balance.unit),
          ),
          h(Meter, { balance: d.balance }),
          d.balance.stale && sub('当前为缓存余额，请刷新后核对。'),
          sub(
            d.balance.count > 1 && d.balance.total != null
              ? '当前模型的可用账号合计，重叠额度包不累加。'
              : '按当前账号与模型显示，价格以上次刷新为准。',
          ),
          c.accounts.map((a) =>
            h(
              'div',
              { key: a.id, className: 'line' },
              row(
                h('span', null, a.mask),
                sub(a.included ? status(a.status) : '未计入 · ' + status(a.status)),
              ),
              wallet(a),
              sub(meta(a)),
              a.error && alert(a.error),
            ),
          ),
          h(
            'div',
            { className: 'line' },
            h('strong', null, c.name),
            sub(caps(c)),
            row(
              c.efforts.length > 0 &&
                select('思考', p.effort, [['', '默认'], ...c.efforts.map((v) => [v, v])], (effort) =>
                  switchTo(c, { ...p, effort }),
                ),
              !!c.maxOutput &&
                btn('输出上限 · ' + (p.output || '默认'), () => {
                  const value = window.prompt(
                    '输入 1 至 ' + c.maxOutput + ' 的整数，留空恢复默认',
                    p.output || '',
                  )
                  if (value === null) return
                  const n = Number(value)
                  if (value && (!Number.isSafeInteger(n) || n < 1 || n > c.maxOutput))
                    return window.alert('请输入有效的输出上限')
                  switchTo(c, { ...p, output: n || null })
                }),
            ),

            (p.context || p.effort || p.output) &&
              btn('恢复平台默认', () => switchTo(c, {}), false, disabled),
          ),
        ),
      )
    }
    function Notices({ data: d, run, error, clear }) {
      const [vision, pick] = useState(''),
        [result, say] = useState('')
      const c = d?.current,
        info = d?.info,
        note = d?.warn
      useEffect(() => {
        if (!result) return
        const t = setTimeout(() => say(''), 6500)
        return () => clearTimeout(t)
      }, [result])
      async function resolve(mode) {
        const v = d.vision.find((x) => x.id === vision)
        if (
          mode === 'describe' &&
          (!v ||
            !window.confirm(
              '将本次上下文中 ' +
                note.images +
                ' 张图片逐张发送到 ' +
                title(v.channel) +
                ' / ' +
                v.name +
                '（' +
                v.label +
                '）生成文字，可能额外扣费。其他附件将略过。确认继续？',
            ))
        )
          return
        if (await run('resolve', { mode, tag: note.tag, vision: v && { id: v.id } }))
          say(
            mode === 'cancel'
              ? '已取消，原会话未改动。'
              : '已确认，请在 5 分钟内重试发送。仅对本次附件生效。',
          )
      }
      const area = (...kids) => h('div', { className: 'fq dock' }, h('style', null, css), ...kids)
      if (error) return area(alert(error, btn('关闭', clear)))
      if (!d) return null
      if (!c) return area(alert('请在模型列表对应的平台分组里重新选择模型，或检查账号与模型开关。'))
      if (!note && !result && !info.unavailable && (!info.images || c.image === true)) return null
      return area(
        !note && result && sub(result),
        info.unavailable && sub('历史记录暂时不可读，将在发送时检查实际请求。'),
        !note &&
          !!info.images &&
          c?.image !== true &&
          alert(
            '历史记录含 ' +
              info.images +
              ' 张图片。' +
              (c?.image === false ? '当前模型不支持图片。' : '图片能力未确认。') +
              '可改用支持图片的平台或新建会话，发送前还会检查。',
          ),
        note &&
          alert(
            note.message,
            note.type === 'media' &&
              row(
                btn('本次略过图片和附件', () => resolve('ignore')),
                note.images > 0 &&
                  d.vision.length > 0 &&
                  select(
                    '图片转文字',
                    vision,
                    [
                      ['', '选择识图模型'],
                      ...d.vision.map((x) => [x.id, title(x.channel) + ' / ' + x.name + ' · ' + x.label]),
                    ],
                    pick,
                  ),
                note.images > 0 && !!vision && btn('确认转文字', () => resolve('describe')),
              ),
            note.type === 'tools' && btn('本次关闭工具', () => resolve('tools')),
            row(
              btn('取消本次操作', () => resolve('cancel')),
              sub('也可使用 DSH 的新建会话按钮。原记录保持不变。'),
            ),
          ),
      )
    }
    function Panel({ ctx, id, sid, locked, view }) {
      const store = R.useMemo(() => panelStore(ctx, id, sid), [ctx, id, sid])
      const state = R.useSyncExternalStore(store.subscribe, store.get, store.get)
      return h(view, { ...state, locked, run: store.run, clear: store.clear })
    }
    function Entry({ ctx, directory, sessionId, view }) {
      const get = R.useCallback(() => directory.getSnapshot(), [directory])
      const state = R.useSyncExternalStore(
        R.useCallback((fn) => directory.subscribe(fn), [directory]),
        get,
        get,
      )
      const current = state?.current
      if (
        !current?.model ||
        !(
          current.provider === 'free-quota' ||
          (current.provider?.startsWith('free-quota-') &&
            Object.hasOwn(marks, current.provider.slice('free-quota-'.length)))
        )
      )
        return null
      return h(Panel, {
        key: key(sessionId, current.model),
        ctx,
        sid: sessionId,
        id: current.model,
        view,
        locked: state.status === 'selecting' || state.pending != null,
      })
    }
    function apply(ctx) {
      if (typeof document !== 'undefined')
        ctx.effect(() => {
          const style = document.createElement('style')
          style.textContent = menuCss
          document.head.appendChild(style)
          return () => style.remove()
        }, 'free-quota: native menu appearance')
      ctx.slots.inject('settings.section', () =>
        ctx.slots.register(
          {
            name: 'settings.section',
            id: 'free-quota',
            order: 24,
            label: '免费额度 · Free Quota',
            inject: () => ({ ctx }),
          },
          Settings,
        ),
      )
      ctx.inject(['modelDirectories'], (scope) => {
        for (const [name, id, order, view] of [
          ['conversation.input.right', 'free-quota-balance', 1001, Toolbar],
          ['conversation.input.dock', 'free-quota-warnings', 25, Notices],
        ])
          scope.effect(
            () =>
              scope.slots.inject(name, () =>
                scope.slots.register(
                  {
                    name,
                    id,
                    order,
                    inject: (sessionId) => ({
                      ctx,
                      sessionId,
                      view,
                      directory: scope.modelDirectories.directoryFor(sessionId).store,
                    }),
                  },
                  Entry,
                ),
              ),
            'free-quota: ' + id,
          )
      })
    }
    return { name: 'dsh-free-quota', inject: ['slots', 'connection'], apply }
  },
})
