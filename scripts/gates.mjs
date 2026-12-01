// Runner dos gates: roda todas as verificações sem parar na primeira falha e
// termina com uma linha por violação ("ID arquivo[ dependência]").
// Uso: node scripts/gates.mjs [ID ...]   (sem argumentos roda todas)
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// Caminho relativo à raiz, sempre com "/", para a lista final ser igual em qualquer sistema.
const rel = (abs) => path.relative(raiz, abs).split(path.sep).join('/')

// Limite por verificação (cada processo filho), para um travamento não prender o runner.
const TIMEOUT_MS = 10 * 60 * 1000

// Roda um script JS do Node (sem shell) e repassa a saída bruta.
function node(cwd, args, extraEnv = {}) {
  const r = spawnSync(process.execPath, args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    timeout: TIMEOUT_MS,
    env: { ...process.env, ...extraEnv },
  })
  process.stdout.write(r.stdout ?? '')
  process.stderr.write(r.stderr ?? '')
  // Estouro de tempo deixa status null (!= 0), então o chamador já conta como violação.
  if (r.error?.code === 'ETIMEDOUT') console.error(`Tempo esgotado (${TIMEOUT_MS / 60000} min) em ${path.basename(args[0])}`)
  else if (r.error) console.error(`Falha ao executar ${args[0]}: ${r.error.message}`)
  return r
}

function exigirNodeModules(projetos) {
  const faltam = projetos.filter((p) => !fs.existsSync(path.join(raiz, p, 'node_modules')))
  if (faltam.length === 0) return
  console.error(
    `Faltam dependências em: ${faltam.map((p) => `${p}/node_modules`).join(', ')}. ` +
      'Rode "bash scripts/up.sh" ou "npm ci" em cada uma dessas pastas e tente de novo.',
  )
  process.exit(2)
}

function g1(projeto) {
  const dir = path.join(raiz, projeto)
  const tsc = path.join(dir, 'node_modules', 'typescript', 'lib', 'tsc.js')
  const r = node(dir, [tsc, '--noEmit', '--pretty', 'false', '-p', '.'])
  const linhas = []
  // Formato do tsc: arquivo(linha,coluna): error TSxxxx: mensagem
  for (const m of (r.stdout ?? '').matchAll(/^(.+?)\(\d+,\d+\): error TS\d+/gm)) {
    linhas.push(`G1 ${rel(path.resolve(dir, m[1]))}`)
  }
  // Erro sem arquivo (tsconfig inválido) ou tsc que nem rodou: culpa o tsconfig.
  if (linhas.length === 0 && r.status !== 0) linhas.push(`G1 ${projeto}/tsconfig.json`)
  return linhas
}

