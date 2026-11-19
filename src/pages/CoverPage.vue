<script setup>
import StarTwinkle from 'src/components/StarTwinkle.vue'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuasar } from 'quasar'
import { useRouter } from 'vue-router'
import { useAuthStore } from 'src/stores/auth-store'
import { useGameStore } from 'src/stores/game-store'
import { useStory } from 'src/game/useStory'
import { ENDINGS, SECTION_COUNT } from 'src/story/book'

/** However many endings the book has; the cover must never state its own. */
const ENDING_COUNT = Object.keys(ENDINGS).length

const { t, locale } = useI18n()
const $q = useQuasar()
const router = useRouter()
const auth = useAuthStore()
const game = useGameStore()
const { content, pitch } = useStory()

const found = computed(() => Object.keys(game.profile.endings).length)
const inProgress = computed(() => game.save?.status === 'playing')

function startOver() {
  if (!inProgress.value) {
    game.abandon()
    router.push({ name: 'hero' })
    return
  }
  $q.dialog({
    title: t('play.abandonTitle'),
    message: t('play.abandonBody'),
    cancel: { label: t('common.cancel'), flat: true, noCaps: true },
    ok: { label: t('cover.newGame'), color: 'primary', noCaps: true, unelevated: true },
  }).onOk(() => {
    game.abandon()
    router.push({ name: 'hero' })
  })
}
const parts = computed(
  () => content.value.bylineParts ?? { before: content.value.byline, link: '', after: '' },
)
</script>

<template>
  <q-page class="gb gb-cover">
    <!-- the stars are for the night sky only -->
    <StarTwinkle v-if="$q.dark.isActive" />
    <div class="gb-cover__inner">
      <p class="gb-cover__kind">{{ t('cover.kind') }}</p>
      <h1 class="gb-cover__title">{{ content.title }}</h1>
      <!-- the credit stays; the story itself is offered on the creators' page -->
      <p class="gb-cover__byline">{{ parts.before }}{{ parts.link }}{{ parts.after }}</p>
      <p class="gb-cover__pitch">{{ pitch() }}</p>
      <p class="gb-cover__meta">
        {{ t('cover.sections', { count: SECTION_COUNT, endings: ENDING_COUNT }) }}
      </p>

      <div class="gb-cover__actions">
        <template v-if="auth.isLoggedIn">
          <router-link v-if="inProgress" :to="{ name: 'play' }" class="gb-btn gb-btn--primary">
            {{ t('cover.continue', { number: game.sectionNumber }) }}
          </router-link>
          <button v-if="inProgress" type="button" class="gb-btn" @click="startOver">
            {{ t('cover.newGame') }}
          </button>
          <button v-else type="button" class="gb-btn gb-btn--primary" @click="startOver">
            {{ t('cover.start') }}
          </button>
        </template>
        <template v-else>
          <router-link :to="{ name: 'login' }" class="gb-btn gb-btn--primary">{{
            t('cover.login')
          }}</router-link>
          <router-link :to="{ name: 'register' }" class="gb-btn">{{
            t('cover.register')
          }}</router-link>
        </template>
        <router-link :to="{ name: 'rules' }" class="gb-link">{{ t('nav.rules') }}</router-link>
      </div>

      <p v-if="auth.isLoggedIn" class="gb-cover__status">
        {{ t('cover.endingsFound', { found, total: ENDING_COUNT }) }}
        <template v-if="inProgress">
          <br />{{
            t('cover.lastPlayed', {
              date: new Date(game.save.updatedAt).toLocaleDateString(locale),
            })
          }}
        </template>
      </p>
    </div>
  </q-page>
</template>

<style scoped>
/* Two covers: the night the story begins in, and – in light mode – the
   morning after it, so the page belongs to the theme the reader chose.
   Each carries its own colours, because one is light on dark and the
   other dark on light. */
.q-page.gb-cover {
  --gb-paper: #0a0b20;
  --gb-ink: #f1effa;
  --gb-muted: #b9bad8;
  --gb-accent: #8fdcef;
  --gb-hover: rgba(255, 255, 255, 0.08);
  --gb-rule: rgba(255, 255, 255, 0.18);

  color: var(--gb-ink);
  background-color: var(--gb-paper);
  background-image:
    linear-gradient(
      90deg,
      rgba(8, 9, 26, 0.88) 0%,
      rgba(8, 9, 26, 0.6) 48%,
      rgba(8, 9, 26, 0.1) 100%
    ),
    url('../assets/images/cover-space.webp');
  background-size: cover;
  background-position: 70% center;
  background-repeat: no-repeat;
}

/* daylight: the same sky after sunrise, with the ink dark again */
.body--light .q-page.gb-cover {
  --gb-paper: #f4f2ee;
  --gb-ink: #1f2347;
  --gb-muted: #5a608a;
  --gb-accent: #0a6c80;
  --gb-hover: rgba(31, 35, 71, 0.07);
  --gb-rule: rgba(31, 35, 71, 0.18);

  background-image:
    /* a little extra light where the title sits, so dark ink stays dark */
    radial-gradient(120% 90% at 18% 22%, rgba(252, 250, 246, 0.72) 0%, rgba(252, 250, 246, 0) 62%),
    linear-gradient(
      90deg,
      rgba(249, 247, 242, 0.7) 0%,
      rgba(249, 247, 242, 0.34) 46%,
      rgba(249, 247, 242, 0) 100%
    ),
    url('../assets/images/cover-day.webp');
  background-position: 68% center;
}

@media (max-width: 1200px) {
  .q-page.gb-cover {
    background-image:
      linear-gradient(
        90deg,
        rgba(8, 9, 26, 0.88) 0%,
        rgba(8, 9, 26, 0.6) 55%,
        rgba(8, 9, 26, 0.2) 100%
      ),
      url('../assets/images/cover-space-1200.webp');
  }

  .body--light .q-page.gb-cover {
    background-image:
      linear-gradient(
        90deg,
        rgba(249, 247, 242, 0.9) 0%,
        rgba(249, 247, 242, 0.55) 55%,
        rgba(249, 247, 242, 0.08) 100%
      ),
      url('../assets/images/cover-day-1200.webp');
  }
}

/* phones: the text spans the whole width, so the whole image is dimmed */
@media (max-width: 700px) {
  .q-page.gb-cover {
    background-image:
      linear-gradient(180deg, rgba(8, 9, 26, 0.7) 0%, rgba(8, 9, 26, 0.6) 100%),
      url('../assets/images/cover-space-1200.webp');
    background-position: 78% center;
  }

  .body--light .q-page.gb-cover {
    /* lighter down the page, so the sunrise and the hill still show */
    background-image:
      linear-gradient(
        180deg,
        rgba(250, 248, 244, 0.84) 0%,
        rgba(250, 248, 244, 0.62) 55%,
        rgba(250, 248, 244, 0.3) 100%
      ),
      url('../assets/images/cover-day-1200.webp');
  }
}
</style>
