/* A parent adds their player: team, player, pass, then the permission form. Comes after the basics, hands you to: player. */
module.exports = {
  title: 'Add your player', who: 'parents', next: 'player',
  h: 'Let\'s add', y: 'your player', sub: 'Four steps. About two minutes.',
  say: 'Hey, got a kid on the team? Let\'s get them added. Four steps. Pick the team, pick your player, get the pass, and give your OK. I\'m right here with you.',
  start: '/sites/app/account.html?demo=fan',
  steps: [
    { step: 'Pick the team', h: 'Open', y: 'My Players', sub: 'It\'s in your account.', say: 'Step one, pick the team. From your account, tap My Players.', click: '.side-nav [href="#players"]' },
    { h: 'Tap', y: 'Add my player', sub: 'Each player gets their own pass.', say: 'Then hit Add my player.', click: 'main .btn-primary.btn-lg' },
    { h: 'Tap', y: 'their team', sub: 'Don\'t see it? There\'s a video for that too.', say: 'Now find their team and tap it. Don\'t see it? Don\'t worry, I\'ve got a whole video for that.', click: '#gfnModal .ap-row[data-t="eagles12u"]' },
    { step: 'Pick your player', h: 'Find', y: 'their name', sub: 'Not on the roster? Type it in.', say: 'Step two, pick your player. If they\'re not on the list yet, type their name, and we\'ll check it with the coach.',
      fill: [['#gfnModal label.ap-row:has(input[value="luis-ramos"])']], click: '#apForm button[type=submit]' },
    { step: 'Get the pass', h: 'One pass,', y: 'the whole season', sub: 'Every game, cut play by play.', say: 'Step three, get the pass. That\'s every game this season, cut up play by play.', click: '#apForm button[type=submit]' },
    { h: 'Pay', y: 'for the pass', sub: 'Online pay not open yet? You send a request.', say: 'Pay for it right here. If your team can\'t take cards online yet, you\'ll send a request, and we\'ll reach out to you.', click: '#gfnPay', tap: .25, expect: ['#gfnModal', 'one step left'], hold: .6 },
    { step: 'Give your OK', h: 'Nothing shows', y: 'until you sign', sub: 'You\'re the parent. You\'re in charge.', say: 'Step four is the important one. Give your OK. Nothing about your kid shows up anywhere until you say so.', click: '#gfnModal a[href^="consent.html"]', hold: .6 },
    { h: 'A little', y: 'about them', sub: 'Only the birth year. Never an address or a phone.', say: 'Tell us a little about them. We only ask for the birth year. Never an address, and never their phone.',
      point: '#ky', after: async pg => { await pg.selectOption('#ky', '2014'); }, hold: .3 },
    { h: 'Who can', y: 'see the profile?', sub: 'Change it any time.', say: 'Now you choose who sees the profile. Everybody, just family, or people you approve. You can change your mind any time.', click: 'label:has(input[name="pv"]) >> nth=1', tap: .5 },
    { h: 'Sign', y: 'your name', sub: 'Tick the boxes, then type your full name.', say: 'Tick these boxes, type your name to sign it, and tap the button.', fill: [['#c1'], ['#c2'], ['#c3'], ['#sig', 'John Smith']], click: '#go', expect: ['main', 'is in'], hold: 1.1 },
    { h: 'Your player', y: 'is in', sub: 'Every game the team posts lands on your account.', say: 'Look at that. Your player is in. Every game the team posts goes straight to your account.', point: 'main .btn-primary' }
  ],
  bye: 'Nice work. That was the hard part. Next up, hand the phone to your player, and I\'ll show them their Film Room.', endH: 'Your player', endY: 'is in.'
};
