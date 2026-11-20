<script setup>
import FieldHelp from './FieldHelp.vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useQuasar } from 'quasar'
import { useGameStore } from 'src/stores/game-store'
import ChordDiagram from 'src/components/claude/ChordDiagram.vue'
import MiniFretboard from 'src/components/claude/MiniFretboard.vue'
import { NOTE_NAMES, SCALES } from './toneAnalysis'
import { cues, playChord, playDrum, playNote } from 'src/game/sound'
import {
  renderChord,
  renderDrum,
  renderInstrument,
  renderNote,
  renderOffline,
} from 'src/game/sound'
import { toWav, download } from 'src/game/wav'
import { DRUM_PATTERNS, savedDrumKit, savedKits } from 'src/game/drums'
import { partFor, savedParts } from 'src/game/instruments'
import { playInstrument } from 'src/game/sound'
import { copyNotes, markPending } from './notation'

/* The Composer: a key and a scale (Tones), the steps between its notes
   (Intervals), a chord progression and a melody – and the song can be
   written down (Note sheet) or kept as your own. */
const { t } = useI18n()
const game = useGameStore()
const $q = useQuasar()
const router = useRouter()

const USEFUL = [
  'ionian',
  'aeolian',
  'dorian',
  'phrygian',
  'mixolydian',
  'minorPentatonic',
  'majorPentatonic',
  'phrygianDominant',
  'harmonicMinor',
  'blues',
]
const scales = SCALES.filter((s) => USEFUL.includes(s.key)).sort(
  (a, b) => USEFUL.indexOf(a.key) - USEFUL.indexOf(b.key),
)
const TRIADS = ['', 'm', 'dim', 'aug']
const PER_BAR = 8 // sixteenth notes in a bar (4/4)
const MIN_BARS = 1
const MAX_BARS = 8
const SAVE_KEY = 'kitarista-composer'

const root = ref(9) // A
const scaleKey = ref('minorPentatonic')
const bpm = ref(90)
const prog = ref(['Am', 'F', 'C', 'G'])
/* One cell per sixteenth. A cell is null (nothing), or { d, len }:
   d = step of the scale, len = how many sixteenths the note lasts.
   The cells a note runs over stay null, so the grid shows its real length. */
const melody = ref(Array(4 * PER_BAR).fill(null))
/* Bars whose chord is kept quiet: the melody still plays, so a tune can be
   heard on its own, or against only some of the harmony. */
const muted = ref([])
const isMuted = (i) => muted.value.includes(i)
const toggleMute = (i) => {
  muted.value = isMuted(i) ? muted.value.filter((x) => x !== i) : [...muted.value, i]
}
const NOTE_LENGTHS = [
  { key: 'sixteenth', len: 1 },
  { key: 'eighth', len: 2 },
  { key: 'quarter', len: 4 },
  { key: 'half', len: 8 },
  { key: 'whole', len: 16 },
]
const noteLen = ref(2) // eighth by default, as before
const loop = ref(false)
/* Drums under the song: off by default, and the pattern is whatever the
   drum machine was left with, so the two rooms share one beat. */
const drums = ref(false)
const drumBeat = ref('rock')
const DRUM_BEATS = Object.keys(DRUM_PATTERNS)
/* The drum box: what it holds now, and the beats saved there under a name.
   A saved beat is offered as "drums:<name>". */
const myKit = ref(null)
const hasMyKit = computed(() => !!savedDrumKit())
const myKits = computed(() => savedKits().map((k) => k.name))

/* Parts written in Bass, Brass and Strings can play along with the song.
   Each is chosen by name; "mine" means whatever that box holds right now. */
const FAMILIES = ['bass', 'brass', 'strings']
const bandOn = ref(false)
const band = ref({ bass: '', brass: '', strings: '' })
const partsFor = (family) => savedParts(family).map((p) => p.name)
const hasParts = computed(() => FAMILIES.some((f) => partsFor(f).length || partFor(f)))
let loadedBand = {}
const clicks = ref(false)
const round = ref(0)
const bars = computed(() => prog.value.length)
const stepCount = computed(() => bars.value * PER_BAR)
const playing = ref(false)
const at = ref(-1)
const saved = ref(false)

const scale = computed(() => scales.find((s) => s.key === scaleKey.value) ?? scales[0])
const noteName = (pc) => NOTE_NAMES[pc]
/** The scale, two octaves up from A3, as MIDI. */
const midis = computed(() => {
  const base = 57 + ((((root.value - 9) % 12) + 12) % 12)
  return [...scale.value.iv, ...scale.value.iv.map((i) => i + 12)].map((i) => base + i)
})
/** Steps between neighbouring notes, in semitones – the Intervals lesson made visible. */
const steps = computed(() =>
  scale.value.iv
    .map((v, i, a) => (i ? v - a[i - 1] : v + 12 - a[a.length - 1]))
    .slice(1)
    .concat(12 + scale.value.iv[0] - scale.value.iv.at(-1)),
)

