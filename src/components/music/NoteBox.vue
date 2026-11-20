<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppDialog from 'src/components/AppDialog.vue'
import FieldHelp from './FieldHelp.vue'
import {
  FAMILIES,
  RANGES,
  STYLES_OF,
  deletePart,
  partFor,
  savePart,
  savedParts,
} from 'src/game/instruments'
import { noteMachine, playDrum, playInstrument, soundOn, toggleSound } from 'src/game/sound'
import { savedDrumKit } from 'src/game/drums'
import { NOTE_NAMES, SCALES } from './toneAnalysis'

/* A step box for instruments that play notes rather than hits.
   One row per degree of the chosen scale, so a wrong note is hard to write;
   one column per sixteenth, as in the drum box, so the two agree. */
const props = defineProps({
  /** 'bass' | 'brass' | 'strings' – which instruments this box offers. */
  family: { type: String, required: true },
})

const { t } = useI18n()

const PER_BAR = 16
const MAX_STEPS = 64
const SAVE_KEY = computed(() => `kitarista-notes-${props.family}`)
const KEYS = ['q', 'w', 'e', 'r', 't', 'a', 's', 'd', 'f', 'g', 'z', 'x']

/** The scales worth offering: plain ones first. */
const USEFUL = [
  'ionian',
  'aeolian',
  'minorPentatonic',
  'majorPentatonic',
  'dorian',
  'mixolydian',
  'phrygianDominant',
  'blues',
]
const scales = SCALES.filter((s) => USEFUL.includes(s.key)).sort(
  (a, b) => USEFUL.indexOf(a.key) - USEFUL.indexOf(b.key),
)

const ids = computed(() => FAMILIES[props.family] ?? [])
const instrument = ref(ids.value[0])
/* How the note is played, kept apart from what plays it: a violin bowed and
   a violin plucked are one instrument and two sounds. */
const styles = computed(() => STYLES_OF(props.family))
const style = ref(styles.value[0])
const root = ref(props.family === 'bass' ? 9 : 0) // A for bass, C for the rest
const scaleKey = ref('minorPentatonic')
const octaves = ref(2)
const baseOctave = ref(props.family === 'bass' ? 2 : 4)
const steps = ref(PER_BAR)
const bpm = ref(100)
const swing = ref(0)
const level = ref(0.75)
const hold = ref(1) // how long each note is held, as a share of a step
const playing = ref(false)
const at = ref(-1)
const recording = ref(false)
const countIn = ref(true)
const counting = ref(0)
const parts = ref(savedParts(props.family)) // the lines saved under a name
const partName = ref('')
/* The others, heard along with this box. Each family is read when playing
   starts, so a change made next door is heard on the next run. */
const WITH_ME = ['bass', 'brass', 'strings'].filter((f) => f !== props.family)
const withOthers = ref(false)
const withDrums = ref(false)
let along = []
let alongDrums = null

const showHelp = ref(false)

const bars = computed(() => Math.ceil(steps.value / PER_BAR))
const scale = computed(() => scales.find((s) => s.key === scaleKey.value) ?? scales[0])

/**
 * The pitches of the rows, low to high: the scale over the chosen octaves.
 * If the ladder runs past what the instrument can play it is moved down as a
 * whole, and shortened if it still does not fit – never folded note by note,
 * which would repeat the same pitch on two rows.
 */
const pitches = computed(() => {
  const [lo, hi] = RANGES[instrument.value] ?? [21, 108]
  const build = (base, octs) => {
    const out = []
    for (let o = 0; o < octs; o++) for (const iv of scale.value.iv) out.push(base + iv + o * 12)
    out.push(base + octs * 12) // the octave on top closes the ladder
    return out
  }
  let octs = octaves.value
  let base = 12 * (baseOctave.value + 1) + root.value
  for (;;) {
    let ladder = build(base, octs)
    while (ladder.at(-1) > hi && ladder[0] - 12 >= lo) {
      base -= 12
      ladder = build(base, octs)
    }
    if (ladder.at(-1) <= hi && ladder[0] >= lo) return ladder
    if (octs > 1) {
      octs -= 1 // one octave fewer, rather than two rows with the same note
      continue
    }
    return ladder.map((m) => Math.min(hi, Math.max(lo, m)))
  }
})

/** What is written: a map of "row:step" → { accent }. */
const notes = reactive({})
const keyOf = (row, step) => `${row}:${step}`
const noteName = (midi) => `${NOTE_NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`

/* ---------- playing ---------- */
let machine = null

