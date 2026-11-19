<script setup>
import { useI18n } from 'vue-i18n'
import { creator } from 'src/config/links'

/* The story the book grew out of, as a PDF in src/assets. The file is
   optional: without it the offer is simply not made. */
const pdfs = import.meta.glob('../assets/*.pdf', { eager: true, query: '?url', import: 'default' })
const storyPdf = Object.entries(pdfs).find(([path]) => /звездите/i.test(path))?.[1] ?? ''

const { t } = useI18n()
</script>

<template>
  <q-page class="gb gb-creators">
    <div class="gb-narrow">
      <h1 class="gb-page-title">{{ t('creators.title') }}</h1>
      <p class="gb-lead">{{ t('creators.lead', { name: t('creators.name') }) }}</p>

      <div class="gb-story">
        <p>{{ t('creators.story') }}</p>
        <p>{{ t('creators.app') }}</p>
      </div>

      <p v-if="storyPdf" class="gb-note gb-note--body">
        <a :href="storyPdf" target="_blank" rel="noopener noreferrer" class="gb-link">
          <q-icon name="menu_book" size="18px" class="q-mr-xs" />{{ t('creators.readStory') }}
        </a>
      </p>

      <ul v-if="creator.github || creator.website || creator.email" class="gb-contact">
        <li v-if="creator.github">
          <a :href="creator.github" target="_blank" rel="noopener noreferrer" class="gb-link"
            >GitHub</a
          >
        </li>
        <li v-if="creator.website">
          <a :href="creator.website" target="_blank" rel="noopener noreferrer" class="gb-link">
            {{ t('creators.website') }}
          </a>
        </li>
        <li v-if="creator.email">
          <a :href="`mailto:${creator.email}`" class="gb-link">{{ creator.email }}</a>
        </li>
      </ul>

      <h2 class="gb-subtitle">{{ t('creators.thanksTitle') }}</h2>
      <p class="gb-note gb-note--body">{{ t('creators.thanks') }}</p>

      <router-link :to="{ name: 'support' }" class="gb-btn gb-btn--primary q-mt-lg">
        {{ t('nav.support') }}
      </router-link>
    </div>
  </q-page>
</template>
