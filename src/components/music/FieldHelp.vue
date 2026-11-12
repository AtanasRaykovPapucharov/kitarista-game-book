<script setup>
import { computed, ref } from 'vue'

/*
  A label that explains itself.

  An "info" icon beside every field would be more buttons than fields, so the
  label itself carries the explanation: a dotted underline says there is more
  to read, and the note opens on hover, on tap and on keyboard focus. The last
  two matter because a hover is useless on a phone and invisible to a screen
  reader, which instead reads the note as the field's description.
*/
defineProps({
  /** The label shown beside the field. */
  label: { type: String, required: true },
  /** One or two sentences: what this field does, in plain words. */
  help: { type: String, default: '' },
})

/* Three ways in, and they must not fight each other: the mouse opens it
   while it is there, the keyboard while the label has focus, and a tap pins
   it open until the next tap. */
const hovering = ref(false)
const focused = ref(false)
const pinned = ref(false)
const open = computed(() => hovering.value || focused.value || pinned.value)
const onBlur = () => {
  focused.value = false
  pinned.value = false
}
/* A tap is not a keyboard visit: it decides on its own whether the note
   stays, so tapping twice really does close it. */
const onTap = () => {
  pinned.value = !pinned.value
  focused.value = false
}
</script>

<template>
  <span v-if="!help" class="fh__plain">{{ label }}</span>

  <span
    v-else
    class="fh"
    @mouseenter="hovering = true"
    @mouseleave="hovering = false"
    @focusin="focused = true"
    @focusout="onBlur"
  >
    <button type="button" class="fh__label" :aria-expanded="open" :title="help" @click="onTap">
      {{ label }}
      <q-icon name="info" size="13px" class="fh__icon" aria-hidden="true" />
    </button>
    <span v-show="open" class="fh__note" role="note">{{ help }}</span>
  </span>
</template>

<style scoped>
.fh {
  position: relative;
  display: inline-flex;
}

.fh__plain {
  display: inline-block;
}

.fh__label {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 0;
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  border-bottom: 1px dotted currentColor;
  cursor: help;
}

.fh__icon {
  opacity: 0.6;
}

.fh__label:hover .fh__icon,
.fh__label:focus-visible .fh__icon {
  opacity: 1;
}

/* the note itself: above the field, so it never covers what is being set */
.fh__note {
  position: absolute;
  bottom: calc(100% + 6px);
  left: 0;
  z-index: 10;
  width: max-content;
  max-width: 17rem;
  padding: 8px 10px;
  border: 1px solid var(--gb-rule);
  border-radius: 10px;
  background: var(--gb-paper);
  box-shadow: 0 6px 20px rgb(0 0 0 / 35%);
  color: var(--gb-ink);
  font-size: 0.86rem;
  font-style: normal;
  line-height: 1.35;
  white-space: normal;
}

@media (max-width: 700px) {
  .fh__note {
    max-width: 13rem;
  }
}
</style>
