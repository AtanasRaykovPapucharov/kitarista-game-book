<script setup>
import { useI18n } from 'vue-i18n'
import NoteSheet from 'src/components/music/NoteSheet.vue'

/* The page's own heading: a screen reader (and the browser's outline) needs
   one h1 per page, and the tool inside starts at h2. */
const { t } = useI18n()
</script>

<template>
  <q-page class="gb">
    <div class="gb-wide">
      <h1 class="gb-page-title">{{ t('notesPage.title') }}</h1>
      <p class="gb-lead">{{ t('notesPage.lead') }}</p>
      <NoteSheet />
    </div>
  </q-page>
</template>
