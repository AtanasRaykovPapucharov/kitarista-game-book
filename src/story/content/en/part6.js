/* Parts VI and VII – The recipe, the dark and the endings. */

export default {
  recipe: {
    title: 'A recipe for luck',
    text: [
      'The next morning the voice wakes you before the alarm: “{hero}, wake up. Today you will write down the recipe for luck. How to make your wishes come true. I will tell it to you.”',
      'Your hand reaches for the pen on its own. You write: First – a wish from the heart. Second – unbending intent. Third – humble patience.',
      'The words are true. You feel it with the part of you that knows things without having learned them. And then the voice lowers its tone, soft as velvet on a coffin lid: “And fourth – open the door for me.”',
    ],
    choices: {
      dictated: 'Write down the fourth line too',
      own: 'Cross out the fourth line and write your own',
    },
  },

  recipeVoice: {
    title: 'The fourth line',
    text: [
      'You write it down. The letters come out darker than the rest, as if the ink were different – thicker, older, taken from a place where there should be no ink at all.',
      'When you look up, the room seems a little darker, though the sun is shining.',
    ],
  },

  recipeOwn: {
    title: 'Humble patience',
    text: [
      'You cross out the line and write beneath it: “Accept that your wish doesn’t matter at all. Even if nothing happens – so what, life goes on. Life itself is the greatest luck you can draw. Rejoice in it.”',
      'The voice hisses – a sound like cold water on a red-hot stone. You smile. For the first time, it doesn’t know what to say.',
    ],
  },

  mom: {
    title: 'Mother',
    text: [
      'Your mother comes into your room while you are at school. The bed isn’t made, of course. “Why make it?” she thinks. “Mum will take care of it, won’t she?”',
      'Her eye falls on a sheet of paper: “Recipe for luck”. She reads it once, then again, and stands at the window for a long time, looking at the sky as though searching it for something she saw long ago.',
      {
        ifFlag: 'fought',
        text: 'The school has already called about the fight. Mum says nothing about it – for now.',
      },
      'In the evening, at dinner, she asks quietly: “Who taught you this, {hero}?”',
    ],
    choices: {
      tell: 'Tell her about the voice',
      hide: '“It’s homework. For philosophy class.”',
    },
  },

  tellMom: {
    title: 'Hold on to my voice',
    text: [
      'You tell her everything – about the dark, about the voice that calls itself the Listener, about the shadow in the dream. Mum doesn’t laugh. She takes your hand, and her fingers are cold.',
      '“When I was little, I dreamed of darkness too,” she says slowly. “So did my grandmother. In our family we all hear a little more than we should. My grandmother used to say: the dark isn’t an enemy, it’s the empty place where there’s no song yet. Fill it.”',
      '“And if you ever can’t wake up – hold on to my voice. I’ll call until you come back.”',
    ],
  },

  hideMom: {
    title: 'Homework',
    text: [
      'Mum nods, but she doesn’t believe you. You don’t believe yourself either.',
      'The night is darker than usual. The stars above the town shine cold and motionless, like eyes that do not blink.',
    ],
  },

  ownMelody: {
    title: 'The night before the night',
    text: [
      'Two days to the concert. You sit on the bed with the guitar and the notebook. The words are there – written on napkins, in the margins of exercise books, in the dark. The melody isn’t.',
      'You try one note, then another. Nothing fits. And then you remember what Grandpa said: “A song isn’t invented. It’s found – like a path in a forest. You start from one note and listen for where the next one pulls you.”',
      'You remember the lessons too: the scale is the path, the steps between the notes are the strides, the chords are the ground beneath.',
      {
        ifFlag: 'know_scales',
        text: 'You know how notes line up in a scale now. Your fingers won’t wander.',
      },
      'The voice inside you is silent. For the first time it offers nothing. It waits.',
    ],
    choices: {
      write: 'Find your own melody – note by note',
      borrow: 'Take a melody you already know',
    },
  },

  melodyFound: {
    title: 'The path you found',
    text: [
      'You find it around three in the morning. Six notes up, then one down – where you don’t expect it – and silence. Exactly as much silence as it needs.',
      'You play it three times in a row and each time a shiver runs up your arms. This is it. It isn’t the most complicated melody in the world. But it is yours – from the first note to the rest at the end.',
      'The melody exists, but it lives only in your fingers. And fingers forget. You have to write it down – on a real staff, so it is still there tomorrow, and in a year.',
      'You write it in the notebook, in numbers and arrows, the way you can. Underneath you write the date.',
      '“I don’t know this one,” says the voice inside you. And there is something in the words you have never heard before: respect.',
    ],
  },

  melodyBorrowed: {
    title: 'Someone else’s path',
    text: [
      'You are too tired to search. You take a melody you have known for years – it’s good, it moves, your words lie well on it.',
      'You play it and it sounds fine. Too fine. Like something that has already been played a thousand times by a thousand hands.',
      'The voice inside you stirs contentedly: “Why search, when it has already been found?” You fall asleep feeling you have borrowed something you will have to give back.',
    ],
  },

  concertEve: {
    title: 'The deal',
    text: [
      'The night before the concert. You can’t sleep. The voice is stronger than ever – no longer a whisper, but something like a tide rising from within.',
      '“Tomorrow I will play,” it says. “You’ll be the best. You’ll have everything: applause, fame, {friend}. For aeons I waited to hear music. Let me make it. Just open the door for me. Only tonight.”',
      {
        ifFlag: 'voice_friend',
        text: 'You remember the first time it showed you where to put your finger. It felt like a good teacher then.',
      },
      {
        ifFlag: 'voice_scared',
        text: 'You remember it speaking in your place in the school corridor, too. Belyan went white. So did you.',
      },
      {
        ifFlag: 'voice_played',
        text: 'And on the little stage at the Star String you opened the door to it once already. People applauded someone who was not you.',
      },
      'Somewhere at the back of your mind, Grandpa is telling the story of Orpheus. The dark is patient. It always waits for you to turn around.',
    ],
    choices: {
      accept: '“All right. Only tonight.”',
      refuse: '“No. Tomorrow I play.”',
      tryRefuse: 'You try to say “no”, but your voice won’t come…',
    },
  },

  deal: {
    title: 'The open door',
    text: [
      'You say “yes”. Something warm and heavy slides into you like water into an empty glass – slowly, irresistibly, filling every corner.',
      'You fall asleep peacefully – for the first time in weeks. And you dream of nothing, because there is no longer anyone to dream.',
    ],
  },

  struggle: {
    title: 'The last chance',
    text: [
      'The dark is so deep in you that your words are its words. Your lips are already shaping the “yes”. All you have left is luck.',
    ],
    success:
      'At the last moment you hear Mum’s voice from the next room – she is singing softly, as on the nights when you were a baby – and you cling to it. “No!” you shout. The dark draws back – and waits for you in the dream.',
    failure: 'You try, but your mouth says “yes”. The door opens by itself, without a sound.',
  },

  tritoneHeard: {
    title: 'The interval',
    text: [
      'The professor plays the recording again. Everyone listens politely, with the face people wear for someone else’s holiday story: noise, crackle, nothing.',
      'But you can no longer just listen. Your fingers remember that evening over the fretboard in Tones – the two notes you marked that would not make peace. Six semitones. Neither near nor far. A sound that stands on the threshold and will not come in.',
      'It is here too. In the noise two notes repeat and repeat – like someone knocking at a door who cannot decide whether to enter.',
      '“Sir,” you say, louder than you meant to. “That isn’t noise. It’s an interval. The same one, from start to finish.”',
      'The hall goes so quiet you can hear the projector hum. The professor takes off his glasses, looks at you for a long time and plays the recording again – this time without breathing.',
      '“Say that again,” he says softly. “Which interval?”',
    ],
  },

  countBeats: {
    title: 'Counting',
    text: [
      'You stand still in the dark and do what you do over a sheet of music: you count.',
      'Ahead, Mum’s voice: “{hero}?” One, two. To the right, Mite calling his dog. One, two. Then Mum again, and Mite again – each time after exactly two beats, even as the pendulum of Grandma’s wall clock.',
      'Only the crying on the left keeps no time. It stops when the child draws breath, hiccups, starts again too soon. Choked and uneven.',
      'The things in the rock are counting. A living child is not.',
      'You turn your back on the even voices and walk towards the uneven one. The lantern trembles, gravel crunches under your shoes, and the crying comes closer – and more real.',
    ],
  },

  answerMode: {
    title: 'In its own tongue',
    text: [
      'The Dark sings. The same melody that has followed you since the night before your birthday – and for the first time you hear it not as fear but as music.',
      'A half step up, then a leap, then down again, slowly, like feet on an old stone stair. You know that stair. The old songs of the Balkans walk it, and the lament of flamenco. Only now it is enormous, and the sky is singing it.',
      {
        ifNotFlag: 'zann_missed',
        text: 'Whatever old Tsanko played in his attic room walked the same steps.',
      },
      'You lift the guitar and answer. The same steps, the same stair. Not to fight. To say: I hear you.',
      'The Dark falls silent. In the quiet that follows there is no threat. There is something else – like the breath of someone who has talked to himself for a long time and suddenly realises somebody was listening.',
      '“No one has ever answered me,” it says. And it sounds less enormous.',
    ],
    choices: {
      fight: 'Strike it anyway – but now you know who it is',
      play: 'Play your own song',
    },
  },

  remembered: {
    title: 'Familiar',
    text: [
      'You lie in the dark and wait for sleep. But before it comes the voice – and this time it is not a stranger.',
      '“You,” it says, and there is something like a smile in the word. “You have been here before. I remember your hands. I remember how you stopped – or how you didn’t.”',
      'You don’t understand how it knows. But somewhere in you there is a memory too: a string ringing, and a night that has already ended once.',
      '“This time,” it adds softly, “listen carefully. The story is a circle. Only someone who has walked it can see where it closes.”',
    ],
  },

  fourVoices: {
    title: 'A conversation of four voices',
    text: [
      'The dark opens – and instead of one face you see four.',
      'One face is a nameless colour and smells of well water. One breathes under the sea. One calls with your mother’s voice. One looks through a window with no city behind it. Some of them you know. Some you are seeing for the first time.',
      {
        ifFlag: 'saw_colour',
        text: 'One of the faces you know from close to: you once leaned over the well, and it rose to meet you.',
      },
      {
        ifFlag: 'colour_weak',
        text: 'And you remember that same face shrinking and draining back down when it met a song instead of fear.',
      },
      {
        ifFlag: 'saw_beyond',
        text: 'You once looked closely at the thing behind the window, too. Since then you know it has no bottom.',
      },
      '“We are not four,” they say with one voice. “We are one. You only met us from four sides, the way a man walks round a mountain and thinks he has seen four mountains.”',
      '“We drank because we were hungry. We breathed because we were alone. We imitated because we did not know how to sing. We watched because no one ever watched us.”',
      'And for the first time you understand: the Dark is not evil. The Dark is vast, lonely and clumsy. Like a child who does not know how to ask.',
      '“You saw us whole,” they say. “No one has ever seen us whole.”',
    ],
    choices: {
      circle: '“I know how this ends. I have been here. Let us close it together.”',
      fight: 'Stand against them once more – but now you know who they are',
      play: 'Play them your own song',
    },
  },

  finalDream: {
    title: 'The Dark',
    text: [
      'You rush through pitch darkness. This time you don’t run.',
      'The presence thickens before you into a silhouette – vast, faceless, as old as nothing itself. Around it, space bends into angles that do not exist, and the stars behind it tremble, as though their light hesitated to pass.',
      '“I am what you came from and what you will return to,” it says. “Nothing gives birth to everything. For aeons I listened to silence. Give me your hands, and at last I will sing.”',
      {
        ifItem: 'feather',
        text: 'The grey feather in your pocket is warm, like a small living heart.',
      },
      {
        ifFlag: 'zann_saved',
        text: 'Somewhere far away, as if through a thick wall, you hear Old Tsanko’s gadulka. He is still playing. The window is still shut.',
      },
      {
        ifFlag: 'echo_learned',
        text: 'And then the Dark speaks in Mum’s voice – gentle, warm, familiar. Only it is one heartbeat late. You know what that is now.',
      },
      {
        ifItem: 'starglass',
        text: 'The star-glass in your pocket rings softly – like a little bell that remembers the way home.',
      },
      {
        ifFlag: 'recipe_voice',
        text: 'The fourth line of the recipe, the one in darker ink, comes to you by itself. You did not think of it.',
      },
      {
        ifFlag: 'listener_remembers',
        text: '“You are here again,” it says. And for a moment there is something in that enormous voice that resembles gladness.',
      },
    ],
    choices: {
      fourVoices: 'Speak to all four voices at once',
      answerMode: 'Answer it in its own mode',
      ask: '“What do you want?”',
      fight: 'Stand up to the Dark',
      play: 'Hold the feather tight and play your own song to the Dark',
    },
  },

  darkTalk: {
    title: 'What do you want?',
    text: [
      '“What do you want?” you ask. Your voice doesn’t tremble. Almost.',
      'The dark is silent for a long time. Then it answers – not with words but with a feeling that floods you like a cold sea: endlessness, silence, a loneliness older than the stars. Aeons without a single sound. Countless worlds it drifted past, deaf.',
      '“I was looking for light,” it says at last. “I thought I had to take it. That if I had your hands, I would have the song.”',
      {
        ifFlag: 'colour_home',
        text: '“You sent the other one home,” it says. “The small, hungry one. I saw it rise towards the Swan. No one had ever shown the way to a thing like us.”',
      },
      'It isn’t so frightening any more. You know what it is – and you know you can answer it.',
    ],
    choices: {
      fight: 'Stand up to the Dark',
      play: 'Hold the feather tight and play your own song to the Dark',
    },
  },

  darkDuel: {
    title: 'The battle in the dream',
    text: [
      'You clash not with fists but with will. The Dark is as strong as the Darkness in you. Everything you gathered on the way – every face, every word, every song you kept – protects you now.',
      {
        ifFlag: 'knows_the_interval',
        text: 'You recognise the interval it strikes with – the same six semitones from the professor’s recording. You know how it sounds. That is not much, but it is not nothing.',
      },
      'If you lose four rounds, the dark swallows you.',
    ],
  },

  concert: {
    title: 'The concert',
    text: [
      'You wake at sunrise – quiet and light, as if someone had washed your soul. The voice is somewhere deep down, quiet and small, like an echo in a distant cave.',
      'That evening the hall is full. Grandma, Grandpa, Mum and Dad Vladko are in the front row. In the last row, half hidden in shadow, sits the guest professor with his tired eyes.',
      {
        ifFlag: 'belyan_friend',
        text: 'By the wall, Belyan is drumming his fingers on his knee. He gives you a thumbs-up.',
      },
      {
        ifFlag: 'viktoria_comes',
        text: '{friend} sits in the last row, headphones round ‹her|his› neck. ‹She waves|He waves›.',
      },
      {
        ifNotFlag: 'viktoria_comes',
        text: 'You look for {friend}, but ‹she isn’t|he isn’t› there. Maybe that’s how it should be.',
      },
      {
        ifFlag: 'listened',
        text: 'The guest professor watches you the way he watched you in the lecture hall: like a man who has found the one person listening.',
      },
      'You sit down on the chair. The voice is silent – or it is no longer a voice, just the silence between the notes.',
    ],
    choices: {
      own: 'Play your own song',
      cover: 'Play the song everyone knows',
    },
    locked: {
      own: 'You have no song of your own. Not one verse made it onto paper – and tonight is late to begin.',
    },
  },

  lightEnd: {
    title: 'The Dark Shines',
    text: [
      'The feather trembles in your fingers. You don’t look back. You start to play – the song written on napkins and in notebooks, a little crooked and entirely yours.',
      'The dark goes still. The sound spreads through it like light through an old cathedral, illuminating vaults no one has seen since creation. For the first time, the endless silence has an echo.',
      '“So that’s what it was,” it says, almost tenderly. “That’s why I was looking for light. Not to eat it – to hear it.”',
      'It doesn’t vanish. It becomes the silence between your notes – the pause in which a song draws breath. At the concert you play your own song, and some swear that during the last chord the lights in the hall flicker like stars. In the last row, the guest professor takes off his glasses and wipes them for a long time.',
      'That same night, at the Rozhen Observatory, the receivers record something no one can explain: in the noise between the stars, very softly, a melody is playing. Yours.',
      {
        ifFlag: 'colour_home',
        text: 'And from the direction of Cygnus, barely audible, a second one answers it – short and grateful, like a greeting from someone who is home.',
      },
      'The dark shines. Nothing gives birth to everything.',
    ],
  },

  guitaristEnd: {
    title: 'The Guitarist',
    text: [
      'You play your own song. The first note is hesitant, the second firm, the third yours.',
      {
        ifFlag: 'viktoria_comes',
        text: 'In the last row, {friend} has taken off ‹her|his› headphones.',
      },
      {
        ifFlag: 'viktoria_saved',
        text: '‹She is|He is› holding the shell from Maglitsa. When you finish, ‹she puts|he puts› it to ‹her|his› ear and smiles – as if the sea had heard too.',
      },
      'When you finish, for a moment there is total silence – that full, living silence in which a whole hall holds its breath. Then the hall erupts.',
      'The voice is somewhere far away, defeated but not destroyed – the dark never dies, it only waits. But tonight the song is stronger than it.',
      'That night you dream of stars. You aren’t rushing through the dark – you stand on a hill and listen to them. You are a guitarist.',
    ],
  },

  goodStartEnd: {
    title: 'A Good Start',
    text: [
      'You play cleanly, beautifully, without a mistake. People clap, Grandma cries, Grandpa whistles through two fingers.',
      'But as you bow, something unborn is still bubbling in your belly – your own song. It isn’t ready. It will be. And somewhere very deep, the voice is waiting too – patient as the dark it came from.',
      'This is a good start. Every guitarist started here.',
    ],
  },

  puppetEnd: {
    title: 'Puppet',
    text: [
      'At the concert you play like a god. The tunes are so beautiful and so alien that some listeners weep without knowing why, and others leave in the middle of the song, pale. The hall is on its feet.',
      'Only you are watching it all from the side, as if through thick glass – your hands move, but you aren’t moving them.',
      '“Thank you. I know,” the voice says with your mouth when someone praises you.',
      'Somewhere deep inside, a [boy|girl|child] is waiting to wake up. Maybe some day someone will call [him|her|them] by [his|her|their] name – with a voice strong enough to reach the bottom of the dark.',
    ],
  },

  circleEnd: {
    title: 'The Circle',
    text: [
      'You lift the guitar – and you play neither against the Dark nor for it. You play with it.',
      'The first note you heard on the night before your birthday comes back to you. Only now you know where it came from: from the Dark itself, waiting for someone to answer.',
      'The four voices sing with you. The Colour gives its light back. The Old One lets the sea go. The Echo sings its own words for the first time. And the thing behind the window opens the wall – and beyond it there is a town, small and warm, with windows where someone is playing.',
      'Somewhere far away, on the night before a birthday, a child falls asleep – and in the noise between the stars hears something like a note.',
      'The story does not end. It closes. And begins again – but this time the Dark knows there will be someone to hear it.',
    ],
  },

  silenceEnd: {
    title: 'Silence',
    text: [
      'Your inspiration goes out like a candle in the wind. One evening you put the guitar in its case and push it under the bed, next to the old lesson book.',
      'Weeks pass. Sometimes at night you think the strings are ringing on their own – softly, faintly, like someone calling you from far away. But you don’t open the case.',
      'They say silence is music too. But not this kind. This is the silence the Listener knew for an eternity – and now you know how cold it is.',
    ],
  },
}
