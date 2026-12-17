/* =====================================================
   npm run audit-story

   The companion to check-story. That one asks whether the book *works*:
   every link leads somewhere, every section has text in both languages.
   This one asks whether the book *tells the truth* – the class of mistake
   that no broken link gives away:

   - a flag or an item the book asks for but never hands out;
   - a door that can never open (a condition nothing can satisfy);
   - a counter the book reads but never counts;
   - a paragraph that names a thing the reader may well not be carrying,
     or a person they may never have met;
   - a number written out in the interface that the book has since outgrown
     ("five endings" when there are six);
   - a chord shape that sounds a note the chord does not contain;
   - the "вие" edition slipping out of grammar.

   Two levels. A PROBLEM is wrong – the run fails. A NOTE is something to
   look at once: usually fine, sometimes the first sign of a real hole.
   Anything reviewed and found fine goes in ALLOWED below, with its reason,
   so the next run stays quiet and the reason is not lost.
===================================================== */
import fs from 'node:fs'
import { register } from 'node:module'

register('./story-loader-hooks.mjs', import.meta.url)

const root = new URL('../', import.meta.url)
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8')

const { SECTIONS, START, ENDINGS, SILENCE, FORCES } = await import('src/story/book.js')
const { ITEMS } = await import('src/story/items.js')
const { MISSIONS } = await import('src/story/missions.js')
const { EXERCISE_IDS } = await import('src/story/exercises.js')
const bg = (await import('src/story/content/bg.js')).default
const en = (await import('src/story/content/en.js')).default
const uiBg = (await import('src/i18n/bg/index.js')).default
const uiEn = (await import('src/i18n/en-US/index.js')).default

/* ---------- reviewed and found fine ---------- */
const ALLOWED = new Set([
  // written as a supposition, so it reads right whether or not the reader has it
  'names:napkins:songbook',
  // the guitar is never asked for because it is never not there
  'item-idle:guitar',
  // the reader speaking to a friend or singing to someone else: "ти" is theirs
  'plural:sections.belyanSecret.choices.invite',
  'plural:sections.atHome.choices.ask',
  'plural:song.lines.sad[5]',
  // the masculine form shown as the example of the masculine form
  'bg-masculine:auth.addressExamples.m',
  // "читателят сам" – agreeing with a masculine noun, not with the reader
  'bg-masculine:creators.story',
])
const allowed = (tag) => ALLOWED.has(tag)

const problems = []
const notes = []
const problem = (tag, text) => !allowed(tag) && problems.push(text)
const note = (tag, text) => !allowed(tag) && notes.push(text)

/* ---------- the shape of a section ---------- */
const edges = (s) => {
  const own = s.effects ?? []
  const out = []
  if (s.next) out.push([s.next, own])
  for (const c of s.choices ?? []) out.push([c.to, [...own, ...(c.effects ?? [])], c.requires])
  for (const branch of [s.test, s.lesson])
    if (branch)
      for (const side of ['success', 'failure'])
        out.push([branch[side].to, [...own, ...(branch[side].effects ?? [])]])
  for (const o of s.roll?.outcomes ?? []) out.push([o.to, [...own, ...(o.effects ?? [])]])
  if (s.duel) out.push([s.duel.win, own], [s.duel.lose, own])
  return out.filter(([to]) => SECTIONS[to])
}
const allEffects = (s) => [...new Set(edges(s).flatMap(([, e]) => e))]
const allConditions = (s) =>
  [...(s.choices ?? []).map((c) => c.requires), ...allEffects(s).map((e) => e.if)].filter(Boolean)

/* ---------- what the book produces and what it reads ---------- */
// set outside the book: the app marks a reader who has finished it once
const OUTSIDE_FLAGS = new Set(['second_reading'])
const produced = { flags: new Set(OUTSIDE_FLAGS), items: new Set(), counters: new Set() }
const cleared = new Set()
for (const s of Object.values(SECTIONS))
  for (const e of allEffects(s)) {
    if (e.flag) produced.flags.add(e.flag)
    if (e.unflag) cleared.add(e.unflag)
    if (e.item && !e.remove) produced.items.add(e.item)
    if (e.counter) produced.counters.add(e.counter)
  }
// a finished mission unlocks its topic, and the item panel sets its own flag
for (const m of Object.values(MISSIONS)) produced.flags.add(`know_${m.topic}`)
for (const it of Object.values(ITEMS)) if (it.use?.once) produced.flags.add(it.use.once)

