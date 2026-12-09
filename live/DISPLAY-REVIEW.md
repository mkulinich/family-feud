# Display rehearsal · December 8, 2026

Chrome rendered a 3840 × 2160 board and two 1920 × 1080 team pages together on an Apple M4 using Metal. The rehearsal loaded the deployed pages and replayed game events at the room connection. Each timing window started just before sending its cue. Screenshots were taken separately.

The [full measurements](test/display-timings.csv) cover 62 scenes on each of three screens. Chrome compositor draws measure browser rendering. They cannot confirm physical presentation, HDMI refresh, audio latency or network delivery. A 60 Hz display has about 16.7 ms per frame. Counts in short samples can vary by one frame.

| Display | Median scene draws/s | Largest scene p95 gap | Longest gap | Gaps over 25 ms |
| --- | ---: | ---: | ---: | ---: |
| Board | 60.0 | 28.26 ms | 69.69 ms | 32 |
| Red | 60.0 | 22.64 ms | 66.39 ms | 33 |
| Blue | 60.0 | 23.56 ms | 70.98 ms | 25 |

## Selected board cues

| Scene | Draws/s | P95 gap | Longest gap |
| --- | ---: | ---: | ---: |
| Opening lights | 60.0 | 16.93 ms | 18.39 ms |
| Rules entrance | 60.0 | 17.50 ms | 32.80 ms |
| Audience QR | 60.0 | 28.26 ms | 32.00 ms |
| Voting | 60.0 | 17.25 ms | 32.17 ms |
| Buzz | 60.0 | 17.46 ms | 32.81 ms |
| Answer turn | 60.0 | 18.17 ms | 32.20 ms |
| One strike | 60.0 | 17.40 ms | 26.79 ms |
| Two strikes | 60.0 | 17.48 ms | 21.56 ms |
| Three strikes and steal banner | 59.7 | 17.68 ms | 36.50 ms |
| Successful steal | 59.8 | 17.78 ms | 36.91 ms |
| Remaining answers | 60.0 | 17.87 ms | 23.65 ms |
| Denied steal and defense | 60.0 | 17.67 ms | 28.07 ms |
| Fast Money answer | 57.7 | 20.62 ms | 66.82 ms |
| Fast Money points | 60.3 | 17.90 ms | 23.36 ms |
| Fast Money win | 60.0 | 17.69 ms | 23.18 ms |
| Champions | 60.0 | 17.30 ms | 31.77 ms |

## Visual checks

- The original number and answer used separate animations with a timed removal. Both faces and the brass edge now turn around one pivot. The visible face switches at 90 degrees. Chrome and WebKit pixel checks caught a missing edge and mirrored text during development. Both browsers passed after correction.
- The rules scale with screen size. The audience QR stays stationary. The question, buzz banner, team labels and scores move independently. Moving beams, floor pools, haze and the frame glint continue underneath.
- The newest strike lands alongside the earlier marks. On wins, the name, crown and ribbons arrive in sequence. A decisive card turns before the celebration covers the board.
- Fast Money keeps unchanged rows in place, turns each new answer and highlights the points. The first player’s answers disappear before the second clock.
- Reduced motion settles active turns. Undo, resize and normal reveal flows have separate browser checks.

## Limits and reproduction

Occasional long gaps remain possible, especially under load. An earlier concurrent run during development recorded an 86.51 ms gap on a team page during the Fast Money win. Do not infer a locked frame rate or 120 Hz playback from the median.

Run `npm run show-profile` for timing and `SHOTS=/existing/directory npm run show-profile` separately for full-size stills. Use `npm run flip` and `WEBKIT=1 npm run flip` for the card checks. Press **D** on each venue display to check local browser timing. Verify the actual output mode and panel refresh separately.
