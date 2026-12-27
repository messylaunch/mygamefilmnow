# Higgsfield brief: the pictures and clips the site still needs

A shot list for Higgsfield, in the order that helps the site most. Every item says what it is, the exact size,
the file name, and where it shows up. Nothing here has been made yet and no credits were spent writing it.

**Account when this was written (Dec 26, 2026):** Plus plan, about 479 credits.

**To have Claude run it:** say *"make the Higgsfield visuals in docs/HIGGSFIELD-BRIEF.md, section 1 first"*.
Claude gets a credit quote before each batch and shows you the results before anything goes on the site.

---

## Rules for every shot

| | Rule |
|---|---|
| Subject | Youth tackle football, ages 8 to 14. Small-town Florida. Rec league fields, not stadiums |
| Light | Friday night under the lights, or the last hour before sunset. Deep blacks, warm highlights |
| Colors | The site is near-black `#0a0a0c` with yellow `#ffd200`. Keep pictures dark enough that white and yellow type reads on top |
| Faces | **No recognizable kids.** Helmets on, from behind, from the side, or far away. Adults (coach, parent, grandma) can face the camera |
| Uniforms | Plain. No real school, league, NFL or brand marks. No readable names. Numbers are fine |
| Text | **None in the picture.** No scoreboards with words, no signs, no watermarks. The site adds its own words |
| Empty space | Leave the **left half calm and dark** for a headline. Put the people on the right third, heads in the top third |
| Camera | Looks filmed, not drawn. Sideline or press-box height. A little grain is good. No lens flares across faces |
| Motion (clips) | Slow and steady: a slow push in, a drifting sideline pan, breath in cold air, lights flickering on. No fast cuts. It has to loop without a jump |
| Never | Injuries, tears, kids alone with an adult, crowds of angry parents, cheerleaders as the subject, anything that looks like a pro broadcast |

Negative prompt to paste on every job: `text, letters, watermark, logo, nfl, college logos, brand names, readable jersey names, child face close-up, distorted hands, extra fingers, cartoon, illustration, 3d render`

---

## 1. Team backdrops (do these first)

These sit behind every team card and team page. Five exist (Lumberjacks, Cardinals, Storm, Rams, Raiders) plus a
plain field. A team whose name has one of those mascots in it gets that art; every other team gets the plain
field in its colors. The most common mascots are worth adding.

**Make for each:** `bulldogs`, `eagles`, `hornets`, `panthers`, `lions`, `chiefs`, `tigers`, `wildcats`, `warriors`, `knights`, `hawks`, `bears`

| File | Size | Notes |
|---|---|---|
| `<name>.webp` | 1280 × 720 | The still |
| `<name>-s.webp` | 640 × 360 | Same picture, small, for phones |
| `<name>.mp4` | 960 × 540, 4 seconds, no sound, loops | The same scene, barely moving |

Goes in: `sites/app/assets/art/` and `sites/team/assets/art/` (same files in both).

Prompt pattern (swap the color and the feel per mascot):

> Youth football team in **[color]** jerseys and helmets, seen from behind and the side, standing together on
> the right third of the frame at the edge of a small-town field at night, stadium lights glowing through light
> haze, breath in the air, the left half of the frame dark empty grass and sky. Documentary photo, 35mm, shallow
> depth of field, film grain. No text, no logos.

| Mascot | Jersey color | Feel |
|---|---|---|
| bulldogs | red and white | huddle breaking, shoulders squared |
| eagles | dark green and silver | walking out of the tunnel fence in a line |
| hornets | black and gold | swarm to the ball in the far background |
| panthers | black and light blue | low angle, cleats on wet grass |
| lions | gold and maroon | arms linked on the sideline |
| chiefs | red and gold | captain walking to the coin toss |
| tigers | orange and black | helmets raised together |
| wildcats | purple and white | sideline, coach kneeling in the middle of them |
| warriors | navy and gold | fog, lights behind them |
| knights | black and silver | kneeling in a line before kickoff |
| hawks | teal and black | wide shot from the press box |
| bears | brown and orange | linemen in stance, from behind |

For the clip: generate the still first, then animate that still (image to video), 4 seconds, camera pushes in
very slowly, players shift their weight, haze drifts. First and last frame should nearly match.

## 2. Front page hero for phones

The front site's opening film is wide and mostly black when a phone is held upright, so phones get a photo
montage instead. A real tall clip would be better.

| File | Size | Where |
|---|---|---|
| `hero-tall.mp4` | 1080 × 1920, 6 seconds, no sound, loops | `sites/start/assets/mclips/` |
| `hero-tall.jpg` | 1080 × 1920 | first frame, shown while it loads |

