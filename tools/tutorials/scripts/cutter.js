/* The Play Cutter: watch the game, mark plays as you go, label them, clean up the sound, add your own voice, export. Comes after staff, hands you to: coach. */
module.exports = {
  title: 'Cut a game', who: 'staff', next: 'coach',
  h: 'Watch it', y: 'and cut it', sub: 'The Play Cutter, start to finish.',
  say: 'Alright, a game just came in. Let\'s cut it. Five steps. Watch the game, mark the plays, clean the sound, add your voice, and export it.',
  start: '/sites/app/cutter/index.html#sample',
  desk: { page: 1280 },   // the editor needs the room: at the usual 1024 the video box gets squeezed
  mic: 'Watch number twelve here. Great block on the edge, and we are gone for the first down.',   // what the pretend microphone hears during the voice-over steps
  /* this is recorded on the website's sample, which says "this sample forgets it" after a voice take. The video shows what Play Cutter itself says. */
  setup: async pg => { await pg.addStyleTag({ content: '#voMicRow{display:none!important}' });   // the recorder's pretend microphones have odd names; most people have one and never see this row
    await pg.evaluate(() => { const f = document.getElementById('flash'); new MutationObserver(() => { const m = /^Your voice is on the film: ([\d:]+)\./.exec(f.textContent); if (m) f.textContent = `Your voice is saved: ${m[1]}. Click to undo.`; }).observe(f, { childList: true }); }); },
  steps: [
    { step: 'Watch the game', h: 'Yellow', y: 'is a play', sub: 'The gaps are dead time.', say: 'Step one, watch the game. Most of the plays are already found for you. On this bar, yellow is a play, and the gaps are dead time.', point: '#scrub' },
    { h: 'Press play', y: 'like any video', sub: 'Skip, change speed, go full screen.', say: 'Press play, and watch it like any other video. Skip ahead, speed it up, go full screen, whatever you like.', click: '#pp', hold: 1.6 },
    { h: 'Whole', y: 'game', sub: 'Dead time and all, so nothing slips by.', say: 'Switch to Whole game to see everything, so nothing slips by you.', click: '[data-mode="all"]', hold: .5,
      after: async pg => { await pg.evaluate(() => { const v = document.querySelector('#v'); v.currentTime = 120.5; const p = v.play(); if (p) p.catch(() => {}); }); } },
    { step: 'Mark the plays', h: 'Missed one?', y: 'Mark it', sub: 'It backs up three seconds for you.', say: 'Step two, mark the plays. See one that got missed? Hit Mark play at the snap. It backs up three seconds, so you never cut it too close.', click: '#markBtn', hold: 2.2 },
    { h: 'Hit it again', y: 'when it\'s over', sub: 'The game keeps rolling.', say: 'Hit it again when the play is over. The game keeps rolling, so you never have to stop.', click: '#markBtn', hold: .8 },
    { h: 'Say', y: 'what it was', sub: 'Run, pass, touchdown. One tap.', say: 'Now say what it was. Run, pass, touchdown. One tap, and it\'s labeled.', click: '.row.on .chip[data-val="run"], .chip[data-val="run"]', hold: .6 },
    { h: 'Fix', y: 'the edges', sub: 'Half a second at a time.', say: 'Started a little late? These arrows move it half a second at a time.', click: '.trim .ic >> nth=0', hold: .6 },
    { step: 'Clean the sound', h: 'Open', y: 'the sound panel', sub: 'Fix the noise and the volume.', say: 'Step three, clean the sound. Open up the sound panel.', click: '#sndBtn', hold: .4 },
    { h: 'Noise', y: 'gate', sub: 'Keeps side talk out of the clip.', say: 'Turn on the noise gate. That keeps side conversations out when nobody\'s on the mic.', click: 'label.sw:has(#gateOn)', hold: .5 },
    { h: 'Set it', y: 'for me', sub: 'It listens and picks the level.', say: 'Not sure where to set it? Tap Set it for me, and it listens to the game and picks the level.', click: '#autoGate', hold: .8 },
    { h: 'Even out', y: 'the volume', sub: 'No more reaching for the remote.', say: 'Then even out the volume, so every clip plays at the same level.', click: 'label.sw:has(#normOn)', hold: .8 },
    { step: 'Add your voice', h: 'Go to the spot', y: 'where you\'ll talk', sub: 'Then open voice-over.', say: 'Step four, add your voice. Open voice over, and go to the spot where you want to start talking.', click: '#voBtn', hold: .4,
      phone: { before: async pg => { await pg.locator('#sndX').click({ timeout: 1500 }).catch(() => {}); await pg.evaluate(() => scrollTo(0, 0)); } },   // on a phone the sound panel is a sheet over the buttons: close it first
      after: async pg => { await pg.evaluate(() => { const v = document.querySelector('#v'); v.pause(); v.currentTime = 100.2; }); } },   // just before a play, standing still, the way a person would line it up
    { h: 'Three, two, one,', y: 'talk', sub: 'Call the play. Name the kids.', phone: { h: '3, 2, 1,', still: true, before: async pg => { await pg.evaluate(() => scrollTo(0, 0)); } },   // keep the game on screen above the sheet
      say: 'Hit Record. It counts you down, then the game plays, and you talk. Call the play, and shout out the kid who made the block.', click: '#voRec', hold: 4.6 },
    { h: 'Hit it again', y: 'to stop', sub: 'The purple strip is your voice.', say: 'Hit it again to stop. That purple strip is your voice. Mess up? Just go back and record right over it.', click: '#voRec', hold: 1.2, phone: { still: true } },
    { step: 'Export it', h: 'Export', y: 'the plays', sub: 'Every play is its own clip.', say: 'Last step, export it. Every play comes out as its own clip, with your clean sound and your voice on it.',
      before: async pg => { await pg.locator('#voX').click({ timeout: 1500 }).catch(() => {}); }, click: '#exportBtn', hold: 1.2 }
  ],
  bye: 'And that game is cut. Nice work. Next up, the coach checks it and posts it.', endH: 'That game', endY: 'is cut.'
};