function notesAt(i) {
  const out = []
  if (counting.value > 0 && i % 4 === 0) {
    counting.value -= 1
    return [] // the count-in clicks come from the metronome below
  }
  const seconds = 60 / bpm.value / 4

  // the neighbours: their grids count in sixteenths, like this one
  for (const part of along) {
    const len = Math.max(16, Number(part.steps) || 16)
    for (const [midi, at, accent] of part.notes) {
      if (at !== i % len) continue
      out.push({
        id: part.instrument,
        style: part.style,
        midi,
        gain: (part.level ?? 0.75) * (accent ? 0.8 : 0.55),
        hold: Math.max(0.12, seconds * 4 * (part.hold ?? 1)),
      })
    }
  }
  if (alongDrums) {
    const step = i % alongDrums.steps
    for (const r of alongDrums.rows) {
      if (r.steps.includes(step)) {
        playDrum(r.id, {
          gain: r.level * (r.accents.includes(step) ? 0.85 : 0.55),
          tune: r.tune,
          decay: r.decay,
        })
      }
    }
  }

  pitches.value.forEach((midi, row) => {
    const cell = notes[keyOf(row, i)]
    if (!cell) return
    out.push({
      id: instrument.value,
      style: style.value,
      midi,
      gain: level.value * (cell.accent ? 1 : 0.68),
      hold: Math.max(0.12, seconds * 4 * hold.value),
    })
  })
  return out
}

function toggle() {
  if (playing.value) return stop()
  // what the neighbours hold right now
  along = withOthers.value ? WITH_ME.map((f) => partFor(f)).filter((p) => p?.notes?.length) : []
  alongDrums = withDrums.value ? savedDrumKit() : null
  if (!soundOn.value) toggleSound()
  machine = noteMachine({
    steps: steps.value,
    bpm: bpm.value,
    swing: swing.value,
    notesAt,
    onStep: (i) => (at.value = i),
  })
  playing.value = !!machine
  if (!machine) at.value = -1
}

function stop() {
  machine?.stop()
  machine = null
  playing.value = false
  at.value = -1
  counting.value = 0
}

function restartIfPlaying() {
  if (!playing.value) return
  stop()
  toggle()
}

watch(bpm, (v) => machine?.setBpm(v))
watch([swing, steps], restartIfPlaying)
watch([withOthers, withDrums], restartIfPlaying)
watch([instrument, style], () => save())
onBeforeUnmount(stop)

/* ---------- writing notes ---------- */

const tap = (row) => {
  if (!soundOn.value) toggleSound()
  playInstrument(instrument.value, pitches.value[row], {
    style: style.value,
    gain: level.value,
    hold: Math.max(0.25, (60 / bpm.value / 4) * 4 * hold.value),
  })
}

function setCell(row, step) {
  const k = keyOf(row, step)
  const cell = notes[k]
  // empty → note → accent → empty, as in the drum box
  if (!cell) {
    notes[k] = { accent: false }
    tap(row)
  } else if (!cell.accent) {
    notes[k] = { accent: true }
    tap(row)
  } else {
    delete notes[k]
  }
  save()
}

function hitLive(row) {
  tap(row)
  if (!recording.value || !playing.value || counting.value > 0) return
  notes[keyOf(row, Math.max(0, at.value))] = { accent: true }
  save()
}

function onKey(e) {
  if (e.target.matches('input, select, textarea')) return
  // Escape is how everyone stops something; here it silences the box
  if (e.key === 'Escape') {
    e.preventDefault()
    recording.value = false
    counting.value = 0
    return stop()
  }
  if (e.code === 'Space') {
    e.preventDefault()
    return toggle()
  }
  const i = KEYS.indexOf(e.key.toLowerCase())
  if (i >= 0 && i < pitches.value.length) {
    e.preventDefault()
    hitLive(i)
  }
}
if (typeof window !== 'undefined') window.addEventListener('keydown', onKey)
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

function armRecording() {
  if (recording.value) {
    recording.value = false
    counting.value = 0
    return
  }
  recording.value = true
  if (!countIn.value) return
  if (!playing.value) toggle()
  counting.value = 4
}

/* ---------- lines saved under a name ---------- */

/** What the box holds right now, in the shape the composer also reads. */
function currentPart() {
  return {
    instrument: instrument.value,
    style: style.value,
    root: root.value,
    scale: scaleKey.value,
    octaves: octaves.value,
    baseOctave: baseOctave.value,
    steps: steps.value,
    bpm: bpm.value,
    level: level.value,
    hold: hold.value,
    // the pitch itself is kept, so the line survives a change of scale
    notes: Object.entries(notes).map(([k, v]) => {
      const [row, step] = k.split(':').map(Number)
      return [pitches.value[row], step, v.accent ? 1 : 0]
    }),
  }
}

