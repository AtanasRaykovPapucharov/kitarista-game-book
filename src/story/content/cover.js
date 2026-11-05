/* The few lines the cover shows before the full edition arrives.
   Kept tiny on purpose: this is part of the first screen. */
const EMPTY = { sections: {}, items: {}, enemies: {}, illustrations: {} }

export const COVER = {
  bg: {
    title: 'Докато слушаш звездите',
    byline: 'Книга-игра по разказа на Атанас Папучаров',
    bylineParts: { before: 'Книга-игра по ', link: 'разказа на Атанас Папучаров', after: '' },
    pitch:
      'Героят получава китара за рождения си ден – и заедно с нея един глас, който идва от дълбините на космоса. [Ще стане ли китарист?|Ще стане ли китаристка?|Ще намери ли своята музика?] И чии ще са ръцете, които свирят?',
    ...EMPTY,
  },
  en: {
    title: 'While You Listen to the Stars',
    byline: 'A game-book after the story by Atanas Papucharov',
    bylineParts: {
      before: 'A game-book after ',
      link: 'the story by Atanas Papucharov',
      after: '',
    },
    pitch:
      'The protagonist receives a guitar for [his|her|their] birthday, and with it, a voice from the depths of space. Will [he|she|they] become a guitarist? And whose hands will actually be playing?',
    ...EMPTY,
  },
}

export default COVER.bg
