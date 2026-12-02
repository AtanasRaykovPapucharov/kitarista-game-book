import { defineStore, acceptHMRUpdate } from 'pinia'
import { KEYS, readJson, writeJson, removeKey } from 'src/services/storage'
import { sanitizeAvatar } from 'src/components/avatar/avatar'

/* =====================================================
   Who is reading.

   One reader per browser, and nothing to sign in to: a name for the hero,
   a form of address (which decides every word form in the story) and a face.
   It all lives in this browser, like a book left open on a desk.

   The name is the reader's to leave empty: then the hero keeps the name the
   book gave them. The face is generated from `id` and not from the name, so
   changing the name does not change the face.
===================================================== */

export const GENDERS = ['m', 'f', 'x'] // boy, girl, other
export const ADDRESS_FORMS = ['m', 'f', 'n', 'p'] // masculine, feminine, neutral, plural
export const GENDER_NAME_MAX = 30
export const NAME_MAX = 20

/** Returns an i18n error key, or null when the identity is complete. */
export function identityError({ gender, genderName, address }) {
  if (!GENDERS.includes(gender)) return 'auth.errors.genderRequired'
  if (gender !== 'x') return null
  const name = (genderName ?? '').trim()
  if (!name || name.length > GENDER_NAME_MAX) return 'auth.errors.genderNameRequired'
  if (!ADDRESS_FORMS.includes(address)) return 'auth.errors.addressRequired'
  return null
}

/** The word forms the story uses for this reader. */
function grammarOf(r) {
  if (r.gender === 'f') return 'f'
  if (r.gender === 'x' && ADDRESS_FORMS.includes(r.address)) return r.address
  return 'm'
}

function randomId(bytes = 8) {
  const arr = new Uint8Array(bytes)
  crypto.getRandomValues(arr)
  return [...arr].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const publicReader = (r) =>
  r && {
    id: r.id,
    // the name the story calls the hero by; empty leaves the book's own name
    name: r.name ?? '',
    gender: GENDERS.includes(r.gender) ? r.gender : 'm',
    genderName: r.gender === 'x' ? (r.genderName ?? '') : '',
    address: grammarOf(r),
    // null = the face generated from the id
    avatar: sanitizeAvatar(r.avatar, r.id),
    createdAt: r.createdAt,
  }

export const useReaderStore = defineStore('reader', {
  state: () => ({
    reader: readJson(KEYS.reader, null),
  }),

  getters: {
    current: (state) => publicReader(state.reader),
    /** Has anyone said who they are on this browser yet? */
    known() {
      return !!this.current
    },
    gender() {
      return this.current?.gender ?? 'm'
    },
    /** Word forms for the story: 'm' | 'f' | 'n' | 'p'. */
    grammar() {
      return this.current?.address ?? 'm'
    },
    name() {
      return this.current?.name ?? ''
    },
  },

  actions: {
    persist() {
      writeJson(KEYS.reader, this.reader)
      // the adventure, the songs and the achievements live here too: ask the
      // browser not to throw them away when space runs low
      navigator.storage?.persist?.().catch(() => {})
    },

    /** Returns an i18n error key, or null when the reader is set up. */
    start({ name, gender, genderName, address }) {
      const err = identityError({ gender, genderName, address })
      if (err) return err
      this.reader = {
        id: randomId(),
        name: String(name ?? '')
          .trim()
          .slice(0, NAME_MAX),
        gender,
        ...(gender === 'x' ? { genderName: genderName.trim(), address } : {}),
        createdAt: new Date().toISOString(),
      }
      this.persist()
      return null
    },

    /** The name the story calls the hero by; empty gives the book's own name. */
    setName(name) {
      if (!this.reader) return 'auth.errors.noReader'
      const clean = String(name ?? '').trim()
      if (clean.length > NAME_MAX) return 'auth.errors.usernameLength'
      if (clean) this.reader.name = clean
      else delete this.reader.name
      this.persist()
      return null
    },

    /** Returns an i18n error key, or null when saved. */
    setIdentity({ gender, genderName, address }) {
      if (!this.reader) return 'auth.errors.noReader'
      const err = identityError({ gender, genderName, address })
      if (err) return err
      this.reader.gender = gender
      if (gender === 'x') {
        this.reader.genderName = genderName.trim()
        this.reader.address = address
      } else {
        delete this.reader.genderName
        delete this.reader.address
      }
      this.persist()
      return null
    },

    /** Saves a built or uploaded avatar; null goes back to the generated one. */
    setAvatar(avatar) {
      if (!this.reader) return false
      const clean = avatar ? sanitizeAvatar(avatar, this.reader.id) : null
      if (avatar && !clean) return false
      if (clean) this.reader.avatar = clean
      else delete this.reader.avatar
      this.persist()
      return true
    },

    /** Everything this browser knows about the reader, gone. */
    forget() {
      this.reader = null
      removeKey(KEYS.reader)
      removeKey(KEYS.save)
      removeKey(KEYS.profile)
    },
  },
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useReaderStore, import.meta.hot))
}