/**
 * Chords that fit the key. A pentatonic or blues scale has too few notes to
 * build chords from, so the chords come from the seven-note scale behind it:
 * natural minor when the scale has a minor third, major otherwise.
 */
const AEOLIAN = [0, 2, 3, 5, 7, 8, 10]
const IONIAN = [0, 2, 4, 5, 7, 9, 11]
const chordScale = computed(() =>
  scale.value.iv.length >= 7 ? scale.value.iv : scale.value.iv.includes(3) ? AEOLIAN : IONIAN,
)
const chordChoices = computed(() => {
  const set = new Set(chordScale.value.map((i) => (root.value + i) % 12))
  const out = []
  for (const pc of chordScale.value.map((i) => (root.value + i) % 12)) {
    for (const q of TRIADS) {
      const iv =
        q === 'm' ? [0, 3, 7] : q === 'dim' ? [0, 3, 6] : q === 'aug' ? [0, 4, 8] : [0, 4, 7]
      if (iv.every((i) => set.has((pc + i) % 12))) {
        out.push(NOTE_NAMES[pc] + q)
        break
      }
    }
  }
  return out.length ? out : [NOTE_NAMES[root.value] + 'm']
})

// keep the progression inside the chosen key (also on the first render)
watch(
  chordChoices,
  (list) => {
    const fallback = [0, 3, 4, 5].map((d) => list[d % list.length]) // I – IV – V – vi-ish
    prog.value = prog.value.map((c, i) => (list.includes(c) ? c : fallback[i % fallback.length]))
  },
  { immediate: true },
)

/* ---------- bars ---------- */
const history = ref([]) // snapshots, for Undo
const snapshot = () => {
  history.value.push(JSON.stringify({ prog: prog.value, melody: melody.value }))
  if (history.value.length > 30) history.value.shift()
}
function undo() {
  const last = history.value.pop()
  if (!last) return
  const v = JSON.parse(last)
  prog.value = v.prog
  melody.value = v.melody
  saved.value = false
}

function addBar() {
  if (bars.value >= MAX_BARS) return
  snapshot()
  prog.value = [...prog.value, prog.value.at(-1) ?? chordChoices.value[0]]
  melody.value = [...melody.value, ...Array(PER_BAR).fill(null)]
  saved.value = false
}
function copyBar(i) {
  if (bars.value >= MAX_BARS) return
  snapshot()
  const from = i * PER_BAR
  prog.value = [...prog.value.slice(0, i + 1), prog.value[i], ...prog.value.slice(i + 1)]
  melody.value = [
    ...melody.value.slice(0, from + PER_BAR),
    ...melody.value.slice(from, from + PER_BAR),
    ...melody.value.slice(from + PER_BAR),
  ]
  saved.value = false
}
function removeBar(i) {
  if (bars.value <= MIN_BARS) return
  snapshot()
  prog.value = prog.value.filter((_, k) => k !== i)
  melody.value = [...melody.value.slice(0, i * PER_BAR), ...melody.value.slice((i + 1) * PER_BAR)]
  saved.value = false
}

/**
 * The band for this step. A part is written in sixteenths, this grid in
 * eighths, so one cell here is two there; a part shorter than the song
 * repeats from its start.
 */
function playBandAt(i) {
  const seconds = 60 / bpm.value / 2 // one cell of this grid
  for (const [family, part] of Object.entries(loadedBand)) {
    const len = Math.max(16, Number(part.steps) || 16)
    const step = (i * 2) % len
    for (const [midi, at, accent] of part.notes) {
      if (at !== step) continue
      playInstrument(part.instrument ?? (family === 'bass' ? 'bassElectric' : 'violin'), midi, {
        // the part remembers how it was played, not only what played it
        style: part.style,
        gain: (part.level ?? 0.75) * (accent ? 1 : 0.68),
        hold: Math.max(0.15, seconds * 2 * (part.hold ?? 1)),
      })
    }
  }
}

/**
 * The drums for this step. The drum box counts a bar in sixteen steps and
 * this grid in eight, so one cell here is two there – whether the beat is a
 * ready-made one or the reader's own.
 */
function playDrumsAt(i) {
  if ((drumBeat.value === 'mine' || drumBeat.value.startsWith('drums:')) && myKit.value) {
    const kit = myKit.value
    const step = (i * 2) % kit.steps // the reader's pattern can be several bars long
    for (const r of kit.rows) {
      if (!r.steps.includes(step)) continue
      playDrum(r.id, {
        gain: r.level * (r.accents.includes(step) ? 1 : 0.62),
        tune: r.tune,
        decay: r.decay,
      })
    }
    return
  }
  const beat = DRUM_PATTERNS[drumBeat.value] ?? DRUM_PATTERNS.rock
  const inBar = (i % PER_BAR) * 2
  for (const [id, steps] of Object.entries(beat)) {
    if (steps.includes(inBar)) playDrum(id, { gain: inBar % 4 === 0 ? 0.8 : 0.55 })
  }
}

/** Is this cell inside a longer note that started earlier? */
const coveredAt = (i) => {
  const n = noteAt(i)
  return !!n && n.start !== i
}

