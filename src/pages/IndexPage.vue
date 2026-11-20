<script setup>
import { useI18n } from 'vue-i18n'
import FlamencoCompasEditor from 'src/components/claude/FlamencoCompasEditor.vue'

const { t } = useI18n()
</script>

<template>
  <q-page class="gb">
    <div class="gb-wide">
      <h1 class="gb-page-title">{{ t('compasPage.title') }}</h1>
      <p class="gb-lead">{{ t('compasPage.lead') }}</p>
      <FlamencoCompasEditor />
    </div>
  </q-page>
</template>
