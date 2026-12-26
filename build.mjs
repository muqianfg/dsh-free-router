// Local, pinned source extraction. No external install scripts or upstream plugin registration.
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
  cpSync,
  mkdtempSync,
  renameSync,
  existsSync,
} from 'node:fs'
import { resolve, join, dirname, relative, sep } from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
process.chdir(dirname(fileURLToPath(import.meta.url)))
const sets = [
  [
    '@sixzjd/dsh-workbuddy-connect@0.3.21',
    'sixzjd-dsh-workbuddy-connect-0.3.21.tgz',
    'b1ce965b8c2378daa17606a07acc295e77aa7f275f8cdf519bff69151883c11eda08062d4441c39ead0dab53a272bced73b3f0072a0922b1f7a57215f3d49ac8',
    'wb',
  ],
  [
    'dsh-unified-router@0.10.15',
    'dsh-unified-router-0.10.15.tgz',
    '8f62716ee9c366f9e8063621c82bbb0383f8a0f454d2b753040a453f530eaea27b7a603cae9ca6e0547290db27d1b68ab651c991374bf01d9236d89f474038a3',
    'channels',
  ],
]
const scratch = mkdtempSync(resolve('.build-'))
try {
  for (const [spec, tar, hash, key] of sets) {
    console.log('Preparing', spec)
    const cwd = join(scratch, key)
    mkdirSync(cwd)
    if (process.env.QUOTA_SOURCE_CACHE) cpSync(resolve(process.env.QUOTA_SOURCE_CACHE, tar), join(cwd, tar))
    else
      execFileSync('npm', ['pack', spec, '--ignore-scripts', '--silent'], {
        cwd,
        stdio: 'inherit',
        shell: process.platform === 'win32',
      })
    if (
      createHash('sha512')
        .update(readFileSync(join(cwd, tar)))
        .digest('hex') !== hash
    )
      throw Error('上游包校验失败 ' + spec)
    execFileSync('tar', ['-xzf', tar], { cwd })
    const root = join(cwd, 'package'),
      dest = join(scratch, 'out', key)
    mkdirSync(dest, { recursive: true })
    const seen = new Set()
    function add(file) {
      file = resolve(root, file)
      if (!file.startsWith(root + sep)) throw Error('invalid path')
      if (seen.has(file)) return
      seen.add(file)
      const path = relative(root, file),
        to = join(dest, path)
      mkdirSync(dirname(to), { recursive: true })
      let input = readFileSync(file, 'utf8')
      if (key === 'channels' && path.endsWith('backend.js')) {
        // All account files live inside the isolated account directory.
        input = input.replace(
          'const override = process.env.DSH_CHANNEL_PACK_STATE_DIR;',
          'const override = undefined;',
        )
      }
      writeFileSync(to, input)
      for (const m of input.matchAll(/(?:from\s*|import\s*\(?\s*)['"](\.[^'"]+\.js)['"]/g)) {
        const dep = resolve(dirname(file), m[1])
        if (existsSync(dep)) add(dep)
      }
    }
    if (key === 'wb') {
      for (const m of ['variants', 'auth', 'catalog', 'adapter', 'shim', 'upstream', 'checkin'])
        add('lib/' + m + '.js')
    } else {
      add('lib/backend.js')
      add('lib/managed-channel.js')
      for (const id of ['quwork', 'codearts', 'minimax-code', 'qwenwork'])
        add('lib/managed-providers/' + id + '.js')
      for (const file of [
        'NOTICE.md',
        'vendor/channel-pack',
        'lib/third-party-licenses',
        'vendor/sensenova-token-plan/LICENSE',
        'vendor/sensenova-token-plan/THIRD_PARTY_NOTICES.md',
      ])
        cpSync(join(root, file), join(dest, file), { recursive: true })
    }
    cpSync(join(root, 'LICENSE'), join(dest, 'LICENSE'))
    writeFileSync(
      join(dest, 'package.json'),
      JSON.stringify({ type: 'module', version: spec.split('@').at(-1) }),
    )
    console.log(key, seen.size, 'modules')
  }
  const dest = resolve('vendor')
  if (existsSync(dest)) {
    if (!existsSync(join(dest, '.generated'))) throw Error('vendor 不是本工具生成，请保留原目录。')
    renameSync(dest, join(scratch, 'previous'))
  }
  try {
    writeFileSync(join(scratch, 'out', '.generated'), '0.2.0')
    renameSync(join(scratch, 'out'), dest)
  } catch (e) {
    if (existsSync(join(scratch, 'previous'))) renameSync(join(scratch, 'previous'), dest)
    throw e
  }
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