/** The note sounding at step i, if a longer note started earlier and still covers it. */
function noteAt(i) {
  for (let k = i; k >= 0 && k > i - 16; k--) {
    const c = melody.value[k]
    if (c) return k + c.len > i ? { start: k, ...c } : null
  }
  return null
}

function setStep(i, degree) {
  snapshot()
  const here = melody.value[i]
  const next = [...melody.value]
  if (here && here.d === degree && here.len === noteLen.value) {
    next[i] = null // clicking the same note again removes it
  } else {
    // clear whatever the new note covers, and shorten a note reaching into it
    for (let k = Math.max(0, i - 15); k < i; k++) {
      const c = next[k]
      if (c && k + c.len > i) next[k] = { ...c, len: i - k }
    }
    for (let k = i; k < Math.min(next.length, i + noteLen.value); k++) next[k] = null
    next[i] = { d: degree, len: Math.min(noteLen.value, next.length - i) }
    playNote(midis.value[degree])
  }
  melody.value = next
  saved.value = false
}

function surprise() {
  snapshot()
  const n = midis.value.length
  const lens = [2, 2, 2, 4, 1]
  let d = Math.floor(Math.random() * 3)
  const next = Array(stepCount.value).fill(null)
  let i = 0
  while (i < next.length) {
    if (Math.random() < 0.18 && i > 0) {
      i += 2 // a breath
      continue
    }
    d = Math.max(0, Math.min(n - 1, d + Math.floor(Math.random() * 5) - 2))
    const len = Math.min(lens[Math.floor(Math.random() * lens.length)], next.length - i)
    next[i] = { d: i === 0 ? 0 : d, len }
    i += len
  }
  melody.value = next
  saved.value = false
}

const clear = () => {
  snapshot()
  melody.value = Array(stepCount.value).fill(null)
  saved.value = false
}

let timers = []
function stop() {
  timers.forEach(clearTimeout)
  timers = []
  playing.value = false
  at.value = -1
  round.value = 0
}

/* ---------- the song as a file ----------
   The same arrangement, written out instead of played: one pass, rendered
   offline, handed over as a WAV the child can send to anyone. */
const saving = ref(false)

async function saveAudio() {
  if (saving.value || !written.value) return
  saving.value = true
  try {
    const step = 60 / bpm.value / 4
    const seconds = stepCount.value * step + 2.5 // room for the last note to ring
    const kit = drums.value
      ? drumBeat.value.startsWith('drums:')
        ? savedDrumKit(drumBeat.value.slice(6))
        : savedDrumKit()
      : null
    const parts = bandOn.value
      ? FAMILIES.map((f) => {
          const pick = band.value[f]
          return pick ? partFor(f, pick === 'mine' ? '' : pick) : null
        }).filter((p) => p?.notes?.length)
      : []

    const buffer = await renderOffline(seconds, (dest) => {
      for (let i = 0; i < stepCount.value; i++) {
        const t = i * step
        if (i % PER_BAR === 0 && !isMuted(i / PER_BAR))
          renderChord(dest, t, prog.value[i / PER_BAR])
        const cell = melody.value[i]
        if (cell) renderNote(dest, t, midis.value[cell.d], 0.4)

        if (drums.value) {
          const beat = kit ?? DRUM_PATTERNS[drumBeat.value] ?? DRUM_PATTERNS.rock
          if (kit) {
            const at = (i * 2) % kit.steps
            for (const r of kit.rows) {
              if (r.steps.includes(at)) {
                renderDrum(dest, t, r.id, {
                  gain: r.level * (r.accents.includes(at) ? 1 : 0.62),
                  tune: r.tune,
                  decay: r.decay,
                })
              }
            }
          } else {
            const inBar = (i % PER_BAR) * 2
            for (const [id, steps] of Object.entries(beat)) {
              if (steps.includes(inBar)) {
                renderDrum(dest, t, id, { gain: inBar % 4 === 0 ? 0.8 : 0.55 })
              }
            }
          }
        }

        for (const part of parts) {
          const len = Math.max(16, Number(part.steps) || 16)
          for (const [midi, at, accent] of part.notes) {
            if (at !== (i * 2) % len) continue
            renderInstrument(dest, t, {
              id: part.instrument,
              style: part.style,
              midi,
              gain: (part.level ?? 0.75) * (accent ? 1 : 0.68),
              hold: Math.max(0.15, step * 2 * (part.hold ?? 1)),
            })
          }
        }
      }
    })

    if (!buffer) {
      $q.notify({ message: t('composer.noAudio'), color: 'warning', position: 'top' })
      return
    }
    download(toWav(buffer), `${t('composer.songFile')}.wav`)
  } finally {
    saving.value = false
  }
}

