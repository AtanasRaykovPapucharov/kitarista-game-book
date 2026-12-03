<script setup>
import { useI18n } from 'vue-i18n'
import { creator, gameBookHub } from 'src/config/links'

/* The person the book came from.

   "За създателите" is about the making of the thing – the story's year, the
   typefaces, the framework. This page is about the man, so it stays short:
   what he does, what the book owes him, and the story itself to read. */

const CRAFTS = [
  { id: 'physics', icon: 'science' },
  { id: 'guitar', icon: 'music_note' },
  { id: 'composer', icon: 'edit_note' },
  { id: 'writer', icon: 'history_edu' },
  { id: 'it', icon: 'code' },
  { id: 'teacher', icon: 'school' },
  // the font has no chess piece, so the board stands in for it
  { id: 'chess', icon: 'grid_on' },
]

/* The story the game-book grew out of, as a PDF in src/assets. The file is
   optional: without it the offer is simply not made. */
const pdfs = import.meta.glob('../assets/*.pdf', { eager: true, query: '?url', import: 'default' })
const storyPdf = Object.entries(pdfs).find(([path]) => /звездите/i.test(path))?.[1] ?? ''

const { t } = useI18n()
</script>

<template>
  <q-page class="gb gb-author">
    <div class="gb-narrow">
      <h1 class="gb-page-title">{{ t('author.title') }}</h1>
      <p class="gb-lead">{{ t('author.name') }}</p>

      <ul class="author-crafts">
        <li v-for="c in CRAFTS" :key="c.id" class="author-craft">
          <q-icon :name="c.icon" size="19px" />
          <span>{{ t(`author.crafts.${c.id}`) }}</span>
        </li>
      </ul>

      <div class="gb-story">
        <p>{{ t('author.story') }}</p>
        <p>{{ t('author.loves') }}</p>
      </div>

      <p v-if="storyPdf" class="gb-note gb-note--body">
        <a :href="storyPdf" target="_blank" rel="noopener noreferrer" class="gb-link">
          <q-icon name="menu_book" size="18px" class="q-mr-xs" />{{ t('author.readStory') }}
        </a>
      </p>

      <ul v-if="creator.website || creator.github || creator.email" class="gb-contact">
        <li v-if="creator.website">
          <a :href="creator.website" target="_blank" rel="noopener noreferrer" class="gb-link">
            {{ t('creators.website') }}
          </a>
        </li>
        <li v-if="creator.github">
          <a :href="creator.github" target="_blank" rel="noopener noreferrer" class="gb-link"
            >GitHub</a
          >
        </li>
        <li v-if="creator.email">
          <a :href="`mailto:${creator.email}`" class="gb-link">{{ creator.email }}</a>
        </li>
      </ul>

      <!-- the way to say thank you lives here now, where the person is -->
      <p class="gb-note gb-note--body author-support">{{ t('author.supportLead') }}</p>

      <div class="author-actions">
        <router-link :to="{ name: 'support' }" class="gb-btn gb-btn--primary">
          <q-icon name="favorite" size="18px" class="q-mr-xs" />{{ t('nav.support') }}
        </router-link>
        <!-- another site, so it opens in a new tab and the adventure here stays open -->
        <a :href="gameBookHub" target="_blank" rel="noopener noreferrer" class="gb-btn">
          {{ t('author.moreBooks') }}
          <q-icon name="open_in_new" size="15px" class="q-ml-xs" />
        </a>
        <router-link :to="{ name: 'cover' }" class="gb-btn">
          {{ t('play.toCover') }}
        </router-link>
      </div>
    </div>
  </q-page>
</template>

<style scoped>
/* the crafts: read at a glance, and they wrap on a phone instead of
   turning into a column of lonely words */
.author-crafts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 10px;
  margin: 18px 0 26px;
  padding: 0;
  list-style: none;
}

.author-craft {
  display: inline-flex;
  gap: 7px;
  align-items: center;
  padding: 6px 13px;
  border: 1px solid color-mix(in srgb, var(--q-primary) 32%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--q-primary) 8%, transparent);
  font-size: 0.95rem;
  line-height: 1.2;
}

.author-craft .q-icon {
  color: var(--q-primary);
}

.author-support {
  margin-top: 26px;
}

/* the two ways on from here, side by side on a desk and stacked on a phone,
   where a row of buttons is a row of near misses */
.author-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 14px;
}

@media (max-width: 480px) {
  .author-actions {
    flex-direction: column;
    align-items: stretch;
  }

  .author-actions .gb-btn {
    text-align: center;
  }
}
</style>
