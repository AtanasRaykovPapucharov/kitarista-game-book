// =====================================================================
// Game Book Hub – прогрес и резултати в профила на читателя (хъб → Профил → Прогрес).
// Слуша хранилищата на книгата и праща към хъба: „докъде си стигнал“ (gbh.status),
// откритите краища (gbh.ending), стигнатите глави и задачите, завършването (gbh.complete).
// Кодът на книгата не зависи от това: без хъба (директно отваряне) нищо не се праща.
// Вика се от src/boot/gbh.js, след като книгата е тръгнала.
// =====================================================================
import { watch } from 'vue'
import { useGameStore } from './stores/game-store'
import { SECTIONS, START, sectionNumber } from './story/book'

// ---- общо за всички книги: безопасно извикване (книгата никога не спира заради хъба) ----
export const safe = (fn) => {
  try {
    const r = fn()
    if (r && typeof r.catch === 'function') r.catch(() => {})
  } catch {
    /* книгата продължава */
  }
}

/** краят се праща към хъба само веднъж (SDK-то помни откритите краища на устройството) */
export const endingOnce = (gbh, id) => {
  if (!id) return
  const seen = gbh.localEndings?.() ?? []
  if (seen.includes(String(id))) return
  safe(() => gbh.ending(String(id)))
}

/** „Докъде си стигнал“ – само ако се е променило (иначе нищо не се праща) */
let lastStatus = ''
export const statusIfChanged = (gbh, s) => {
  const key = JSON.stringify(s)
  if (key === lastStatus) return
  lastStatus = key
  safe(() => gbh.status(s))
}

// колко навътре в историята е един раздел: най-късият път от началото, спрямо най-далечния край
function depthMap (sections, start) {
  const links = (obj, out = []) => {
    if (!obj || typeof obj !== 'object') return out
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === 'string' && ['to', 'next', 'win', 'lose'].includes(k) && sections[v]) out.push(v)
      else if (v && typeof v === 'object') links(v, out)
    }
    return out
  }
  const dist = { [start]: 0 }
  const queue = [start]
  while (queue.length) {
    const id = queue.shift()
    for (const to of links(sections[id])) {
      if (dist[to] === undefined) {
        dist[to] = dist[id] + 1
        queue.push(to)
      }
    }
  }
  const ends = Object.keys(sections).filter((k) => sections[k].ending && dist[k] !== undefined)
  const far = Math.max(1, ...ends.map((k) => dist[k]))
  return (id) => (sections[id]?.ending ? 100 : dist[id] === undefined ? null : Math.min(99, Math.round((dist[id] / far) * 100)))
}

export function connectHub ({ store, gbh }) {
  const game = useGameStore(store)
  const percentOf = depthMap(SECTIONS, START)

  const sendStatus = () => {
    const id = game.save?.section
    if (!id) return
    const pct = percentOf(id)
    statusIfChanged(gbh, {
      label: `Раздел №${sectionNumber(id)}`,
      label_en: `Section №${sectionNumber(id)}`,
      ...(pct === null ? {} : { percent: pct })
    })
  }
  sendStatus()
  watch(() => game.save?.section, sendStatus)

  // краищата, открити досега (и преди връзката с хъба); профилът на читателя се зарежда малко по-късно
  watch(
    () => Object.keys(game.profile?.endings ?? {}).join(','),
    () => Object.keys(game.profile?.endings ?? {}).forEach((id) => endingOnce(gbh, id)),
    { immediate: true }
  )

  game.$onAction(({ name, args, after }) => {
    if (name !== 'recordEnding') return
    after(() => {
      endingOnce(gbh, args[0]?.endingId)
      safe(() => gbh.complete())
    })
  })
}