/** One pass of the song; schedules the next one when looping. */
function pass() {
  const beat = 60 / bpm.value
  const step = beat / 4 // one grid cell = a sixteenth
  for (let i = 0; i < stepCount.value; i++) {
    timers.push(
      setTimeout(
        () => {
          at.value = i
          if (i % PER_BAR === 0 && !isMuted(i / PER_BAR)) {
            playChord(prog.value[i / PER_BAR], { delay: 0 })
          }
          if (clicks.value && i % 4 === 0) cues.tick(i / 4)
          if (drums.value) playDrumsAt(i)
          if (bandOn.value) playBandAt(i)
          const cell = melody.value[i]
          if (cell) playNote(midis.value[cell.d], { gain: 0.4 })
        },
        i * step * 1000,
      ),
    )
  }
  const end = stepCount.value * step * 1000
  timers.push(
    setTimeout(() => {
      if (!playing.value) return
      if (loop.value) {
        round.value += 1
        timers = []
        pass()
      } else {
        stop()
      }
    }, end),
  )
}

/* Escape stops the song, the way it stops anything else. */
function onKey(e) {
  if (e.key !== 'Escape' || e.target.matches('input, select, textarea')) return
  if (playing.value) {
    e.preventDefault()
    stop()
  }
}
if (typeof window !== 'undefined') window.addEventListener('keydown', onKey)
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

function play() {
  if (playing.value) return stop()
  loadedBand = {}
  if (bandOn.value) {
    for (const f of FAMILIES) {
      const pick = band.value[f]
      if (!pick) continue
      const part = partFor(f, pick === 'mine' ? '' : pick)
      if (part?.notes?.length) loadedBand[f] = part
    }
  }
  myKit.value = drumBeat.value.startsWith('drums:')
    ? savedDrumKit(drumBeat.value.slice(6))
    : savedDrumKit()
  playing.value = true
  round.value = 1
  pass()
}

onBeforeUnmount(stop)

/** Is this cell inside a note of this step that started earlier? */
const heldAt = (i, d) => {
  const n = noteAt(i)
  return !!n && n.d === d && n.start !== i
}
const lenKey = (len) => NOTE_LENGTHS.find((l) => l.len === len)?.key ?? 'eighth'

const written = computed(() => melody.value.filter(Boolean).length)

/* The work is kept in this browser, so nothing is lost on the way to
   the Note sheet and back. */
watch(
  [root, scaleKey, bpm, prog, melody, muted, loop, clicks, drums, drumBeat, bandOn, band],
  () => {
    try {
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({
          root: root.value,
          scale: scaleKey.value,
          bpm: bpm.value,
          prog: prog.value,
          melody: melody.value,
          loop: loop.value,
          clicks: clicks.value,
          muted: muted.value,
          drums: drums.value,
          drumBeat: drumBeat.value,
          band: bandOn.value,
          bandPicks: band.value,
        }),
      )
    } catch {
      /* storage blocked – the Composer still works, it just won't remember */
    }
  },
  { deep: true },
)

onMounted(() => {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null')
    if (!raw?.prog?.length || !Array.isArray(raw.melody)) return
    root.value = Number.isInteger(raw.root) ? raw.root : root.value
    if (scales.some((x) => x.key === raw.scale)) scaleKey.value = raw.scale
    bpm.value = Math.min(180, Math.max(50, Number(raw.bpm) || bpm.value))
    prog.value = raw.prog.slice(0, MAX_BARS)
    // kept before note values existed: a plain step number meant an eighth
    melody.value = raw.melody
      .slice(0, prog.value.length * PER_BAR)
      .map((c) =>
        typeof c === 'number' ? { d: c, len: 2 } : c && typeof c === 'object' ? c : null,
      )
    while (melody.value.length < prog.value.length * PER_BAR) melody.value.push(null)
    loop.value = !!raw.loop
    clicks.value = !!raw.clicks
    if (Array.isArray(raw.muted)) muted.value = raw.muted
    drums.value = !!raw.drums
    bandOn.value = !!raw.band
    if (raw.bandPicks) band.value = { ...band.value, ...raw.bandPicks }
    drumBeat.value =
      raw.drumBeat === 'mine' || DRUM_BEATS.includes(raw.drumBeat) ? raw.drumBeat : DRUM_BEATS[0]
  } catch {
    /* nothing kept, or it was unreadable – start fresh */
  }
})

/* ---------- sending the melody to the Note sheet ----------
   The note editors share a clipboard (notation.js). Writing to it means
   "Postavi" in the Note sheet and the Compás sheet pastes this melody. */
const LETTER = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
const TYPE_OF = { 1: 16, 2: 8, 3: 8, 4: 4, 6: 4, 8: 2, 12: 2, 16: 1 }
/** One cell → an item the note editors understand (a note of its length, or a rest). */
function toItem(cell) {
  if (!cell) return { rest: true, note: [], octave: 1, type: 16 }
  const midi = midis.value[cell.d]
  const name = LETTER[midi % 12]
  const sounding = Math.floor(midi / 12) - 1 // C4 = octave 4
  // the sheet writes octave 1 around C4, 2 above it, 'm' below
  const octave = sounding >= 5 ? 2 : sounding <= 3 ? 'm' : 1
  return {
    note: [name.replace('#', '#')],
    octave,
    type: TYPE_OF[cell.len] ?? 16,
    dotted: cell.len === 3 || cell.len === 6 || cell.len === 12,
  }
}

