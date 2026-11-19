/* =====================================================
   The book's own text editor. Local only.

   The texts live in JavaScript files with comments, word forms in brackets
   and a structure the app depends on, so this never rewrites a file: it
   parses it, finds the exact position of every string and replaces only the
   ones that were edited. Comments, order and formatting stay untouched.

   What it adds to a plain list of files is a map: the book appears as its
   parts and its numbered chapters, the interface as the screens a reader
   actually sees. So a text is found the way it is remembered – "the well,
   second paragraph" – rather than by file and line.

   Run: npm run cms   →   http://127.0.0.1:4466
===================================================== */
import { createServer } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { readdirSync, existsSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join, relative, resolve } from 'node:path'
import { register } from 'node:module'
import { parse } from 'acorn'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '../..')
const PORT = 4466

// the app's own "src/…" imports, so the book can be read as the app reads it
register(pathToFileURL(join(ROOT, 'scripts/story-loader-hooks.mjs')))

let NUMBERS = {}
try {
  const mod = await import(pathToFileURL(join(ROOT, 'src/story/book.js')))
  NUMBERS = Object.fromEntries(Object.keys(mod.SECTIONS).map((k) => [k, mod.sectionNumber(k)]))
} catch (err) {
  console.warn('The book could not be read, so chapters show without numbers:', err.message)
}

/** The screens behind the interface's top-level keys. */
const UI_SECTIONS = {
  nav: 'Менюто',
  common: 'Общи думи',
  auth: 'Вход и регистрация',
  profile: 'Профил',
  play: 'Книгата',
  missions: 'Мисии',
  achievements: 'Отличия',
  stats2: 'Статистика',
  tones: 'Тонове',
  intervals: 'Интервали',
  chords: 'Акорди',
  scales: 'Ладове и гами',
  composer: 'Композитор',
  drums: 'Барабани',
  notebox: 'Бас, духови и струнни',
  coach: 'Свири с мен',
  tuner: 'Тюнер',
  notes: 'Нотен лист',
  compas: 'Компас лист',
  help: 'Обяснения на полетата',
  darkLadder: 'Гласът на Мрака',
  memories: 'Спомени при второ четене',
  forces: 'Трите сили',
  avatar: 'Аватар',
  support: 'Подкрепи ме',
  creators: 'За създателите',
  privacy: 'Поверителност',
  rules: 'Как се играе',
  cover: 'Корицата',
  about: 'За книгата',
  hero: 'Героят',
  items: 'Вещи',
  duel: 'Дуели',
  sheet: 'Лист на приключението',
}

/* ---------- which files may be edited ---------- */

function files() {
  const out = []
  for (const lang of ['bg', 'en']) {
    const dir = join(ROOT, 'src/story/content', lang)
    if (existsSync(dir)) {
      for (const name of readdirSync(dir).filter((f) => f.endsWith('.js'))) {
        out.push({ path: `src/story/content/${lang}/${name}`, kind: 'story', lang })
      }
    }
    const single = `src/story/content/${lang}.js`
    if (existsSync(join(ROOT, single))) out.push({ path: single, kind: 'story', lang })
  }
  for (const [loc, lang] of [
    ['bg', 'bg'],
    ['en-US', 'en'],
  ]) {
    const f = `src/i18n/${loc}/index.js`
    if (existsSync(join(ROOT, f))) out.push({ path: f, kind: 'ui', lang })
  }
  // the plural edition is generated from the Bulgarian one, so it is not offered
  return out.filter((f) => !f.path.includes('bg-plural'))
}

const editable = new Set(files().map((f) => f.path))

const safePath = (rel) => {
  const abs = resolve(ROOT, String(rel ?? ''))
  if (!abs.startsWith(ROOT)) return null
  return editable.has(relative(ROOT, abs).replaceAll('\\', '/')) ? abs : null
}

/* ---------- reading: every string, and where it lives ---------- */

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
    else if (node.type === 'ExportNamedDeclaration' && node.declaration) walk(node.declaration, '')
  }
  return out.filter((s) => s.path)
}

const lineAt = (source, index) => source.slice(0, index).split('\n').length

/** "prologue.text[2]" → { group: 'prologue', rest: 'text[2]' } */
function split(path) {
  const dot = path.indexOf('.')
  const bracket = path.indexOf('[')
  const cut = dot < 0 ? bracket : bracket < 0 ? dot : Math.min(dot, bracket)
  return cut < 0
    ? { group: path, rest: '' }
    : { group: path.slice(0, cut), rest: path.slice(cut).replace(/^\./, '') }
}

