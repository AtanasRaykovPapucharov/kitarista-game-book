<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuasar } from 'quasar'
import { useRoute, useRouter } from 'vue-router'
import { useGameStore } from 'src/stores/game-store'
import { useStory } from 'src/game/useStory'
import TestPanel from 'src/components/game/TestPanel.vue'
import RollPanel from 'src/components/game/RollPanel.vue'
import DuelPanel from 'src/components/game/DuelPanel.vue'
import ChoiceList from 'src/components/game/ChoiceList.vue'
import FirstTime from 'src/components/game/FirstTime.vue'
import TurnToButton from 'src/components/game/TurnToButton.vue'
import StatChanges from 'src/components/game/StatChanges.vue'
import AdventureSheet from 'src/components/game/AdventureSheet.vue'
import EndingPanel from 'src/components/game/EndingPanel.vue'
import LessonPanel from 'src/components/game/LessonPanel.vue'
import SongComposer from 'src/components/game/SongComposer.vue'
import SongCard from 'src/components/game/SongCard.vue'
import { narrator, readingIndex, speak, setReader, stop as stopNarrator } from 'src/game/narrator'
import SectionIllustration from 'src/components/game/SectionIllustration.vue'
import MissionCard from 'src/components/game/MissionCard.vue'
import MissionResult from 'src/components/game/MissionResult.vue'
import {
  SECTION_ILLUSTRATIONS,
  ILLUSTRATIONS_AT_END,
  SECTION_VIDEOS,
} from 'src/story/illustrations'
import SectionVideo from 'src/components/game/SectionVideo.vue'
import { SECTIONS, sectionNumber } from 'src/story/book'
import { darkStep, hiddenChoice, meets } from 'src/game/engine'
import { ensureStory } from 'src/story/content'
import { ENDINGS, DARKNESS_MAX } from 'src/story/book'
import { useSettingsStore } from 'src/stores/settings-store'
import { useReaderStore } from 'src/stores/reader-store'
import { cues } from 'src/game/sound'

const { t } = useI18n()
const $q = useQuasar()
const router = useRouter()
const route = useRoute()
const game = useGameStore()
const { ready, title, paragraphs, choiceText } = useStory()
const settings = useSettingsStore()
const reader = useReaderStore()

/* What the narrator reads: the title, the text, then (optionally) the choices. */
function narration() {
  const s = save.value
  if (!s) return []
  const out = [title(key.value, s), ...paragraphs(key.value, s)]
  if (narrator.choices && game.choices.length) {
    out.push(t('narrator.choicesIntro'), ...game.choices.map((c) => choiceText(key.value, c.id)))
  }
  return out
}
const illustration = computed(() => SECTION_ILLUSTRATIONS[key.value] ?? null)
/* A film takes the picture's place: only one chapter has one. */
const film = computed(() => (revisiting.value ? null : (SECTION_VIDEOS[key.value] ?? null)))
const illustrationAtEnd = computed(() => ILLUSTRATIONS_AT_END.includes(key.value))

/* The page itself shows how much of you belongs to the voice: the edges
   darken as Darkness grows, and at 6+ they slowly breathe. Endings set a mood. */
const darkness = computed(() => (save.value?.stats.darkness ?? 0) / DARKNESS_MAX)
const pageClass = computed(() => ({
  'is-haunted': (save.value?.stats.darkness ?? 0) >= 6,
  [`ending-${ENDINGS[save.value?.endingId]?.tone}`]: save.value?.status === 'ended',
  [`ending-${save.value?.endingId}`]: save.value?.status === 'ended',
}))

// readingIndex 0 is the title; paragraphs start at 1
const readingParagraph = computed(() => readingIndex.value - 1)

// the story text is a separate download; start it as soon as the book opens
watchEffect(() => ensureStory(settings.locale, reader.grammar))

const save = computed(() => game.save)

/* Looking back: /play?read=<section> shows a chapter already read.
   Nothing can be changed there – the buttons below are disabled. */
const revisiting = computed(() => {
  const k = route.query.read
  return typeof k === 'string' && k !== save.value?.section && save.value?.trail?.includes(k)
    ? k
    : null
})
const key = computed(() => revisiting.value ?? save.value?.section)
const section = computed(() =>
  revisiting.value ? (SECTIONS[revisiting.value] ?? {}) : (game.section ?? {}),
)
const backToNow = () => router.replace({ path: '/play' })
const shownNumber = computed(() => sectionNumber(key.value))
/* The ladder of the Dark, as the reader sees it: a way that is no longer
   there, and from six on a line in each scene that is not the reader's. */
const step = computed(() => (revisiting.value ? 0 : darkStep(save.value ?? {})))
/* A reader who has finished the book once carries something back: in a few
   scenes they remember what happened here – and the memory is a warning. */
const memory = computed(() =>
  !revisiting.value && save.value?.flags?.second_reading && section.value.memory
    ? t(`memories.${section.value.memory}`)
    : null,
)

const VOICE_LINES = 8
const voiceLine = computed(() => {
  if (step.value < 2 || !key.value) return null
  let h = 0
  for (const ch of key.value) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return t(`darkLadder.lines.${h % VOICE_LINES}`)
})
// true only when the voice really took a way here, not when a condition did
const wayHidden = computed(() => {
  if (step.value < 1 || !save.value) return false
  const open = (section.value.choices ?? []).filter((c) => meets(save.value, c.requires))
  return !!hiddenChoice(save.value, open)
})
// when looking back, the buttons belong to that chapter, not to the current one
const shownChoices = computed(() =>
  revisiting.value ? (section.value.choices ?? []) : game.choices,
)
// a way the reader can see but has not earned: shown, with the reason
const shownClosed = computed(() => (revisiting.value ? [] : game.closedChoices))
const hasChallenge = computed(
  () => !!(section.value.test || section.value.roll || section.value.duel || section.value.lesson),
)
const sheetOpen = ref(false)
const titleEl = ref(null)
const wide = computed(() => $q.screen.gt.sm)

