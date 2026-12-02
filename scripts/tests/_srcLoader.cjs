/* eslint-disable @typescript-eslint/no-require-imports */
// Carrega um arquivo de src/ resolvendo os imports "@/..." de verdade (com cache),
// com mocks para o que toca banco, cookies ou Next, e o relógio opcionalmente fixo.
const ts = require('typescript');
const { readFileSync, existsSync } = require('node:fs');
const vm = require('node:vm');

function pinnedDate(iso) {
  const fixed = Date.parse(iso);
  return class extends Date {
    constructor(...args) { super(...(args.length ? args : [fixed])); }
    static now() { return fixed; }
  };
}

function srcPath(name) {
  const base = name.replace(/^@\//, 'src/');
  for (const candidate of [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`]) if (existsSync(candidate)) return candidate;
  throw new Error(`não achei ${name}`);
}

function createLoader({ mocks = {}, now } = {}) {
  const cache = new Map();
  const globals = { process, console: { error() {}, log() {} }, Date: now ? pinnedDate(now) : Date, Map, Set, URL, JSON, Promise };
  function load(file) {
    if (cache.has(file)) return cache.get(file);
    const exports = {};
    cache.set(file, exports);
    const code = ts.transpileModule(readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    const require_ = (name) => {
      if (name in mocks) return mocks[name];
      if (name.startsWith('@/')) return load(srcPath(name));
      if (name.startsWith('./')) return load(srcPath(`@/config/${name.slice(2)}`));
      return require(name);
    };
    vm.runInNewContext(code, { exports, require: require_, ...globals });
    return exports;
  }
  return load;
}

module.exports = { createLoader };