/** The melody as items for the note editors: notes with their value, rests merged. */
function asItems() {
  const out = []
  let rest = 0
  const flushRests = () => {
    for (const len of [16, 8, 4, 2, 1]) {
      while (rest >= len) {
        out.push({ rest: true, note: [], octave: 1, type: TYPE_OF[len] })
        rest -= len
      }
    }
  }
  for (let i = 0; i < melody.value.length; i++) {
    const cell = melody.value[i]
    if (cell) {
      flushRests()
      out.push(toItem(cell))
    } else if (!coveredAt(i)) {
      rest += 1
    }
  }
  flushRests()
  return out
}

function sendToSheet() {
  if (!copyNotes(asItems())) {
    saved.value = 'nothing'
    return
  }
  // the sheet pastes it by itself when it opens
  markPending()
  saved.value = 'sent'
  router.push('/notes')
}

/** The melody as text, ready to paste into the Note sheet. */
const asText = computed(() =>
  melody.value
    .map((cell, i) => {
      if (cell) {
        const midi = midis.value[cell.d]
        return (
          LETTER[midi % 12] + (Math.floor(midi / 12) - 1) + (cell.len > 1 ? `·${cell.len}` : '')
        )
      }
      return coveredAt(i) ? '' : '–'
    })
    .filter(Boolean)
    .join(' '),
)

async function copyText() {
  try {
    await navigator.clipboard.writeText(`${prog.value.join(' | ')}\n${asText.value}`)
    saved.value = 'copied'
  } catch {
    saved.value = 'nocopy'
  }
}

function keep() {
  game.keepComposition({
    root: root.value,
    scale: scaleKey.value,
    bpm: bpm.value,
    prog: [...prog.value],
    melody: [...melody.value],
    notes: asText.value,
  })
  saved.value = 'kept'
}

/** Where the scale's notes sit on the neck, low to high, under the 5th fret where possible. */
const OPEN = [64, 59, 55, 50, 45, 40] // string 1 (high E) … 6 (low E)
const positions = computed(() =>
  midis.value
    .slice(0, scale.value.iv.length + 1)
    .map((m) => {
      for (let st = 6; st >= 1; st--) {
        const fret = m - OPEN[st - 1]
        if (fret >= 0 && fret <= 5) return { string: st, fret }
      }
      const st = OPEN.findIndex((o) => m - o >= 0 && m - o <= 12)
      return st === -1 ? null : { string: st + 1, fret: m - OPEN[st] }
    })
    .filter(Boolean),
)
</script>

