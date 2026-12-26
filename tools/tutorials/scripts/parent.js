/* A parent adds their player: team, player, pass, then the permission form. */
module.exports = {
  title: 'Add your player', who: 'parents', mins: 2,
  h: 'Add', y: 'your player', sub: 'Three steps, then your OK.',
  say: 'Here is how a parent adds their player. It takes about two minutes.',
  start: '/sites/app/account.html?demo=fan',
  steps: [
    { h: 'Open', y: 'My Players', sub: 'It\'s in your account.', say: 'Sign in and open your account. Then tap My Players.', click: '.side-nav [href="#players"]' },
    { h: 'Tap', y: 'Add my player', sub: 'Each player gets their own pass.', say: 'Tap Add my player.', click: 'main .btn-primary.btn-lg' },
    { h: 'Step 1.', y: 'Pick the team', sub: 'Not listed? Tap "My team isn\'t here".', say: 'Step one. Pick the team your player is on. If your team is not on the list, tap My team isn\'t here, and we will help get it set up.', click: '#gfnModal .ap-row[data-t="eagles12u"]' },
    { h: 'Step 2.', y: 'Pick your player', sub: 'Not on the roster yet? Type the name.', say: 'Step two. Pick your player. If they are not on the roster yet, type their name, and we check it with the coach.',
      fill: [['#gfnModal label.ap-row:has(input[value="luis-ramos"])']], click: '#apForm button[type=submit]' },
    { h: 'Step 3.', y: 'Pick the pass', sub: 'Every game this season, cut play by play.', say: 'Step three. Pick the pass. It covers every game this season, cut play by play.', click: '#apForm button[type=submit]' },
    { h: 'Pay', y: 'for the pass', sub: 'If paying online isn\'t open yet, you send a request instead.', say: 'Pay for the pass. If paying online is not open for your team yet, you send a request instead, and we reach out to finish.', click: '#gfnPay', hold: .8 },
    { h: 'One thing left:', y: 'your OK', sub: 'Nothing is shown until you sign.', say: 'One thing left, and it is the important one. Nothing about your player is shown until you say yes. Tap Set up.', click: '#gfnModal a[href^="consent.html"]', hold: .8 },
    { h: 'About you,', y: 'then your player', sub: 'Only the birth year. Never an address or a phone.', say: 'The form asks about you first, then a little about your player. We only ask for the birth year. Kids never give us their own email or phone.',
      point: '#ky', after: async pg => { await pg.selectOption('#ky', '2014'); }, hold: .4 },
    { h: 'Who can', y: 'see the profile?', sub: 'You can change this any time.', say: 'Choose who can see the profile. Everyone, family only, or friends you approve. You can change it any time.', click: 'label:has(input[name="pv"]) >> nth=1' },
    { h: 'Sign', y: 'with your name', sub: 'Tick the boxes and type your full name.', say: 'Tick the three boxes, type your full name to sign, and tap the button.', fill: [['#c1'], ['#c2'], ['#c3'], ['#sig', 'John Smith']], click: '#go', hold: 1.5 },
    { h: 'Your player', y: 'is in', sub: 'Every game the team posts lands on your account.', say: 'Your player is in. Every game the team posts now shows up on your account, and you can jump straight to their plays.', point: 'main .btn-primary' }
  ],
  bye: 'That\'s it. You can add another player the same way.', endH: 'Your player', endY: 'is in.', endSub: 'Another kid on a team? Add them the same way.'
};
