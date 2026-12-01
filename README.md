# क्रिकेट 3D — Browser Cricket with Hindi Commentary

**Play now: https://pranitkothari.github.io/cricket/**

A 3D cricket game that runs in the browser, built with Three.js and TypeScript. You play a full limited-overs match against a computer opponent. Commentary is in Hindi.

## Run it

```bash
npm install
npm run dev
```

Open the URL Vite prints (default `http://localhost:5173`).

Static build, which you can host on any web server:

```bash
npm run build
npm run preview
```

The `dist/` folder is self-contained.

## What's in it

- **3D stadium:**
  - Mowed outfield stripes, a textured pitch with crease markings, an elliptical boundary rope and LED ad boards.
  - Two-tier stands with about 12,000 animated spectators, a roof canopy, floodlight towers and sightscreens.
  - A big screen that shows the live score.
  - Physically based lighting with ACES tone mapping and 4K shadow maps. Renders at up to 2× device pixel ratio.
- **Procedural players:**
  - Jointed humanoids in team kits, with helmets, pads, gloves, and the name and number on the shirt back.
  - Two-handed batting uses inverse kinematics on the bat handle.
  - Hand-authored clips: stance, drives, lofts, pull, cut, glance, defence and leave; fast and spin bowling actions; running and throwing; catches and dives; keeper crouch; celebrations; umpire signals for out, four, six and wide.
- **Ball physics:**
  - Drag, gravity and bounce with pitch and outfield friction.
  - Swing in the air, seam movement and spin turn off the pitch.
  - Deliveries are solved so the ball pitches exactly where the bowler aimed.
- **Batting:**
  - The result depends on timing, direction, ground or lofted stroke, and how well the shot suits the ball's length and line.
  - Mistimed shots give edges, top edges and skied catches.
- **Fielding:** each fielder intercepts the ball based on their running speed and reaction time. Catches can be dropped, fielders dive, and they throw to the end with the better run-out chance.
- **Running between the wickets:** you call each run and can send your partner back. Run-outs happen whenever a batter is out of their ground when the ball arrives.
- **Dismissals:** bowled, LBW (pitched outside leg and impact-in-line rules apply), caught, caught behind and run out. Wides are called.
- **Computer opponent (rule-based, no AI or LLM):**
  - Picks bowlers and deliveries, places the field, chooses shots, and judges whether a run is safe.
  - Plays more aggressively as the required rate climbs.
  - Three difficulty levels change its accuracy and timing.
- **Hindi commentary:**
  - More than 150 lines covering every event, chosen at random so they don't repeat back-to-back.
  - Spoken with the browser's `hi-IN` voice and shown as Devanagari captions.
- **Broadcast presentation:** behind-the-batter and behind-the-bowler cameras, a chase camera that follows the hit, close-ups of celebrations, and slow-motion replays of fours, sixes and wickets.
- **Audio:** stadium sound is synthesized in code (crowd, bat on ball, stumps breaking, cheers, groans), so no audio files are needed.
- **Devices:** keyboard and mouse on desktop, plus on-screen touch controls on mobile.

## Controls

| Batting | |
|---|---|
| Arrow keys / WASD | Shot direction (↑ straight, ↗ cover, → cut, ↘ late cut, ↖ on-drive, ← pull, ↙ glance) |
| Space | Ground shot (time it as the ball arrives) |
| Shift+Space or K | Lofted shot |
| No direction + Space | Defend |
| R | Run, or call for another run |
| X | Send your partner back |

| Bowling | |
|---|---|
| Keys 1–6 | Delivery type (good length, yorker, bouncer, slower ball, inswing, outswing / stock, flighted, quicker, doosra or googly) |
| Mouse / arrow keys | Move the pitching marker |
| Space or click | Start the run-up, then press again to stop the accuracy meter in the white zone |

Tab skips a replay. Esc pauses the game (voice, captions and sound toggles are there).

## Hindi voice

The voice comes from your browser and operating system:
- **Microsoft Edge** has the best Hindi voices (neural "Madhur" and "Swara").
- **Chrome** uses "Google हिन्दी".
- **Firefox on Linux** often has no Hindi voice. The commentary then still appears as captions.

To use studio-recorded audio instead, change `Commentary.sayText` in `src/audio/commentary.ts` to play MP3 files keyed by event.

## Code layout

```
src/
  main.ts              renderer, main loop, menu flow
  game/
    ballphys.ts        ball integrator, delivery solver, trajectory prediction
    batting.ts         shot timing, contact evaluation, length categories
    fielding.ts        field placements, interception planner
    ai.ts              computer bowling, batting and running decisions
    match.ts           scoring, innings, scorecards, result
    teams.ts           8 teams (fictional player names)
    controller.ts      ball-by-ball state machine and replay recorder
  scene/
    stadium.ts         ground, pitch, stands, crowd shader, lights, big screen
    humanoid.ts        procedural rig, pose blending, arm IK, replay snapshots
    anims.ts           animation clips
    stumps.ts          breakable stumps and bails
    cameraRig.ts       broadcast cameras
  audio/
    commentary.ts      Hindi line bank and speech
    sfx.ts             synthesized stadium audio
  ui/                  HUD, menus, styles
```

All team and player names are fictional.
