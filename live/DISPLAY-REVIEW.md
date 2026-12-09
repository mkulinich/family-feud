# Three-screen animation rehearsal · December 8, 2026

Long gaps fell by **72%** across the three screens. The median scene stayed at 60 draws per second. The biggest improvement was in card turns. The only remaining gap over 25 ms in those windows was 25.25 ms on the first Fast Money answer.

The board ran at 3840 × 2160 with two 1920 × 1080 score screens on the same Apple M4. Chrome used Metal at a nominal 60 Hz. Each version ran twice through the same 62 scenes. The test loaded the deployed pages, replayed game events at the room connection and measured Chrome compositor draws. Screenshots ran separately.

The updated deployment is `2dbac203-99a2-4e77-a1e0-592ea473bb1b`. The baseline was the preceding live version.

## Frame timing

A 60 Hz refresh takes 16.7 ms. The table counts gaps longer than 25 ms across both runs. Each screen counts separately, so one shared stall can contribute three gaps. The longest gap includes the worst sample from either run. Lower is better.

| Group                   | Long gaps before | Long gaps after | Worst before | Worst after |
| ----------------------- | ---------------: | --------------: | -----------: | ----------: |
| All scenes, all screens |              155 |              44 |     51.87 ms |    33.49 ms |
| Board                   |               60 |              25 |     51.65 ms |    32.24 ms |
| Red monitor             |               47 |               8 |     51.87 ms |    32.15 ms |
| Blue monitor            |               48 |              11 |     50.16 ms |    33.49 ms |
| Card turns, all screens |               22 |               1 |     51.87 ms |    25.25 ms |
| Strikes, all screens    |               26 |              10 |     50.16 ms |    32.13 ms |
| Wins, all screens       |               35 |              12 |     48.02 ms |    33.35 ms |

The two baseline runs recorded 67 and 88 long gaps. The updated runs recorded 24 and 20.

The turns group includes the first reveal, remaining answers and both Fast Money answer columns. The strikes group includes the face-off miss and both three-strike sequences. The wins group includes the successful steal, board clear, denied steal, Fast Money win and champions. Decisive flips covered by a win are counted there. The overall row also includes the opening, rules, audience, buzzers, clocks, scoring and scene changes.

[All four runs by scene and display](test/display-comparison.csv) include draw rate, 95th percentile gap, worst gap and long gap count. The [earlier single rehearsal](test/display-timings.csv) is historical.

## Changes

- A card rotates in its original socket. The number stays mounted until the answer settles. Undo cancels the old turn. The oval lights, score text and moving faces have independent layers.
- The display paints soft beams when the viewport changes shape and prepares colored light washes at setup. Cards, text, scenery and full-screen artwork retain their display resolution.
- Strike and win artwork loads before its first appearance. Labels have a single opacity timeline. Exits fade individual surfaces so the browser can avoid blending an extra full-screen group.
- Rules share a stable frame. Audience updates reuse unchanged text and isolate the QR from the changing countdown. Score monitors resize only the labels that changed.
- In full motion, the board and sound keep their original timing. Red and blue begin their win overlays 18 and 36 ms later and advance the animation by the actual elapsed time. This spreads setup across refreshes while keeping the title and exit on the same schedule. Scores, buzzers and strikes have no added delay.

## Repeated Fast Money wins

A separate local comparison isolated the timing offset. Each variant ran two batches of nine wins with all three displays open. Each 1.54-second window covered the decisive score and celebration entrance. The next replay interrupted the celebration. Long gaps fell from 19 and 20 per batch to 2 and 5. The worst individual gap was similar at 32.87 ms before and 33.31 ms after. See the [individual samples](test/win-comparison.csv). These runs are excluded from the full-show table.

A [third deployed rehearsal](test/display-stress.csv) added three interrupted Fast Money wins. All screens showed and cleared every celebration. There were 35 long gaps over the expanded run, including a 49.32 ms gap on blue during the first repeated win. The expanded run has a different cue sequence and is excluded from the paired comparison.

Set `REPEAT_WINS=9` on the profile command to exercise repeated wins and undo during the complete rehearsal.

## Verification and limits

Chrome and WebKit checks cover the visible brass pivot, interrupted turns, resize, reduced motion, lighting, one through three strikes, both steal outcomes, undo during a celebration and the winner fade. Functional checks and compositor timing are separate. A standalone WebKit rehearsal recorded a 62 ms browser callback gap. Browser load, drivers and display connections can still affect playback.

Run `BASE=https://kulinich.tech/familyfeud/ node test/show-profile.js` from `live` for one timing pass. For stills, set `SHOTS` to an existing directory in a separate pass. Use `npm run flip`, `npm run lighting`, `npm run strikes` and `npm run display` with the local server. Repeat with `WEBKIT=1` for WebKit.

Reload all three pages before the show. Press **D** on each display for the browser timing meter. Check the operating system and TV input information for actual output resolution and refresh rate. The rehearsal cannot verify physical presentation, HDMI, network latency or 120 Hz playback.