> Vertical shot. Field lights switching on one bank at a time over an empty youth football field at dusk, then
> a team jogging out from the bottom of the frame, seen from behind. Top third is sky and lights, calm enough
> for a headline. Slow push forward. Documentary, film grain. No text.

## 3. Bumpers for the how-to videos (optional)

Each how-to video opens and closes on a card that is already animated: the steps pop in, then get ticked off. A
short moving background behind it would be a bonus, not a need.

| File | Size | Length |
|---|---|---|
| `bumper-wide.mp4` | 1280 × 720 | 3 seconds, no sound |
| `bumper-tall.mp4` | 720 × 1280 | 3 seconds, no sound |

> Very dark. Slow drift across yard lines painted on grass at night, yellow field light raking across from the
> right, shallow focus. Center of frame stays dark and empty for a title. No people, no text.

Goes in: `tools/tutorials/`. Tell Claude when they're in: the recorder gets a few lines to lay the title over
them, and the ten videos are put back together (no filming needed).

## 4. Who's it for (five pictures)

For the demo's first question (plain buttons today) and the "What brings you here?" card after sign-up (emoji today).

| File | Size | Scene |
|---|---|---|
| `who-parent.webp` | 800 × 800 | A mom in the stands at night holding up a phone, smiling at the field, team colors blurred behind her |
| `who-player.webp` | 800 × 800 | A kid in pads from behind, helmet under his arm, looking at a tablet a coach is holding |
| `who-coach.webp` | 800 × 800 | A coach in a hoodie with a whistle, clipboard under one arm, phone in hand, field lights behind |
| `who-fan.webp` | 800 × 800 | A grandmother on a couch, TV glow on her face, remote in hand, laughing |
| `who-league.webp` | 800 × 800 | Aerial view of a park with four small football fields lit at night, cars in the lot |

Goes in: `sites/app/assets/who/`. Subject centered, room to crop to a circle.

## 5. Before-kickoff loops (live stream page)

Two 15-second loops play before a live game starts. Two more would stop them feeling repeated.

| File | Size | Scene |
|---|---|---|
| `promo-c.mp4` + `.jpg` | 1280 × 720, 15 s | Equipment ritual: chin strap snapped, cleats laced, hand taped, helmet pulled on (from behind) |
| `promo-d.mp4` + `.jpg` | 1280 × 720, 15 s | Sideline before kickoff: water bottles lined up, a coach's hand on a shoulder pad, the ball on the tee, lights |

Goes in: `sites/app/assets/promo/`. Sound is optional: crowd and field noise only, no music with words.

## 6. Empty pages

Shown when a team has no film yet, or a list is empty. Calm, not sad.

| File | Size | Scene |
|---|---|---|
| `empty-film.webp` | 1200 × 675 | A camera on a tripod on top of a small press box, empty lit field below, dusk |
| `empty-games.webp` | 1200 × 675 | A football on a kicking tee at midfield, nobody around, lights just coming on |
| `empty-reel.webp` | 1200 × 675 | A phone leaning on a helmet on a bench, screen glowing |

Goes in: `sites/app/assets/art/` and `sites/team/assets/art/`.

## 7. Link preview picture

What shows when someone texts or posts a link to the site.

| File | Size | Scene |
|---|---|---|
| `share.jpg` | 1200 × 630 | Wide night field from the stands, a phone held up in the foreground showing the same field, left half dark for the logo and one line |

Goes in: `sites/start/assets/`, `sites/app/assets/`, `sites/team/assets/`.

## 8. A better voice for the how-to videos (optional)

The ten videos are read by a free computer voice, a deep, friendly man, so they can be re-recorded any time for
nothing. Two ways Higgsfield can do better:

- **A more human stock voice.** Deep, warm, relaxed, a man helping a friend. Not an announcer. Five were tried out
  on Dec 27, 2026 (Onyx, Andre, Xavier, Miles, Gideon). Gideon is the deepest. Then the account hit its daily limit.
- **Your own voice.** Record about a minute of yourself reading anything in a quiet room. Higgsfield makes a
  voice from it and it reads every script. Families trust a real person from the company.

The words are already written: each video's lines are in `tools/tutorials/scripts/*.js` (`say:`). Claude sends
them over, gets the audio back, and re-records. About 9 minutes of speech in all, one long read per video.

---

## How to hand them back

Download from Higgsfield, or just tell Claude they're done there. Claude sizes each one, makes the small and
phone copies, puts them in the folders above and wires them up. Section 1 is one line per mascot in
`assets/teamart.js` (the name, and where the heads are so a short card doesn't crop them). The rest need a little more.

## What not to spend credits on

- **Screens of the site.** Those are recorded from the real pages, so they always match.
- **Real teams' logos or kids.** Coaches upload their own under **Team look**.
- **Anything with words in it.** The site's words can be edited by staff; a picture's can't.