<template>
  <section class="composer">
    <h3 class="composer__step">
      <span>1</span> {{ t('composer.sec1') }}
      <small>{{ t('composer.step1') }}</small>
    </h3>
    <p class="composer__hint">{{ t('composer.step1hint') }}</p>
    <div class="composer__row gb-panel">
      <label class="gb-control composer__field">
        <FieldHelp :label="t('composer.key')" :help="t('help.root')" />
        <select v-model.number="root" class="gb-select composer__select">
          <option v-for="(n, i) in NOTE_NAMES" :key="n" :value="i">{{ n }}</option>
        </select>
      </label>
      <label class="gb-control composer__field">
        <FieldHelp :label="t('composer.scale')" :help="t('help.scale')" />
        <select v-model="scaleKey" class="gb-select composer__select">
          <option v-for="s in scales" :key="s.key" :value="s.key">
            {{ t(`tones.scales.${s.key}`) }}
          </option>
        </select>
      </label>
      <label class="gb-control composer__field">
        <FieldHelp :label="t('composer.tempo')" :help="t('help.tempo')" />
        <input
          v-model.number="bpm"
          type="number"
          min="50"
          max="180"
          step="5"
          class="gb-input composer__bpm"
        />
      </label>
    </div>

    <p class="composer__notes">
      <button
        v-for="(m, i) in midis.slice(0, scale.iv.length + 1)"
        :key="i"
        type="button"
        class="composer__note"
        @click="playNote(m)"
      >
        {{ noteName(m % 12) }}
      </button>
    </p>
    <p class="composer__steps">
      {{ t('composer.stepsAre') }}
      <span v-for="(s, i) in steps" :key="i"
        >{{ t(`tones.intervals.s${s}`) }}<template v-if="i < steps.length - 1"> · </template></span
      >
    </p>
    <div class="composer__board"><MiniFretboard :positions="positions" /></div>

    <h3 class="composer__step">
      <span>2</span> {{ t('composer.sec2') }}
      <small>{{ t('composer.chords') }}</small>
    </h3>
    <p class="composer__hint">{{ t('composer.chordsHint') }}</p>
    <div class="composer__prog">
      <div
        v-for="(c, i) in prog"
        :key="i"
        class="composer__bar"
        :class="{ 'is-now': at >= 0 && Math.floor(at / 4) === i, 'is-quiet': isMuted(i) }"
      >
        <p class="composer__bar-num">{{ t('composer.bar', { n: i + 1 }) }}</p>
        <select
          v-model="prog[i]"
          class="gb-select composer__select"
          :aria-label="t('composer.barChord', { n: i + 1 })"
          @change="playChord(prog[i])"
        >
          <option v-for="o in chordChoices" :key="o" :value="o">{{ o }}</option>
        </select>
        <ChordDiagram :chord="c" />
        <div class="composer__bar-tools">
          <button
            type="button"
            class="composer__mute"
            :class="{ 'is-muted': isMuted(i) }"
            :aria-pressed="isMuted(i)"
            :aria-label="t(isMuted(i) ? 'composer.unmuteBar' : 'composer.muteBar', { n: i + 1 })"
            :title="t(isMuted(i) ? 'composer.unmuteBar' : 'composer.muteBar', { n: i + 1 })"
            @click="toggleMute(i)"
          >
            <q-icon :name="isMuted(i) ? 'volume_off' : 'volume_up'" size="17px" />
          </button>
          <button
            type="button"
            :title="t('composer.hear')"
            :aria-label="t('composer.hear')"
            @click="playChord(c)"
          >
            <q-icon name="volume_up" size="16px" />
          </button>
          <button
            type="button"
            :title="t('composer.copyBar')"
            :aria-label="t('composer.copyBar')"
            :disabled="bars >= MAX_BARS"
            @click="copyBar(i)"
          >
            <q-icon name="content_copy" size="16px" />
          </button>
          <button
            type="button"
            :title="t('composer.removeBar')"
            :aria-label="t('composer.removeBar')"
            :disabled="bars <= MIN_BARS"
            @click="removeBar(i)"
          >
            <q-icon name="delete" size="16px" />
          </button>
        </div>
      </div>
      <button type="button" class="composer__add" :disabled="bars >= MAX_BARS" @click="addBar">
        <q-icon name="add" size="22px" />
        <span>{{ t('composer.addBar') }}</span>
      </button>
    </div>

    <h3 class="composer__step"><span>3</span> {{ t('composer.sec3') }}</h3>
    <p class="composer__hint">{{ t('composer.melodyHint') }}</p>
    <div class="composer__lengths" role="group" :aria-label="t('composer.noteLength')">
      <span class="composer__lengths-label">{{ t('composer.noteLength') }}</span>
      <button
        v-for="l in NOTE_LENGTHS"
        :key="l.key"
        type="button"
        class="composer__len"
        :class="{ 'is-on': noteLen === l.len }"
        :aria-pressed="noteLen === l.len"
        @click="noteLen = l.len"
      >
        {{ t(`composer.lengths.${l.key}`) }}
      </button>
    </div>
    <div class="composer__grid" role="group" :aria-label="t('composer.melody')">
      <div class="composer__labels">
        <span v-for="(m, d) in midis.slice(0, scale.iv.length + 1)" :key="d">{{
          noteName(m % 12)
        }}</span>
      </div>
      <div class="composer__cells">
        <div
          v-for="i in stepCount"
          :key="i"
          class="composer__col"
          :class="{ 'is-now': at === i - 1, 'is-bar': (i - 1) % 4 === 0 }"
        >
          <button
            v-for="(m, d) in midis.slice(0, scale.iv.length + 1)"
            :key="d"
            type="button"
            class="composer__cell"
            :class="{ 'is-on': melody[i - 1]?.d === d, 'is-held': heldAt(i - 1, d) }"
            :aria-label="
              t('composer.cellLong', {
                note: noteName(m % 12),
                step: i,
                len: t(`composer.lengths.${lenKey(noteLen)}`),
              })
            "
            :aria-pressed="melody[i - 1]?.d === d"
            @click="setStep(i - 1, d)"
          />
        </div>
      </div>
    </div>

    <div class="composer__actions gb-panel gb-panel--quiet">
      <button type="button" class="gb-btn gb-btn--primary" @click="play">
        <q-icon :name="playing ? 'stop' : 'play_arrow'" size="18px" class="q-mr-xs" />
        {{ playing ? t('composer.stop') : t('composer.play') }}
      </button>
      <span v-if="playing && loop" class="composer__round">{{
        t('composer.round', { n: round })
      }}</span>
      <button type="button" class="gb-btn" @click="surprise">
        <q-icon name="casino" size="16px" class="q-mr-xs" />{{ t('composer.surprise') }}
      </button>
      <button type="button" class="gb-btn" :disabled="!history.length" @click="undo">
        <q-icon name="undo" size="16px" class="q-mr-xs" />{{ t('composer.undo') }}
      </button>
      <button type="button" class="gb-btn" :disabled="!written" @click="clear">
        {{ t('composer.clear') }}
      </button>

      <!-- how the song is heard, kept together at the right end of the row -->
      <label class="composer__toggle composer__toggle--right">
        <input v-model="clicks" type="checkbox" />
        <q-icon name="av_timer" size="18px" />
        {{ t('composer.click') }}
      </label>
      <label class="composer__toggle">
        <input v-model="loop" type="checkbox" />
        <q-icon name="repeat" size="18px" />
        {{ t('composer.loop') }}
      </label>
    </div>

    <h3 class="composer__step">
      <span>4</span> {{ t('composer.sec4') }}
      <small>{{ t('composer.sec4sub') }}</small>
    </h3>
    <p class="composer__hint">{{ t('composer.sec4hint') }}</p>

    <!-- the beat itself -->
    <div class="composer__actions gb-panel">
      <label class="composer__toggle">
        <input v-model="drums" type="checkbox" />
        <q-icon name="album" size="18px" />
        {{ t('composer.drums') }}
      </label>
      <label v-if="drums" class="gb-control composer__field">
        <FieldHelp :label="t('composer.drumBeat')" :help="t('help.drumBeat')" />
        <select
          v-model="drumBeat"
          class="gb-select composer__select"
          :aria-label="t('composer.drumBeat')"
        >
          <option v-if="hasMyKit" value="mine">{{ t('composer.myBeat') }}</option>
          <option v-for="name in myKits" :key="name" :value="`drums:${name}`">{{ name }}</option>
          <option v-for="name in DRUM_BEATS" :key="name" :value="name">
            {{ t(`drums.patterns.${name}`) }}
          </option>
        </select>
      </label>
      <router-link v-if="drums" to="/drums" class="gb-link composer__drumlink">
        {{ t('composer.ownBeat') }}
      </router-link>
    </div>

    <!-- who else plays along -->
    <div class="composer__actions gb-panel">
      <label v-if="hasParts" class="composer__toggle">
        <input v-model="bandOn" type="checkbox" />
        <q-icon name="groups" size="18px" />
        {{ t('composer.band') }}
      </label>
      <span v-else class="composer__hint">{{ t('composer.noParts') }}</span>
      <template v-if="bandOn">
        <label v-for="f in FAMILIES" :key="f" class="gb-control composer__field">
          <FieldHelp :label="t(`notebox.${f}.title`)" :help="t('help.bandPart')" />
          <select
            v-model="band[f]"
            class="gb-select composer__select"
            :aria-label="t(`notebox.${f}.title`)"
          >
            <option value="">{{ t('composer.noPart') }}</option>
            <option v-if="partFor(f)" value="mine">{{ t('composer.myBeat') }}</option>
            <option v-for="name in partsFor(f)" :key="name" :value="name">{{ name }}</option>
          </select>
        </label>
      </template>
    </div>

    <h3 class="composer__step"><span>5</span> {{ t('composer.step4') }}</h3>
    <div class="composer__actions gb-panel gb-panel--quiet">
      <button
        v-if="game.save"
        type="button"
        class="gb-btn gb-btn--primary"
        :disabled="!written"
        @click="keep"
      >
        <q-icon name="bookmark_add" size="16px" class="q-mr-xs" />{{ t('composer.keep') }}
      </button>
      <button type="button" class="gb-btn" :disabled="!written" @click="sendToSheet">
        <q-icon name="library_music" size="16px" class="q-mr-xs" />{{ t('composer.toSheet') }}
      </button>
      <button
        type="button"
        class="gb-btn gb-btn--primary"
        :disabled="!written || saving"
        @click="saveAudio"
      >
        <q-icon name="download" size="18px" class="q-mr-xs" />
        {{ saving ? t('composer.saving') : t('composer.saveAudio') }}
      </button>
      <button type="button" class="gb-btn" :disabled="!written" @click="copyText">
        <q-icon name="content_copy" size="16px" class="q-mr-xs" />{{ t('composer.copy') }}
      </button>
    </div>
    <p v-if="saved" class="composer__saved" role="status">
      {{ t(`composer.${saved}`) }}
      <router-link v-if="saved === 'sent'" to="/notes" class="gb-link">{{
        t('composer.openSheet')
      }}</router-link>
    </p>
    <p class="composer__text">{{ asText }}</p>
  </section>
