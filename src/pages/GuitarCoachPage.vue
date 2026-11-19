<script setup>
// dates read as they do in each language
const DATE_TAG = { bg: 'bg-BG', 'en-US': 'en-GB' }
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useSettingsStore } from 'src/stores/settings-store'
import { useGameStore } from 'src/stores/game-store'
import { EXERCISES, EXERCISE_IDS } from 'src/story/exercises'
import PlayAlong from 'src/components/music/PlayAlong.vue'
import chords from 'src/helpers/chords'
import { SCALES } from 'src/components/music/toneAnalysis'

/* "Play with me": exercises on the real guitar, through the microphone.
   Open from a book mission (?ex=<id>) or on its own. */
const { t } = useI18n()
const settings = useSettingsStore()
const route = useRoute()
const router = useRouter()
const game = useGameStore()

const current = computed(() => (EXERCISES[route.query.ex] ? route.query.ex : null))

/* ---------- any chord at all ----------
   The prepared exercises cover the chords the book teaches. This one takes
   any chord from the same database the Chords tool uses and listens for it
   note by note, exactly like "The C major chord". */
const OPEN = [64, 59, 55, 50, 45, 40] // string 1 (high E) … 6 (low E)
const ROOTS = ['A', 'Adiez', 'B', 'C', 'Cdiez', 'D', 'Ddiez', 'E', 'F', 'Fdiez', 'G', 'Gdiez']
const ROOT_PC = {
  C: 0,
  Cdiez: 1,
  D: 2,
  Ddiez: 3,
  E: 4,
  F: 5,
  Fdiez: 6,
  G: 7,
  Gdiez: 8,
  A: 9,
  Adiez: 10,
  B: 11,
}
const KINDS = [
  '',
  'm',
  '7',
  'm7',
  'maj7',
  '6',
  'm6',
  '9',
  'add9',
  'sus2',
  'sus4',
  '7sus4',
  '5',
  'dim',
  'dim7',
  'aug',
  'm7b5',
]
const pretty = (root) => root.replace('diez', '♯')

const freeMode = computed(() => route.query.ex === 'any')
const root = ref('C')
const kind = ref('')
const chordName = computed(() => root.value + kind.value)
const voicings = computed(() => chords[chordName.value] ?? [])
const voicing = ref(0)

/** A voicing becomes steps the listener can follow: low string first. */
const chordSteps = computed(() => {
  const v = voicings.value[Math.min(voicing.value, voicings.value.length - 1)]
  if (!v) return []
  return v.points
    .filter((p) => p.fret !== null)
    .map((p) => {
      // a note sounds at firstFret + fret; an open string stays open
      const fret = v.firstFret ? (p.fret ? v.firstFret + p.fret : 0) : p.fret
      return { string: p.string, fret, midi: OPEN[p.string - 1] + fret }
    })
    .sort((a, b) => b.string - a.string)
})

watch([root, kind], () => (voicing.value = 0))

/* ---------- one interval, twice ----------
   An interval is two notes, so it is practised as four: up, then down, so the
   ear hears the distance in both directions. Both notes stay under one hand.
   The second note is placed on the next string when it is out of reach, the
   way it is actually fingered. */
const INTERVALS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]

const intervalMode = computed(() => route.query.ex === 'interval')
const ivRoot = ref('E')
const ivSize = ref(7)
const ivBoth = ref(true) // play it back down as well

const intervalSteps = computed(() => {
  const rootPc = ROOT_PC[ivRoot.value]
  // the root low on the neck, so there is room above it for the interval
  let string = 6
  let fret = (rootPc - OPEN[5] + 120) % 12
  if (fret > 7) {
    string = 5
    fret = (rootPc - OPEN[4] + 120) % 12
  }
  const low = { string, fret, midi: OPEN[string - 1] + fret }
  const want = low.midi + ivSize.value

  // the same string if the hand reaches, otherwise the next one up
  let high = null
  for (let st = string; st >= 1; st--) {
    const f = want - OPEN[st - 1]
    if (f >= 0 && f <= fret + 5) {
      high = { string: st, fret: f, midi: want }
      break
    }
  }
  if (!high) return []
  return ivBoth.value ? [low, high, low] : [low, high]
})

