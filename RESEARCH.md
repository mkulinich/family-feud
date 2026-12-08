# Family Feud game research and build plan

December 8, 2026 · See the [deployed game and show guide](live/README.md). The original proposal below describes options considered before implementation.

## What changed after comparing the games

We used Conrad Chu’s blue and gold board as the visual base. Friendly Feud provided the model for separate rooms and timed Fast Money. Family Face-Off demonstrated how to keep answers on a tablet. The Ebron and ChicagoBlend builds showed how to separate the face-off result from normal answer judging. [Survey Showdown](https://esl-buzzer-game-systems.com/survey-showdown/) also demonstrates guided hosting, first-press handling, original music and animated wins. The deployed version includes these features along with private staged reveals, score corrections, undo, a USB test screen and recovery after reload.

The hosted edition needs internet. Both USB buttons connect to one computer. The game accepts the first key event it receives and marks the winner on screen. For future events, the most useful additions would be a second authorized operator for Fast Money, a local offline edition for unreliable venues, and MIDI lighting cues. A custom controller is only worth pursuing if the winner’s physical lamp needs to stay lit or you need dedicated hardware timing.

## Original proposal

## What to try

| Project | What it demonstrates | How I would use it |
| --- | --- | --- |
| [Friendly Feud](https://www.famf.app/) · [GitHub](https://github.com/joshzcold/Friendly-Feud) | MIT-licensed code, separate host and game windows, browser buzzers, custom games, sound cues and both Fast Money timers. Can run locally. | First choice for a software prototype. Test the host layout on iPad and add a wired podium input. |
| [Family Face-Off](https://www.playfamilyfeud.com/docs) | Online game maker with TV board, private tablet controls, custom surveys, strikes and sounds. | Try the host workflow before designing our own. I could not confirm integrated physical buzzers. |
| [Conrad Chu’s Family Feud](https://github.com/conradchu/familyfeud) | MIT-licensed local app with a phone controller, animated board, generated sounds and saved game state. Bring your own theme. No Fast Money or hardware integration documented. | Reference for a simple local setup and recovery after a restart. |
| [Ebron game](https://github.com/ebron-tech/FamilyFeud) · [Podium build](https://github.com/ebron-tech/FamilyFeudButton) | Church event project with separate Unity display and controller. Its Arduino project shows two buttons, winner lights and audio. | Physical design reference. Add a USB link to send the winning side to our game and receive arm/reset commands. |
| [ChicagoBlend](https://github.com/ChicagoBlend/Family-Feud/blob/master/README.md) | Example of passing the winning button ID to a browser board over WebSocket. | Reference for connecting hardware to the game. |

## Proposed room setup

Run the game locally on a Mac mini or laptop. Send the audience board over HDMI to the TV and route all sound through the Mac to the TV or house mixer. Put the iPad on the same local network. Keep the host view private, with a pairing code and a separate audience view that receives only public information. Bundle the questions, fonts, music and effects locally so the show can run without internet.

Start with an iPad web app that opens from the Home Screen. Give the host large touch targets, a live preview of the TV, a connection indicator, undo, and a way to run the game from the Mac if Wi-Fi drops. Save after every scoring change. Reconnecting should restore the board without replaying sounds.

## Two buttons, one controller

Use one tabletop podium with two large illuminated buttons, one per side. A single shared switch needs a human judge to decide who hit it. With two switches, one controller can judge both locally before the result travels over USB. Only the face-off needs physical buttons. Put reset and adjudication on the iPad.

Example parts are [red](https://www.adafruit.com/product/1185) and [blue](https://www.adafruit.com/product/1189) 100 mm arcade buttons, a [Raspberry Pi Pico](https://www.raspberrypi.com/products/raspberry-pi-pico/), suitable LED drivers and power, USB data cable, wiring and a weighted enclosure. Add a bright front-facing light on each side so the audience can see who won even when a hand covers the button. Match LED drivers and supply to the lamps before ordering.

1. Host taps **Arm**. Require both buttons released. Flag a held button on the iPad.
2. First valid press lights that side, locks both inputs and sends one result to the Mac. If both arrive in the same sampling interval, show a tie and allow a replay.
3. Mac plays the face-off cue once and identifies the side by name and color on both screens. Winning the buzz gives the first guess. Board rank determines which team gets the play/pass decision.
4. Host can override or reset. Keep the podium inactive during normal play. Provide manual left/right controls if USB disconnects.

## How the show should feel

- **Opening** — Full-screen title, team introductions, music fade and an animated transition to the board. Support custom event names and original or licensed media. Check media permissions separately from code licenses.
- **Face-off** — Host sees the question and accepted answers privately. Keep question display optional so the host can read aloud. A miss during the face-off can play the wrong-answer cue without charging a round strike.
- **Survey says** — Tap an answer to select it privately. A separate large Reveal button flips the tile, plays the ding and adds points together. This lets the host pause for the audience. Make single-tap reveal optional.
- **Regular rounds** — Track control, play/pass, three strikes, one steal attempt, round bank, configurable multipliers and a tiebreaker. After awarding points, reveal leftover answers without changing the score. Allow corrections.
- **Fast Money** — Five prompts, two players, adjustable 20/25-second timers, pass and revisit, duplicate cue and hidden first-player answers during the second run. Reveal each answer and score on cue, then celebrate reaching the configurable 200-point target. Allow a second operator to record answers while the host reads, or enter them after each run from notes.
- **Optional stage cues** — Send MIDI or OSC from the Mac for matching podium colors, strikes and a win celebration. Keep the game independent of stage lighting.

## First rehearsal

Try Friendly Feud with one custom round and Fast Money. Prototype left/right presses with two keyboard keys. Check that a host holding an iPad can read the question, judge synonyms, pause before a reveal and undo a mistake without exposing answers. Use that rehearsal to decide how much of the existing interface to keep.

Before a live event, test simultaneous presses, a held button, USB removal, iPad sleep/reconnect, a restart mid-round, a failed steal, score corrections, audio levels and readability from the back row. Run a full game with internet disconnected.
