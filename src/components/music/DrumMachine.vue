<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppDialog from 'src/components/AppDialog.vue'
import FieldHelp from './FieldHelp.vue'
import {
  DRUMS,
  DRUM_IDS,
  DRUM_PATTERNS,
  DRUM_SAVE_KEY,
  deleteKit,
  saveKit,
  savedKits,
} from 'src/game/drums'
import { drumMachine, playDrum, soundOn, toggleSound, playInstrument } from 'src/game/sound'
import { partFor } from 'src/game/instruments'

/* A drum box in the old manner: one row per drum, sixteen steps across,
   and the knobs for the drum you have selected. */
const { t } = useI18n()

const MAX_STEPS = 64
const SAVE_KEY = DRUM_SAVE_KEY
/** How long the pattern is, in steps: four steps a beat, sixteen a bar. */
const PER_BAR = 16
const steps = ref(PER_BAR)
const bars = computed(() => Math.ceil(steps.value / PER_BAR))
const human = ref(0) // a little looseness, so it does not sound like a machine
const click = ref(false) // a metronome on every beat
const recording = ref(false)
/* The written parts, heard along with the beat. Read when playing starts, so
   a change made in another room is heard on the next run. */
const withOthers = ref(false)
let along = []

const showHelp = ref(false) // the two lines of "how this works"
const kits = ref(savedKits()) // the beats saved under a name
const kitName = ref('')
const countIn = ref(true) // one bar of clicks before recording starts
const counting = ref(0) // beats left of that bar

/** The keys a drummer can hit: one row each, left to right. */
const KEYS = ['q', 'w', 'e', 'r', 'a', 's', 'd', 'f', 'z', 'x']

/** Each drum keeps its own steps and its own sound. */
const makeRow = (id) => ({
  id,
  steps: Array(MAX_STEPS).fill(false),
  accents: Array(MAX_STEPS).fill(false),
  level: 0.8,
  tune: 0,
  decay: 1,
  muted: false,
  solo: false,
})

const rows = reactive(DRUM_IDS.map(makeRow))
const selected = ref('kick')
const bpm = ref(100)
const swing = ref(0)
const playing = ref(false)
const at = ref(-1)
const pattern = ref('')

const row = computed(() => rows.find((r) => r.id === selected.value) ?? rows[0])
const anySolo = computed(() => rows.some((r) => r.solo))
const heard = (r) => (anySolo.value ? r.solo : !r.muted)

/* ---------- playing ---------- */
let machine = null

/** What is heard on a step: every row that has it marked and is not silenced. */
function rowsAt(i) {
  const out = rows
    .filter((r) => r.steps[i] && heard(r))
    .map((r) => ({
      id: r.id,
      // a human hand never hits twice the same: "human" loosens it a little
      gain: r.level * (r.accents[i] ? 1 : 0.62) * (1 - Math.random() * human.value * 0.5),
      tune: r.tune + (Math.random() - 0.5) * human.value * 0.3,
      decay: r.decay,
    }))
  if (counting.value > 0 && i % 4 === 0) {
    counting.value -= 1
    out.push({ id: 'rim', gain: counting.value === 3 ? 0.7 : 0.45, tune: 0.6, decay: 0.5 })
    return out // nothing else sounds while counting in
  }
  if (click.value && i % 4 === 0) {
    out.push({ id: 'rim', gain: i === 0 ? 0.5 : 0.3, tune: 0.6, decay: 0.5 })
  }

  // the parts written in Bass, Brass and Strings, on the same sixteenths
  const seconds = 60 / bpm.value / 4
  for (const part of along) {
    const len = Math.max(16, Number(part.steps) || 16)
    for (const [midi, at, accent] of part.notes) {
      if (at !== i % len) continue
      playInstrument(part.instrument, midi, {
        style: part.style,
        gain: (part.level ?? 0.75) * (accent ? 0.8 : 0.55),
        hold: Math.max(0.12, seconds * 4 * (part.hold ?? 1)),
      })
    }
  }
  return out
}

function toggle() {
  if (playing.value) return stop()
  if (!soundOn.value) toggleSound()
  along = withOthers.value
    ? ['bass', 'brass', 'strings'].map((f) => partFor(f)).filter((p) => p?.notes?.length)
    : []
  machine = drumMachine({
    steps: steps.value,
    bpm: bpm.value,
    swing: swing.value,
    rowsAt,
    onStep: (i) => (at.value = i),
  })
  playing.value = !!machine
  if (!machine) at.value = -1
}

