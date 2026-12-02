// Gates G2 (variável/import sem uso e any), G5 (variável de ambiente só na pasta config) e as regras
// próprias B1 (endereço fixo só em config) e B2 (PrismaClient só em api/src/repositories/prisma.ts).
// Nenhuma regra é desligada por comentário no código: noInlineConfig neutraliza as diretivas e
// reportUnusedDisableDirectives acusa as que sobrarem. As exceções (config/ e prisma.ts) não tiram
// arquivo nenhum da análise: cada bloco de arquivos monta o seu próprio array de seletores, então o
// código isento continua sendo analisado pelas outras regras.
import { defineConfig } from 'eslint/config'
import tseslint from 'typescript-eslint'

const msgApi = 'G5: leia variável de ambiente só em api/src/config; os outros módulos importam o objeto de lá.'
const msgWeb = 'G5: leia import.meta.env só em web/src/config; os outros módulos importam o valor de lá.'
const msgB1 =
  'B1: endereço fixo (localhost, 127.x.x.x, 0.0.0.0) só em config; o resto do código recebe a URL ou a porta da configuração.'
const msgB2 = 'B2: PrismaClient só se instancia em api/src/repositories/prisma.ts; os outros módulos importam o `prisma` de lá.'

const sintaxe = (selectors, message) => selectors.map((selector) => ({ selector, message }))

// Invólucros de tipo do TypeScript (`x as T`, `x!`, `<T>x`, `x satisfies T`) em volta de um nó: o seletor
// enxerga até dois níveis deles. `desembrulha(no)` devolve cada caminho possível até o nó de dentro, com
// a condição de que os de fora sejam invólucros.
const involtorio = '/^TS(AsExpression|NonNullExpression|TypeAssertion|SatisfiesExpression)$/'
const desembrulha = (no) => [
  { p: no, g: '' },
  { p: `${no}.expression`, g: `[${no}.type=${involtorio}]` },
  { p: `${no}.expression.expression`, g: `[${no}.type=${involtorio}][${no}.expression.type=${involtorio}]` },
]

// process.env: process, globalThis.process e global.process, com ponto ou colchetes, cada um com até dois
// invólucros de tipo, acessado direto ou desestruturado (declaração, atribuição e parâmetro com padrão),
// e `import { env } from 'node:process'`.
// Limites: alias (`const p = process; p.env`), `import * as p from 'node:process'` e invólucro com mais de
// dois níveis não são vistos. `no` é o prefixo do nó que deve ser o process (ex.: "object", "init", "right").
const globais = '/^(globalThis|global)$/'
const processo = (no) =>
  desembrulha(no).flatMap(({ p, g }) => [
    `${g}[${p}.type='Identifier'][${p}.name='process']`,
    ...desembrulha(`${p}.object`).flatMap(({ p: o, g: go }) => [
      `${g}${go}[${p}.type='MemberExpression'][${o}.name=${globais}][${p}.computed=false][${p}.property.name='process']`,
      `${g}${go}[${p}.type='MemberExpression'][${o}.name=${globais}][${p}.computed=true][${p}.property.value='process']`,
    ]),
  ])
const chaveEnv = "Property:matches([key.name='env'], [key.value='env'])"
const selectorsApi = [
  ...["[computed=false][property.name='env']", "[computed=true][property.value='env']"].flatMap((env) =>
    processo('object').map((p) => `MemberExpression${env}${p}`),
  ),
  ...processo('init').map((p) => `VariableDeclarator${p} > ObjectPattern > ${chaveEnv}`),
  ...processo('right').map((p) => `AssignmentExpression${p} > ObjectPattern > ${chaveEnv}`),
  ...processo('right').map((p) => `AssignmentPattern${p} > ObjectPattern.left > ${chaveEnv}`),
  "ImportDeclaration[source.value=/^(node:)?process$/] > ImportSpecifier[imported.name='env']",
]
const g5Api = sintaxe(selectorsApi, msgApi)

