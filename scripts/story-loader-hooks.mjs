// Lets plain Node resolve the app's "src/…" imports (the alias Vite uses),
// including a folder with an index.js, the way a bundler would.
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)

const candidates = (specifier) =>
  specifier.endsWith('.js') ? [specifier] : [`${specifier}.js`, `${specifier}/index.js`]

export async function resolve(specifier, context, next) {
  if (specifier.startsWith('src/')) {
    for (const path of candidates(specifier)) {
      const url = new URL(path, root)
      if (existsSync(fileURLToPath(url))) return next(url.href, context)
    }
  }
  return next(specifier, context)
}