function keepPart() {
  const name = partName.value.trim()
  if (!name) return
  parts.value = savePart(name, props.family, currentPart())
  partName.value = ''
}

function openPart(name) {
  const part = parts.value.find((p) => p.name === name)?.part
  if (!part) return
  if (ids.value.includes(part.instrument)) instrument.value = part.instrument
  if (styles.value.includes(part.style)) style.value = part.style
  root.value = Number.isInteger(part.root) ? part.root : root.value
  if (scales.some((x) => x.key === part.scale)) scaleKey.value = part.scale
  octaves.value = Math.min(3, Math.max(1, Number(part.octaves) || 2))
  baseOctave.value = Math.min(5, Math.max(1, Number(part.baseOctave) || baseOctave.value))
  steps.value = Math.min(MAX_STEPS, Math.max(PER_BAR, Number(part.steps) || PER_BAR))
  if (part.bpm) bpm.value = part.bpm
  if (part.level) level.value = part.level
  if (part.hold) hold.value = part.hold
  for (const k of Object.keys(notes)) delete notes[k]
  // put every note back on the row that now carries its pitch
  for (const [midi, step, accent] of part.notes ?? []) {
    const row = pitches.value.indexOf(midi)
    if (row >= 0) notes[keyOf(row, step)] = { accent: !!accent }
  }
  partName.value = name
  save()
  restartIfPlaying()
}

function removePart(name) {
  parts.value = deletePart(name, props.family)
  if (partName.value === name) partName.value = ''
}

function clearAll() {
  for (const k of Object.keys(notes)) delete notes[k]
  save()
}

function clearRow(row) {
  for (const k of Object.keys(notes)) if (k.startsWith(`${row}:`)) delete notes[k]
  save()
}

/* ---------- bars ---------- */

function addBar() {
  if (steps.value >= MAX_STEPS) return
  steps.value += PER_BAR
  save()
}

function removeBar() {
  if (bars.value <= 1) return
  for (const k of Object.keys(notes)) {
    if (Number(k.split(':')[1]) >= steps.value - PER_BAR) delete notes[k]
  }
  steps.value -= PER_BAR
  save()
}

function copyBar() {
  if (steps.value >= MAX_STEPS) return
  const from = steps.value - PER_BAR
  for (const k of Object.keys(notes)) {
    const [row, step] = k.split(':').map(Number)
    if (step >= from && step < steps.value) {
      notes[keyOf(row, step + PER_BAR)] = { ...notes[k] }
    }
  }
  steps.value += PER_BAR
  save()
}

/* ---------- kept between visits ---------- */

function save() {
  try {
    localStorage.setItem(
      SAVE_KEY.value,
      JSON.stringify({
        instrument: instrument.value,
        style: style.value,
        root: root.value,
        scale: scaleKey.value,
        octaves: octaves.value,
        baseOctave: baseOctave.value,
        steps: steps.value,
        bpm: bpm.value,
        swing: swing.value,
        level: level.value,
        hold: hold.value,
        notes: Object.entries(notes).map(([k, v]) => [k, v.accent ? 1 : 0]),
        // the same line by pitch, so the other rooms can play it as written
        part: currentPart(),
      }),
    )
  } catch {
    /* storage blocked – the box still works, it just won't remember */
  }
}

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY.value) || 'null')
    if (!raw) return
    if (ids.value.includes(raw.instrument)) instrument.value = raw.instrument
    if (styles.value.includes(raw.style)) style.value = raw.style
    root.value = Number.isInteger(raw.root) ? raw.root : root.value
    if (scales.some((s) => s.key === raw.scale)) scaleKey.value = raw.scale
    octaves.value = Math.min(3, Math.max(1, Number(raw.octaves) || 2))
    baseOctave.value = Math.min(5, Math.max(1, Number(raw.baseOctave) || baseOctave.value))
    steps.value = Math.min(MAX_STEPS, Math.max(PER_BAR, Number(raw.steps) || PER_BAR))
    bpm.value = Math.min(220, Math.max(40, Number(raw.bpm) || 100))
    swing.value = Math.min(0.4, Math.max(0, Number(raw.swing) || 0))
    level.value = Math.min(1, Math.max(0.1, Number(raw.level) || 0.75))
    hold.value = Math.min(2, Math.max(0.25, Number(raw.hold) || 1))
    for (const [k, accent] of raw.notes ?? []) notes[k] = { accent: !!accent }
  } catch {
    /* nothing kept, or unreadable */
  }
}
load()

