import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.',import.meta.url))
process.chdir(root)
const [major,minor] = process.versions.node.split('.').map(Number)
if (major < 22 || (major === 22 && minor < 19)) throw Error('请升级 Node.js 到 22.19 或以上')
const profile = process.argv[2] || 'web'
if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$/.test(profile) || profile.toLowerCase() === 'desktop')
  throw Error('请输入有效的普通 Profile 名称。Desktop 请使用桌面版自带的 CLI。')
function run(program,args) {
  // Only literals and the validated profile name enter cmd.exe. No user path is interpolated.
  const result = spawnSync(program,args,{stdio:'inherit',shell:process.platform === 'win32'})
  if (result.error || result.status !== 0) {
    console.error(program+' 执行失败。请确认已安装并加入 PATH，检查上方提示。')
    process.exit(1)
  }
}
run('dsh',['--version'])
run('pnpm',['--version'])
const dir = join(process.env.DSH_HOME || join(homedir(),'.dsh'),'profiles',profile)
let installed
try { installed = JSON.parse(readFileSync(join(dir,'package.json'),'utf8')).dependencies?.['dsh-unified-router'] }
catch (e) { if (e.code !== 'ENOENT') throw e }
const add = spec => run('dsh',['plugin','--profile',profile,'add',spec])
if (!installed) add('dsh-unified-router@0.10.15')
else console.log('保留当前 Unified Router。适配基线 0.10.15，请核对版本。')
add('./')
console.log('已安装。请保留此文件夹，重新启动 DSH 后进入 设置 → 能力 → 免费额度。')