/** Restart while playing, so a change is heard at once. */
function restartIfPlaying() {
  if (!playing.value) return
  stop()
  toggle()
}

function stop() {
  machine?.stop()
  machine = null
  playing.value = false
  at.value = -1
}

watch(bpm, (v) => machine?.setBpm(v))
// swing and the length are read when a machine starts, so restart on a change
watch([swing, steps, withOthers], restartIfPlaying)
onBeforeUnmount(stop)

/* ---------- editing ---------- */

function setStep(r, i) {
  // first tap marks the step, second makes it an accent, third clears it
  if (!r.steps[i]) {
    r.steps[i] = true
    r.accents[i] = false
  } else if (!r.accents[i]) {
    r.accents[i] = true
  } else {
    r.steps[i] = false
    r.accents[i] = false
  }
  selected.value = r.id
  if (r.steps[i]) tap(r.id, r.accents[i] ? 1 : 0.62)
  save()
}

const tap = (id, gain) => {
  const r = rows.find((x) => x.id === id)
  if (!soundOn.value) toggleSound()
  playDrum(id, { gain: (gain ?? 1) * (r?.level ?? 0.8), tune: r?.tune ?? 0, decay: r?.decay ?? 1 })
}

function pick(r) {
  selected.value = r.id
  hitLive(r.id)
}

/** Arming the record: a bar of clicks first, so there is time to get ready. */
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

function toggleMute(r) {
  r.muted = !r.muted
  save()
}

function toggleSolo(r) {
  r.solo = !r.solo
  save()
}

/* ---------- playing it in by hand ---------- */

/** The step a live hit belongs to: the nearest one, so it lands in time. */
function nearestStep() {
  return at.value < 0 ? 0 : at.value
}

function hitLive(id) {
  tap(id)
  if (!recording.value || !playing.value || counting.value > 0) return
  const r = rows.find((x) => x.id === id)
  const i = nearestStep()
  r.steps[i] = true
  r.accents[i] = true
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
  if (i >= 0 && rows[i]) {
    e.preventDefault()
    selected.value = rows[i].id
    hitLive(rows[i].id)
  }
}
if (typeof window !== 'undefined') window.addEventListener('keydown', onKey)
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

/* ---------- bars ---------- */

function addBar() {
  if (steps.value >= MAX_STEPS) return
  steps.value += PER_BAR
  save()
}

function removeBar() {
  if (bars.value <= 1) return
  steps.value -= PER_BAR
  save()
}

/** Copies the last bar onto a new one, the quickest way to grow a pattern. */
function copyBar() {
  if (steps.value >= MAX_STEPS) return
  const from = steps.value - PER_BAR
  for (const r of rows) {
    for (let k = 0; k < PER_BAR; k++) {
      r.steps[steps.value + k] = r.steps[from + k]
      r.accents[steps.value + k] = r.accents[from + k]
    }
  }
  steps.value += PER_BAR
  save()
}

/** Moves a row one step later or earlier – a hi-hat nudged off the beat. */
function shiftRow(r, by) {
  const n = steps.value
  const move = (arr) => Array.from({ length: n }, (_, i) => arr[(i - by + n * 2) % n])
  const st = move(r.steps)
  const ac = move(r.accents)
  for (let i = 0; i < n; i++) {
    r.steps[i] = st[i]
    r.accents[i] = ac[i]
  }
  save()
}

function clearRow(r) {
  r.steps = Array(MAX_STEPS).fill(false)
  r.accents = Array(MAX_STEPS).fill(false)
  save()
}

/* ---------- beats saved under a name ---------- */

/** What the box holds right now, in the shape the composer also reads. */
function currentKit() {
  return {
    steps: steps.value,
    bpm: bpm.value,
    swing: swing.value,
    rows: rows.map((r) => ({
      id: r.id,
      steps: [...r.steps],
      accents: [...r.accents],
      level: r.level,
      tune: r.tune,
      decay: r.decay,
      muted: r.muted,
      solo: r.solo,
    })),
  }
}

function keepKit() {
  const name = kitName.value.trim()
  if (!name) return
  kits.value = saveKit(name, currentKit())
  kitName.value = ''
}

