import { defineStore, acceptHMRUpdate } from 'pinia'
import { watch } from 'vue'
import { KEYS, readJson, writeJson, removeKey } from 'src/services/storage'
import { useReaderStore } from 'src/stores/reader-store'
import * as engine from 'src/game/engine'
import { SECTIONS, sectionNumber } from 'src/story/book'
import { Notify } from 'quasar'
import { i18n } from 'src/boot/i18n'
import { ACHIEVEMENT_BY_ID, newlyEarned } from 'src/game/achievements'
import { MISSIONS } from 'src/story/missions'
import { cues } from 'src/game/sound'

/* =====================================================
   One save slot for this browser, plus a profile that remembers
   which endings the reader has reached across adventures.
   Every action replaces `save` with the engine's result
   and writes it straight to localStorage, so a reload
   never lets the reader re-roll a die.
===================================================== */

const emptyProfile = () => ({
  endings: {},
  adventures: 0,
  bestSkill: 0,
  songs: [],
  achievements: {},
  realPlayed: {}, // exercises played on the real guitar – a skill, kept across adventures
  // which things the book has already explained once; see game/firstTimes.js
  seen: {},
  /* What the reader has actually done, for their own eyes only (Profile).
     Nothing leaves the device; it is here to show progress, not to grade. */
  stats: {
    practice: {}, // chords / intervals / scales / tuning / rhythm / reading: how many found
    moves: { right: 0, wrong: 0 }, // music moves in duels and tests
    duels: { won: 0, lost: 0, rounds: 0 },
    coach: {}, // per exercise: { runs, bestFirstTry, bestSeconds }
    days: [], // the days something was practised, newest last
  },
})
const MAX_SONGS = 30