watch([root, scaleKey, octaves, baseOctave, level, hold], save)
</script>

<template>
  <section class="nb" :style="{ '--nb-steps': steps }" :aria-label="t(`notebox.${family}.title`)">
    <AppDialog v-model="showHelp" width="440px" :title="t('notebox.howTo')">
      <p class="nb-hint">{{ t('notebox.hint') }}</p>
      <p class="nb-hint">{{ t('notebox.keysHint') }}</p>
    </AppDialog>

    <div class="gb-panel">
      <label class="gb-control">
        <FieldHelp :label="t('notebox.partName')" :help="t('help.partName')" />
        <input
          v-model="partName"
          type="text"
          class="gb-input nb-name-input"
          :placeholder="t('notebox.partPlaceholder')"
          maxlength="40"
          @keyup.enter="keepPart"
        />
      </label>
      <button
        type="button"
        class="gb-btn gb-btn--small"
        :disabled="!partName.trim()"
        @click="keepPart"
      >
        <q-icon name="bookmark_add" size="16px" class="q-mr-xs" />{{ t('drums.keepKit') }}
      </button>

      <ul v-if="parts.length" class="nb-parts">
        <li v-for="p in parts" :key="p.name">
          <button type="button" class="nb-part" @click="openPart(p.name)">{{ p.name }}</button>
          <button
            type="button"
            class="nb-part-x"
            :aria-label="t('notebox.removePart', { name: p.name })"
            @click="removePart(p.name)"
          >
            <q-icon name="close" size="14px" />
          </button>
        </li>
      </ul>
      <span v-else class="nb-counting">{{ t('notebox.noParts') }}</span>
    </div>

    <!-- what is playing, and in what key -->
    <div class="gb-panel">
      <label class="gb-control">
        <FieldHelp :label="t('notebox.instrument')" :help="t('help.instrument')" />
        <select v-model="instrument" class="gb-select">
          <option v-for="id in ids" :key="id" :value="id">{{ t(`notebox.kit.${id}`) }}</option>
        </select>
      </label>

      <label class="gb-control">
        <FieldHelp :label="t('notebox.style')" :help="t('help.style')" />
        <select v-model="style" class="gb-select">
          <option v-for="k in styles" :key="k" :value="k">{{ t(`notebox.styles.${k}`) }}</option>
        </select>
      </label>

      <label class="gb-control">
        <FieldHelp :label="t('composer.key')" :help="t('help.root')" />
        <select v-model.number="root" class="gb-select">
          <option v-for="(n, i) in NOTE_NAMES" :key="n" :value="i">{{ n }}</option>
        </select>
      </label>

      <label class="gb-control">
        <FieldHelp :label="t('composer.scale')" :help="t('help.scale')" />
        <select v-model="scaleKey" class="gb-select">
          <option v-for="s in scales" :key="s.key" :value="s.key">
            {{ t(`tones.scales.${s.key}`) }}
          </option>
        </select>
      </label>

      <label class="gb-control">
        <FieldHelp :label="t('notebox.octaves')" :help="t('help.octaves')" />
        <select v-model.number="octaves" class="gb-select">
          <option :value="1">1</option>
          <option :value="2">2</option>
          <option :value="3">3</option>
        </select>
      </label>

      <label class="gb-control">
        <FieldHelp :label="t('notebox.from')" :help="t('help.from')" />
        <select v-model.number="baseOctave" class="gb-select">
          <option v-for="o in [1, 2, 3, 4, 5]" :key="o" :value="o">{{ o }}</option>
        </select>
      </label>
    </div>

    <!-- the transport -->
    <div class="gb-panel">
      <button type="button" class="gb-btn gb-btn--primary" @click="toggle">
        <q-icon :name="playing ? 'stop' : 'play_arrow'" size="18px" class="q-mr-xs" />
        {{ playing ? t('drums.stop') : t('drums.play') }}
      </button>

      <label class="gb-control">
        <FieldHelp :label="t('drums.tempo')" :help="t('help.tempo')" />
        <input
          v-model.number="bpm"
          type="number"
          min="40"
          max="220"
          step="1"
          class="gb-input nb-num"
        />
      </label>

      <label class="gb-control">
        <FieldHelp
          :label="t('drums.swing', { n: Math.round(swing * 100) })"
          :help="t('help.swing')"
        />
        <input v-model.number="swing" type="range" min="0" max="0.4" step="0.02" class="gb-range" />
      </label>

      <button
        type="button"
        class="gb-btn gb-btn--small"
        :class="{ 'is-armed': recording }"
        :aria-pressed="recording"
        @click="armRecording"
      >
        <q-icon name="fiber_manual_record" size="16px" class="q-mr-xs" />{{ t('drums.record') }}
      </button>

      <label class="nb-toggle">
        <input v-model="countIn" type="checkbox" />
        {{ t('drums.countIn') }}
      </label>

      <!-- hear the rest of the band while writing this part -->
      <label class="nb-toggle">
        <input v-model="withOthers" type="checkbox" />
        <q-icon name="groups" size="18px" />
        {{ t('notebox.withOthers') }}
      </label>
      <label class="nb-toggle">
        <input v-model="withDrums" type="checkbox" />
        <q-icon name="album" size="18px" />
        {{ t('drums.title') }}
      </label>

      <span v-if="counting > 0" class="nb-counting" role="status">
        {{ t('drums.counting', { n: counting }) }}
      </span>

      <button type="button" class="gb-btn gb-btn--small" @click="clearAll">
        {{ t('drums.clearAll') }}
      </button>

      <button
        type="button"
        class="gb-btn gb-btn--small"
        :aria-label="t('notebox.howTo')"
        @click="showHelp = true"
      >
        <q-icon name="info" size="18px" class="q-mr-xs" />{{ t('drums.info') }}
      </button>
    </div>

    <!-- length and feel -->
    <div class="gb-panel">
      <span class="nb-bars-label">{{ t('drums.bars', { n: bars }) }}</span>
      <button
        type="button"
        class="gb-btn gb-btn--small"
        :disabled="bars <= 1"
        :aria-label="t('drums.removeBar')"
        @click="removeBar"
      >
        <q-icon name="remove" size="16px" />
      </button>
      <button
        type="button"
        class="gb-btn gb-btn--small"
        :disabled="steps >= MAX_STEPS"
        :aria-label="t('drums.addBar')"
        @click="addBar"
      >
        <q-icon name="add" size="16px" />
      </button>
      <button
        type="button"
        class="gb-btn gb-btn--small"
        :disabled="steps >= MAX_STEPS"
        @click="copyBar"
      >
        <q-icon name="content_copy" size="16px" class="q-mr-xs" />{{ t('drums.copyBar') }}
      </button>

      <label class="gb-control">
        <FieldHelp :label="t('drums.level')" :help="t('help.level')" />
        <input v-model.number="level" type="range" min="0.1" max="1" step="0.05" class="gb-range" />
      </label>

      <label class="gb-control">
        <FieldHelp :label="t('notebox.hold')" :help="t('help.hold')" />
        <input v-model.number="hold" type="range" min="0.25" max="2" step="0.05" class="gb-range" />
      </label>
    </div>

    <!-- the ladder of notes -->
    <div class="nb-grid">
      <div class="nb-ticks" aria-hidden="true">
        <span v-for="i in steps" :key="i" :class="{ 'is-beat': (i - 1) % 4 === 0 }">
          {{ (i - 1) % 4 === 0 ? (((i - 1) / 4) % 4) + 1 : '' }}
        </span>
      </div>

      <div v-for="(midi, row) in [...pitches].reverse()" :key="row" class="nb-row">
        <button
          type="button"
          class="nb-name"
          :title="t('notebox.hear', { note: noteName(midi) })"
          @click="hitLive(pitches.length - 1 - row)"
        >
          {{ noteName(midi) }}
          <kbd v-if="KEYS[pitches.length - 1 - row]" class="nb-key">
            {{ KEYS[pitches.length - 1 - row].toUpperCase() }}
          </kbd>
        </button>

        <button
          type="button"
          class="nb-tiny"
          :aria-label="t('notebox.clearRow', { note: noteName(midi) })"
          @click="clearRow(pitches.length - 1 - row)"
        >
          <q-icon name="backspace" size="14px" />
        </button>

        <div class="nb-steps">
          <button
            v-for="i in steps"
            :key="i"
            type="button"
            class="nb-step"
            :class="{
              'is-on': !!notes[keyOf(pitches.length - 1 - row, i - 1)],
              'is-accent': notes[keyOf(pitches.length - 1 - row, i - 1)]?.accent,
              'is-beat': (i - 1) % 4 === 0,
              'is-bar': (i - 1) % 16 === 0,
              'is-now': at === i - 1,
            }"
            :aria-label="t('notebox.cell', { note: noteName(midi), n: i })"
            :aria-pressed="!!notes[keyOf(pitches.length - 1 - row, i - 1)]"
            @click="setCell(pitches.length - 1 - row, i - 1)"
          />
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.nb {
  display: flex;
  flex-direction: column;
  gap: var(--gb-gap-sm);
}

