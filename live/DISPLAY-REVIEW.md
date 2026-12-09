# Synchronized venue rehearsal

**Venue check passed on December 9, 2026.** The operator reported that playback looked smooth on all three physical displays in both synchronized rehearsals. This confirms the viewing experience on the tested setup. No panel measurements, device models, playback selections or photos were supplied. The check does not establish zero dropped frames or guarantee a particular refresh rate on other hardware.

Build `77f34af3-e664-44f7-80da-bbc0ce119f3c` adds [a three-screen check](https://kulinich.tech/familyfeud/check). See the [pairing instructions](README.md#rehearse-the-three-screens-together). The check runs the actual board and score displays against a temporary sample game. Each device estimates its clock offset and schedules the same sequence locally. The results stay within the paired rehearsal. A disconnected screen cancels the sequence. The original game pairing remains saved.

Winner names are sized during pairing, renaming and resize. The normal win entrance no longer reads text widths after opening the overlay. Video playback skips painting a duplicate full-screen background. In Automatic, a failed clip switches to browser animation on subsequent uses until reload or a settings change.

## Deployed checks

All pages ran on a single Apple M4. The board viewport was 3840 × 2160 and both monitor viewports were 1920 × 1080. Chrome layers used Chrome on all three pages. Mixed video used HD clips, Chrome on the board and red, and Playwright WebKit on blue. Each pass included a reveal, both three-strike sequences, both steal outcomes, a simultaneous Fast Money win and the championship.

The table shows the largest browser callback interval across the three pages during each cue window, rounded to milliseconds. Scheduling is the largest delay starting a cue against the local schedule. These figures cannot establish panel refresh, physical synchronization or the latency of live host commands. [Per-screen results](test/synchronized-rehearsals.csv) also contain available video statistics.

| Setup and pass  | Reveal | Strikes |  Wins | Cue scheduling |
| --------------- | -----: | ------: | ----: | -------------: |
| Chrome layers 1 |  17 ms |   17 ms | 17 ms |           2 ms |
| Chrome layers 2 |  17 ms |   17 ms | 17 ms |           2 ms |
| Mixed video 1   |  18 ms |   58 ms | 65 ms |           2 ms |
| Mixed video 2   |  33 ms |   70 ms | 85 ms |          25 ms |

The separate [62-scene Chrome trace](test/venue-full-show.csv) measured compositor draws during two full-game replays with browser animation on all three pages. There were 48 intervals over 25 ms, including 1 in turn windows, 12 in strike windows and 12 in win windows. The longest interval was 38.41 ms. The preceding build recorded 25 such intervals in the same two-pass test. Counts vary with machine load. A callback interval and a compositor draw interval measure different stages of playback.

Run `BASE=https://kulinich.tech/familyfeud/ RUNS=2 node test/venue.js` from `live`. Add `MIXED=1 VIDEO=hd SCORE_VIDEO=1` for the mixed pass. The test checks that no live game socket opens, each screen sees the Fast Money celebration and all three receive results. It also checks cancellation from a monitor, disconnection and preservation of saved game codes. Run `node test/cue-start.js` for winner sizing and failed-clip behavior, with optional `WEBKIT=1`.

The mixed video pass still showed callback gaps up to 85 ms on WebKit. The blue monitor switched to browser animation twice on its second pass. Both all-Chrome passes recorded 17 ms peak callback intervals on all three pages in the measured cue windows. These lab results are distinct from the venue observation above.

---

# Earlier TV and score monitor playback tests

The earlier build was `9f1774a7-64c2-4627-87e4-bbf425fee81b`. The [venue instructions](README.md#built-in-tv-browsers-and-separate-displays) link to each screen's rehearsal. No venue TV or score monitors were connected during these tests.

## Standard game on all three screens

The [current display traces](test/current-displays.csv) cover the same 62 scenes per run as the earlier desktop benchmark. These are counts of Chrome compositor draw intervals longer than 25 ms. Columns for turns, strikes and wins are subsets. The mixed playback row covers one run. Compare it with the individual desktop runs, which had 7 and 18 long intervals.

| Playback                                          | All | Turns | Strikes | Wins | Longest interval |
| ------------------------------------------------- | --: | ----: | ------: | ---: | ---------------: |
| Previous desktop build, two runs                  |  44 |     1 |      10 |   12 |         33.49 ms |
| Current desktop build, two runs                   |  25 |     2 |       6 |   10 |         32.26 ms |
| HD video board and browser score screens, one run |  23 |     1 |       2 |    9 |         61.23 ms |

Chrome used a 4K board viewport and two HD score viewports together. The mixed playback run used an HD clip on the board while keeping its live lettering and board layout at 4K. Video can advance without a new page draw, so the clip measurements below are also important.

In the mixed playback run, the board reported 7 drops across 1,855 counted video frames. All three strike clips had sample gaps of at most 17 ms after startup. The largest gap between expected video presentation times was 50 ms on a win. During the championship, Chrome recorded a 61.23 ms page draw interval while video samples continued at 17 ms intervals. See the [clip timings](test/show-video-samples.csv).

## Strikes and wins

The new TV option plays six silent 60 fps H.264 clips at 1080p or 2160p. Each clip comes from the same choreography as the browser animation. The room still chooses the X count and controls every caption, score, sound and transition. The game uses the original artwork if a clip is unavailable, autoplay fails or the video stops advancing. Undo cancels either version. Reduced motion and the softer host setting bypass video.

The first streamed build switched back to browser animation during a 4K Fast Money win. The current build downloads complete clips at setup and uses local media URLs. If that download fails it also tries ordinary media playback. Budget about 17 MiB per HD display or 52 MiB per UHD display for the full set.

## Repeated playback on the deployed pages

Each row covers two passes through three strikes, a round win and a championship. The test forced the effects on all selected displays together, including both score monitors. The pages ran on one Apple M4. The board viewport was 3840 × 2160 unless marked HD. Both score viewports were 1920 × 1080.

| Setup                       | Screen |  Clip | Longest sampled video gap | Longest wait for first callback |       Reported drops |
| --------------------------- | ------ | ----: | ------------------------: | ------------------------------: | -------------------: |
| Chrome on all three         | tv     | 2160p |                     33 ms |                           32 ms |             9 / 1496 |
| Chrome on all three         | red    | 1080p |                     33 ms |                           35 ms |             8 / 1496 |
| Chrome on all three         | blue   | 1080p |                     33 ms |                           34 ms |             5 / 1496 |
| WebKit board, Chrome scores | tv     | 1080p |                     83 ms |                          177 ms | 5 / 390 (3/10 clips) |
| WebKit board, Chrome scores | red    | 1080p |                     17 ms |                           35 ms |             4 / 1496 |
| WebKit board, Chrome scores | blue   | 1080p |                     17 ms |                           35 ms |             4 / 1496 |
| Chrome board, WebKit scores | tv     | 2160p |                     17 ms |                           15 ms |             4 / 1496 |
| Chrome board, WebKit scores | red    | 1080p |                     50 ms |                          190 ms | 0 / 371 (2/10 clips) |
| Chrome board, WebKit scores | blue   | 1080p |                     50 ms |                          196 ms | 0 / 381 (3/10 clips) |
| WebKit alone, HD viewport   | tv     | 1080p |                     50 ms |                           62 ms | 0 / 391 (2/10 clips) |
| WebKit alone, 4K viewport   | tv     | 1080p |                     50 ms |                          137 ms | 6 / 379 (2/10 clips) |
| WebKit red alone            | red    | 1080p |                     50 ms |                           95 ms | 0 / 383 (2/10 clips) |
| WebKit blue alone           | blue   | 1080p |                     50 ms |                           82 ms | 0 / 388 (2/10 clips) |

The two-monitor WebKit stress test **did not pass without fallback**. On the first attempt the red monitor switched to browser animation twice. The table uses the repeat, where blue switched on its first strike. The CSV flags the partial video measurement. Both monitors completed all ten cues when run separately. A separate forced 4K WebKit trial in the earlier streaming build reached a 200 ms sample gap. Prefer testing 1080p first on an unfamiliar TV.

[Per-effect samples](test/tv-playback.csv) include the first callback separately from subsequent gaps between sampled media timestamps. A browser can combine or delay callbacks while video continues on the compositor. The drop totals cover only clips whose counters were usable. WebKit sometimes reset counters on replay or returned no total. A missing count provides no evidence of zero drops. The optional on-screen meter runs only during a rehearsal or when opened with D.

## Full game with all three screens

Two [Chrome game rehearsals](test/tv-show.csv) replayed room transitions on the deployed pages with 4K video on the board and HD video on both monitors. Each covered 71 scenes including extra strikes, repeated Fast Money wins and undo. No production room or audience was used. The trace recorded browser compositor draws. Hardware video presentation and actual panel refresh can differ from those draws.

The first pass had 40 long intervals, with a maximum of 63.46 ms and no video fallback. The repeat also sampled video timestamps. The longest page draw interval crossed the start of a Fast Money score update on all three pages at once. The trace cannot isolate the cause.

Repeat measurements follow.

- All scenes recorded 33 gaps over 25 ms, longest 353.73 ms.
- Card turns recorded 0 gaps over 25 ms, longest 23.75 ms.
- Strike windows recorded 9 gaps over 25 ms, longest 63.27 ms.
- Win windows recorded 13 gaps over 25 ms, longest 81.06 ms.
- The players reported 34 dropped out of 5531 counted video frames. All cues stayed in video mode. The longest sampled interval between expected video presentation times was 82 ms during the first repeated Fast Money win. Later page draw gaps near 50 ms sometimes coincided with uninterrupted 17 ms video samples.

## Reproduce

Run from `live` with the local server or set `BASE=https://kulinich.tech/familyfeud/`.

- `node test/tv-rehearsal.js` exercises the public controls, saves independent choices and checks the on-screen report.
- `node test/video.js` checks clip selection, offline playback after loading, live text, interruption, denied autoplay, a stalled decoder and reduced motion. Add `UHD=1` for 4K or `WEBKIT=1` for WebKit.
- `node test/playback-profile.js` runs the simultaneous effects. Use `MIXED=1 TV_EFFECTS=hd` for a WebKit board, or `MIXED=1 SWAP=1` for WebKit score monitors. Add `DISPLAY_ROLE=tv` to isolate the board and `HD_BOARD=1` to use a 1080p viewport.
- `TV_EFFECTS=uhd EFFECTS=hd REPEAT_STRIKES=2 REPEAT_WINS=3 node test/show-profile.js` runs the game rehearsal. Omit the effects overrides to exercise the desktop default.
- To regenerate footage, run `node render-effects.js /path/to/empty/scratch` with the server running, Chrome installed and FFmpeg with libx264 on PATH. Check the frames and copy the twelve resulting MP4 files into `assets/show`. Use fresh scratch space after changing choreography. Existing JPEG frames are reused.

---

# Earlier browser animation rehearsal

Deployment `521128ff-ad22-480c-9057-7acc09f84698` follows `2dbac203-99a2-4e77-a1e0-592ea473bb1b`.

The board ran at 3840 × 2160 alongside two 1920 × 1080 team displays on one Apple M4. Each version ran the same 62 scenes twice in Chrome with Metal. The test loaded deployed pages and replayed room events locally. It measured browser compositor draws at a nominal 60 Hz.

| Scene or display | Gaps before | Gaps now | Worst before | Worst now |
| ---------------- | ----------: | -------: | -----------: | --------: |
| Whole show       |          44 |       41 |     33.49 ms |  44.38 ms |
| Card turns       |           1 |        3 |     25.25 ms |  34.32 ms |
| Strikes          |          10 |        5 |     32.13 ms |  30.12 ms |
| Wins             |          12 |       14 |     33.35 ms |  44.38 ms |
| Board            |          25 |       27 |     32.24 ms |  40.43 ms |
| Red              |           8 |        9 |     32.15 ms |  44.38 ms |
| Blue             |          11 |        5 |     33.49 ms |  40.52 ms |

Each screen counts separately. A gap longer than 25 ms can indicate a missed refresh. The worst column includes the single longest interval across both runs. The rows overlap. Decisive turns that trigger a win are counted in the win group.

The [paired results](test/three-screen-timings.csv) compare those two earlier deployments. The earlier benchmark appears below. The paired results exclude diagnostic traces, screenshots, WebKit and extra stress repetitions.

## What changed

- The ribbons now start together and travel at different speeds. Chrome previously stopped drawing a frame when the second ribbon layer entered.
- The board and audio start immediately. A team overlay starts its graphics work 18 ms later. During Fast Money the second monitor starts 36 ms later. Both advance to the current point in the same animation and keep the original finish time. Undo cancels pending starts.
- Full HD displays prepare their backgrounds at pairing. Larger outputs retain the original 4K artwork. Moving between displays refreshes size-dependent artwork.
- The board prepares team announcements ahead of play. The steal banner enters as the third strike fades. The championship scoreboard updates under the celebration after its entrance, with input and scoring still live.
- The studio prepares floor lighting and haze once. Rules are laid out before their first appearance. The audience QR remains a vector.

## Stress and WebKit checks

The [expanded Chrome run](test/repeated-cues.csv) added three more three-strike sequences and five interrupted Fast Money wins. All three pages cleared the effects on undo. The longest gap across the expanded run was 32.53 ms.

The [WebKit run](test/webkit-callbacks.csv) sampled browser animation callbacks. Its longest callback gap was 245.00 ms. A callback can be late while compositor animations continue. This is a warning about scheduling on that engine, and the number is measured differently from Chrome.

Only one physical display was connected. The tests cannot establish perfectly smooth playback on the venue equipment.

## Checking the venue

Refresh the three web pages before play. Press **D** on each to open the optional meter. It remembers the longest browser callback gaps during reveals, strikes, denied steals and wins until closed. Press **D** again to hide it. The meter runs locally and sends no samples.

Run `BASE=https://kulinich.tech/familyfeud/ LOG_GAPS=1 node test/show-profile.js` in `live`. Standard output contains scene statistics. Standard error lists scene, display, gap end time relative to the cue and gap duration in milliseconds. Add `REPEAT_STRIKES=3 REPEAT_WINS=5` to exercise interrupted sequences. With `WEBKIT=1`, the test measures animation callbacks because the Chrome compositor trace is unavailable. Those timings cannot establish when the panel presented each frame.

---

# Previous release · Three-screen animation rehearsal · December 8, 2026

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