export const useGameStore = defineStore('game', {
  state: () => ({
    // nothing is kept until someone has said who they are
    ready: false,
    save: null,
    profile: emptyProfile(),
  }),

  getters: {
    hasSave: (state) => !!state.save,
    isPlaying: (state) => state.save?.status === 'playing',
    section: (state) => (state.save ? SECTIONS[state.save.section] : null),
    sectionNumber: (state) => (state.save ? sectionNumber(state.save.section) : 0),
    choices: (state) => (state.save ? engine.visibleChoices(state.save) : []),
    // ways the reader can see but not take yet, with the reason beside them
    closedChoices: (state) => (state.save ? engine.closedChoices(state.save) : []),
    seen: (state) => state.profile.seen ?? {},
    pendingChallenge: (state) => (state.save ? engine.hasPendingChallenge(state.save) : false),
    canDuelLuck: (state) => (state.save ? engine.canDuelLuck(state.save) : false),
    musicTopics: (state) => (state.save ? engine.musicTopics(state.save) : []),
    missionNews: (state) => state.save?.missionNews ?? [],
    song: (state) => (state.save ? engine.songOf(state.save) : { title: '', verses: [] }),
    songPending: (state) => (state.save ? engine.pendingVerses(state.save) > 0 : false),
  },

  actions: {
    /** Loads this browser's save and profile, once the reader is known. */
    bindToReader(known) {
      this.ready = !!known
      if (!known) {
        this.save = null
        this.profile = emptyProfile()
        return
      }
      const save = readJson(KEYS.save, null)
      this.save = engine.isValidSave(save) ? save : null
      this.profile = { ...emptyProfile(), ...readJson(KEYS.profile, {}) }
      this.checkAchievements({ quiet: true })
    },

    persist() {
      if (!this.ready) return
      if (this.save) writeJson(KEYS.save, this.save)
      else removeKey(KEYS.save)
      writeJson(KEYS.profile, this.profile)
    },

    commit(next) {
      const endedNow = next.status === 'ended' && this.save?.status !== 'ended'
      this.save = next
      if (endedNow) this.recordEnding(next)
      this.checkAchievements()
      this.persist()
    },

    /* ---------- achievements ---------- */

    /** Unlocks whatever the current save and profile have earned. */
    /** The book has explained this one; it will not explain it again. */
    markSeen(id) {
      if (!this.ready || !id || this.profile.seen?.[id]) return
      this.profile.seen = { ...(this.profile.seen ?? {}), [id]: true }
      this.persist()
    },

    /** Explain everything from the beginning again, as if the book were new. */
    forgetExplanations() {
      this.profile.seen = {}
      this.persist()
    },

    checkAchievements({ quiet = false } = {}) {
      const earned = newlyEarned(this.save, this.profile)
      if (!earned.length) return
      const now = new Date().toISOString()
      this.profile.achievements = { ...this.profile.achievements }
      for (const id of earned) this.profile.achievements[id] = now
      if (quiet) this.persist()
      else this.announce(earned)
    },

    /** For things that happen outside the book (practice room, narrator, avatar). */
    award(id) {
      if (!this.ready || !ACHIEVEMENT_BY_ID[id] || this.profile.achievements?.[id]) return
      this.profile.achievements = { ...this.profile.achievements, [id]: new Date().toISOString() }
      this.persist()
      this.announce([id])
    },

    announce(ids) {
      const t = i18n.global.t
      cues.achievement()
      for (const id of ids.slice(0, 3)) {
        Notify.create({
          position: 'top',
          color: 'dark',
          textColor: 'white',
          icon: ACHIEVEMENT_BY_ID[id].icon,
          iconColor: 'accent',
          message: t('achievements.unlocked'),
          caption: t(`achievements.list.${id}.title`),
          timeout: 4500,
          actions: [
            { label: t('achievements.see'), color: 'accent', noCaps: true, to: '/profile' },
          ],
        })
      }
    },

    recordEnding(save) {
      if (!this.profile.endings[save.endingId]) {
        this.profile.endings[save.endingId] = new Date().toISOString()
      }
      this.profile.bestSkill = Math.max(this.profile.bestSkill, save.stats.skill)
    },

    start(hero) {
      // a reader who has finished the book before is remembered by the Listener
      const returning = Object.keys(this.profile.endings ?? {}).length > 0
      this.profile.adventures += 1
      const game = engine.newGame(hero)
      if (returning) game.flags = { ...game.flags, second_reading: true }
      this.commit(game)
    },

    choose(choiceId) {
      this.commit(engine.choose(this.save, choiceId))
    },
    continueOn() {
      this.commit(engine.continueOn(this.save))
    },
    rollTest(opts) {
      this.commit(engine.resolveTest(this.save, opts))
    },
    rollTable() {
      this.commit(engine.resolveRoll(this.save))
    },
    duelRound(opts) {
      if (opts && 'bonus' in opts) this.musicMove(opts.bonus > 0)
      const before = this.save?.duel
      this.commit(engine.duelRound(this.save, opts))
      const st = this.statsBase()
      st.duels = { ...st.duels, rounds: st.duels.rounds + 1 }
      if (before && !this.save?.duel) {
        const won = this.save?.resolved?.success ?? this.save?.lastDuelWon
        st.duels = {
          ...st.duels,
          won: st.duels.won + (won ? 1 : 0),
          lost: st.duels.lost + (won ? 0 : 1),
        }
      }
      this.persist()
    },

    /* ---------- what the reader has done (their own statistics) ---------- */

    /** Makes sure the record exists, and marks today as a day of practice. */
    statsBase() {
      const st = (this.profile.stats ??= {
        practice: {},
        moves: { right: 0, wrong: 0 },
        duels: { won: 0, lost: 0, rounds: 0 },
        coach: {},
        days: [],
      })
      st.practice ??= {}
      st.moves ??= { right: 0, wrong: 0 }
      st.duels ??= { won: 0, lost: 0, rounds: 0 }
      st.coach ??= {}
      st.days ??= []
      const today = new Date().toISOString().slice(0, 10)
      if (st.days.at(-1) !== today) st.days = [...st.days, today].slice(-400)
      return st
    },

    /** Something was found in the practice room: a chord, an interval, a scale… */
    noteFound(topic) {
      if (!this.ready || !topic) return
      const st = this.statsBase()
      st.practice = { ...st.practice, [topic]: (st.practice[topic] ?? 0) + 1 }
      this.persist()
    },

    /** A music move in a duel or a test. */
    musicMove(right) {
      if (!this.ready) return
      const st = this.statsBase()
      st.moves = {
        right: st.moves.right + (right ? 1 : 0),
        wrong: st.moves.wrong + (right ? 0 : 1),
      }
      this.persist()
    },

    /** One exercise finished in "Play with me". */
    coachRun(id, { firstTry = 0, total = 0, seconds = 0 } = {}) {
      if (!this.ready || !id) return
      const st = this.statsBase()
      const was = st.coach[id] ?? { runs: 0, bestFirstTry: 0, bestSeconds: 0, total }
      st.coach = {
        ...st.coach,
        [id]: {
          runs: was.runs + 1,
          total: total || was.total,
          bestFirstTry: Math.max(was.bestFirstTry, firstTry),
          bestSeconds: was.bestSeconds ? Math.min(was.bestSeconds, seconds) : seconds,
          // the very first time, kept for good: it is what "better than before"
          // is measured against
          firstSeconds: was.firstSeconds ?? seconds,
        },
      }
      this.persist()
    },

    /* ---------- practice-room missions ---------- */

    /** An exercise played on the real guitar ("Play with me"). */
    recordRealPlay(id, run) {
      if (!this.ready || !id) return
      this.profile.realPlayed = {
        ...(this.profile.realPlayed ?? {}),
        [id]: new Date().toISOString(),
      }
      this.persist()
      this.checkAchievements()
      this.coachRun(id, run)
      this.missionEvent({ type: 'played', exercise: id })
    },

    /** A melody written in the Composer, kept with this adventure. */
    keepComposition(composition) {
      if (!this.save) return
      this.save = { ...this.save, composition: { ...composition, at: new Date().toISOString() } }
      this.persist()
      this.missionEvent({
        type: 'composed',
        notes: composition.melody.filter((d) => d != null).length,
      })
    },

    dismissMissionNews() {
      if (!this.save?.missionNews?.length) return
      this.save = { ...this.save, missionNews: [] }
      this.persist()
    },

    /** Called by the practice tools: { type: 'chord' | 'scale' | 'interval' | 'tuned', … }. */
    missionEvent(event) {
      // the statistics count every find, mission or not
      const TOPIC_OF = {
        chord: 'chords',
        chordTool: 'chords',
        interval: 'intervals',
        scale: 'scales',
        scaleTool: 'scales',
        tuned: 'tuning',
        compas: 'rhythm',
        sheet: 'reading',
        composed: 'reading',
        played: 'guitar',
      }
      this.noteFound(TOPIC_OF[event?.type])
      if (!this.save || this.save.status !== 'playing') return
      for (const [id, state] of Object.entries(this.save.missions ?? {})) {
        // a mission counts whether it was marked in Tones or played on the real guitar
        const played = event.type === 'played' && event.exercise === id
        if (state !== 'active' || !(played || MISSIONS[id]?.check(event))) continue
        this.commit(engine.completeMission(this.save, id))
        // the practice room's banner and the book's result card show what was won
        cues.achievement()
      }
    },
    duelLuck() {
      this.commit(engine.duelLuck(this.save))
    },
    finishLesson(result) {
      this.commit(engine.resolveLesson(this.save, result))
    },
    composeVerse(verse) {
      this.commit(engine.composeVerse(this.save, verse))
    },
    /** Names the song and keeps it in the profile ("songs you wrote"). */
    nameSong(title) {
      const next = engine.nameSong(this.save, title)
      if (next === this.save) return
      const song = engine.songOf(next)
      const id = next.startedAt // one song per adventure
      const entry = {
        id,
        title: song.title,
        verses: song.verses,
        endingId: next.endingId,
        at: new Date().toISOString(),
      }
      const songs = (this.profile.songs ?? []).filter((x) => x.id !== id)
      this.profile.songs = [entry, ...songs].slice(0, MAX_SONGS)
      this.commit(next)
    },
    removeSong(id) {
      this.profile.songs = (this.profile.songs ?? []).filter((x) => x.id !== id)
      this.persist()
    },
    useItem(id) {
      this.commit(engine.useItem(this.save, id))
    },
    canUseItem(id) {
      return this.save ? engine.canUseItem(this.save, id) : false
    },

    /** Everything worth keeping, as plain data for a backup file. */
    exportData(reader) {
      return {
        app: 'kitarista',
        version: 1,
        exportedAt: new Date().toISOString(),
        user: reader
          ? {
              name: reader.name,
              gender: reader.gender,
              genderName: reader.genderName,
              address: reader.address,
              avatar: reader.avatar,
            }
          : null,
        save: this.save,
        profile: this.profile,
      }
    },

    /**
     * Restores a backup into this browser's profile. Endings and songs are
     * added to what is already here; a saved adventure replaces the current one.
     * Returns false when the file isn't a Kitarista backup.
     */
    importData(data) {
      if (!data || data.app !== 'kitarista' || data.version !== 1) return false
      const incoming = data.profile ?? {}
      const songs = [...(incoming.songs ?? []), ...(this.profile.songs ?? [])]
      this.profile = {
        ...this.profile,
        endings: { ...(incoming.endings ?? {}), ...this.profile.endings },
        adventures: Math.max(this.profile.adventures ?? 0, incoming.adventures ?? 0),
        bestSkill: Math.max(this.profile.bestSkill ?? 0, incoming.bestSkill ?? 0),
        songs: songs
          .filter((s, i) => s?.id && songs.findIndex((x) => x.id === s.id) === i)
          .slice(0, MAX_SONGS),
      }
      this.profile.achievements = { ...(incoming.achievements ?? {}), ...this.profile.achievements }
      // exercises played on the real guitar are part of the backup too
      this.profile.realPlayed = {
        ...(incoming.realPlayed ?? {}),
        ...(this.profile.realPlayed ?? {}),
      }
      if (engine.isValidSave(data.save)) this.save = data.save
      this.checkAchievements({ quiet: true })
      this.persist()
      return true
    },

    abandon() {
      this.save = null
      this.persist()
    },
  },
})

/** Loads the adventure once the reader is known. Call once at startup. */
export function syncGameWithReader(pinia) {
  const reader = useReaderStore(pinia)
  const game = useGameStore(pinia)
  watch(
    () => reader.known,
    (known) => game.bindToReader(known),
    { immediate: true },
  )
}

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useGameStore, import.meta.hot))
}
