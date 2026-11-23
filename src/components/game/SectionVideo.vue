<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { SECTION_VIDEO_URLS, SECTION_VIDEO_POSTERS } from 'src/story/illustrations'
import { soundOn, volume } from 'src/game/sound'

/*
  A moving illustration, for the one chapter where the reader meets the Dark.

  It runs quietly and by itself – muted, looped, no controls – because a
  picture that demands a click is not an illustration. The sound is the
  reader's own choice: a button turns it on, and it follows the app's volume
  and the mute switch, so a child reading in bed is never startled.

  Whoever asked their system for less movement gets the still frame instead,
  and can start it if they want to.
*/
const props = defineProps({
  name: { type: String, required: true },
})

const { t } = useI18n()

const src = computed(() => SECTION_VIDEO_URLS[props.name] ?? '')
const poster = computed(() => SECTION_VIDEO_POSTERS[props.name] ?? '')

const stillOnly =
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true

const el = ref(null)
const hearing = ref(false)
const playing = ref(!stillOnly)

function toggleSoundOnVideo() {
  const video = el.value
  if (!video) return
  hearing.value = !hearing.value
  video.muted = !hearing.value
  if (hearing.value) {
    video.volume = soundOn.value ? volume.value : 0
    video.currentTime = 0
    video.play().catch(() => {})
    playing.value = true
  }
}

function togglePlay() {
  const video = el.value
  if (!video) return
  if (video.paused) {
    video.play().catch(() => {})
    playing.value = true
  } else {
    video.pause()
    playing.value = false
  }
}

// the app's own volume and mute reach the video while it is heard
watch([volume, soundOn], ([v, on]) => {
  if (el.value && hearing.value) el.value.volume = on ? v : 0
})

onBeforeUnmount(() => {
  el.value?.pause()
})
</script>

<template>
  <figure v-if="src" class="gb-illustration section-video">
    <video
      ref="el"
      class="section-video__film"
      :src="src"
      :poster="poster"
      :autoplay="!stillOnly"
      :aria-label="t(`videos.${name}.alt`)"
      muted
      loop
      playsinline
      preload="metadata"
    />

    <div class="section-video__tools">
      <button
        type="button"
        class="gb-btn gb-btn--small"
        :aria-pressed="hearing"
        @click="toggleSoundOnVideo"
      >
        <q-icon :name="hearing ? 'volume_up' : 'volume_off'" size="17px" class="q-mr-xs" />
        {{ hearing ? t('videos.silence') : t('videos.listen') }}
      </button>
      <button
        type="button"
        class="gb-btn gb-btn--small"
        :aria-label="playing ? t('videos.pause') : t('videos.play')"
        :title="playing ? t('videos.pause') : t('videos.play')"
        @click="togglePlay"
      >
        <q-icon :name="playing ? 'pause' : 'play_arrow'" size="17px" />
      </button>
    </div>

    <figcaption class="gb-illustration__caption">{{ t(`videos.${name}.caption`) }}</figcaption>
  </figure>
</template>

<style scoped>
.section-video {
  position: relative;
  margin: 0 0 28px;
}

.section-video__film {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 14px;
  /* the vortex is almost black at its edges: a ring keeps it off the page */
  box-shadow:
    0 0 0 1px var(--gb-rule),
    0 14px 34px rgb(5 6 20 / 45%);
}

.section-video__tools {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}

@media (max-width: 700px) {
  .section-video__tools {
    flex-wrap: wrap;
  }
}
</style>
