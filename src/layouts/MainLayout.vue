<script setup>
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuasar } from 'quasar'
import { useRouter } from 'vue-router'
import { useSettingsStore } from '@/stores/settings-store'
import { useReaderStore } from '@/stores/reader-store'
import { useGameStore } from '@/stores/game-store'
import { gameBookHub } from '@/config/links'
import { soundOn, toggleSound, volume, setVolume, cues } from '@/game/sound'
import NarratorControls from '@/components/NarratorControls.vue'
import UserAvatar from '@/components/avatar/UserAvatar.vue'
import MissionBanner from '@/components/game/MissionBanner.vue'
// a 256 px copy: the logo is never shown larger, and the original is 1 MB
import logo from '@/assets/logo.webp'

const { t } = useI18n()
const $q = useQuasar()
const settings = useSettingsStore()
const reader = useReaderStore()
const game = useGameStore()
const router = useRouter()
const drawerWidth = 300

const localeOptions = [
  { value: 'en-US', label: 'English' },
  { value: 'bg', label: 'Български' },
]

const currentLocaleLabel = computed(
  () => localeOptions.find((l) => l.value === settings.locale)?.label ?? settings.locale,
)

// the first item in "Book-game": continue an adventure, or start one
const playItem = computed(() =>
  game.save && game.save.status === 'playing'
    ? { to: '/play', label: 'nav.continue', icon: 'play_arrow' }
    : { to: reader.known ? '/hero' : '/reader', label: 'nav.start', icon: 'play_arrow' },
)

// the profile is not here: the reader's own face in the header opens it, and
// one way in is clearer than two
const bookItems = [
  { to: '/', label: 'nav.book', icon: 'auto_stories' },
  { to: '/rules', label: 'nav.rules', icon: 'casino' },
  { to: '/author', label: 'nav.author', icon: 'history_edu' },
]

const navItems = [
  { to: '/tones', label: 'nav.tones', icon: 'music_note' },
  { to: '/intervals', label: 'nav.intervals', icon: 'timeline' },
  { to: '/chords', label: 'nav.chords', icon: 'image_aspect_ratio' },
  { to: '/scales', label: 'nav.scales', icon: 'line_axis' },
  { to: '/composer', label: 'nav.composer', icon: 'edit_note' },
  { to: '/drums', label: 'nav.drums', icon: 'album' },
  { to: '/bass', label: 'nav.bass', icon: 'graphic_eq' },
  { to: '/brass', label: 'nav.brass', icon: 'campaign' },
  { to: '/strings', label: 'nav.strings', icon: 'show_chart' },
  { to: '/notes', label: 'nav.notes', icon: 'library_music' },
  { to: '/compas', label: 'nav.compas', icon: 'explore' },
  { to: '/tuner', label: 'nav.tuner', icon: 'tune' },
  { to: '/coach', label: 'nav.coach', icon: 'mic' },

  // { to: '/flamenco', label: 'nav.flamenco', icon: 'fa fa-guitar' },
  // { to: '/about', label: 'nav.about', icon: 'info' },
]

/* The bottom of the menu – the credits, the privacy note, the thank-you page
   and the other books of the series – is kept out of the way for now. The
   pages are still there and still open from a link; only the menu is quiet.
   Set this to true to bring the whole bottom back. */
const SHOW_FOOTER_LINKS = false

/* Books from the same series. They are other sites, so they open in a new
   tab and the reader's adventure here is not lost. */
const seriesItems = SHOW_FOOTER_LINKS
  ? [{ href: 'https://scischool.vercel.app/', label: 'nav.atlas', icon: 'auto_stories' }]
  : []

const footerItems = SHOW_FOOTER_LINKS
  ? [
      { to: '/creators', label: 'nav.creators', icon: 'groups' },
      { to: '/privacy', label: 'nav.privacy', icon: 'shield' },
      { to: '/support', label: 'nav.support', icon: 'favorite' },
    ]
  : []

const volumePercent = computed(() => Math.round(volume.value * 100))
const volumeIcon = computed(() => {
  if (!soundOn.value || volume.value === 0) return 'volume_off'
  return volume.value < 0.5 ? 'volume_down' : 'volume_up'
})

// play a short chord when the slider is released, so the level can be heard
function previewVolume() {
  cues.chime()
}

const leftDrawerOpen = ref(false)

// same breakpoint as NoteSheet's settings drawer
const isMobile = computed(() => $q.screen.lt.sm)

function openLeftDrawer() {
  leftDrawerOpen.value = true
}

function closeLeftDrawer() {
  leftDrawerOpen.value = false
}

/* A click should not wait for a download. Pointing at a menu item is enough
   warning: the page's code is fetched then, so by the time the finger lands
   there is nothing left to wait for. Each page is warmed once. */
const warmed = new Set()
const warm = (to) => {
  if (warmed.has(to)) return
  warmed.add(to)
  for (const r of router.resolve(to).matched) {
    const c = r.components?.default
    if (typeof c === 'function') c()
  }
}
</script>

