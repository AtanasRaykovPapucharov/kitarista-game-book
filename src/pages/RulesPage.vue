<script setup>
import { computed } from 'vue'
import { useCast } from 'src/game/useCast'
import { useI18n } from 'vue-i18n'
import { ENDINGS } from 'src/story/book'
import { useGameStore } from 'src/stores/game-store'
import { useQuasar } from 'quasar'

const { t } = useI18n()
const paragraphs = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9']
// names for texts that mention the protagonist or the friend, and the number
// of endings taken from the book itself rather than written out here
const cast = useCast()
const names = computed(() => ({ ...cast.value, endings: Object.keys(ENDINGS).length }))

const game = useGameStore()
const $q = useQuasar()
function explainAgain() {
  game.forgetExplanations()
  $q.notify({ message: t('rules.explainAgainDone') })
}
</script>

<template>
  <q-page class="gb gb-rules">
    <div class="gb-narrow">
      <h1 class="gb-page-title">{{ t('rules.title') }}</h1>
      <div class="gb-story">
        <p v-for="p in paragraphs" :key="p">{{ t(`rules.${p}`, names) }}</p>
      </div>
      <p class="gb-note">{{ t('rules.source') }}</p>

      <!-- the book explains each thing once; this asks it to start over -->
      <p class="gb-note gb-rules__again">
        {{ t('rules.explainAgain') }}
        <button type="button" class="gb-linkish" @click="explainAgain">
          {{ t('rules.explainAgainAction') }}
        </button>
      </p>

      <router-link :to="{ name: 'cover' }" class="gb-btn gb-btn--primary q-mt-lg">{{
        t('play.toCover')
      }}</router-link>
    </div>
  </q-page>
</template>
