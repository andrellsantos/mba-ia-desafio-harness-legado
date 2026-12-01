// Gates G2 (variável/import sem uso e any) e G5 (variável de ambiente só na pasta config).
// Nenhuma regra é desligada por comentário no código: noInlineConfig ignora as diretivas e
// reportUnusedDisableDirectives acusa as que sobrarem.
import { defineConfig } from 'eslint/config'
import tseslint from 'typescript-eslint'

const msgApi = 'G5: leia variável de ambiente só em api/src/config; os outros módulos importam o objeto de lá.'
const msgWeb = 'G5: leia import.meta.env só em web/src/config; os outros módulos importam o valor de lá.'

// process.env por qualquer caminho que o no-restricted-properties não enxerga (globalThis.process, import de 'process').
const syntaxApi = [
  { selector: "MemberExpression[computed=false][property.name='env'][object.type='MemberExpression'][object.object.name='globalThis'][object.property.name='process']", message: msgApi },
  { selector: "MemberExpression[computed=true][property.value='env'][object.type='MemberExpression'][object.object.name='globalThis'][object.property.name='process']", message: msgApi },
  { selector: "VariableDeclarator[init.type='MemberExpression'][init.object.name='globalThis'][init.property.name='process'] > ObjectPattern > Property[key.name='env']", message: msgApi },
  { selector: "ImportDeclaration[source.value=/^(node:)?process$/] > ImportSpecifier[imported.name='env']", message: msgApi },
]

const syntaxWeb = [
  { selector: "MemberExpression[computed=false][object.type='MetaProperty'][object.meta.name='import'][property.name='env']", message: msgWeb },
  { selector: "MemberExpression[computed=true][object.type='MetaProperty'][object.meta.name='import'][property.value='env']", message: msgWeb },
  { selector: "VariableDeclarator[init.type='MetaProperty'] > ObjectPattern > Property[key.name='env']", message: msgWeb },
]

export default defineConfig([
  { ignores: ['**/node_modules/**', '**/dist/**'] },
  {
    files: ['api/**/*.{ts,mts}', 'web/**/*.{ts,tsx}'],
    languageOptions: { parser: tseslint.parser },
    plugins: { '@typescript-eslint': tseslint.plugin },
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { caughtErrors: 'all' }],
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    files: ['api/src/**/*.{ts,mts}'],
    rules: {
      'no-restricted-properties': ['error', { object: 'process', property: 'env', message: msgApi }],
      'no-restricted-syntax': ['error', ...syntaxApi],
    },
  },
  {
    files: ['web/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', ...syntaxWeb],
    },
  },
  // A pasta config é a exceção que define a regra G5.
  {
    files: ['api/src/config/**/*.{ts,mts}', 'web/src/config/**/*.{ts,tsx}'],
    rules: { 'no-restricted-properties': 'off', 'no-restricted-syntax': 'off' },
  },
])