<template>
  <q-layout view="lHh Lpr lFf">
    <q-header class="app-header text-white">
      <q-toolbar>
        <q-toolbar-title class="app-title">
          <img
            :src="logo"
            alt=""
            role="button"
            tabindex="0"
            :aria-label="t('nav.openMenu')"
            class="app-logo"
            @click="openLeftDrawer"
            @keydown.enter.prevent="openLeftDrawer"
            @keydown.space.prevent="openLeftDrawer"
          />
          <span v-if="$q.screen.gt.xs" class="app-name">{{ t('appName') }}</span>
        </q-toolbar-title>

        <NarratorControls />

        <q-btn
          flat
          dense
          round
          :icon="volumeIcon"
          :aria-label="t('nav.volume')"
          :title="t('nav.volume')"
        >
          <q-menu anchor="bottom middle" self="top middle" :offset="[0, 6]">
            <div class="volume-menu">
              <q-btn
                flat
                dense
                round
                :icon="soundOn ? 'volume_up' : 'volume_off'"
                :aria-label="soundOn ? t('nav.soundOff') : t('nav.soundOn')"
                :title="soundOn ? t('nav.soundOff') : t('nav.soundOn')"
                @click="toggleSound"
              />
              <q-slider
                class="volume-slider"
                :model-value="soundOn ? volumePercent : 0"
                :min="0"
                :max="100"
                :step="5"
                color="accent"
                :aria-label="t('nav.volume')"
                @update:model-value="(v) => setVolume(v / 100)"
                @change="previewVolume"
              />
              <span class="volume-value">{{ soundOn ? volumePercent : 0 }}%</span>
            </div>
          </q-menu>
        </q-btn>

        <q-btn
          flat
          dense
          round
          :icon="$q.dark.isActive ? 'light_mode' : 'dark_mode'"
          :aria-label="$q.dark.isActive ? t('nav.lightMode') : t('nav.darkMode')"
          :title="$q.dark.isActive ? t('nav.lightMode') : t('nav.darkMode')"
          @click="$q.dark.toggle()"
        />

        <q-btn-dropdown
          flat
          no-caps
          icon="translate"
          :label="$q.screen.gt.xs ? currentLocaleLabel : undefined"
          :aria-label="t('nav.language')"
        >
          <q-list>
            <q-item
              v-for="loc in localeOptions"
              :key="loc.value"
              v-close-popup
              clickable
              dense
              :active="settings.locale === loc.value"
              @click="settings.setLocale(loc.value)"
            >
              <q-item-section>{{ loc.label }}</q-item-section>
            </q-item>
          </q-list>
        </q-btn-dropdown>

        <!-- the reader's own face: it opens their profile, nothing to sign out of -->
        <q-btn
          v-if="reader.known"
          flat
          no-caps
          :aria-label="t('nav.profile')"
          class="account-btn"
          :to="{ name: 'profile' }"
        >
          <UserAvatar :size="30" alt="" />
          <span v-if="$q.screen.gt.xs" class="account-name">{{
            reader.name || t('nav.profile')
          }}</span>
        </q-btn>
      </q-toolbar>
    </q-header>

    <q-drawer v-model="leftDrawerOpen" show-if-above bordered :width="drawerWidth">
      <div class="drawer-content" :class="{ 'is-mobile': isMobile }">
        <!-- phones: title row with a close button, like NoteSheet's settings drawer -->
        <header v-if="isMobile" class="drawer-head">
          <h2 class="drawer-title">{{ t('nav.menu', 'Menu') }}</h2>
          <q-btn
            flat
            round
            dense
            class="drawer-quiet"
            icon="close"
            :aria-label="t('nav.closeMenu')"
            :title="t('nav.closeMenu')"
            @click="closeLeftDrawer"
          />
        </header>

        <q-list padding class="drawer-list">
          <!-- the group's heading, with the way into the book on its own line
               beside it: placed by the row, not by absolute coordinates -->
          <q-item-label header class="drawer-group drawer-group--play">
            <span>{{ t('nav.gameBook') }}</span>
            <q-item v-ripple clickable :to="playItem.to" class="drawer-play">
              <q-icon :name="playItem.icon" size="xs" class="q-mr-xs" />
              {{ t(playItem.label) }}
            </q-item>
          </q-item-label>

          <q-item
            v-for="item in bookItems"
            :key="item.to"
            clickable
            :to="item.to"
            exact
            @pointerenter="warm(item.to)"
            @focusin="warm(item.to)"
          >
            <q-item-section avatar>
              <q-icon :name="item.icon" />
            </q-item-section>
            <q-item-section>{{ t(item.label) }}</q-item-section>
          </q-item>

          <q-item-label header class="drawer-group">{{ t('nav.practiceRoom') }}</q-item-label>
          <q-item
            v-for="item in navItems"
            :key="item.to"
            clickable
            :to="item.to"
            exact
            @pointerenter="warm(item.to)"
            @focusin="warm(item.to)"
          >
            <q-item-section avatar>
              <q-icon :name="item.icon" />
            </q-item-section>
            <q-item-section>{{ t(item.label) }}</q-item-section>
          </q-item>
        </q-list>

        <!-- pinned to the bottom of the menu -->
        <q-list padding class="drawer-footer">
          <q-item
            v-for="item in footerItems"
            :key="item.to"
            clickable
            :to="item.to"
            exact
            @pointerenter="warm(item.to)"
            @focusin="warm(item.to)"
          >
            <q-item-section avatar>
              <q-icon :name="item.icon" />
            </q-item-section>
            <q-item-section>{{ t(item.label) }}</q-item-section>
          </q-item>

          <!-- the other books: they live elsewhere, so they open in a new tab -->
          <q-item-label v-if="seriesItems.length" header class="drawer-group drawer-group--series">
            {{ t('nav.series') }}
          </q-item-label>
          <q-item
            v-for="item in seriesItems"
            :key="item.href"
            clickable
            tag="a"
            :href="item.href"
            target="_blank"
            rel="noopener"
          >
            <q-item-section avatar>
              <q-icon :name="item.icon" />
            </q-item-section>
            <q-item-section>{{ t(item.label) }}</q-item-section>
            <q-item-section side>
              <q-icon name="open_in_new" size="15px" />
            </q-item-section>
          </q-item>

          <!-- always last, and always in sight: the hub's own element. It comes
               from gamebookhub.com, so it is missing when the book is read
               offline or the script is blocked; the plain link below is shown
               only while the element has not been defined. -->
          <div class="drawer-hub">
            <gbh-hub-link full></gbh-hub-link>
            <a
              class="drawer-hub__fallback"
              :href="gameBookHub"
              target="_blank"
              rel="noopener noreferrer"
            >
              <q-icon name="auto_stories" size="20px" />
              <span>{{ t('nav.gameBookHub') }}</span>
              <q-icon name="open_in_new" size="15px" />
            </a>
          </div>
        </q-list>
      </div>
    </q-drawer>

    <q-btn
      v-if="leftDrawerOpen && !isMobile"
      class="page-drawer-close-button"
      flat
      dense
      round
      size="sm"
      icon="chevron_left"
      color="primary"
      :style="{ left: `${drawerWidth}px` }"
      :aria-label="t('nav.closeMenu')"
      :title="t('nav.closeMenu')"
      @click="closeLeftDrawer"
    />

    <q-page-container>
      <router-view />
      <!-- the book's mission for this practice tool, pinned to the bottom of the screen -->
      <MissionBanner />
    </q-page-container>
  </q-layout>
