/* The camera crew: send the film in, and get ready for the next game. */
module.exports = {
  title: 'Send in the film', who: 'crew', mins: 1,
  h: 'Send in', y: 'the film', sub: 'For whoever films the game.',
  say: 'If you film the games, this one is for you. Sending in film takes about a minute.',
  start: '/sites/app/crew.html?demo=crew',
  steps: [
    { h: 'Your', y: 'film jobs', sub: 'Games that still need film are on top.', say: 'This page is your job list. Any game that still needs film is at the top.', point: '.fd-send' },
    { h: 'Paste', y: 'the link', sub: 'Upload to YouTube as Unlisted first.', say: 'After the game, upload your video to You Tube, and set it to Unlisted. Then paste the link in the box.', click: '.fd-send [data-try]', hold: .6 },
    { h: 'Send', y: 'it in', sub: 'The cut starts by itself.', say: 'Press Send it in. That is your whole job. The cut starts by itself, and the coach hears that film is on the way.', click: '.fd-send .btn-primary', hold: 1.6 },
    { h: 'Your', y: 'next game', sub: 'Kickoff, field, and who to call.', say: 'Below that is your next game. Kickoff time, the field, directions, and who to call.', point: '.cr-in' },
    { h: 'Before', y: 'kickoff', sub: 'Run the checklist.', say: 'Before kickoff, open the checklist. Battery charged, tripod up high on the fifty, both teams in the picture, and You Tube set to Unlisted.', click: '.cr-in details summary', hold: 1 }
  ],
  bye: 'That\'s it. Film it, upload it, send the link.', endH: 'Film it.', endY: 'Send the link.', endSub: 'Trouble uploading? Tap ? and ask for a person.'
};