/* ---------- a scale, in one position ----------
   A chord has a shape; a scale has to be laid out. This walks it upward from
   the root on the lowest string that can hold it, moving to the next string
   whenever the next note would stretch the hand too far – which is how the
   scale is actually practised. */
const SCALE_SPAN = 4 // frets the hand covers without moving

const scaleMode = computed(() => route.query.ex === 'scale')
const scaleRoot = ref('A')
const scaleKey = ref('minorPentatonic')
const octaves = ref(1)
const scales = SCALES

const scaleSteps = computed(() => {
  const scale = scales.find((s) => s.key === scaleKey.value) ?? scales[0]
  const rootPc = ROOT_PC[scaleRoot.value]
  // the root low on the neck: string 6, then 5, so the scale starts in reach
  let string = 6
  let fret = (rootPc - OPEN[5] + 120) % 12
  if (fret > 5) {
    string = 5
    fret = (rootPc - OPEN[4] + 120) % 12
  }
  const home = fret // the hand stays around here
  const out = []
  const total = scale.iv.length * octaves.value + 1 // ends on the root again

  for (let i = 0; i < total; i++) {
    const step = scale.iv[i % scale.iv.length] + 12 * Math.floor(i / scale.iv.length)
    const want = OPEN[5] + ((rootPc - OPEN[5] + 120) % 12) + step
    // the first string, from the current one upward, that reaches it in the box
    let placed = null
    for (let st = string; st >= 1; st--) {
      const f = want - OPEN[st - 1]
      if (f >= Math.max(0, home - 1) && f <= home + SCALE_SPAN) {
        placed = { string: st, fret: f }
        break
      }
    }
    if (!placed) continue // out of the box: skipped rather than made unplayable
    string = placed.string
    out.push({
      string: placed.string,
      fret: placed.fret,
      midi: OPEN[placed.string - 1] + placed.fret,
    })
  }
  return out
})
const played = computed(() => game.profile.realPlayed ?? {})
const date = (iso) => new Date(iso).toLocaleDateString(DATE_TAG[settings.locale] ?? settings.locale)

function open(id) {
  router.replace({ query: { ex: id } })
}

/** The one after this, wrapping round to the first. */
function openNext() {
  const i = EXERCISE_IDS.indexOf(current.value)
  open(EXERCISE_IDS[(i + 1) % EXERCISE_IDS.length])
}

function done(run) {
  game.recordRealPlay(current.value, run)
}
</script>