function openKit(name) {
  const found = kits.value.find((k) => k.name === name)
  if (!found) return
  const kit = found.kit
  steps.value = Math.min(MAX_STEPS, Math.max(PER_BAR, Number(kit.steps) || PER_BAR))
  if (kit.bpm) bpm.value = kit.bpm
  if (kit.swing != null) swing.value = kit.swing
  for (const saved of kit.rows ?? []) {
    const r = rows.find((x) => x.id === saved.id)
    if (!r) continue
    Object.assign(r, {
      steps: Array.from({ length: MAX_STEPS }, (_, i) => !!saved.steps?.[i]),
      accents: Array.from({ length: MAX_STEPS }, (_, i) => !!saved.accents?.[i]),
      level: Number(saved.level ?? 0.8),
      tune: Number(saved.tune ?? 0),
      decay: Number(saved.decay ?? 1),
      muted: !!saved.muted,
      solo: !!saved.solo,
    })
  }
  kitName.value = name
  save()
  restartIfPlaying()
}

function removeKit(name) {
  kits.value = deleteKit(name)
  if (kitName.value === name) kitName.value = ''
}

function clearAll() {
  rows.forEach(clearRow)
  pattern.value = ''
}

function loadPattern(name) {
  const p = DRUM_PATTERNS[name]
  if (!p) return
  clearAll()
  for (const [id, steps] of Object.entries(p)) {
    const r = rows.find((x) => x.id === id)
    if (!r) continue
    for (const i of steps) {
      r.steps[i] = true
      r.accents[i] = i % 4 === 0
    }
  }
  pattern.value = name
  save()
}

/* ---------- kept between visits ---------- */

function save() {
  try {
    localStorage.setItem(
      SAVE_KEY,
      JSON.stringify({
        bpm: bpm.value,
        swing: swing.value,
        steps: steps.value,
        human: human.value,
        click: click.value,
        rows: rows.map((r) => ({
          id: r.id,
          steps: r.steps,
          accents: r.accents,
          level: r.level,
          tune: r.tune,
          decay: r.decay,
          muted: r.muted,
          solo: r.solo,
        })),
      }),
    )
  } catch {
    /* storage blocked – the box still works, it just won't remember */
  }
}

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null')
    if (!raw?.rows?.length) return loadPattern('rock')
    bpm.value = Math.min(220, Math.max(40, Number(raw.bpm) || 100))
    swing.value = Math.min(0.4, Math.max(0, Number(raw.swing) || 0))
    steps.value = Math.min(MAX_STEPS, Math.max(PER_BAR, Number(raw.steps) || PER_BAR))
    human.value = Math.min(0.6, Math.max(0, Number(raw.human) || 0))
    click.value = !!raw.click
    for (const saved of raw.rows) {
      const r = rows.find((x) => x.id === saved.id)
      if (!r) continue
      Object.assign(r, {
        steps: Array.from({ length: MAX_STEPS }, (_, i) => !!saved.steps?.[i]),
        accents: Array.from({ length: MAX_STEPS }, (_, i) => !!saved.accents?.[i]),
        level: Number(saved.level ?? 0.8),
        tune: Number(saved.tune ?? 0),
        decay: Number(saved.decay ?? 1),
        muted: !!saved.muted,
        solo: !!saved.solo,
      })
    }
  } catch {
    loadPattern('rock')
  }
}
load()

watch(
  [() => rows.map((r) => `${r.level}|${r.tune}|${r.decay}|${r.muted}|${r.solo}`).join(), bpm],
  save,
)
</script>