.nb-hint {
  margin: 0 0 10px;
}

.nb-num {
  width: 5rem;
}

.nb-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.9rem;
  cursor: pointer;
}

.nb-counting,
.nb-bars-label {
  align-self: center;
  font-size: 0.86rem;
  color: var(--gb-muted);
  font-variant-numeric: lining-nums;
}

.nb-counting {
  font-weight: 700;
  color: var(--gb-accent);
}

.nb-name-input {
  width: 11rem;
}

.nb-parts {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.nb-parts li {
  display: flex;
  align-items: center;
  border: 1px solid var(--gb-rule);
  border-radius: 999px;
}

.nb-parts li:hover {
  border-color: var(--gb-accent);
}

.nb-part {
  padding: 3px 4px 3px 12px;
  border: none;
  background: transparent;
  color: var(--gb-ink);
  font: inherit;
  font-size: 0.86rem;
  cursor: pointer;
}

.nb-part-x {
  display: grid;
  place-items: center;
  padding: 3px 8px 3px 2px;
  border: none;
  background: transparent;
  color: var(--gb-muted);
  cursor: pointer;
}

.nb-grid {
  /* the ladder scrolls inside itself; the page never moves sideways */
  max-width: 100%;
  min-width: 0;
  overflow-x: auto;
  padding-bottom: 4px;
}

.nb-row,
.nb-ticks {
  width: max-content;
}

.nb-ticks {
  display: grid;
  grid-template-columns: 5.6rem 2rem repeat(var(--nb-steps, 16), 1.6rem);
  gap: 3px;
  font-size: 0.74rem;
  color: var(--gb-muted);
  font-variant-numeric: lining-nums;
}

.nb-ticks span {
  text-align: center;
}

.nb-ticks span:first-child {
  grid-column: 3;
}

.nb-row {
  display: grid;
  grid-template-columns: 5.6rem 2rem 1fr;
  align-items: center;
  gap: 3px;
  padding: 1px 0;
}

.nb-name {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--gb-ink);
  font: inherit;
  font-size: 0.88rem;
  font-variant-numeric: lining-nums;
  text-align: left;
  cursor: pointer;
}

