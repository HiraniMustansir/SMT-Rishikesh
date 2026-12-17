import ts from 'typescript-eslint'
export default [{ignores:['dist/**','node_modules/**','.demo*/**']},{files:['**/*.ts','**/*.tsx'],languageOptions:{parser:ts.parser},rules:{'no-unreachable':'error','no-dupe-keys':'error','no-constant-condition':'error','no-unused-expressions':'off','no-async-promise-executor':'error'}}]
