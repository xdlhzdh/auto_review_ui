// 这是一个 ESLint 配置文件，使用 ES 模块语法编写。
// yarn add eslint globals eslint-plugin-react @typescript-eslint/eslint-plugin @typescript-eslint/parser @eslint/js eslint-config-standard eslint-plugin-import eslint-plugin-n eslint-plugin-promise --dev
// yarn eslint . --ext .js,.jsx,.ts,.tsx --fix
import { defineConfig } from 'eslint/config'
import globals from 'globals'
import js from '@eslint/js'
import pluginReact from 'eslint-plugin-react'
import tsParser from '@typescript-eslint/parser'
import pluginTypeScript from '@typescript-eslint/eslint-plugin'
import pluginN from 'eslint-plugin-n'
import pluginImport from 'eslint-plugin-import'
import pluginPromise from 'eslint-plugin-promise'
import standard from 'eslint-config-standard'
import pluginNext from '@next/eslint-plugin-next'

export default defineConfig([
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
        jsx: true,
        project: './tsconfig.json'
      },
      globals: { ...globals.browser, ...globals.node }
    },
    plugins: {
      '@typescript-eslint': pluginTypeScript,
      react: pluginReact,
      n: pluginN,
      import: pluginImport,
      promise: pluginPromise,
      '@next/next': pluginNext
    },
    rules: {
      ...js.configs.recommended.rules,
      ...standard.rules,
      ...pluginTypeScript.configs.recommended.rules,
      ...pluginReact.configs.recommended.rules,
      ...pluginN.configs.recommended.rules,
      ...pluginImport.configs.recommended.rules,
      ...pluginPromise.configs.recommended.rules,
      ...pluginNext.configs.recommended.rules,
      'n/no-missing-import': 'off',
      'n/no-extraneous-import': 'off',
      'n/no-process-exit': 'off',
      'import/no-unresolved': 'off',
      'no-unreachable': 'error',
      'react/react-in-jsx-scope': 'off',
      'no-undef': 'off',
      'quotes': 'off',
      'semi': 'off',
      'indent': 'off',
      'space-before-function-paren': 'off',
      'comma-dangle': 'off',
      'operator-linebreak': 'off',
      'multiline-ternary': 'off',
      'no-multi-spaces': 'off',
      'padded-blocks': 'off',
      'no-trailing-spaces': 'off',
      'no-multiple-empty-lines': 'off',
      'prefer-const': 'off',
      'no-useless-return': 'off',
      'quote-props': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      'react/prop-types': 'off',
      'n/no-unsupported-features/node-builtins': 'off',
      'dot-notation': 'off',
      'no-return-assign': 'off',
      'eol-last': 'off',
      'spaced-comment': 'off',
      'no-var': 'off',
      'object-shorthand': 'off',
      'camelcase': 'off',
      '@typescript-eslint/prefer-as-const': 'off',
      'react/no-unknown-property': 'off',
      '@typescript-eslint/ban-ts-comment': ['error', { 'ts-ignore': 'allow-with-description' }],
      // Next.js specific rules
      '@next/next/no-html-link-for-pages': 'off',
      '@next/next/no-img-element': 'off',
      'react/no-unescaped-entities': 'off'
    },
    settings: {
      react: { version: 'detect' },
      'import/resolver': {
        typescript: {
          alwaysTryTypes: true,
          project: './tsconfig.json'
        },
        node: {
          extensions: ['.js', '.jsx', '.ts', '.tsx']
        }
      }
    }
  },
  {
    files: ['**/*.{js,mjs,cjs,jsx}'],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
      ecmaVersion: 'latest',
      sourceType: 'module'
    },
    plugins: {
      react: pluginReact,
      n: pluginN,
      import: pluginImport,
      promise: pluginPromise
    },
    rules: {
      ...js.configs.recommended.rules,
      ...standard.rules,
      ...pluginReact.configs.recommended.rules,
      ...pluginN.configs.recommended.rules,
      ...pluginImport.configs.recommended.rules,
      ...pluginPromise.configs.recommended.rules,
      'n/no-missing-import': 'off',
      'import/no-unresolved': 'off',
      'no-unreachable': 'error',
      'react/react-in-jsx-scope': 'off',
      'no-undef': 'off',
      'quotes': 'off',
      'semi': 'off',
      'indent': 'off',
      'space-before-function-paren': 'off',
      'comma-dangle': 'off',
      'operator-linebreak': 'off',
      'multiline-ternary': 'off',
      'no-multi-spaces': 'off',
      'padded-blocks': 'off',
      'no-trailing-spaces': 'off',
      'no-multiple-empty-lines': 'off',
      'prefer-const': 'off',
      'no-useless-return': 'off',
      'quote-props': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      'react/prop-types': 'off',
      'n/no-unsupported-features/node-builtins': 'off',
      'dot-notation': 'off',
      'no-return-assign': 'off',
      'eol-last': 'off',
      'spaced-comment': 'off',
      'no-var': 'off',
      'object-shorthand': 'off',
      'camelcase': 'off',
      '@typescript-eslint/prefer-as-const': 'off',
      'react/no-unknown-property': 'off',
      'react/no-unescaped-entities': 'off'
    },
    settings: {
      react: { version: 'detect' },
      'import/resolver': {
        typescript: {
          alwaysTryTypes: true,
          project: './tsconfig.json'
        },
        node: {
          extensions: ['.js', '.jsx', '.ts', '.tsx']
        }
      }
    }
  },
  {
    files: ['tailwind.config.ts', '**/*.mjs'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
        project: './tsconfig.json'
      },
      globals: { ...globals.node }
    },
    plugins: {
      '@typescript-eslint': pluginTypeScript,
      n: pluginN,
      import: pluginImport,
      promise: pluginPromise
    },
    rules: {
      ...js.configs.recommended.rules,
      ...standard.rules,
      ...pluginTypeScript.configs.recommended.rules,
      ...pluginN.configs.recommended.rules,
      ...pluginImport.configs.recommended.rules,
      ...pluginPromise.configs.recommended.rules,
      'n/no-missing-import': 'off',
      'n/no-extraneous-import': 'off',
      'n/no-process-exit': 'off',
      'import/no-unresolved': 'off',
      'no-unreachable': 'error',
      '@typescript-eslint/no-require-imports': 'off',
      'quotes': 'off',
      'semi': 'off',
      'indent': 'off',
      'space-before-function-paren': 'off',
      'comma-dangle': 'off',
      'operator-linebreak': 'off',
      'multiline-ternary': 'off',
      'no-multi-spaces': 'off',
      'padded-blocks': 'off',
      'no-trailing-spaces': 'off',
      'no-multiple-empty-lines': 'off',
      'prefer-const': 'off',
      'no-useless-return': 'off',
      'quote-props': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      'react/prop-types': 'off',
      'n/no-unsupported-features/node-builtins': 'off',
      'dot-notation': 'off',
      'no-return-assign': 'off',
      'eol-last': 'off',
      'spaced-comment': 'off',
      'no-var': 'off',
      'object-shorthand': 'off',
      'camelcase': 'off',
      '@typescript-eslint/prefer-as-const': 'off',
      'react/no-unknown-property': 'off',
      'react/no-unescaped-entities': 'off'
    },
    settings: {
      'import/resolver': {
        typescript: {
          alwaysTryTypes: true,
          project: './tsconfig.json'
        },
        node: {
          extensions: ['.js', '.jsx', '.ts', '.tsx']
        }
      }
    }
  }
], {
  ignores: [
    '**/node_modules/**',
    '**/dist/**',
    '**/build/**',
    '**/.next/**',
    '**/.vercel/**',
    '**/.turbo/**',
    'next-env.d.ts'
  ]
})
