/* The Play Cutter: watch the game, mark plays as you go, clean up the sound, export. */
module.exports = {
  title: 'Play Cutter: cut as you watch', who: 'staff', mins: 2,
  h: 'Cut plays', y: 'as you watch', sub: 'The Play Cutter, start to finish.',
  say: 'This is the Play Cutter. Here is how to watch a game and cut it as you go.',
  start: '/sites/app/cutter/index.html#sample',
  desk: { page: 1280 },   // the editor needs the room: at the usual 1024 the video box gets squeezed
  steps: [
    { h: 'The plays', y: 'are already found', sub: 'Yellow blocks are plays. Gaps are dead time.', say: 'When you open a game, the plays are already found for you. On the bar, the yellow blocks are plays, and the gaps are dead time.', point: '#scrub' },
    { h: 'Watch it', y: 'like any video', sub: 'Skip, change speed, go full screen.', say: 'Press play and watch it like any video. You can skip ahead, change the speed, or go full screen.', click: '#pp', hold: 2.2 },
    { h: 'Whole', y: 'game', sub: 'Watch straight through, dead time and all.', say: 'Switch to Whole game to watch straight through, dead time and all.', click: '[data-mode="all"]', hold: .8,
      after: async pg => { await pg.evaluate(() => { const v = document.querySelector('#v'); v.currentTime = 120.5; const p = v.play(); if (p) p.catch(() => {}); }); } },
    { h: 'Mark a play', y: 'when it starts', sub: 'Tap Mark play.', say: 'See a play that got missed? Tap Mark play right when it starts.', click: '#markBtn', hold: 2.6 },
    { h: 'Tap again', y: 'when it ends', sub: 'The video keeps playing.', say: 'Tap it again when the play ends. The video keeps going, so you can cut the whole game without stopping.', click: '#markBtn', hold: 1 },
    { h: 'Fix', y: 'the edges', sub: 'Half a second at a time.', say: 'Was the start a little late? Use the arrows next to Start here and End here. Each tap moves the edge half a second.', click: '.trim .ic >> nth=0', hold: .8 },
    { h: 'Clean up', y: 'the sound', sub: 'Open the sound panel.', say: 'Now the sound. Open the sound panel.', click: '#sndBtn', hold: .5 },
    { h: 'Noise', y: 'gate', sub: 'Keeps side talk out when nobody is on the mic.', say: 'Switch on the noise gate. It turns the sound down when nobody is on the mic, so side conversations stay out of the clip.', click: 'label.sw:has(#gateOn)', hold: .6 },
    { h: 'Set the', y: 'sensitivity', sub: 'Turn the knob, or tap Set it for me.', say: 'Turn the sensitivity knob until the background talk drops out. Or tap Set it for me, and it picks a level from this game.', click: '#autoGate', hold: 1 },
    { h: 'Even out', y: 'the volume', sub: 'Every clip plays at the same level.', say: 'Then switch on Even out the volume, so every clip plays at the same level.', click: 'label.sw:has(#normOn)', hold: 1 },
    { h: 'Export', y: 'the plays', sub: 'Each play is its own clip, with the clean sound.', say: 'When you are done, close the panel and press Export plays. Each play comes out as its own clip, with the cleaned up sound.',
      before: async pg => { await pg.locator('#sndX').click().catch(() => {}); }, click: '#exportBtn', hold: 1.5 }
  ],
  bye: 'That\'s it. Watch, mark, clean up, export.', endH: 'Watch. Mark.', endY: 'Export.', endSub: 'Keys: T marks a play, K plays and pauses, ? shows them all.'
};
