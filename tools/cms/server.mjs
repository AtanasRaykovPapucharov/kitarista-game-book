/* =====================================================
   A small editor for the book's texts. Local only.

   The texts live in JavaScript files with comments, word forms in brackets
   and a structure the app depends on. So this never rewrites a file: it
   parses it, finds the exact position of every string, and replaces only
   the ones that were edited. Comments, order and formatting stay untouched.

   Run: npm run cms   →   http://127.0.0.1:4466
===================================================== */
import { createServer } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { readdirSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join, relative, resolve } from 'node:path'
import { parse } from 'acorn'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '../..')
const PORT = 4466

/* ---------- which files may be edited ---------- */

const groupOf = (rel) =>
  rel.includes('/story/content/bg/') || rel === 'src/story/content/bg.js'
    ? 'Книгата (български)'
    : rel.includes('/story/content/en/') || rel === 'src/story/content/en.js'
      ? 'The book (English)'
      : rel.includes('/i18n/bg/')
        ? 'Интерфейс (български)'
        : 'Interface (English)'

function editableFiles() {
  const out = []
  for (const lang of ['bg', 'en']) {
    const dir = join(ROOT, 'src/story/content', lang)
    if (existsSync(dir)) {
      for (const name of readdirSync(dir).filter((f) => f.endsWith('.js'))) {
        out.push(`src/story/content/${lang}/${name}`)
      }
    }
    const single = `src/story/content/${lang}.js`
    if (existsSync(join(ROOT, single))) out.push(single)
  }
  for (const loc of ['bg', 'en-US']) {
    const f = `src/i18n/${loc}/index.js`
    if (existsSync(join(ROOT, f))) out.push(f)
  }
  // the plural edition is generated, so it is never offered
  return out.filter((f) => !f.includes('bg-plural')).sort()
}

const safePath = (rel) => {
  const abs = resolve(ROOT, rel)
  if (!abs.startsWith(ROOT) || !editableFiles().includes(relative(ROOT, abs).replaceAll('\\', '/')))
    return null
  return abs
}

/* ---------- reading: every string, with where it lives ---------- */

/** Walks the module's default export and collects each string literal. */
function stringsOf(source) {
  const tree = parse(source, { ecmaVersion: 'latest', sourceType: 'module' })
  const out = []

  const walk = (node, path) => {
    if (!node || typeof node !== 'object') return
    if (node.type === 'Literal' && typeof node.value === 'string') {
      out.push({ path, value: node.value, start: node.start, end: node.end })
      return
    }
    if (node.type === 'TemplateLiteral') return // left alone: it has code inside
    if (node.type === 'ObjectExpression') {
      for (const prop of node.properties) {
        if (prop.type !== 'Property') continue
        const key = prop.key.name ?? prop.key.value
        walk(prop.value, path ? `${path}.${key}` : String(key))
      }
      return
    }
    if (node.type === 'ArrayExpression') {
      node.elements.forEach((el, i) => walk(el, `${path}[${i}]`))
      return
    }
    for (const key of Object.keys(node)) {
      const child = node[key]
      if (Array.isArray(child)) child.forEach((c) => walk(c, path))
      else if (child && typeof child.type === 'string') walk(child, path)
    }
  }

  for (const node of tree.body) {
    if (node.type === 'ExportDefaultDeclaration') walk(node.declaration, '')
    else if (node.type === 'ExportNamedDeclaration' && node.declaration) {
      walk(node.declaration, '')
    }
  }
  return out
}

/** A line number, so the editor can point at the place in the file. */
const lineAt = (source, index) => source.slice(0, index).split('\n').length

/* ---------- writing: only the strings that changed ---------- */

/** A JavaScript single-quoted string, with the quotes the file uses. */
const quote = (value) =>
  "'" + value.replaceAll('\\', '\\\\').replaceAll("'", "\\'").replaceAll('\n', '\\n') + "'"

async function saveFile(rel, edits) {
  const abs = safePath(rel)
  if (!abs) throw new Error('that file is not editable')
  const source = await readFile(abs, 'utf8')
  const found = stringsOf(source)
  const byPath = new Map(found.map((s) => [s.path, s]))

  const changes = []
  for (const edit of edits) {
    const at = byPath.get(edit.path)
    if (!at) throw new Error(`no such text: ${edit.path}`)
    // the editor sends what it was given; if the file moved on, stop
    if (at.value !== edit.was) throw new Error(`"${edit.path}" changed on disk – reload first`)
    if (at.value === edit.value) continue
    changes.push({ ...at, value: edit.value })
  }
  if (!changes.length) return { saved: 0 }

  // from the back, so earlier positions stay valid
  changes.sort((a, b) => b.start - a.start)
  let out = source
  for (const c of changes) out = out.slice(0, c.start) + quote(c.value) + out.slice(c.end)
  await writeFile(abs, out)
  return { saved: changes.length }
}

/* ---------- the server ---------- */

const json = (res, data, code = 200) => {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(data))
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`)

    if (url.pathname === '/') {
      const page = await readFile(join(HERE, 'index.html'), 'utf8')
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      return res.end(page)
    }

    if (url.pathname === '/api/files') {
      return json(
        res,
        editableFiles().map((f) => ({ path: f, group: groupOf(f) })),
      )
    }

    if (url.pathname === '/api/file') {
      const rel = url.searchParams.get('path')
      const abs = safePath(rel)
      if (!abs) return json(res, { error: 'unknown file' }, 400)
      const source = await readFile(abs, 'utf8')
      const texts = stringsOf(source)
        .filter((s) => s.path) // skip strings outside the exported data
        .map((s) => ({ path: s.path, value: s.value, line: lineAt(source, s.start) }))
      return json(res, { path: rel, texts })
    }

    if (url.pathname === '/api/save' && req.method === 'POST') {
      const body = await new Promise((ok) => {
        let data = ''
        req.on('data', (c) => (data += c))
        req.on('end', () => ok(data))
      })
      const { path: rel, edits } = JSON.parse(body)
      return json(res, await saveFile(rel, edits))
    }

    res.writeHead(404).end('not found')
  } catch (err) {
    json(res, { error: String(err.message ?? err) }, 400)
  }
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`The text editor is at http://127.0.0.1:${PORT}`)
  console.log('Editing the Bulgarian book? Run "npm run make-plural" afterwards.')
})