/* every place a flag can be read: the book, the duels, the text itself and
   the code that watches the save */
const flagReaders = new Map()
const readsFlag = (f, where) => flagReaders.set(f, [...(flagReaders.get(f) ?? []), where])
for (const [key, s] of Object.entries(SECTIONS)) {
  for (const r of allConditions(s)) {
    for (const f of [r.flag, r.notFlag, ...(r.anyFlag ?? [])]) if (f) readsFlag(f, key)
  }
  for (const m of [...(s.duel?.enemyMods ?? []), ...(s.duel?.playerMods ?? [])])
    if (m.flag) readsFlag(m.flag, `${key} (duel)`)
}
for (const [lang, c] of [
  ['bg', bg],
  ['en', en],
])
  for (const [key, t] of Object.entries(c.sections))
    for (const p of t.text ?? []) {
      if (typeof p === 'string') continue
      for (const f of [p.ifFlag, p.ifNotFlag]) if (f) readsFlag(f, `${lang}:${key}`)
    }
for (const file of ['src/game/achievements.js', 'src/game/hints.js'])
  for (const m of read(file).matchAll(/['"`]([a-z][a-z0-9_]*)['"`]|\.flags\?\.(\w+)/g))
    readsFlag(m[1] ?? m[2], file)

/* ---------- 1. flags ---------- */
for (const [f, where] of flagReaders) {
  if (produced.flags.has(f)) continue
  if (where.every((w) => w.includes('/'))) continue // only named in code we scanned loosely
  problem(
    `flag-missing:${f}`,
    `flag "${f}" is read in ${where.join(', ')} but nothing ever sets it`,
  )
}
for (const f of cleared)
  if (!produced.flags.has(f)) problem(`unflag:${f}`, `unflag "${f}" – no section ever sets it`)
/* Flags the book sets and never looks at are not a fault: the story keeps
   them as memories, ready for a paragraph that has not been written yet.
   They are worth one line, not one line each. */
const itemFlags = new Set(
  Object.values(ITEMS)
    .map((i) => i.use?.once)
    .filter(Boolean),
)
const unread = [...produced.flags].filter(
  (f) =>
    !OUTSIDE_FLAGS.has(f) &&
    !f.startsWith('know_') &&
    !cleared.has(f) &&
    !itemFlags.has(f) &&
    !flagReaders.has(f),
)
if (unread.length)
  note(
    'flags-unread',
    `${unread.length} flags are set and never read – memories waiting for a use: ${unread.join(', ')}`,
  )

/* ---------- 2. items ---------- */
const needItem = new Map()
const dropItem = new Map()
for (const [key, s] of Object.entries(SECTIONS)) {
  for (const r of allConditions(s))
    for (const id of [r.item, r.notItem])
      if (id) needItem.set(id, [...(needItem.get(id) ?? []), key])
  for (const m of [...(s.duel?.enemyMods ?? []), ...(s.duel?.playerMods ?? [])])
    if (m.item) needItem.set(m.item, [...(needItem.get(m.item) ?? []), `${key} (duel)`])
  for (const e of allEffects(s))
    if (e.item && e.remove) dropItem.set(e.item, [...(dropItem.get(e.item) ?? []), key])
}
for (const [id, where] of needItem)
  if (!produced.items.has(id))
    problem(
      `item-missing:${id}`,
      `item "${id}" is asked for in ${where.join(', ')} but never given`,
    )
for (const [id, where] of dropItem)
  if (!produced.items.has(id))
    problem(`item-taken:${id}`, `item "${id}" is taken away in ${where.join(', ')} but never given`)
for (const id of produced.items)
  if (!ITEMS[id])
    problem(`item-unknown:${id}`, `the book gives an item "${id}" that ITEMS has no entry for`)
for (const id of Object.keys(ITEMS))
  if (!produced.items.has(id))
    problem(`item-unused:${id}`, `ITEMS has "${id}" but no section ever gives it`)
for (const id of produced.items) {
  if (!ITEMS[id] || needItem.has(id) || ITEMS[id].use || ITEMS[id].attack) continue
  note(
    `item-idle:${id}`,
    `item "${id}" is given but is never asked for, used, or worth anything in a duel`,
  )
}

/* ---------- 3. what the reader can carry here ----------
   Two passes over the same graph. "may" is the union over every path – what
   is possible. "must" is the intersection – what is certain. Counters run
   with "may" and stop at a ceiling, so a counter raised inside a loop (the
   practice week) reads as "as high as you like" instead of its one step. */
const CEILING = 99
function spread(mode) {
  const at = {}
  at[START] = { flags: new Set(OUTSIDE_FLAGS), items: new Set(), counters: {} }
  for (let round = 0, moved = true; moved && round < 600; round++) {
    moved = false
    for (const [key, s] of Object.entries(SECTIONS)) {
      const here = at[key]
      if (!here) continue
      for (const [to, effects, requires] of edges(s)) {
        const next = {
          flags: new Set(here.flags),
          items: new Set(here.items),
          counters: { ...here.counters },
        }
        // taking a choice proves the reader met its condition
        if (requires?.item) next.items.add(requires.item)
        if (requires?.flag) next.flags.add(requires.flag)
        for (const e of effects) {
          if (e.if && mode === 'must') continue // only what holds on every path
          if (e.flag) next.flags.add(e.flag)
          if (e.unflag && mode === 'must') next.flags.delete(e.unflag)
          if (e.item && !e.remove) next.items.add(e.item)
          if (e.item && e.remove && mode === 'must') next.items.delete(e.item)
          if (e.counter && mode === 'may')
            next.counters[e.counter] = Math.min(
              CEILING,
              e.set ?? (next.counters[e.counter] ?? 0) + (e.add ?? 1),
            )
        }
        const was = at[to]
        if (!was) {
          at[to] = next
          moved = true
          continue
        }
        const size = (x) =>
          x.flags.size + x.items.size + Object.values(x.counters).reduce((a, b) => a + b, 0)
        const before = size(was)
        if (mode === 'may') {
          for (const f of next.flags) was.flags.add(f)
          for (const i of next.items) was.items.add(i)
          for (const [c, v] of Object.entries(next.counters))
            was.counters[c] = Math.max(was.counters[c] ?? 0, v)
        } else {
          for (const f of [...was.flags]) if (!next.flags.has(f)) was.flags.delete(f)
          for (const i of [...was.items]) if (!next.items.has(i)) was.items.delete(i)
        }
        if (size(was) !== before) moved = true
      }
    }
  }
  return at
}
const may = spread('may')
const must = spread('must')

// a mission can be done in the practice room at any time after it is handed
// out, so its topic flag is within reach everywhere downstream
for (const [key, s] of Object.entries(SECTIONS)) {
  if (!s.mission || !may[key]) continue
  const topic = `know_${MISSIONS[s.mission]?.topic}`
  const queue = [key]
  const seen = new Set(queue)
  while (queue.length) {
    const k = queue.shift()
    may[k]?.flags.add(topic)
    for (const [to] of edges(SECTIONS[k])) if (!seen.has(to)) (seen.add(to), queue.push(to))
  }
}

for (const key of Object.keys(SECTIONS)) {
  // the engine sends an emptied reader here; no link needs to
  if (!may[key] && key !== SILENCE)
    problem(`unreachable:${key}`, `section "${key}" cannot be reached from "${START}"`)
}
for (const [key, s] of Object.entries(SECTIONS)) {
  const here = may[key]
  if (!here) continue
  for (const c of s.choices ?? []) {
    const r = c.requires
    if (!r) continue
    const shut = []
    if (r.flag && !here.flags.has(r.flag)) shut.push(`flag ${r.flag}`)
    if (r.anyFlag && !r.anyFlag.some((f) => here.flags.has(f)))
      shut.push(`any of ${r.anyFlag.join(', ')}`)
    if (r.item && !here.items.has(r.item)) shut.push(`item ${r.item}`)
    for (const [c2, v] of Object.entries(r.counterMin ?? {}))
      if ((here.counters[c2] ?? 0) < v)
        shut.push(`${c2} ≥ ${v} (at best ${here.counters[c2] ?? 0})`)
    if (shut.length)
      problem(
        `choice-shut:${key}:${c.id}`,
        `choice "${c.id}" in ${key} can never appear: ${shut.join('; ')}`,
      )
  }
}

/* ---------- 4. counters ---------- */
const readCounter = new Set()
for (const s of Object.values(SECTIONS))
  for (const r of allConditions(s))
    for (const k of [...Object.keys(r.counterMin ?? {}), ...Object.keys(r.counterMax ?? {})])
      readCounter.add(k)
for (const c of readCounter)
  if (!produced.counters.has(c))
    problem(`counter-missing:${c}`, `counter "${c}" is read but nothing ever counts it`)
for (const c of produced.counters) {
  if (readCounter.has(c) || c === 'song' || FORCES.includes(c)) continue
  note(`counter-unread:${c}`, `counter "${c}" is counted but nothing reads it`)
}

/* ---------- 5. endings, dice tables, effects, duels ---------- */
for (const [id, e] of Object.entries(ENDINGS)) {
  if (!SECTIONS[e.section])
    problem(
      `ending-missing:${id}`,
      `ending "${id}" points at a section that is not there: "${e.section}"`,
    )
  else if (SECTIONS[e.section].ending !== id)
    problem(
      `ending-mismatch:${id}`,
      `ENDINGS says "${id}" lives in "${e.section}", but that section does not carry it`,
    )
}
const STATS = ['skill', 'inspiration', 'luck', 'darkness']
for (const [key, s] of Object.entries(SECTIONS)) {
  for (const e of allEffects(s)) {
    if (e.stat && !STATS.includes(e.stat))
      problem(`stat:${key}`, `${key}: unknown stat "${e.stat}"`)
    if (e.item && !ITEMS[e.item]) problem(`item:${key}`, `${key}: unknown item "${e.item}"`)
    if (!Object.keys(e).filter((k) => k !== 'if').length)
      problem(`effect:${key}`, `${key}: an effect that does nothing`)
    if (e.raise && e.stat === 'darkness')
      note(
        `raise-dark:${key}`,
        `${key}: "raise" on Darkness lifts its ceiling – "add" was probably meant`,
      )
  }
  if (s.roll) {
    const n = s.roll.dice
    const covered = new Set()
    for (const o of s.roll.outcomes) {
      for (let i = o.range[0]; i <= o.range[1]; i++) covered.add(i)
      if (o.range[0] < n || o.range[1] > n * 6)
        problem(
          `roll-range:${key}`,
          `${key}: outcome "${o.id}" asks for ${o.range} – ${n}d6 cannot roll that`,
        )
    }
    const gaps = []
    for (let t = n; t <= n * 6; t++) if (!covered.has(t)) gaps.push(t)
    if (gaps.length)
      problem(
        `roll-gap:${key}`,
        `${key}: ${n}d6 can roll ${gaps.join(', ')} and the table says nothing`,
      )
  }
  if (s.mission && !MISSIONS[s.mission])
    problem(`mission:${key}`, `${key}: unknown mission "${s.mission}"`)
}

/* ---------- 6. paragraphs that assume something ----------
   The words that give a thing away, in both languages. A section may name an
   item only when the reader is certain to be carrying it by then. */
const ITEM_WORDS = {
  pancakes: [/палачинк/i, /pancake/i],
  pick: [/перцето|костено\w* перце/i, /\bbone pick\b|\bthe pick\b/i],
  songbook: [/тефтер|песнопойк/i, /songbook/i],
  strings: [/резервн\w* струн/i, /spare string/i],
  feather: [/перото/i, /\bthe feather\b/i],
  metronome: [/метроном/i, /metronome/i],
  starglass: [/звездно(то)? стъкл/i, /star.?glass/i],
  starwater: [/звездна вода/i, /star water/i],
  seashell: [/рапан/i, /sea.?snail|seashell/i],
  recipe: [/рецепта за късмет/i, /recipe for luck/i],
}
/* everything the reader actually reads in a section, not only its paragraphs */
const proseOf = (t) => [
  ...(t.text ?? []).map((p, i) => [`[${i}]`, typeof p === 'string' ? p : null]),
  ['.success', t.success],
  ['.failure', t.failure],
  ...Object.entries(t.outcomes ?? {}).map(([id, s]) => [`.${id}`, s]),
]
for (const [key, s] of Object.entries(SECTIONS)) {
  const certain = must[key]
  const possible = may[key]
  if (!certain || !possible) continue
  // a scene that hands the thing over may of course name it
  const handsOver = new Set(
    allEffects(s)
      .filter((e) => e.item && !e.remove)
      .map((e) => e.item),
  )
  for (const [id, patterns] of Object.entries(ITEM_WORDS)) {
    if (certain.items.has(id) || handsOver.has(id) || !possible.items.has(id)) continue
    for (const [lang, c] of [
      ['bg', bg],
      ['en', en],
    ]) {
      const t = c.sections[key]
      if (!t) continue
      for (const [where, line] of proseOf(t)) {
        if (typeof line !== 'string' || !patterns.some((re) => re.test(line))) continue
        note(
          `names:${key}:${id}`,
          `${lang} ${key}${where} names "${id}", which the reader may not be carrying: ${line.slice(0, 70)}…`,
        )
      }
    }
  }
}

/* people: the same question about who the reader has met. A section may name
   someone only when every path to it goes through the scene they are in. */
const predecessors = {}
for (const [k, s] of Object.entries(SECTIONS))
  for (const [to] of edges(s)) (predecessors[to] ??= new Set()).add(k)
const everySection = new Set(Object.keys(SECTIONS))
const passed = {}
for (const k of everySection) passed[k] = new Set(everySection)
passed[START] = new Set([START])
for (let round = 0, moved = true; moved && round < 600; round++) {
  moved = false
  for (const k of everySection) {
    if (k === START) continue
    const before = [...(predecessors[k] ?? [])].filter((p) => passed[p])
    if (!before.length) continue
    let shared = new Set(passed[before[0]])
    for (const p of before.slice(1)) shared = new Set([...shared].filter((x) => passed[p].has(x)))
    shared.add(k)
    if (shared.size !== passed[k].size) {
      passed[k] = shared
      moved = true
    }
  }
}
/* `met` is where the reader first hears of them – after that the name may be
   used freely; before it, only in a scene every path goes through. */
const PEOPLE = {
  'бай Цанко': { met: ['zannNote', 'zann', 'zannRoom'], words: [/бай Цанко/i, /Tsanko/] },
  Кристиан: { met: ['kristian'], words: [/Кристиан/, /Kristian/] },
  Мите: {
    met: ['mineCall', 'foundMite'],
    words: [/(^|[^а-я])Мите([^а-я]|$)/, /(^|[^A-Za-z])Mite([^a-z]|$)/],
  },
}
for (const key of Object.keys(SECTIONS)) {
  for (const [who, def] of Object.entries(PEOPLE)) {
    if (def.met.some((m) => passed[key]?.has(m))) continue
    if (!def.met.some((m) => may[m])) continue
    for (const [lang, c] of [
      ['bg', bg],
      ['en', en],
    ]) {
      const t = c.sections[key]
      if (!t) continue
      ;(t.text ?? []).forEach((p, i) => {
        if (typeof p !== 'string' || !def.words.some((re) => re.test(p))) return
        note(
          `meets:${key}:${who}`,
          `${lang} ${key}[${i}] names ${who}, whom the reader may never have met: ${p.slice(0, 70)}…`,
        )
      })
    }
  }
}

/* ---------- 7. the two editions tell the same story ---------- */
const shapeOf = (t) =>
  (t.text ?? [])
    .map((p) =>
      typeof p === 'string'
        ? '—'
        : p.ifFlag
          ? `flag:${p.ifFlag}`
          : p.ifNotFlag
            ? `notFlag:${p.ifNotFlag}`
            : p.ifItem
              ? `item:${p.ifItem}`
              : '?',
    )
    .join(' | ')
for (const key of Object.keys(SECTIONS)) {
  const b = bg.sections[key]
  const e = en.sections[key]
  if (!b || !e) continue
  // what a reader can be carrying while this section's text is on screen:
  // everything they could arrive with, plus whatever the section itself gives
  const mayHere = may[key] && {
    flags: new Set(may[key].flags),
    items: new Set(may[key].items),
  }
  if (mayHere)
    for (const eff of SECTIONS[key].effects ?? []) {
      if (eff.flag) mayHere.flags.add(eff.flag)
      if (eff.item && !eff.remove) mayHere.items.add(eff.item)
    }

  for (const [lang, t] of [
    ['bg', b],
    ['en', e],
  ])
    (t.text ?? []).forEach((p, i) => {
      if (typeof p === 'string') return
      if (p.text == null)
        problem(`para-empty:${key}`, `${lang} ${key}[${i}]: a conditional paragraph with no text`)
      if (p.ifFlag && !produced.flags.has(p.ifFlag))
        problem(
          `para-flag:${key}`,
          `${lang} ${key}[${i}]: shown only on flag "${p.ifFlag}", which nothing sets`,
        )
      if (p.ifItem && !produced.items.has(p.ifItem))
        problem(
          `para-item:${key}`,
          `${lang} ${key}[${i}]: shown only with item "${p.ifItem}", which is never given`,
        )
      // the flag exists, but can it be true *here*? A paragraph behind a
      // condition no reader can meet at this point is prose nobody sees.
      // The section's own effects count: they run before its text is shown.
      if (p.ifFlag && mayHere && !mayHere.flags.has(p.ifFlag))
        problem(
          `para-unreachable:${key}:${p.ifFlag}`,
          `${lang} ${key}[${i}]: "${p.ifFlag}" cannot be set by the time a reader gets here`,
        )
      if (p.ifItem && mayHere && !mayHere.items.has(p.ifItem))
        problem(
          `para-unreachable:${key}:${p.ifItem}`,
          `${lang} ${key}[${i}]: "${p.ifItem}" cannot be in hand by the time a reader gets here`,
        )
      if (p.ifNotFlag && must[key]?.flags.has(p.ifNotFlag))
        problem(
          `para-always:${key}:${p.ifNotFlag}`,
          `${lang} ${key}[${i}]: "${p.ifNotFlag}" is always set here, so this never shows`,
        )
      if (!p.ifFlag && !p.ifNotFlag && !p.ifItem)
        problem(
          `para-cond:${key}`,
          `${lang} ${key}[${i}]: an object paragraph with no condition on it`,
        )
    })
  if (shapeOf(b) !== shapeOf(e))
    problem(
      `para-shape:${key}`,
      `${key}: the editions differ in what they show when\n      bg: ${shapeOf(b)}\n      en: ${shapeOf(e)}`,
    )
}

/* a way the book shows but keeps shut must say why, or the reader is left
   looking at a crossed-out line with no reason beside it */
for (const [key, s] of Object.entries(SECTIONS))
  for (const c of s.choices ?? []) {
    for (const [lang, content] of [
      ['bg', bg],
      ['en', en],
    ]) {
      const locked = content.sections[key]?.locked?.[c.id]
      if (c.showClosed && !locked)
        problem(
          `locked-missing:${key}:${c.id}`,
          `${lang}: "${c.id}" in ${key} is shown when shut but says no reason`,
        )
      if (!c.showClosed && locked)
        note(
          `locked-idle:${key}:${c.id}`,
          `${lang}: ${key} has a reason for "${c.id}", but the choice is never shown shut`,
        )
    }
    if (c.showClosed && !c.requires)
      problem(
        `locked-open:${key}:${c.id}`,
        `${key}: "${c.id}" is marked showClosed but has nothing to meet`,
      )
  }

/* the same section must not be written twice in two files: the second one
   wins silently and the first disappears from the book */
for (const lang of ['bg', 'en']) {
  const where = {}
  for (const file of fs.readdirSync(new URL(`src/story/content/${lang}/`, root)))
    for (const m of read(`src/story/content/${lang}/${file}`).matchAll(/^ {2}([A-Za-z]\w*): \{/gm))
      (where[m[1]] ??= []).push(file)
  for (const [key, files] of Object.entries(where))
    if (files.length > 1)
      problem(
        `dup:${lang}:${key}`,
        `${lang}: section "${key}" is written in ${files.join(' and ')}`,
      )
}

/* ---------- the chords are the chords they are called ----------
   Every shape is a set of actual pitches. A shape that sounds a note the
   chord does not contain is wrong however good it looks on the diagram –
   and that is not visible by reading the file. */
const chords = (await import('src/helpers/chords.js')).default
const OPEN_STRING = { 1: 64, 2: 59, 3: 55, 4: 50, 5: 45, 6: 40 } // string 1 is the thin E
const PITCH = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const QUALITY = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  5: [0, 7],
  m5: [0, 7],
  6: [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  7: [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  mmaj7: [0, 3, 7, 11],
  9: [0, 2, 4, 7, 10],
  m9: [0, 2, 3, 7, 10],
  11: [0, 2, 4, 5, 7, 10],
  13: [0, 2, 4, 7, 9, 10],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  '7sus4': [0, 5, 7, 10],
  add9: [0, 2, 4, 7],
  madd9: [0, 2, 3, 7],
  dim: [0, 3, 6],
  dim7: [0, 3, 6, 9],
  aug: [0, 4, 8],
  '7b5': [0, 4, 6, 10],
  '7diez5': [0, 4, 8, 10],
  m7b5: [0, 3, 6, 10],
}
for (const [name, shapes] of Object.entries(chords)) {
  const m = name.match(/^([A-G])(diez|bemol)?(.*)$/)
  const intervals = m && QUALITY[m[3]]
  if (!intervals) {
    note(`chord-unknown:${name}`, `the chord "${name}" has a kind this check does not know`)
    continue
  }
  const root = (LETTER[m[1]] + (m[2] === 'diez' ? 1 : m[2] === 'bemol' ? -1 : 0) + 12) % 12
  const belongs = new Set(intervals.map((i) => (root + i) % 12))
  for (const shape of shapes) {
    const sounded = new Set()
    for (const p of shape.points ?? []) {
      if (p.fret === null || p.fret === undefined) continue // string not played
      const open = OPEN_STRING[p.string]
      if (open === undefined) {
        problem(`chord-string:${name}`, `${name} [${shape.id}]: there is no string ${p.string}`)
        continue
      }
      sounded.add((open + (p.fret === 0 ? 0 : (shape.firstFret ?? 0) + p.fret)) % 12)
    }
    if (!sounded.size) {
      problem(`chord-silent:${name}`, `${name} [${shape.id}]: no string sounds`)
      continue
    }
    const foreign = [...sounded].filter((pc) => !belongs.has(pc))
    if (foreign.length)
      problem(
        `chord-foreign:${name}:${shape.id}`,
        `${name} [${shape.id}] at fret ${shape.firstFret}: sounds ${foreign.map((p) => PITCH[p]).join(', ')}, which ${name} does not contain`,
      )
    if (!sounded.has(root))
      note(
        `chord-rootless:${name}:${shape.id}`,
        `${name} [${shape.id}]: its root ${PITCH[root]} is not sounded`,
      )
  }
}

/** Every file under a directory, as plain paths. */
const walk = (dir) =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]))

/* ---------- 8. the interface and the book agree ----------
   A number spelled out in the interface falls behind the book the moment a
   new ending or exercise is added. These texts must take theirs from it. */
const MUST_COUNT = [
  ['rules.p6', '{endings}', Object.keys(ENDINGS).length],
  ['achievements.list.all_endings.desc', '{endings}', Object.keys(ENDINGS).length],
  ['achievements.list.real_all.desc', '{exercises}', EXERCISE_IDS.length],
  ['achievements.list.all_missions.desc', '{missions}', null],
  ['cover.sections', '{endings}', Object.keys(ENDINGS).length],
]
const at = (o, path) => path.split('.').reduce((x, k) => x?.[k], o)
for (const [path, placeholder] of MUST_COUNT)
  for (const [lang, ui] of [
    ['bg', uiBg],
    ['en', uiEn],
  ]) {
    const text = at(ui, path)
    if (typeof text !== 'string') {
      problem(
        `ui-missing:${path}`,
        `${lang}: "${path}" is not there any more – this check needs updating`,
      )
    } else if (!text.includes(placeholder)) {
      problem(
        `ui-count:${path}`,
        `${lang}: "${path}" should take its number from the book with ${placeholder}: ${text.slice(0, 80)}…`,
      )
    }
  }

/* Every key the code asks for by name must be there. A missing one is not a
   crash: vue-i18n prints the key itself, so the reader is shown
   "endingSupport.supportLine" where a sentence should have been. */
const I18N_CALL = /\bt\(\s*'([a-zA-Z][\w.]*)'/g
for (const file of walk(new URL('src', root).pathname)) {
  if (!/\.(vue|js)$/.test(file) || file.includes('/i18n/')) continue
  const text = fs.readFileSync(file, 'utf8')
  // a component that brings its own messages, or wraps t() with a prefix of
  // its own, answers its own keys – this check cannot follow it there
  if (/mergeLocaleMessage|useI18n\(\s*\{[^}]*messages|const t = \(/.test(text)) continue
  for (const m of text.matchAll(I18N_CALL)) {
    const key = m[1]
    if (!key.includes('.')) continue // a plain word is rarely a key
    if (key.endsWith('.')) continue // the start of a key built at run time
    for (const [lang, ui] of [
      ['bg', uiBg],
      ['en', uiEn],
    ]) {
      const value = at(ui, key)
      if (value === undefined)
        problem(
          `i18n-missing:${lang}:${key}`,
          `${lang}: "${key}" is asked for in ${file.split('/src/')[1]} but is not there`,
        )
      else if (typeof value === 'object')
        problem(
          `i18n-branch:${lang}:${key}`,
          `${lang}: "${key}" is a group of keys, not a line of text`,
        )
    }
  }
}

/* the two interfaces carry the same keys and the same placeholders */
const flatten = (o, prefix = '', into = new Map()) => {
  for (const [k, v] of Object.entries(o ?? {})) {
    const key = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, into)
    else into.set(key, v)
  }
  return into
}
const flatBg = flatten(uiBg)
const flatEn = flatten(uiEn)
for (const k of flatBg.keys())
  if (!flatEn.has(k)) problem(`ui-key:${k}`, `the English interface has no "${k}"`)
for (const k of flatEn.keys())
  if (!flatBg.has(k)) problem(`ui-key:${k}`, `the Bulgarian interface has no "${k}"`)

/* Bulgarian addressed to the reader must fit every reader: the book chooses
   between [m|f|n|p], the interface has no such machinery, so it must be
   written so that it needs none. */
const MASCULINE = [
  // "си направил", "беше чул"
  /(^|[\s(„])(?:си|сте|беше|бе)\s+(?:не\s+)?[а-я]+(?:ал|ял|ил|ел|ъл)(?![а-я])/u,
  // and the other way round: "Свирил си", "Минал беше"
  /(^|[\s(„])[А-Яа-я][а-я]+(?:ал|ял|ил|ъл)\s+(?:си|сте|беше|бе)(?![а-я])/u,
  // a bare masculine adjective, which in interface copy is nearly always
  // aimed at the reader: "пишеш го сам", "ако си готов"
  /(^|[\s(„])(?:сам|готов|сигурен|длъжен|уморен|доволен|свободен|буден|жив|прав|щастлив|спокоен|добър|силен)(?![а-я])/u,
]
for (const [key, v] of flatBg) {
  if (typeof v !== 'string') continue
  // a word already written with its [m|f|n|p] forms is not the masculine only
  const bare = v.replace(/\[[^\]]*\]/g, '')
  const hit = MASCULINE.map((re) => bare.match(re)).find(Boolean)
  if (hit)
    note(
      `bg-masculine:${key}`,
      `bg "${key}" speaks to the reader in the masculine only: …${hit[0].trim()}…`,
    )
}

/* ---------- 9. the "вие" edition ---------- */
// imported, not read as text: the generated file is a module, and whatever a
// formatter does to its quotes must not be able to break this check
const plural = (await import('src/story/content/bg-plural.js')).default
const GRAMMAR = [
  [/(^|[\s„–—(])Ви\s+(?!се|ви|ли|е\b)[а-я]/u, '"Ви" standing as the subject, where "Вие" belongs'],
  [/\bсте\s+[а-я]+(?:ал|ял|ил|ел|ъл)(?![а-я])/u, '"сте" with a singular participle'],
  [/\bсте\s+(?:сам|сама|само)(?![а-я])/u, '"сте" with a singular adjective'],
  [/(^|\s)[Тт]и(?=\s)/u, 'a "ти" the generator left behind'],
  [/\bтво(?:я|ята|ето|ите|й|е)\b/u, 'a "твой" the generator left behind'],
]
const walkStrings = (o, path = '') => {
  if (typeof o === 'string') {
    for (const [re, why] of GRAMMAR) {
      const m = o.match(re)
      if (!m) continue
      note(
        `plural:${path}`,
        `the "вие" edition, ${path}: ${why} – …${o.slice(Math.max(0, m.index - 40), m.index + 50)}…`,
      )
      break
    }
  } else if (Array.isArray(o)) o.forEach((v, i) => walkStrings(v, `${path}[${i}]`))
  else if (o && typeof o === 'object')
    for (const [k, v] of Object.entries(o)) walkStrings(v, path ? `${path}.${k}` : k)
}
walkStrings(plural)

/* ---------- the report ---------- */
const unique = (list) => [...new Set(list)]
const found = unique(problems)
const seen = unique(notes)
console.log(
  `Audited ${Object.keys(SECTIONS).length} sections, ${Object.keys(ITEMS).length} items, ${Object.keys(MISSIONS).length} missions, ${Object.keys(ENDINGS).length} endings.`,
)
if (seen.length) {
  console.log(`\n${seen.length} note(s) – worth a look, none of them fatal:`)
  for (const n of seen) console.log(`  · ${n}`)
}
if (found.length) {
  console.log(`\n✗ ${found.length} problem(s):`)
  for (const p of found) console.log(`  - ${p}`)
  console.log(
    '\nIf one of these is right as it stands, add its tag to ALLOWED at the top of this file, with the reason.',
  )
  process.exit(1)
}
console.log(
  '\n✓ Nothing asks for what the book cannot give, and the interface still agrees with it.',
)