</template>

<style scoped>
.composer {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.composer__row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 20px;
}

.composer__bpm {
  width: 6rem;
}

.composer__notes,
.composer__steps,
.composer__hint,
.composer__text,
.composer__saved {
  margin: 0;
}

.composer__notes {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.composer__note {
  min-width: 2.6rem;
  padding: 4px 10px;
  border: 1px solid var(--gb-accent);
  border-radius: 999px;
  background: transparent;
  color: var(--gb-ink);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.composer__steps,
.composer__hint {
  font-size: 0.88rem;
  color: var(--gb-muted);
}

.composer__board {
  width: min(100%, 420px);
}

.composer__board :deep(svg) {
  width: 100%;
  height: auto;
}

.composer__step {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 18px 0 0;
  font-family: var(--gb-serif);
  font-size: 1.2rem;
  font-weight: 700;
}

.composer__step small {
  font-family: var(--gb-sans);
  font-size: 0.82rem;
  font-weight: 400;
  color: var(--gb-muted);
}

.composer__step span {
  display: grid;
  flex: none;
  place-items: center;
  width: 1.8em;
  height: 1.8em;
  border-radius: 50%;
  background: var(--gb-accent);
  color: var(--gb-paper);
  /* the book's serif has old-style figures that hang below the baseline,
     so the digit sat at the bottom of the circle */
  font-family: var(--gb-sans);
  font-variant-numeric: lining-nums;
  font-size: 0.78em;
  font-weight: 700;
  /* centre the digit itself: a line box leaves room for descenders below it */
  line-height: 0;
  padding-top: 0.04em;
}

.composer__title {
  margin: 10px 0 0;
  font-family: var(--gb-serif);
  font-size: 1.15rem;
  font-weight: 700;
}

.composer__prog {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
  gap: 10px;
  max-width: 42rem;
}

.composer__mute {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--gb-muted);
  cursor: pointer;
}

.composer__mute:hover,
.composer__mute:focus-visible {
  color: var(--gb-accent);
}

.composer__mute.is-muted {
  color: var(--gb-warm);
}

.composer__bar.is-quiet .composer__select,
.composer__bar.is-quiet .chord-diagram {
  opacity: 0.45;
}

.composer__bar {
  display: flex;
  flex-direction: column;
  gap: 6px;
  align-items: center;
  padding: 8px;
  border: 1px solid var(--gb-rule);
  border-radius: 12px;
}

.composer__bar.is-now {
  border-color: var(--gb-accent);
  background: color-mix(in srgb, var(--gb-accent) 10%, transparent);
}

.composer__bar-num {
  margin: 0 !important;
  font-size: 0.78rem;
  color: var(--gb-muted);
}

.composer__bar-tools {
  display: flex;
  gap: 4px;
}

.composer__bar-tools button {
  display: grid;
  place-items: center;
  padding: 4px;
  border: 1px solid var(--gb-rule);
  border-radius: 8px;
  background: transparent;
  color: var(--gb-muted);
  cursor: pointer;
}

.composer__bar-tools button:hover:not(:disabled),
.composer__bar-tools button:focus-visible:not(:disabled) {
  border-color: var(--gb-accent);
  color: var(--gb-accent);
}

.composer__bar-tools button:disabled {
  opacity: 0.35;
  cursor: default;
}

.composer__add {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 140px;
  border: 1.5px dashed var(--gb-rule);
  border-radius: 12px;
  background: transparent;
  color: var(--gb-muted);
  font: inherit;
  font-size: 0.86rem;
  cursor: pointer;
}

.composer__add:hover:not(:disabled),
.composer__add:focus-visible:not(:disabled) {
  border-color: var(--gb-accent);
  color: var(--gb-accent);
}

.composer__add:disabled {
  opacity: 0.4;
  cursor: default;
}

.composer__toggle--right {
  margin-left: auto;
}

.composer__toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.92rem;
  cursor: pointer;
}