.nb-name:hover,
.nb-name:focus-visible {
  color: var(--gb-accent);
}

.nb-key {
  margin-left: auto;
  padding: 1px 5px;
  border: 1px solid var(--gb-rule);
  border-radius: 4px;
  font-family: var(--gb-sans);
  font-size: 0.66rem;
  color: var(--gb-muted);
}

.nb-tiny {
  display: grid;
  place-items: center;
  width: 1.6rem;
  height: 1.6rem;
  border: 1px solid var(--gb-rule);
  border-radius: 6px;
  background: transparent;
  color: var(--gb-muted);
  cursor: pointer;
}

.nb-steps {
  display: grid;
  grid-template-columns: repeat(var(--nb-steps, 16), 1.6rem);
  gap: 3px;
}

.nb-step {
  height: 1.5rem;
  padding: 0;
  border: 1px solid var(--gb-rule);
  border-radius: 5px;
  background: transparent;
  cursor: pointer;
}

.nb-step.is-beat {
  border-color: color-mix(in srgb, var(--gb-accent) 40%, var(--gb-rule));
}

.nb-step.is-bar {
  border-left-width: 3px;
  border-left-color: var(--gb-accent);
}

.nb-step.is-on {
  background: color-mix(in srgb, var(--gb-accent) 55%, transparent);
  border-color: var(--gb-accent);
}

.nb-step.is-accent {
  background: var(--gb-accent);
}

.nb-step.is-now {
  box-shadow: 0 0 0 2px var(--gb-ink) inset;
}

/* the same room for a finger as in the drum box */
@media (max-width: 760px) {
  .nb-steps {
    grid-template-columns: repeat(var(--nb-steps, 16), 2.1rem);
  }

  .nb-step {
    height: 2rem;
  }

  .nb-ticks {
    grid-template-columns: 5.6rem 2rem repeat(var(--nb-steps, 16), 2.1rem);
  }
}
</style>