<template>
  <section class="dm" :style="{ '--dm-steps': steps }" :aria-label="t('drums.title')">
    <!-- the transport -->
    <div class="dm__bar gb-panel">
      <label class="gb-control">
        <FieldHelp :label="t('drums.kitName')" :help="t('help.kitName')" />
        <input
          v-model="kitName"
          type="text"
          class="gb-input dm__name-input"
          :placeholder="t('drums.kitNamePlaceholder')"
          maxlength="40"
          @keyup.enter="keepKit"
        />
      </label>
      <button
        type="button"
        class="gb-btn gb-btn--small"
        :disabled="!kitName.trim()"
        @click="keepKit"
      >
        <q-icon name="bookmark_add" size="16px" class="q-mr-xs" />{{ t('drums.keepKit') }}
      </button>

      <ul v-if="kits.length" class="dm__kits">
        <li v-for="k in kits" :key="k.name">
          <button
            type="button"
            class="dm__kit"
            :title="t('drums.openKit', { name: k.name })"
            @click="openKit(k.name)"
          >
            {{ k.name }}
          </button>
          <button
            type="button"
            class="dm__kit-x"
            :aria-label="t('drums.removeKit', { name: k.name })"
            :title="t('drums.removeKit', { name: k.name })"
            @click="removeKit(k.name)"
          >
            <q-icon name="close" size="14px" />
          </button>
        </li>
      </ul>
      <span v-else class="dm__hint">{{ t('drums.noKits') }}</span>
    </div>
    <div class="dm__bar gb-panel">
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
          class="gb-input dm__num"
        />
      </label>

      <label class="gb-control dm__field--wide">
        <FieldHelp
          :label="t('drums.swing', { n: Math.round(swing * 100) })"
          :help="t('help.swing')"
        />
        <input v-model.number="swing" type="range" min="0" max="0.4" step="0.02" class="gb-range" />
      </label>

      <label class="gb-control">
        <FieldHelp :label="t('drums.pattern')" :help="t('help.pattern')" />
        <select v-model="pattern" class="gb-select" @change="loadPattern(pattern)">
          <option value="">{{ t('drums.choose') }}</option>
          <option v-for="name in Object.keys(DRUM_PATTERNS)" :key="name" :value="name">
            {{ t(`drums.patterns.${name}`) }}
          </option>
        </select>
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

      <button type="button" class="gb-btn gb-btn--small" @click="clearAll">
        {{ t('drums.clearAll') }}
      </button>

      <button
        type="button"
        class="gb-btn gb-btn--small"
        :aria-label="t('drums.howTo')"
        :title="t('drums.howTo')"
        @click="showHelp = true"
      >
        <q-icon name="info" size="18px" class="q-mr-xs" />{{ t('drums.info') }}
      </button>
    </div>

    <div class="dm__bar gb-panel">
      <span class="dm__bars-label">{{ t('drums.bars', { n: bars }) }}</span>
      <div class="dm__bars">
        <button
          type="button"
          class="gb-btn gb-btn--small"
          :disabled="bars <= 1"
          :aria-label="t('drums.removeBar')"
          :title="t('drums.removeBar')"
          @click="removeBar"
        >
          <q-icon name="remove" size="16px" />
        </button>
        <button
          type="button"
          class="gb-btn gb-btn--small"
          :disabled="steps >= MAX_STEPS"
          :aria-label="t('drums.addBar')"
          :title="t('drums.addBar')"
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
      </div>

      <label class="gb-control dm__field--wide">
        <FieldHelp
          :label="t('drums.human', { n: Math.round(human * 100) })"
          :help="t('help.human')"
        />
        <input v-model.number="human" type="range" min="0" max="0.6" step="0.05" class="gb-range" />
      </label>

      <label class="dm__toggle">
        <input v-model="click" type="checkbox" />
        <q-icon name="av_timer" size="18px" />
        {{ t('drums.click') }}
      </label>

      <!-- hear the written parts along with the beat -->
      <label class="dm__toggle">
        <input v-model="withOthers" type="checkbox" />
        <q-icon name="groups" size="18px" />
        {{ t('notebox.withOthers') }}
      </label>

      <label class="dm__toggle">
        <input v-model="countIn" type="checkbox" />
        <q-icon name="timer_3" size="18px" />
        {{ t('drums.countIn') }}
      </label>

      <span v-if="counting > 0" class="dm__counting" role="status">
        {{ t('drums.counting', { n: counting }) }}
      </span>
    </div>

    <AppDialog v-model="showHelp" width="440px" :title="t('drums.howTo')">
      <p class="dm__hint">{{ t('drums.hint') }}</p>
      <p class="dm__hint">{{ t('drums.keysHint') }}</p>
    </AppDialog>

    <div class="dm__knobs gb-panel">
      <h3 class="dm__knobs-title gb-panel__title">
        <q-icon :name="DRUMS[row.id].icon" size="18px" />
        {{ t(`drums.kit.${row.id}`) }}
      </h3>
      <label class="gb-control dm__field--wide">
        <FieldHelp :label="t('drums.level')" :help="t('help.level')" />
        <input
          v-model.number="row.level"
          type="range"
          min="0.1"
          max="1"
          step="0.05"
          class="gb-range"
        />
      </label>
      <label class="gb-control dm__field--wide">
        <FieldHelp :label="t('drums.tune')" :help="t('help.tune')" />
        <input
          v-model.number="row.tune"
          type="range"
          min="-1"
          max="1"
          step="0.05"
          class="gb-range"
        />
      </label>
      <label class="gb-control dm__field--wide">
        <FieldHelp :label="t('drums.decay')" :help="t('help.decay')" />
        <input
          v-model.number="row.decay"
          type="range"
          min="0.4"
          max="2"
          step="0.05"
          class="gb-range"
        />
      </label>
      <div class="dm__knob-actions">
        <button type="button" class="gb-btn gb-btn--small" @click="tap(row.id)">
          <q-icon name="volume_up" size="16px" class="q-mr-xs" />{{ t('drums.hear') }}
        </button>
        <button type="button" class="gb-btn gb-btn--small" @click="clearRow(row)">
          {{ t('drums.clearRow') }}
        </button>
      </div>
    </div>

    <!-- the grid: a row per drum -->
    <div class="dm__grid">
      <div class="dm__ticks" aria-hidden="true">
        <span v-for="i in steps" :key="i" :class="{ 'is-beat': (i - 1) % 4 === 0 }">
          {{ (i - 1) % 4 === 0 ? (((i - 1) / 4) % 4) + 1 : '' }}
        </span>
      </div>

      <div
        v-for="r in rows"
        :key="r.id"
        class="dm__row"
        :class="{ 'is-selected': r.id === selected, 'is-quiet': !heard(r) }"
      >
        <button type="button" class="dm__name" :aria-pressed="r.id === selected" @click="pick(r)">
          <q-icon :name="DRUMS[r.id].icon" size="16px" />
          {{ t(`drums.kit.${r.id}`) }}
          <kbd v-if="KEYS[rows.indexOf(r)]" class="dm__key" aria-hidden="true">
            {{ KEYS[rows.indexOf(r)].toUpperCase() }}
          </kbd>
        </button>

        <div class="dm__mutes">
          <button
            type="button"
            class="dm__tiny"
            :aria-label="t('drums.shiftLeft', { drum: t(`drums.kit.${r.id}`) })"
            @click="shiftRow(r, -1)"
          >
            ‹
          </button>
          <button
            type="button"
            class="dm__tiny"
            :aria-label="t('drums.shiftRight', { drum: t(`drums.kit.${r.id}`) })"
            @click="shiftRow(r, 1)"
          >
            ›
          </button>
          <button
            type="button"
            class="dm__tiny"
            :class="{ 'is-on': r.muted }"
            :aria-label="t('drums.mute', { drum: t(`drums.kit.${r.id}`) })"
            :aria-pressed="r.muted"
            @click="toggleMute(r)"
          >
            M
          </button>
          <button
            type="button"
            class="dm__tiny dm__tiny--solo"
            :class="{ 'is-on': r.solo }"
            :aria-label="t('drums.solo', { drum: t(`drums.kit.${r.id}`) })"
            :aria-pressed="r.solo"
            @click="toggleSolo(r)"
          >
            S
          </button>
        </div>

        <div class="dm__steps">
          <button
            v-for="i in steps"
            :key="i"
            type="button"
            class="dm__step"
            :class="{
              'is-on': r.steps[i - 1],
              'is-accent': r.accents[i - 1],
              'is-beat': (i - 1) % 4 === 0,
              'is-bar': (i - 1) % 16 === 0,
              'is-now': at === i - 1,
            }"
            :aria-label="
              t('drums.step', {
                drum: t(`drums.kit.${r.id}`),
                n: i,
                state: r.accents[i - 1]
                  ? t('drums.accented')
                  : r.steps[i - 1]
                    ? t('drums.marked')
                    : t('drums.emptyStep'),
              })
            "
            :aria-pressed="r.steps[i - 1]"
            @click="setStep(r, i - 1)"
          />
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.dm {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.dm__field--wide input {
  width: 9rem;
}

.dm__num {
  width: 5rem;
}

.dm__hint {
  margin: 0 0 10px;
  font-size: 0.88rem;
  color: var(--gb-muted);
}

.dm__grid {
  flex: 1 1 auto;
  min-width: 0;
  overflow-x: auto;
  padding-bottom: 4px;
}

.dm__ticks {
  display: grid;
  grid-template-columns: 11.5rem 6.6rem repeat(var(--dm-steps, 16), 1.6rem);
  gap: 3px;
  font-size: 0.74rem;
  color: var(--gb-muted);
  font-variant-numeric: lining-nums;
}

.dm__ticks span {
  grid-column: auto;
  text-align: center;
}

.dm__ticks span:first-child {
  grid-column: 3;
}

.dm__row {
  display: grid;
  grid-template-columns: 11.5rem 6.6rem 1fr;
  align-items: center;
  gap: 3px;
  padding: 2px 0;
  border-radius: 8px;
}

.dm__row.is-selected {
  background: var(--gb-hover);
}

.dm__row.is-quiet {
  opacity: 0.45;
}

.dm__name {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--gb-ink);
  font: inherit;
  font-size: 0.9rem;
  text-align: left;
  cursor: pointer;
}

