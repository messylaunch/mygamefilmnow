/* The highlight tape: pick plays, order them, trim one, put the ring on yourself, pick a beat, save it. Comes after player (and after guest). It is the end of the line: a kid is never sent on to a video about paying. */
module.exports = {
  title: 'Make your highlight tape', who: 'players',
  h: 'Let\'s build', y: 'your tape', sub: 'Your 20 best plays, your way.',
  say: 'Alright, let\'s build your tape. Five steps. Add your plays, put them in order, clean them up, pick your music, and save it.',
  start: '/sites/team/highlights.html?demo=player',
  setup: async pg => { await pg.addStyleTag({ content: '#gpToast{display:none!important}' });
    /* the touchdown starts fourth, so there is a good reason to drag it to the top */
    for (let i = 0; i < 3; i++) { await pg.locator('.tape-row .grip').nth(i).press('ArrowDown'); await pg.waitForTimeout(120); }
    if (!/TD/.test(await pg.locator('.tape-row').nth(3).textContent())) throw new Error('the touchdown is not fourth on the tape'); await pg.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0); }); },
  steps: [
    { step: 'Add your plays', h: '20 spots.', y: 'Make them count', sub: 'The bar fills up as you go.', say: 'Step one, add your plays. You get twenty spots, and this bar fills up as you go.', point: '#meter' },
    { h: 'See one', y: 'you like? Tap it', sub: 'It drops right into your tape.', say: 'Here\'s every play you\'re in. See one you like? Tap it, and it drops right into your tape.',
      before: async (pg, shape, hand) => { await hand.click('#srcTabs [data-src=tagged]'); await hand.wait(700); }, click: '#pickArea .gp-card:not(.sel) [data-act=pick]', hold: 1 },
    { step: 'Put them in order', h: 'Best ones', y: 'go first', sub: 'Hold the dots and drag.', say: 'Step two, put them in order. Hold these dots, and drag your best one up to the top. A scout makes up his mind in about thirty seconds, so lead with it.',
      after: async (pg, shape, hand) => { const y = await pg.evaluate(() => { const r = [...document.querySelectorAll('.tape-row')]; return r[3].getBoundingClientRect().top - r[0].getBoundingClientRect().top; }); await hand.drag('.tape-row:nth-child(4) .grip', 0, -y - 8, 1100); await hand.wait(300);
        if (!/TD/.test(await pg.locator('.tape-row').first().textContent())) throw new Error('the touchdown did not land first'); }, hold: .3 },
    { step: 'Clean them up', h: 'Tap a play', y: 'to fix it', sub: 'Every play can be trimmed.', say: 'Step three, clean them up. Tap any play to open it.', click: '.tape-row:nth-child(1) .mid', hold: .6 },
    { h: 'Cut', y: 'the slow part', sub: 'Drag the ends in.', say: 'Drag the ends in, and cut out the standing around.', still: true, after: async (pg, shape, hand) => { const w = await pg.evaluate(() => document.querySelector('#track').getBoundingClientRect().width); await hand.drag('#track [data-h=in]', w * .2, 0, 900); }, hold: .3 },
    { h: 'Put the ring', y: 'on you', sub: 'Tap Spot me, then tap yourself.', say: 'Now tap Spot me, then tap yourself on the video. That puts a ring on you, so everybody knows who to watch.', click: '#fix [data-f=spot]', still: true,
      after: async (pg, shape, hand) => { await hand.wait(400); await hand.tapAt('#fixStage', .42, .58); await hand.wait(1100); await hand.click('#fix [data-f=done]'); }, hold: .3 },
    { step: 'Pick your music', h: 'Find', y: 'your beat', sub: 'Tap play to hear it. Tap the card to use it.', say: 'Step four, pick your music. Tap play to hear one, and tap the card to put it on your tape. You can add your own song too.', click: '#music [data-m=scatback]', tap: .6, hold: .8 },
    { step: 'Save it', h: 'Save', y: 'to your profile', sub: 'That\'s the one family and scouts see.', say: 'Last step, save it. This is the one your family and the scouts are going to see. And you can come back and change it any time.', click: '#publishBtn', expect: ['body', 'Saved'], hold: 1.2 }
  ],
  bye: 'And there it is. That\'s your tape. Your family can watch it right on your profile. Now go show it off.', endH: 'That\'s', endY: 'your tape.'
};
