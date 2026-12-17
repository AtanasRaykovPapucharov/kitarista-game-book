<script setup>
import { useI18n } from 'vue-i18n'
import { SECTIONS } from 'src/story/book'

/* A page the reader reaches only by mistake – a mistyped chapter, an old
   link. The book answers in its own voice rather than with a number the
   size of the room. */
const { t } = useI18n()
const sections = Object.keys(SECTIONS).length
</script>

<template>
  <div class="gb gb-missing">
    <div class="gb-narrow">
      <p class="gb-missing__mark">?</p>
      <h1 class="gb-page-title">{{ t('notFound.title') }}</h1>
      <p class="gb-lead">{{ t('notFound.lead', { sections }) }}</p>
      <router-link to="/" class="gb-btn gb-btn--primary">{{ t('notFound.back') }}</router-link>
    </div>
  </div>
</template>

<style scoped>
.gb-missing {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  padding: 24px;
  text-align: center;
}

/* a question mark where the chapter number would have been */
.gb-missing__mark {
  margin: 0 0 6px;
  font-family: var(--gb-display, inherit);
  font-size: clamp(5rem, 18vh, 10rem);
  line-height: 1;
  opacity: 0.22;
}

.gb-missing .gb-btn {
  margin-top: 26px;
}
</style>
