<script setup>
import { useI18n } from 'vue-i18n'
import NoteSheet from 'src/components/music/NoteSheet.vue'

/* The page's own heading: a screen reader (and the browser's outline) needs
   one h1 per page, and the tool inside starts at h2. */
const { t } = useI18n()
</script>

<template>
  <div>
    <h1 class="sr-only">{{ t('nav.notes') }}</h1>
    <NoteSheet />
  </div>
</template>