const g5Web = sintaxe(
  [
    "MemberExpression[computed=false][object.type='MetaProperty'][object.meta.name='import'][property.name='env']",
    "MemberExpression[computed=true][object.type='MetaProperty'][object.meta.name='import'][property.value='env']",
    "VariableDeclarator[init.type='MetaProperty'] > ObjectPattern > Property:matches([key.name='env'], [key.value='env'])",
  ],
  msgWeb,
)

// B1: string, template (com ou sem interpolação) e atributo JSX. Pega "http://localhost:4000", `localhost:${porta}`,
// "127.0.0.1:5432" e "0.0.0.0". Limite: endereço montado por concatenação ("local" + "host") não é visto.
const enderecoFixo = '/localhost|127\\.\\d+\\.\\d+\\.\\d+|0\\.0\\.0\\.0|\\[::1\\]/i'
const b1 = sintaxe([`Literal[value=${enderecoFixo}]`, `TemplateElement[value.raw=${enderecoFixo}]`], msgB1)

// B2: new PrismaClient por qualquer caminho: nome direto, membro (Prisma.PrismaClient, require(...).PrismaClient,
// (await import(...)).PrismaClient, ['PrismaClient']), com até dois invólucros de tipo (`new (PrismaClient as T)()`,
// `new PrismaClient!()`), import ou desestruturação com alias e subclasse.
// Limites: `const C = PrismaClient; new C()`, Reflect.construct e invólucro com mais de dois níveis não são vistos.
const b2 = sintaxe(
  [
    ...desembrulha('callee').flatMap(({ p, g }) => [
      `NewExpression${g}[${p}.name='PrismaClient']`,
      `NewExpression${g}[${p}.computed=false][${p}.property.name='PrismaClient']`,
      `NewExpression${g}[${p}.computed=true][${p}.property.value='PrismaClient']`,
    ]),
    "ImportSpecifier[imported.name='PrismaClient'][local.name!='PrismaClient']",
    "ObjectPattern > Property[key.name='PrismaClient'][value.name!='PrismaClient']",
    ":matches(ClassDeclaration, ClassExpression)[superClass.name='PrismaClient']",
  ],
  msgB2,
)

// Toda extensão de código JS/TS que o Node, o Vite ou o TypeScript carregam: nenhum arquivo de código em
// api e web fica fora da análise por causa da extensão. O parser do typescript-eslint, sem `project`,
// lê também .js e .jsx (não precisa de tsconfig).
const ext = '{js,jsx,cjs,mjs,ts,tsx,mts,cts}'

export default defineConfig([
  { ignores: ['**/node_modules/**', '**/dist/**'] },
  {
    files: [`api/**/*.${ext}`, `web/**/*.${ext}`],
    languageOptions: { parser: tseslint.parser },
    plugins: { '@typescript-eslint': tseslint.plugin },
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { caughtErrors: 'all' }],
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  // api/src: G5 + B1 + B2. Os blocos seguintes redefinem os arrays para as duas exceções.
  {
    files: [`api/src/**/*.${ext}`],
    rules: { 'no-restricted-syntax': ['error', ...g5Api, ...b1, ...b2] },
  },
  // A pasta config é a exceção que define G5 e B1; B2 continua valendo nela.
  {
    files: [`api/src/config/**/*.${ext}`],
    rules: { 'no-restricted-syntax': ['error', ...b2] },
  },
  // prisma.ts é a exceção que define B2; G5 e B1 continuam valendo nele.
  {
    files: ['api/src/repositories/prisma.ts'],
    rules: { 'no-restricted-syntax': ['error', ...g5Api, ...b1] },
  },
  {
    files: [`web/src/**/*.${ext}`],
    rules: { 'no-restricted-syntax': ['error', ...g5Web, ...b1, ...b2] },
  },
  // A pasta config do front é a exceção que define G5 e B1. Um bloco só com a severidade herdaria os
  // seletores do bloco anterior, por isso o array é montado de novo (o front também não instancia PrismaClient).
  {
    files: [`web/src/config/**/*.${ext}`],
    rules: { 'no-restricted-syntax': ['error', ...b2] },
  },
])