.dm__name:hover,
.dm__name:focus-visible {
  color: var(--gb-accent);
}

.dm__mutes {
  display: flex;
  gap: 3px;
}

.dm__tiny {
  width: 1.6rem;
  height: 1.6rem;
  border: 1px solid var(--gb-rule);
  border-radius: 6px;
  background: transparent;
  color: var(--gb-muted);
  font: inherit;
  font-size: 0.72rem;
  font-weight: 700;
  cursor: pointer;
}

.dm__tiny.is-on {
  border-color: var(--gb-bad);
  background: color-mix(in srgb, var(--gb-bad) 30%, transparent);
  color: var(--gb-ink);
}

.dm__tiny--solo.is-on {
  border-color: var(--gb-good);
  background: color-mix(in srgb, var(--gb-good) 30%, transparent);
}

.dm__steps {
  display: grid;
  grid-template-columns: repeat(var(--dm-steps, 16), 1.6rem);
  gap: 3px;
}

.dm__step {
  height: 1.6rem;
  border: 1px solid var(--gb-rule);
  border-radius: 5px;
  background: transparent;
  cursor: pointer;
  padding: 0;
}

/* the first step of each beat is marked, and of each bar more strongly */
.dm__step.is-beat {
  border-color: color-mix(in srgb, var(--gb-accent) 40%, var(--gb-rule));
}