// no adventure (or it was abandoned from the sheet) → create a hero first
watch(
  save,
  (s) => {
    if (!s) router.replace({ name: 'hero' })
  },
  { immediate: true },
)

// a new section is a new page of the book
watch(
  () => save.value?.visit,
  async (visit, old) => {
    if (old === undefined) return
    stopNarrator()
    cues.page()
    sheetOpen.value = false
    window.scrollTo({ top: 0 })
    await nextTick()
    titleEl.value?.focus({ preventScroll: true })
    // the click that turned the page counts as permission to speak
    if (narrator.auto) setTimeout(() => speak(narration(), settings.locale), 450)
  },
)

watch(
  () => settings.locale,
  () => stopNarrator(),
)
// the header's narrator controls read this section
onMounted(() => setReader(narration))
onBeforeUnmount(() => {
  setReader(null)
  stopNarrator()
})
</script>

<template>
  <q-page v-if="save" class="gb gb-play" :class="pageClass" :style="{ '--darkness': darkness }">
    <div class="gb-play__grid">
      <article :key="save.visit" class="gb-reading">
        <MissionResult />
        <header class="gb-section-head">
          <p class="gb-section-num" aria-hidden="true">{{ shownNumber }}</p>
          <h1 ref="titleEl" class="gb-section-title" tabindex="-1">
            <span class="sr-only">{{ t('play.sectionLabel', { number: shownNumber }) }}. </span>
            {{ title(key, save) }}
          </h1>
        </header>

        <p v-if="!ready" class="gb-note" role="status">{{ t('play.loadingText') }}</p>

        <p v-if="revisiting" class="gb-revisit" role="status">
          {{ t('play.revisiting', { n: sectionNumber(revisiting) }) }}
          <button type="button" class="gb-link" @click="backToNow">
            {{ t('play.backToNow') }}
          </button>
        </p>

        <SectionVideo v-if="film" :key="film" :name="film" />

        <SectionIllustration
          v-if="illustration && !illustrationAtEnd && !film"
          :key="illustration"
          :name="illustration"
        />

        <p v-if="memory" class="gb-memory"><q-icon name="history" size="16px" /> {{ memory }}</p>
        <p v-if="voiceLine" class="gb-voice-line">
          <q-icon name="hearing" size="16px" /> {{ voiceLine }}
        </p>
        <div class="gb-story" :class="{ 'gb-story--prologue': key === 'prologue' }">
          <p
            v-for="(p, i) in paragraphs(key, save)"
            :key="i"
            :class="{ 'is-reading': readingParagraph === i }"
          >
            {{ p }}
          </p>
        </div>

        <StatChanges
          v-if="!hasChallenge && !revisiting"
          :changes="save.lastChanges ?? []"
          class="gb-entry-changes"
        />

        <div :inert="revisiting ? true : undefined" :class="{ 'gb-readonly': revisiting }">
          <!-- the book explaining itself, once, beside the thing it is about -->
          <FirstTime
            v-if="!revisiting"
            :song-pending="game.songPending"
            :choices="shownChoices.length"
          />

          <TestPanel v-if="section.test && !revisiting" :test="section.test" />
          <RollPanel v-else-if="section.roll && !revisiting" :roll="section.roll" />
          <DuelPanel v-else-if="section.duel && !revisiting" />
          <LessonPanel v-else-if="section.lesson && !revisiting" :lesson="section.lesson" />

          <!-- this chapter's own mission; only hidden when the notice above is
               about the very same mission -->
          <MissionCard
            v-if="section.mission && !revisiting && !game.missionNews.includes(section.mission)"
            :id="section.mission"
          />

          <SongComposer v-if="game.songPending && !revisiting" />
          <SongCard
            v-else-if="section.showSong && !revisiting && game.song.verses.length"
            :song="game.song"
          />

          <p v-if="wayHidden" class="gb-way-hidden">
            <q-icon name="visibility_off" size="16px" /> {{ t('darkLadder.hides') }}
          </p>
          <ChoiceList
            v-if="shownChoices.length || shownClosed.length"
            :section="key"
            :choices="shownChoices"
            :closed="shownClosed"
            @choose="game.choose"
          />
          <TurnToButton
            v-else-if="section.next && !hasChallenge"
            :to="section.next"
            class="gb-next"
            @go="game.continueOn()"
          />
        </div>

        <EndingPanel v-if="section.ending && !revisiting" />

        <SectionIllustration
          v-if="illustration && illustrationAtEnd"
          :key="`end-${illustration}`"
          :name="illustration"
          class="gb-illustration--end"
        />
      </article>

      <AdventureSheet v-if="wide" sticky class="gb-play__sheet" />
    </div>

    <template v-if="!wide">
      <q-page-sticky position="bottom-right" :offset="[16, 16]">
        <q-btn
          fab
          unelevated
          color="primary"
          icon="assignment"
          :aria-label="t('play.openSheet')"
          @click="sheetOpen = true"
        />
      </q-page-sticky>
      <q-dialog v-model="sheetOpen" position="bottom">
        <q-card class="gb gb-sheet-dialog">
          <q-card-section>
            <AdventureSheet />
          </q-card-section>
          <q-card-actions align="right">
            <q-btn v-close-popup flat no-caps :label="t('common.close')" />
          </q-card-actions>
        </q-card>
      </q-dialog>
    </template>
  </q-page>
</template>