function g3() {
  const dir = path.join(raiz, 'api')
  const vitest = path.join(dir, 'node_modules', 'vitest', 'vitest.mjs')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gates-'))
  const saida = path.join(tmp, 'vitest.json')
  try {
    const r = node(dir, [vitest, 'run', '--reporter=default', '--reporter=json', `--outputFile.json=${saida}`])
    const falha = 'G3 api/vitest.config.mts'
    if (!fs.existsSync(saida)) return [falha]
    const json = JSON.parse(fs.readFileSync(saida, 'utf8'))
    const linhas = json.testResults
      .filter((t) => t.status !== 'passed')
      .map((t) => `G3 ${rel(t.name)}`)
    // Código != 0 sem nenhum arquivo reprovado (ex.: nenhum teste encontrado, erro não tratado).
    if (linhas.length === 0 && r.status !== 0) linhas.push(falha)
    return linhas
  } catch (e) {
    console.error(`G3: não foi possível ler o resultado do vitest: ${e.message}`)
    return ['G3 api/vitest.config.mts']
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}

// G2, G5, B1 e B2 vêm da mesma passada do ESLint. O ID sai do prefixo da mensagem ("G5: ...", "B1: ...");
// no-restricted-properties acrescenta o texto dele antes do nosso, por isso a busca não é ancorada.
function eslint() {
  const bin = path.join(raiz, 'node_modules', 'eslint', 'bin', 'eslint.js')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gates-'))
  const saida = path.join(tmp, 'eslint.json')
  const falha = 'G2 eslint.config.mjs'
  try {
    // --output-file mantém o JSON fora do terminal; a lista legível é impressa abaixo.
    const r = node(raiz, [bin, '--max-warnings', '0', '-f', 'json', '--output-file', saida, 'api', 'web'])
    if (!fs.existsSync(saida)) return [falha]
    const linhas = []
    for (const arq of JSON.parse(fs.readFileSync(saida, 'utf8'))) {
      const arquivo = rel(arq.filePath)
      // Warning também conta como violação.
      for (const m of arq.messages) {
        console.log(`${arquivo}:${m.line}:${m.column} ${m.message} (${m.ruleId ?? 'sem regra'})`)
        linhas.push(`${m.message.match(/\b(G5|B1|B2):/)?.[1] ?? 'G2'} ${arquivo}`)
      }
    }
    if (linhas.length === 0 && r.status !== 0) linhas.push(falha)
    return linhas
  } catch (e) {
    console.error(`G2: não foi possível ler o resultado do eslint: ${e.message}`)
    return [falha]
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}

// G4, G6, G7, G8 e G9 vêm do mesmo grafo de imports. O nome da regra no .dependency-cruiser.cjs é o ID.
function depcruise() {
  const bin = path.join(raiz, 'node_modules', 'dependency-cruiser', 'bin', 'dependency-cruiser.mjs')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gates-'))
  const saida = path.join(tmp, 'depcruise.json')
  const falha = 'G4 .dependency-cruiser.cjs'
  try {
    // Sem argumento de pasta além de api e web: o que não está lá não tem regra nenhuma.
    const r = node(raiz, [bin, 'api', 'web', '--config', '.dependency-cruiser.cjs', '--output-type', 'json', '--output-to', saida])
    if (!fs.existsSync(saida)) return [falha]
    const linhas = []
    for (const v of JSON.parse(fs.readFileSync(saida, 'utf8')).summary.violations) {
      console.log(`${v.rule.name} ${v.from} -> ${v.to}${v.cycle ? ` (ciclo: ${v.cycle.map((c) => c.name ?? c).join(' -> ')})` : ''}`)
      // No ciclo, todos os módulos que o formam são culpados, não só o primeiro que a ferramenta cita.
      for (const arquivo of [v.from, ...(v.cycle ?? []).map((c) => c.name ?? c)]) linhas.push(`${v.rule.name} ${arquivo}`)
    }
    if (linhas.length === 0 && r.status !== 0) linhas.push(falha)
    return linhas
  } catch (e) {
    console.error(`G4: não foi possível ler o resultado do dependency-cruiser: ${e.message}`)
    return [falha]
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}

// G10: knip em cada projeto (api e web têm package.json e knip.json próprios). Código morto é culpa do
// arquivo; dependência sem uso ou não declarada é culpa do package.json do projeto, com o nome na linha.
function knip() {
  const bin = path.join(raiz, 'node_modules', 'knip', 'bin', 'knip.js')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gates-'))
  const linhas = []
  try {
    for (const projeto of ['api', 'web']) {
      const falha = `G10 ${projeto}/knip.json`
      const saida = path.join(tmp, `knip-${projeto}.json`)
      const tipos = 'files,exports,types,dependencies,unlisted'
      const r = node(raiz, [bin, '--directory', projeto, '--no-progress', '--include', tipos, '--reporter', 'json', '--output-file', saida])
      if (!fs.existsSync(saida)) {
        linhas.push(falha)
        continue
      }
      const antes = linhas.length
      for (const item of JSON.parse(fs.readFileSync(saida, 'utf8')).issues) {
        const arquivo = `${projeto}/${item.file}`
        for (const tipo of ['files', 'exports', 'types']) {
          for (const x of item[tipo]) {
            console.log(`${arquivo} ${tipo} sem uso: ${x.name}`)
            linhas.push(`G10 ${arquivo}`)
          }
        }
        for (const tipo of ['dependencies', 'devDependencies', 'unlisted']) {
          for (const x of item[tipo]) {
            console.log(`${arquivo} ${tipo}: ${x.name}`)
            linhas.push(`G10 ${projeto}/package.json ${x.name}`)
          }
        }
      }
      // Código != 0 sem nenhuma violação lida (config inválida, falha do knip).
      if (linhas.length === antes && r.status !== 0) linhas.push(falha)
    }
    return linhas
  } catch (e) {
    console.error(`G10: não foi possível ler o resultado do knip: ${e.message}`)
    return ['G10 api/knip.json']
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}

const verificacoes = [
  { ids: ['G1'], projetos: ['api', 'web'], rodar: () => [...g1('api'), ...g1('web')] },
  { ids: ['G3'], projetos: ['api'], rodar: g3 },
  { ids: ['G2', 'G5', 'B1', 'B2'], projetos: ['.'], rodar: eslint },
  { ids: ['G4', 'G6', 'G7', 'G8', 'G9'], projetos: ['.', 'api', 'web'], rodar: depcruise },
  { ids: ['G10'], projetos: ['.', 'api', 'web'], rodar: knip },
]

const pedidos = process.argv.slice(2)
const conhecidos = verificacoes.flatMap((v) => v.ids)
const desconhecidos = pedidos.filter((id) => !conhecidos.includes(id))
if (desconhecidos.length) {
  console.error(`ID desconhecido: ${desconhecidos.join(' ')}. Conhecidos: ${conhecidos.join(' ')}`)
  process.exit(2)
}
const selecionadas = pedidos.length ? verificacoes.filter((v) => v.ids.some((id) => pedidos.includes(id))) : verificacoes

exigirNodeModules([...new Set(selecionadas.flatMap((v) => v.projetos))])

const violacoes = new Set()
for (const v of selecionadas) {
  console.log(`\n=== ${v.ids.join(' ')} ===`)
  for (const linha of v.rodar()) violacoes.add(linha)
}

console.log('\nViolações:')
const ordenadas = [...violacoes].sort()
for (const linha of ordenadas) console.log(linha)
if (ordenadas.length === 0) console.log('(nenhuma)')
process.exit(ordenadas.length ? 1 : 0)