.dm__step.is-bar {
  border-left-width: 3px;
  border-left-color: var(--gb-accent);
}

.dm__step.is-on {
  background: color-mix(in srgb, var(--gb-accent) 55%, transparent);
  border-color: var(--gb-accent);
}

.dm__step.is-accent {
  background: var(--gb-accent);
}

.dm__step.is-now {
  box-shadow: 0 0 0 2px var(--gb-ink) inset;
}

/* the chosen drum's knobs, in a band over the grid */

.dm__knobs-title {
  display: flex;
  flex: none;
  align-items: center;
  gap: 6px;
  min-width: 9rem;
  margin: 0;
  font-family: var(--gb-serif);
  font-size: 1.05rem;
  font-weight: 700;
}

.dm__name-input {
  width: 11rem;
}

.dm__kits {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.dm__kits li {
  display: flex;
  align-items: center;
  border: 1px solid var(--gb-rule);
  border-radius: 999px;
}

.dm__kit {
  padding: 3px 4px 3px 12px;
  border: none;
  background: transparent;
  color: var(--gb-ink);
  font: inherit;
  font-size: 0.86rem;
  cursor: pointer;
}

.dm__kit-x {
  display: grid;
  place-items: center;
  padding: 3px 8px 3px 2px;
  border: none;
  background: transparent;
  color: var(--gb-muted);
  cursor: pointer;
}

.dm__kits li:hover {
  border-color: var(--gb-accent);
}

.dm__counting {
  align-self: center;
  font-weight: 700;
  color: var(--gb-accent);
  font-variant-numeric: lining-nums;
}

.dm__bars-label {
  align-self: center;
  font-size: 0.84rem;
  color: var(--gb-muted);
  font-variant-numeric: lining-nums;
}

.dm__bars {
  display: flex;
  gap: 6px;
}

.dm__toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.9rem;
  cursor: pointer;
}

.gb-btn.is-armed {
  border-color: var(--gb-bad);
  color: var(--gb-bad);
}

.dm__key {
  margin-left: auto;
  flex: none;
  padding: 1px 5px;
  border: 1px solid var(--gb-rule);
  border-radius: 4px;
  font-family: var(--gb-sans);
  font-size: 0.68rem;
  color: var(--gb-muted);
}

.dm__knob-actions {
  display: flex;
  gap: 8px;
}

/* A child's finger is wider than a mouse pointer: on a narrow screen the
   steps grow and the grid scrolls sideways, instead of staying tiny. */
@media (max-width: 760px) {
  .dm__steps {
    grid-template-columns: repeat(var(--dm-steps, 16), 2.1rem);
  }

  .dm__step {
    height: 2rem;
  }

  .dm__ticks {
    grid-template-columns: 11.5rem 6.6rem repeat(var(--dm-steps, 16), 2.1rem);
  }
}
</style>
