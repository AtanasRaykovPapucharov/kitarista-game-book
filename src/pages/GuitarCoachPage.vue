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

      <!-- any chord the reader wants, listened to note by note -->
      <section v-if="freeMode" class="gb-coach__current">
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
          <li>
            <button type="button" class="gb-coach__item" @click="open('any')">
              <q-icon name="tune" size="24px" />
              <span class="gb-coach__text">
                <span class="gb-coach__name">{{ t('coach.anyChord') }}</span>
                <span class="gb-coach__meta">{{ t('coach.anyChordLead') }}</span>
              </span>
            </button>
          </li>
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
        </ul>
      </section>
    </div>
  </q-page>
</template>

<style scoped>
.gb-coach__picker {
  margin-bottom: 14px;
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
