<script setup>
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useQuasar } from 'quasar'
import { cues } from 'src/game/sound'
import { useReaderStore, identityError, NAME_MAX } from 'src/stores/reader-store'
import GenderFields from 'src/components/game/GenderFields.vue'

/* Who is reading. Asked once, on this browser, before the book opens:
   a name for the hero (the reader may leave it to the book) and a form of
   address, which decides how the story speaks to them from the first line. */

const { t } = useI18n()
const $q = useQuasar()
const route = useRoute()
const router = useRouter()
const reader = useReaderStore()

const name = ref('')
const identity = ref({ gender: null, genderName: '', address: null })
const showIdentityErrors = ref(false)
const error = ref('')

function submit() {
  error.value = ''
  showIdentityErrors.value = true
  if (identityError(identity.value)) return
  const err = reader.start({ name: name.value, ...identity.value })
  if (err) {
    error.value = t(err)
    return
  }
  cues.welcome()
  $q.notify({ message: t('auth.welcome', { name: reader.name || t('auth.welcomeStranger') }) })
  router.replace(typeof route.query.redirect === 'string' ? route.query.redirect : { name: 'hero' })
}
</script>

<template>
  <q-page class="gb gb-auth">
    <div class="gb-auth__card">
      <h1 class="gb-page-title">{{ t('auth.readerTitle') }}</h1>
      <p class="gb-lead">{{ t('auth.readerLead') }}</p>

      <q-form class="gb-auth__form" @submit.prevent="submit">
        <q-input
          v-model="name"
          outlined
          :label="t('auth.heroName')"
          :hint="t('auth.heroNameHint')"
          autocomplete="nickname"
          autofocus
          :maxlength="NAME_MAX"
        />
        <GenderFields v-model="identity" :show-errors="showIdentityErrors" />

        <p v-if="error" class="gb-error" role="alert">{{ error }}</p>

        <button type="submit" class="gb-btn gb-btn--primary gb-btn--block">
          {{ t('auth.readerAction') }}
        </button>
      </q-form>

      <p class="gb-note">{{ t('auth.localNotice') }}</p>
    </div>
  </q-page>
</template>