<template>
  <q-page class="gb gb-coach">
    <div class="gb-narrow">
      <h1 class="gb-page-title">{{ t('coach.title') }}</h1>
      <p class="gb-lead">{{ t('coach.lead') }}</p>

      <!-- one interval: the distance between two notes, heard both ways -->
      <section v-if="intervalMode" class="gb-coach__current">
        <div class="gb-coach__head">
          <h2 class="gb-subtitle">{{ t('coach.anyInterval') }}</h2>
          <button type="button" class="gb-link" @click="router.replace({ query: {} })">
            {{ t('coach.all') }}
          </button>
        </div>

        <div class="gb-panel gb-coach__picker">
          <label class="gb-control">
            <span>{{ t('coach.fromNote') }}</span>
            <select v-model="ivRoot" class="gb-select">
              <option v-for="r in ROOTS" :key="r" :value="r">{{ pretty(r) }}</option>
            </select>
          </label>
          <label class="gb-control">
            <span>{{ t('nav.intervals') }}</span>
            <select v-model.number="ivSize" class="gb-select">
              <option v-for="n in INTERVALS" :key="n" :value="n">
                {{ t(`tones.intervals.s${n}`) }}
              </option>
            </select>
          </label>
          <label class="nb-toggle gb-coach__back">
            <input v-model="ivBoth" type="checkbox" />
            {{ t('coach.andBack') }}
          </label>
          <p class="gb-coach__chord">
            <strong>{{ t(`tones.intervals.s${ivSize}`) }}</strong>
            <span>{{ t('coach.semitones', { n: ivSize }) }}</span>
          </p>
        </div>

        <PlayAlong
          v-if="intervalSteps.length"
          id="fifth"
          :key="`${ivRoot}-${ivSize}-${ivBoth}`"
          :steps="intervalSteps"
          @next="router.replace({ query: {} })"
        />
      </section>

      <!-- a scale in one position, walked note by note -->
      <section v-else-if="scaleMode" class="gb-coach__current">
        <div class="gb-coach__head">
          <h2 class="gb-subtitle">{{ t('coach.anyScale') }}</h2>
          <button type="button" class="gb-link" @click="router.replace({ query: {} })">
            {{ t('coach.all') }}
          </button>
        </div>

        <div class="gb-panel gb-coach__picker">
          <label class="gb-control">
            <span>{{ t('composer.key') }}</span>
            <select v-model="scaleRoot" class="gb-select">
              <option v-for="r in ROOTS" :key="r" :value="r">{{ pretty(r) }}</option>
            </select>
          </label>
          <label class="gb-control">
            <span>{{ t('composer.scale') }}</span>
            <select v-model="scaleKey" class="gb-select">
              <option v-for="sc in scales" :key="sc.key" :value="sc.key">
                {{ t(`tones.scales.${sc.key}`) }}
              </option>
            </select>
          </label>
          <label class="gb-control">
            <span>{{ t('notebox.octaves') }}</span>
            <select v-model.number="octaves" class="gb-select">
              <option :value="1">1</option>
              <option :value="2">2</option>
            </select>
          </label>
          <p class="gb-coach__chord">
            <strong>{{ pretty(scaleRoot) }} {{ t(`tones.scales.${scaleKey}`) }}</strong>
            <span>{{ t('coach.notes', { n: scaleSteps.length }) }}</span>
          </p>
        </div>

        <PlayAlong
          v-if="scaleSteps.length"
          id="pentatonic"
          :key="`${scaleRoot}-${scaleKey}-${octaves}`"
          :steps="scaleSteps"
          @next="router.replace({ query: {} })"
        />
      </section>

      <!-- any chord the reader wants, listened to note by note -->
      <section v-else-if="freeMode" class="gb-coach__current">
        <div class="gb-coach__head">
          <h2 class="gb-subtitle">{{ t('coach.anyChord') }}</h2>
          <button type="button" class="gb-link" @click="router.replace({ query: {} })">
            {{ t('coach.all') }}
          </button>
        </div>

        <div class="gb-panel gb-coach__picker">
          <label class="gb-control">
            <span>{{ t('composer.key') }}</span>
            <select v-model="root" class="gb-select">
              <option v-for="r in ROOTS" :key="r" :value="r">{{ pretty(r) }}</option>
            </select>
          </label>
          <label class="gb-control">
            <span>{{ t('coach.chordKind') }}</span>
            <select v-model="kind" class="gb-select">
              <option v-for="k in KINDS" :key="k" :value="k">{{ k || 'dur' }}</option>
            </select>
          </label>
          <label v-if="voicings.length > 1" class="gb-control">
            <span>{{ t('coach.voicing') }}</span>
            <select v-model.number="voicing" class="gb-select">
              <option v-for="(v, i) in voicings" :key="i" :value="i">
                {{ t('coach.voicingN', { n: i + 1 }) }}
              </option>
            </select>
          </label>
          <p class="gb-coach__chord">
            <strong>{{ pretty(root) }}{{ kind }}</strong>
            <span v-if="chordSteps.length">{{ t('coach.notes', { n: chordSteps.length }) }}</span>
            <span v-else>{{ t('coach.noShape') }}</span>
          </p>
        </div>

        <PlayAlong
          v-if="chordSteps.length"
          id="chord_c"
          :key="`${chordName}-${voicing}`"
          :steps="chordSteps"
          @next="router.replace({ query: {} })"
        />
      </section>

      <section v-else-if="current" class="gb-coach__current">
        <div class="gb-coach__head">
          <h2 class="gb-subtitle">{{ t(`missions.list.${current}.title`) }}</h2>
          <button type="button" class="gb-link" @click="router.replace({ query: {} })">
            {{ t('coach.all') }}
          </button>
        </div>
        <PlayAlong :id="current" :key="current" @done="done" @next="openNext" />
      </section>

      <section v-else>
        <h2 class="gb-subtitle">{{ t('coach.choose') }}</h2>
        <ul class="gb-coach__list">
          <li v-for="id in EXERCISE_IDS" :key="id">
            <button
              type="button"
              class="gb-coach__item"
              :class="{ 'is-done': played[id] }"
              @click="open(id)"
            >
              <q-icon :name="played[id] ? 'check_circle' : EXERCISES[id].icon" size="24px" />
              <span class="gb-coach__text">
                <span class="gb-coach__name">{{ t(`missions.list.${id}.title`) }}</span>
                <span class="gb-coach__meta">
                  {{ t('coach.notes', { n: EXERCISES[id].steps.length }) }}
                  <template v-if="played[id]">
                    · {{ t('coach.playedOn', { date: date(played[id]) }) }}</template
                  >
                </span>
              </span>
            </button>
          </li>
          <li class="gb-coach__divider">
            <span>{{ t('coach.yourOwn') }}</span>
          </li>
          <li>
            <button
              type="button"
              class="gb-coach__item gb-coach__item--free"
              @click="open('interval')"
            >
              <q-icon name="straighten" size="24px" />
              <span class="gb-coach__text">
                <span class="gb-coach__name">{{ t('coach.anyInterval') }}</span>
                <span class="gb-coach__meta">{{ t('coach.anyIntervalLead') }}</span>
              </span>
            </button>
          </li>
          <li>
            <button
              type="button"
              class="gb-coach__item gb-coach__item--free"
              @click="open('scale')"
            >
              <q-icon name="stairs" size="24px" />
              <span class="gb-coach__text">
                <span class="gb-coach__name">{{ t('coach.anyScale') }}</span>
                <span class="gb-coach__meta">{{ t('coach.anyScaleLead') }}</span>
              </span>
            </button>
          </li>
          <li>
            <button type="button" class="gb-coach__item gb-coach__item--free" @click="open('any')">
              <q-icon name="tune" size="24px" />
              <span class="gb-coach__text">
                <span class="gb-coach__name">{{ t('coach.anyChord') }}</span>
                <span class="gb-coach__meta">{{ t('coach.anyChordLead') }}</span>
              </span>
            </button>
          </li>
        </ul>
      </section>
    </div>
  </q-page>