/** What a single text is, in words. */
function labelOf(rest, value) {
  if (!rest) return 'Текст'
  const para = rest.match(/^text\[(\d+)\]$/)
  if (para) return `Абзац ${Number(para[1]) + 1}`
  if (rest === 'title') return 'Заглавие'
  if (rest === 'lead' || rest === 'summary') return 'Подзаглавие'
  if (rest.startsWith('choices.')) return `Избор: ${value.slice(0, 34)}`
  if (rest.startsWith('outcomes.')) return `Изход: ${rest.slice(9)}`
  const KNOWN = {
    success: 'Ако успее',
    failure: 'Ако не успее',
    hint: 'Подсказка',
    task: 'Задача',
    kicker: 'Надпис отгоре',
    note: 'Бележка',
    done: 'Когато е готово',
  }
  return KNOWN[rest] ?? rest
}

/** The part of the book a file holds, from its own first comment. */
async function partTitle(abs, fallback) {
  try {
    const head = (await readFile(abs, 'utf8')).slice(0, 400)
    const m = head.match(/\/\*\s*([^\n*]+)/)
    if (!m) return fallback
    return m[1].trim().replace(/\.$/, '').split('–')[0].trim() || fallback
  } catch {
    return fallback
  }
}

/** Everything in one file, arranged into groups a person recognises. */
async function fileContents(rel) {
  const abs = safePath(rel)
  if (!abs) throw new Error('that file is not editable')
  const info = files().find((f) => f.path === rel)
  const source = await readFile(abs, 'utf8')

  const groups = new Map()
  for (const t of stringsOf(source)) {
    const { group, rest } = split(t.path)
    if (!groups.has(group)) {
      groups.set(group, {
        key: group,
        number: info.kind === 'story' ? (NUMBERS[group] ?? null) : null,
        title: null,
        label: info.kind === 'ui' ? (UI_SECTIONS[group] ?? group) : group,
        texts: [],
      })
    }
    const g = groups.get(group)
    if (rest === 'title' && info.kind === 'story') g.title = t.value
    g.texts.push({
      path: t.path,
      value: t.value,
      line: lineAt(source, t.start),
      label: labelOf(rest, t.value),
    })
  }

  const list = [...groups.values()]
  if (info.kind === 'story') {
    for (const g of list) g.label = g.title ?? g.key
    list.sort((a, b) => (a.number ?? 9999) - (b.number ?? 9999))
  } else {
    list.sort((a, b) => a.label.localeCompare(b.label, 'bg'))
  }

  return {
    path: rel,
    kind: info.kind,
    lang: info.lang,
    title: info.kind === 'story' ? await partTitle(abs, rel) : UI_LABEL[info.lang],
    groups: list,
  }
}

const UI_LABEL = { bg: 'Интерфейс (български)', en: 'Interface (English)' }

/* ---------- the map shown in the menu ---------- */

async function sitemap() {
  const out = []
  for (const kind of ['story', 'ui']) {
    for (const lang of ['bg', 'en']) {
      const list = files().filter((f) => f.kind === kind && f.lang === lang)
      if (!list.length) continue
      const section = {
        kind,
        lang,
        title:
          kind === 'story'
            ? lang === 'bg'
              ? 'Книгата · български'
              : 'The book · English'
            : UI_LABEL[lang],
        files: [],
      }
      for (const f of list) {
        section.files.push({
          path: f.path,
          title:
            kind === 'story'
              ? await partTitle(join(ROOT, f.path), f.path.split('/').pop())
              : UI_LABEL[lang],
        })
      }
      out.push(section)
    }
  }
  return out
}

/* ---------- writing: only the strings that changed ---------- */

const quote = (value) =>
  "'" + value.replaceAll('\\', '\\\\').replaceAll("'", "\\'").replaceAll('\n', '\\n') + "'"

async function saveFile(rel, edits) {
  const abs = safePath(rel)
  if (!abs) throw new Error('that file is not editable')
  const source = await readFile(abs, 'utf8')
  const byPath = new Map(stringsOf(source).map((s) => [s.path, s]))

  const changes = []
  for (const edit of edits) {
    const at = byPath.get(edit.path)
    if (!at) throw new Error(`no such text: ${edit.path}`)
    if (at.value !== edit.was) throw new Error(`"${edit.path}" changed on disk – reload first`)
    if (at.value !== edit.value) changes.push({ ...at, value: edit.value })
  }
  if (!changes.length) return { saved: 0 }

  changes.sort((a, b) => b.start - a.start) // from the back: earlier positions stay valid
  let out = source
  for (const c of changes) out = out.slice(0, c.start) + quote(c.value) + out.slice(c.end)
  await writeFile(abs, out)
  return { saved: changes.length, plural: rel.includes('/content/bg') }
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
    if (url.pathname === '/api/map') return json(res, await sitemap())
    if (url.pathname === '/api/file') {
      return json(res, await fileContents(url.searchParams.get('path')))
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
  console.log(`\n  Текстовете на „Китариста“:  http://127.0.0.1:${PORT}\n`)
  console.log('  След промяна в българската книга пусни:  node tools/make-plural.mjs\n')
})
