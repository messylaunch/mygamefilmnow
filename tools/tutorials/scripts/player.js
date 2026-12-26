/* A player's first look at the Film Room (the player app). */
module.exports = {
  title: 'Your Film Room', who: 'players', mins: 1,
  h: 'Your', y: 'Film Room', sub: 'Homework, your plays, and your highlight reel.',
  say: 'This is your Film Room. Here is how to use it.',
  start: '/sites/team/index.html?demo=player',
  steps: [
    { h: 'Start', y: 'on Home', sub: 'Coach\'s homework is always on top.', say: 'Home shows your week. Your coach\'s homework is always on top, so do that first.', point: 'main .btn-primary' },
    { h: 'Go to', y: 'the play', sub: 'One tap takes you to the exact play.', say: 'Tap the button, and it takes you to the exact play your coach picked.', click: 'main .btn-primary', hold: 2 },
    { h: 'Ask', y: 'your coach', sub: 'Your question goes to Coach with the play attached.', say: 'Not sure what you were supposed to do? Type a question under the play. It goes to your coach with the play attached.', type: ['#cInput', 'Coach, do I block down here?'] },
    { h: 'Next', y: 'play', sub: 'Or tap any play in the list.', say: 'Tap Next play to keep going, or pick any play from the list.', click: '.btn-primary:has-text("Next play")', hold: 1.2,
      after: async pg => { for (let i = 0; i < 12 && await pg.locator('#tagBtn.tagged').count(); i++) { await pg.locator('.btn-primary:has-text("Next play")').click(); await pg.waitForTimeout(400); } } },
    { h: 'Tag', y: 'yourself', sub: 'Tagged plays are saved for your reel.', say: 'When you are in a play, tap Tag me. Tagged plays are saved for your highlight reel.', click: '#tagBtn', hold: .8 },
    { h: 'Your', y: 'highlight reel', sub: 'Highlight Mode is a one-time unlock.', say: 'Now tap Reel. This is where your highlight tape lives. Highlight Mode is a one time unlock, so ask a parent.', click: 'a[href="highlights.html"]', hold: 1.5 },
    { h: 'Pick, order,', y: 'add music', sub: 'Then publish. You and a parent decide who sees it.', say: 'Once it is open, pick your best plays, put them in order, and add music. Then publish it to your profile. You and a parent decide who can see it.',
      go: '/sites/team/highlights.html?demo=unlock', before: pg => pg.addStyleTag({ content: '#gpToast{display:none!important}' }), point: '#publishBtn', hold: 1 }
  ],
  bye: 'That\'s it. Go watch your plays.', endH: 'Go watch', endY: 'your plays.', endSub: 'Homework first. Then the reel.'
};
