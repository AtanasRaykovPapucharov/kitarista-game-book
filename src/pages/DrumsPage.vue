<script setup>
import { useI18n } from 'vue-i18n'
import DrumMachine from 'src/components/music/DrumMachine.vue'

const { t } = useI18n()
</script>

<template>
  <q-page class="gb gb-drums">
    <div class="gb-wide">
      <h1 class="gb-page-title">{{ t('drums.title') }}</h1>
      <p class="gb-lead">{{ t('drums.lead') }}</p>
      <DrumMachine />
    </div>
  </q-page>
</template>