</template>

<style scoped>
.app-title {
  display: flex;
  align-items: center;
  gap: 10px;
}

.app-name {
  font-family: var(--gb-serif);
  font-size: 1.45rem;
  font-weight: 700;
  letter-spacing: 0;
}

.app-logo {
  width: 36px;
  height: 36px;
  border-radius: 6px;
  object-fit: cover;
  flex: 0 0 auto;
  cursor: pointer;
}

.app-logo:focus-visible {
  outline: 2px solid #ffffff;
  outline-offset: 3px;
}

/* The menu is as tall as the drawer and no taller: the list in the middle
   takes the scrolling, so what is pinned to the foot of it stays in sight at
   any height of window. This used to be true only on phones. */
.drawer-content {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.drawer-list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.drawer-footer {
  flex: none;
  margin-top: auto;
  border-top: 1px solid var(--app-border);
}

/* the hub's own element, in the middle of the foot of the menu */
.drawer-hub {
  display: flex;
  justify-content: center;
  padding: 8px 16px 10px;
  text-align: center;
}

/* shown only while <gbh-hub-link> has not been defined – that is, when the
   hub's script has not arrived: offline, blocked, or simply slow */
.drawer-hub__fallback {
  display: none;
  gap: 10px;
  align-items: center;
  justify-content: center;
  padding: 2px 0;
  color: var(--app-text);
  text-decoration: none;
}

gbh-hub-link:not(:defined) + .drawer-hub__fallback {
  display: flex;
}

.drawer-hub__fallback .q-icon {
  color: var(--app-muted);
}

.volume-menu {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 260px;
  padding: 8px 14px 8px 8px;
}

.account-name {
  margin-left: 8px;
}

.volume-slider {
  flex: 1 1 auto;
}

.volume-value {
  min-width: 3.2em;
  text-align: right;
  font-variant-numeric: lining-nums tabular-nums;
}

.drawer-head {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: calc(10px + env(safe-area-inset-top, 0px)) 8px 10px 16px;
  border-bottom: 1px solid var(--app-border);
}

.drawer-title {
  margin: 0;
  font-size: 0.95rem;
  font-weight: 600;
  line-height: 1.3;
  color: var(--app-text);
}

.drawer-group {
  font-family: var(--gb-sans);
  font-size: 0.9rem;
  font-weight: 700;
  color: var(--app-muted);
  padding-bottom: 6px;
}

.drawer-quiet {
  color: var(--app-muted);
}

.page-drawer-close-button {
  position: fixed;
  top: 65px;
  z-index: 3000;
  transform: translateX(-50%);
  border: 1px solid var(--app-border);
  background-color: var(--app-surface-soft);
}
</style>
