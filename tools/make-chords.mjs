/* =====================================================
   Finds playable shapes for the chord types the tool was missing.

   Nothing is invented by hand: every shape is searched for, then checked –
   it must contain exactly the notes of the chord, start on its root, fit
   under four fingers (or a barre) and span no more than four frets. What
   survives is written into src/helpers/chords.js in the file's own shape.

   Run: node tools/make-chords.mjs
===================================================== */
import { readFileSync, writeFileSync } from 'node:fs'

const OPEN = [64, 59, 55, 50, 45, 40] // string 1 (high E) … 6 (low E)
const PC = ['A', 'Adiez', 'B', 'C', 'Cdiez', 'D', 'Ddiez', 'E', 'F', 'Fdiez', 'G', 'Gdiez']
const ROOT_PC = {
  A: 9,
  Adiez: 10,
  B: 11,
  C: 0,
  Cdiez: 1,
  D: 2,
  Ddiez: 3,
  E: 4,
  F: 5,
  Fdiez: 6,
  G: 7,
  Gdiez: 8,
}

/** The new types, by the intervals above the root. */
const TYPES = {
  6: { ivs: [0, 4, 7, 9], need: [0, 4, 9] }, // the fifth may be dropped
  m6: { ivs: [0, 3, 7, 9], need: [0, 3, 9] },
  add9: { ivs: [0, 2, 4, 7], need: [0, 2, 4] },
  m9: { ivs: [0, 2, 3, 7, 10], need: [0, 3, 10, 2] },
  m7b5: { ivs: [0, 3, 6, 10], need: [0, 3, 6, 10] },
  madd9: { ivs: [0, 2, 3, 7], need: [0, 2, 3] },
  '7b5': { ivs: [0, 4, 6, 10], need: [0, 4, 6, 10] },
  mmaj7: { ivs: [0, 3, 7, 11], need: [0, 3, 11] },
}

const MAX_FRET = 12
const SPAN = 4

/** Every voicing of this chord that a hand can actually hold. */
function search(rootPc, type) {
  const { ivs, need } = TYPES[type]
  const wanted = new Set(ivs.map((i) => (rootPc + i) % 12))
  const must = new Set(need.map((i) => (rootPc + i) % 12))
  const out = []

  const choices = OPEN.map((open) => {
    const list = [null] // muted
    for (let f = 0; f <= MAX_FRET; f++) if (wanted.has((open + f) % 12)) list.push(f)
    return list
  })

  const pick = (s, frets) => {
    if (s === 6) return check(frets)
    for (const f of choices[s]) pick(s + 1, [...frets, f])
  }

  function check(frets) {
    const sounding = frets.filter((f) => f !== null)
    if (sounding.length < 4) return // a thin chord is not worth offering
    // no muted string in the middle: a hand cannot skip one cleanly
    const first = frets.findIndex((f) => f !== null)
    const last = frets.length - 1 - [...frets].reverse().findIndex((f) => f !== null)
    for (let i = first; i <= last; i++) if (frets[i] === null) return

    const pcs = new Set(
      frets.map((f, i) => (f === null ? null : (OPEN[i] + f) % 12)).filter((x) => x !== null),
    )
    for (const m of must) if (!pcs.has(m)) return
    for (const p of pcs) if (!wanted.has(p)) return

    // the lowest sounding string carries the root
    const lowest = (OPEN[last] + frets[last]) % 12
    if (lowest !== rootPc) return

    const fretted = sounding.filter((f) => f > 0)
    if (!fretted.length) return
    const lo = Math.min(...fretted)
    const hi = Math.max(...fretted)
    if (hi - lo >= SPAN) return

    // a barre covers every string at the lowest fret; without one, four fingers
    const atLow = fretted.filter((f) => f === lo).length
    const barre = atLow >= 2 && frets.every((f) => f === null || f === 0 || f >= lo)
    const fingers = barre ? fretted.filter((f) => f > lo).length + 1 : fretted.length
    if (fingers > 4) return

    out.push({ frets, lo, hi, barre, open: sounding.filter((f) => f === 0).length })
  }

  pick(0, [])
  // the easiest first: low on the neck, few fingers, open strings welcome
  out.sort(
    (a, b) =>
      a.lo - b.lo ||
      b.open - a.open ||
      a.frets.filter((f) => f > 0).length - b.frets.filter((f) => f > 0).length,
  )
  return out
}

/** Two shapes far enough apart to be worth showing both. */
function spread(list) {
  const chosen = []
  for (const v of list) {
    if (chosen.length >= 3) break
    if (chosen.some((c) => Math.abs(c.lo - v.lo) < 3)) continue
    chosen.push(v)
  }
  return chosen.length ? chosen : list.slice(0, 1)
}

let id = 0
const nextId = () => `gen${(id++).toString(36).padStart(3, '0')}`

function entry(v, name) {
  // the file's convention: a note sounds at firstFret + fret, so a shape that
  // starts high on the neck is written with the fret *before* its first one
  const firstFret = v.lo > 3 ? v.lo - 1 : 0
  return {
    id: nextId(),
    name,
    firstFret,
    frets: 4,
    hasBarre: v.barre,
    points: v.frets.map((f, i) => ({
      string: i + 1,
      fret: f === null ? null : f === 0 ? 0 : f - firstFret,
    })),
  }
}

const made = {}
let total = 0
for (const root of PC) {
  for (const type of Object.keys(TYPES)) {
    const found = spread(search(ROOT_PC[root], type))
    if (!found.length) {
      console.log('no shape found for', root + type)
      continue
    }
    made[root + type] = found.map((v, i) =>
      entry(v, i === 0 ? `${root.replace('diez', '♯')}${type}` : ''),
    )
    total += found.length
  }
}

/* ---------- write it into the file, in the file's own style ---------- */
const path = new URL('../src/helpers/chords.js', import.meta.url)
let src = readFileSync(path, 'utf8')
const lines = []
for (const [name, voicings] of Object.entries(made)) {
  if (src.includes(`\n  ${name}: [`)) continue // already there
  const body = JSON.stringify(voicings, null, 2)
    .split('\n')
    .map((l) => '  ' + l)
    .join('\n')
  lines.push(`  ${name}: ${body.trim()},`)
}
src = src.replace(/\n\}\s*$/, '\n' + lines.join('\n') + '\n}\n')
writeFileSync(path, src)
console.log('added', Object.keys(made).length, 'chords with', total, 'shapes')