.composer__round {
  align-self: center;
  font-size: 0.9rem;
  color: var(--gb-accent);
  font-variant-numeric: lining-nums;
}

.composer__bar :deep(.chord-diagram) {
  width: 84px;
  height: auto;
}

.composer__grid {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 4px;
}

.composer__labels {
  display: flex;
  flex-direction: column-reverse;
  justify-content: space-between;
  gap: 2px;
  font-size: 0.76rem;
  color: var(--gb-muted);
}

.composer__cells {
  display: flex;
  gap: 2px;
}

.composer__col {
  display: flex;
  flex-direction: column-reverse;
  gap: 2px;
  padding: 0 1px;
  border-radius: 4px;
}

.composer__col.is-bar {
  border-left: 2px solid var(--gb-rule);
}

.composer__col.is-now {
  background: color-mix(in srgb, var(--gb-accent) 22%, transparent);
}

.composer__cell {
  width: 26px;
  height: 18px;
  padding: 0;
  border: 1px solid var(--gb-rule);
  border-radius: 4px;
  background: transparent;
  cursor: pointer;
}

.composer__cell.is-on {
  border-color: var(--gb-accent);
  background: var(--gb-accent);
}

/* the cells a longer note runs over */
.composer__cell.is-held {
  border-color: color-mix(in srgb, var(--gb-accent) 55%, transparent);
  background: color-mix(in srgb, var(--gb-accent) 45%, transparent);
}

.composer__col.is-beat:not(.is-bar) {
  border-left: 1px solid color-mix(in srgb, var(--gb-rule) 60%, transparent);
}

.composer__lengths {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.composer__lengths-label {
  font-size: 0.88rem;
  color: var(--gb-muted);
}

.composer__len {
  padding: 4px 12px;
  border: 1px solid var(--gb-rule);
  border-radius: 999px;
  background: transparent;
  color: var(--gb-ink);
  font: inherit;
  font-size: 0.9rem;
  cursor: pointer;
}

.composer__len.is-on {
  border-color: var(--gb-accent);
  background: color-mix(in srgb, var(--gb-accent) 18%, transparent);
  font-weight: 700;
}

.composer__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.composer__saved {
  color: var(--gb-good);
  font-weight: 600;
}

.composer__text {
  font-family: var(--gb-mono, monospace);
  font-size: 0.84rem;
  color: var(--gb-muted);
  word-break: break-word;
}
</style>
