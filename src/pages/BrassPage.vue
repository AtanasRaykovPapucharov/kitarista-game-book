<script setup>
import { useI18n } from 'vue-i18n'
import NoteBox from 'src/components/music/NoteBox.vue'

const { t } = useI18n()
</script>

<template>
  <q-page class="gb">
    <div class="gb-wide">
      <h1 class="gb-page-title">{{ t('notebox.brass.title') }}</h1>
      <p class="gb-lead">{{ t('notebox.brass.lead') }}</p>
      <NoteBox family="brass" />
    </div>
  </q-page>
</template>
