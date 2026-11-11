<script setup>
import { useI18n } from 'vue-i18n'
import NoteBox from 'src/components/music/NoteBox.vue'

const { t } = useI18n()
</script>

<template>
  <q-page class="gb">
    <div class="gb-wide">
      <h1 class="gb-page-title">{{ t('notebox.strings.title') }}</h1>
      <p class="gb-lead">{{ t('notebox.strings.lead') }}</p>
      <NoteBox family="strings" />
    </div>
  </q-page>
</template>
