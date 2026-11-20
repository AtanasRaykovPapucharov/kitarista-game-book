<script setup>
import { useI18n } from 'vue-i18n'
import GuitarTuner from 'src/components/GuitarTuner.vue'

const { t } = useI18n()
</script>

<template>
  <q-page class="gb">
    <div class="gb-wide">
      <h1 class="gb-page-title">{{ t('tunerPage.title') }}</h1>
      <p class="gb-lead">{{ t('tunerPage.lead') }}</p>
      <GuitarTuner />
    </div>
  </q-page>
</template>