</template>

<style scoped>
.gb-coach__picker {
  margin-bottom: 14px;
}

.gb-coach__back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.9rem;
  cursor: pointer;
}

.gb-coach__chord {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin: 0;
}

.gb-coach__chord strong {
  font-family: var(--gb-serif);
  font-size: 1.4rem;
}

.gb-coach__chord span {
  color: var(--gb-muted);
  font-size: 0.88rem;
}

.gb-coach__head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.gb-coach__list {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.gb-coach__item {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  padding: 12px 16px;
  border: 1.5px solid var(--gb-rule);
  border-radius: 14px;
  background: transparent;
  color: var(--gb-ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.gb-coach__item:hover,
.gb-coach__item:focus-visible {
  border-color: var(--gb-accent);
  outline: none;
}

/* The book's lessons are a path; these three are a workshop. A dashed edge
   and the warm accent say "choose for yourself" without another word. */
.gb-coach__divider {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 18px 0 6px;
  color: var(--gb-muted);
  font-size: 0.78rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.gb-coach__divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: var(--gb-rule);
}

.gb-coach__item--free {
  border-style: dashed;
  background: color-mix(in srgb, var(--gb-warm) 6%, transparent);
}

.gb-coach__item--free .q-icon {
  color: var(--gb-warm);
}

.gb-coach__item--free:hover,
.gb-coach__item--free:focus-visible {
  border-color: var(--gb-warm);
  background: color-mix(in srgb, var(--gb-warm) 12%, transparent);
}

.gb-coach__item--free .gb-coach__name {
  font-family: var(--gb-serif);
  font-size: 1.08rem;
}

.gb-coach__item.is-done {
  border-color: color-mix(in srgb, var(--gb-good) 60%, var(--gb-rule));
}

.gb-coach__item.is-done .q-icon {
  color: var(--gb-good);
}

.gb-coach__text {
  display: flex;
  flex-direction: column;
}

.gb-coach__name {
  font-family: var(--gb-serif);
  font-size: 1.1rem;
  font-weight: 700;
}

.gb-coach__meta {
  font-size: 0.88rem;
  color: var(--gb-muted);
}
</style>
