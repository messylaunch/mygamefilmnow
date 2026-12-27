/* The Play Cutter: watch the game, mark plays as you go, clean up the sound, add your own voice, export. */
module.exports = {
  title: 'Play Cutter: cut as you watch', who: 'staff', mins: 2,
  h: 'Cut plays', y: 'as you watch', sub: 'The Play Cutter, start to finish.',
  say: 'This is the Play Cutter. Here is how to watch a game and cut it as you go.',
  start: '/sites/app/cutter/index.html#sample',
  desk: { page: 1280 },   // the editor needs the room: at the usual 1024 the video box gets squeezed
  mic: 'Watch number twelve here. Great block on the edge, and we are gone for the first down.',   // what the pretend microphone hears during the voice-over steps
  /* this is recorded on the website's sample, which says "this sample forgets it" after a voice take. The video shows what Play Cutter itself says. */
  setup: async pg => { await pg.addStyleTag({ content: '#voMicRow{display:none!important}' });   // the recorder's pretend microphones have odd names; most people have one and never see this row
    await pg.evaluate(() => { const f = document.getElementById('flash'); new MutationObserver(() => { const m = /^Your voice is on the film: ([\d:]+)\./.exec(f.textContent); if (m) f.textContent = `Your voice is saved: ${m[1]}. Click to undo.`; }).observe(f, { childList: true }); }); },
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
    { h: 'Add', y: 'your own voice', sub: 'Open voice-over. Go to where you want to start talking.', say: 'Want to talk over the film? Open voice over, and go to the spot where you want to start.', click: '#voBtn', hold: .6,
      phone: { before: async pg => { await pg.locator('#sndX').click({ timeout: 1500 }).catch(() => {}); await pg.evaluate(() => scrollTo(0, 0)); } },   // on a phone the sound panel is a sheet over the buttons: close it first
      after: async pg => { await pg.evaluate(() => { const v = document.querySelector('#v'); v.pause(); v.currentTime = 100.2; }); } },   // just before a play, standing still, the way a person would line it up
    { h: 'Record', y: 'and talk', sub: 'It counts 3, 2, 1. Then the game plays.', say: 'Press Record my voice. It counts down from three, then the game plays and you talk. Call the play. Name the kid who made the block.', click: '#voRec', hold: 4.2,
      phone: { still: true, before: async pg => { await pg.evaluate(() => scrollTo(0, 0)); } } },   // keep the game on screen above the sheet
    { h: 'Press again', y: 'to stop', sub: 'The purple strip is your voice. Record over a spot to redo it.', say: 'Press it again to stop. The purple strip under the film is your voice. To redo a line, go back and record over it.', click: '#voRec', hold: 1.6, phone: { still: true } },
    { h: 'Export', y: 'the plays', sub: 'Each play is its own clip, with the clean sound and your voice.', say: 'When you are done, close the panel and press Export plays. Each play comes out as its own clip, with the cleaned up sound and your voice.',
      before: async pg => { await pg.locator('#voX').click({ timeout: 1500 }).catch(() => {}); }, click: '#exportBtn', hold: 1.5 }
  ],
  bye: 'That\'s it. Watch, mark, clean up, add your voice, export.', endH: 'Watch. Mark.', endY: 'Export.', endSub: 'Keys: T marks a play, R records your voice, ? shows them all.'
};
