/* The camera crew: send the film in, and get ready for the next game. Hands you to: basics (what families see). */
module.exports = {
  title: 'Send in the film', who: 'crew', next: 'basics',
  h: 'You film it.', y: 'We cut it', sub: 'For whoever is on the camera.',
  say: 'Hey, you\'re the one on the camera, so this one\'s for you. Two things. Send in your film, and get ready for the next game. It takes about a minute.',
  start: '/sites/app/crew.html?demo=crew',
  steps: [
    { step: 'Send in your film', h: 'Your', y: 'film jobs', sub: 'Games that still need film are on top.', say: 'Step one, send in your film. Any game that still needs it is right here at the top.', point: '.fd-send' },
    { h: 'Paste', y: 'the link', sub: 'On YouTube, set it to Unlisted first.', say: 'Put your video on YouTube, and set it to Unlisted. Then paste the link right in this box.', fill: [['.fd-send input[name=link]', 'https://youtu.be/lb3QPwp4FGA', 'paste']], hold: .5 },
    { h: 'Send', y: 'it in', sub: 'The cut starts by itself.', say: 'Hit Send it in, and you\'re done. The cut starts by itself, and the coach knows it\'s on the way.', click: '.fd-send .btn-primary', tap: .35, expect: ['body', 'Getting ready'], hold: 1 },
    { step: 'Get ready', cue: 'get ready', h: 'Your', y: 'next game', sub: 'Kickoff, field, and who to call.', say: 'Step two, get ready. Here\'s your next game. When to be there, where to go, and who to call.', point: '.cr-in' },
    { h: 'Run', y: 'the checklist', sub: 'Before every kickoff.', say: 'And right before kickoff, run through this checklist. Battery charged. Tripod up high, on the fifty. Both teams in the picture.', click: '.cr-in details summary', tap: .35, hold: 1 }
  ],
  bye: 'That\'s the whole job. Film it, upload it, send the link. Next up, see what the families see.', endH: 'Film it.', endY: 'Send it.'
};
