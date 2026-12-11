# Run the show

For the native iPad console, see the [TestFlight host guide](../iPad/README.md). The steps below use the Safari controls. Start the game in the app or browser you plan to host from.

1. On iPad, open [Feud Host](https://kulinich.tech/familyfeud/host/) in Safari. For an app icon, use Share → Add to Home Screen, then launch it **before** creating a room. Tap **Create a game**.
2. Connect a computer to the TV by HDMI. Open the [TV board](https://kulinich.tech/familyfeud/), enter the iPad’s room code and click **Open board with sound**. Press **F** for full screen. Send the computer’s audio to the TV or PA. Keep the board focused. The iPad stays private.
3. In **Game setup**, name the teams and save. The 20 starter questions have illustrative scores. Export the CSV as a template or paste a replacement. Importing replaces the deck and restarts scoring. Reserve the final five questions for Fast Money. Decks shorter than five use the starter finale.
4. Use **Music & rules** to show instructions, then return to the board. Automatic music moves from the opening theme to a round opener and a quieter instrumental during play. It dips for answers and buzzers. The clock has its own music and final countdown. Music off keeps the effects. Mute silences everything. To substitute a theme you have permission to use, choose it on the TV join page each session. The file stays on that computer.
5. Select a question and start the round. Read it aloud. Showing the question on TV is optional. Tap **Arm buzzers** when ready. The first key wins the right to answer. The host can also pick the side manually. Select an answer privately, then tap **Reveal**. For a standard face-off, use **Face-off miss**. The game compares answers and prompts for play or pass. To count the first miss immediately, tap **Strike 1 · [team] plays**. You can also skip the buzz and pick **Play · [team]** before arming.
6. The third strike switches to a steal. A correct steal adds its value to the bank. A miss gives the defending team the bank. Reveal remaining answers after scoring without changing the total. Use **Undo** or the overrides for corrections. The default multipliers are 1, 2, then 3. The host decides when to crown the winner. For a tie, choose an unused question and **Sudden death**. Only the top answer wins.
7. In Fast Money, read the five prompts. The clocks are 20 and 25 seconds. Write down answers while hosting or enter them afterward. Exact matches fill scores. For synonyms, use the survey list or adjust points. Save before revealing answers and points one tap at a time. Hide the board before bringing in player two. Use the duplicate sound to request a replacement. The combined goal is 200.

## Follow the host prompt

Read the white host line aloud. Gold **Host only** notes are private directions. The gold **Next step** button names the action before you tap and stays available when you collapse the script. Manual controls remain available throughout.

1. **Open the show.** Introduce both teams. Tap **Choose how to start** for the four TV rules pages, a prepared question or **Ask the audience**.
2. **Run a survey.** Show the QR code, enter questions and set the time. Open voting and watch the countdown. Voting closes automatically. Ending early requires confirmation. Review the rankings, merge matching answers and exclude unwanted entries. Play the first board now or save the boards for later.
3. **Play a round.** Show the question and arm the buzzers. Wait for a buzz or choose the team. Select the answer privately, then tap **Reveal**. A miss or strike always takes a separate choice. After play or pass, strikes and a possible steal, reveal the remaining answers and choose what comes next.
4. **Run Fast Money.** Keep player two out of earshot. Start the 20-second clock and advance one question at a time. Enter answers during the run or afterward. At timeout or after the fifth question, check the scores and save. Reveal each answer and its points separately. Hide the board before bringing back player two for 25 seconds. Use **Duplicate sound** for repeats.
5. **Close the show.** The Fast Money target is 200. The championship uses the regular team scores. Break a tie with Sudden Death. Announce the champions and leave them on TV or keep playing.

## Three strikes on TV

Select a listed answer, then tap the gold **Reveal** button. Selecting an answer locks all miss and strike buttons. Tap **Clear selection** to call a miss instead. Use **Undo** to reverse a mistaken call. In Sudden Death, only the top answer can be revealed until the round ends.

[Watch the 42-second rehearsal and try the sounds](https://kulinich.tech/familyfeud/listen/). Refresh the TV after an update, open the board with sound, leave the optional theme file blank and choose Automatic. A number-one reveal has its own flourish. Each strike sounds heavier, and the third leads into the steal music. A quick steal cancels the pending music.

Use the numbered strike button on each miss. One, two, then three framed Xs appear with the buzzer. The smaller tally stays between guesses, even after a correct answer. The third miss gives the other team one guess automatically. Reveal a matching answer or tap the miss button. No extra buzz or manual score change is needed.

## Choose an easy audience code

Open **Audience → Choose audience code** in the iPad app, or **Audience** in the browser host. Enter 3–12 letters or digits and tap **Save audience code**. For example, choosing **JESUS** gives you `kulinich.tech/familyfeud/vote/JESUS`. People can also type **jesus** at the voting page or scan the updated TV QR. Numeric codes such as **2027** work too.

Only one room at a time can use a custom code. Your original six-character voting code keeps working. Tap **Use original code** to free your custom code before starting another room. A custom code expires 30 days after you save it. Once released or expired, its link and QR can lead to another game that takes the code. Use the original link for permanent printed materials. The private TV room code stays unchanged.

## Live audience answers

For new surveys, people can submit their own answer or tap **Vote** beside a response already submitted on another phone. Both actions use their one vote for that question. The list updates in arrival order and keeps growing until voting closes. Only the host sees counts. The top eight are selected after voting. Fixed multiple-choice questions keep the options you entered.

Typed responses are visible immediately, before host review. For independent or sensitive responses, turn off **Let the audience see and vote for submitted answers** before sending. The host can also hide or restore an answer on phones during voting. Hiding keeps its existing votes. Exclude it during review to keep it off the game board.

[Phone preview](previews/live-answers.png) · Run `npm run answers` to rehearse live voting, moderation and private surveys.

## Run a live audience survey

1. Refresh the host and main TV pages after an update. Open **Audience** on the iPad and tap **Show audience QR on TV**. People scan it once or visit [Vote](https://kulinich.tech/familyfeud/vote/) and enter the public audience code. Keep the eight-character TV code with the production team.
2. Enter one to ten questions. Each can accept a typed answer or a vote from 2–20 choices, one choice per line. Set the shared deadline in seconds, from 1 to 3600. It defaults to 120. Let people join first, then tap **Send to audience**. Their phones update automatically.
3. The TV shows the QR, time and participation counts. Prompts stay on phones so contestants can wait for the host. For one question you can also put the prompt on TV. Keep contestants away from the audience link if the question must be a surprise.
4. Each browser can submit once per question. A separate browser or device can submit again. No names or accounts are needed. The server rejects late answers even if a phone clock is wrong. You can close early. Closing happens automatically if the iPad sleeps.
5. Review results privately. Case, extra spaces and common trailing punctuation are grouped. To combine “car” and “automobile,” give both rows the same label. Correct spelling, clear a label or tap **Exclude** to remove an entry. Review edits stay in the current host tab until publication.
6. Each accepted response is one base point. The eight largest groups make the board, with earlier submissions winning ties. Exclusions and combinations recalculate the ranking. Empty questions are skipped. For example, 12 “car” and 5 “automobile” votes become 17 points after merging, or 34 in a double round. Choose 1× on the host to keep raw scores.
7. Tap **Save and play first board** or **Save boards for later**. The audience screen clears. Read the prompt, arm the buzzers and run the usual face-off. Unplayed audience questions come first in the next-question selector. Phones can remain open for the next survey. The original Fast Money set stays in place.
8. Saving or discarding clears individual submissions from the active ballot table. Saved ranked questions stay in the room deck. Export the deck before replacing it. CSV exports contain question, answer and points only, so reimported questions follow the normal deck rules.

## Read the host prompt

Start a round in **Live show**. The private **Host prompt** stays at the bottom as you scroll. Read the introduction, arm the buzzers and ask the question. After a buzz, the script follows the face-off, play or pass, strikes, steal and round result. Tap **Round intro** to reread the opening and **Live cue** to return. Collapse the panel when you need more room.

The wording rotates each round. The host can call out a number one answer, react to a pass, build suspense at two strikes and celebrate a steal or a successful defense. Reconnecting keeps the same line, and Undo restores the previous cue.

The location defaults to **Woodmark**. Change or clear it under **Stage & sound → Host prompt** on iPad or **Music & rules → Host prompt** in Safari. Tap **Save location**. This setting is separate from the public TV title.

For each newly saved audience board, the introduction counts everyone who submitted or voted on that question once, including votes outside the final eight. It uses the final board size and current multiplier. Older boards without a saved count say “our audience.” Starter and CSV questions omit the audience count. The prompt is for the host to read aloud and never appears on the TV, score monitors or audience phones.

## Name the TV board

Open **Stage & sound** on the iPad or **Music & rules** in Safari. Under **TV board title**, enter up to 40 characters and tap **Save title**. The TV uses uppercase lettering, for example **WOODMARK CHURCH** or **NEW YEAR 2027**. Use **Restore** to bring back **THE BIG BOARD**.

The generic join page shows the default until it knows the room. Enter the TV code or open the room-specific TV link to see the custom heading above the logo. The opening board also displays it in the top banner. During play that space shows the question and game prompts. The title stays with this room across reloads, Undo, score resets and deck changes. New rooms start with the default.

[See the opening board with a custom title](previews/custom-title.png). Run `npm run title` to check both TV views.

## Animate the stage

Refresh all three displays after upgrading. Under **Music & rules** in Safari or **Stage & sound** in the app, choose **Show** for sweeping spotlights, floor reflections and win celebrations, **Gentle** for slower movement, or **Still** for a steady set. The room remembers the choice. Each screen can independently request reduced motion through its operating system. The lights render locally without a video download.

[Run the full-screen TV test](https://kulinich.tech/familyfeud/listen/display.html) on the computer driving the TV. It plays three strikes and a championship with sound without joining a room. Press **D** on any game display to toggle the same browser timing meter. The size is the browser viewport in device pixels. The rate measures browser callbacks. The TV input information and computer display settings show the actual video signal.

In Show mode a miss fills the main board and the affected team monitor. A round win shows the awarded points on the TV and the updated total on the winning monitor. A failed steal shows the miss first. A correct last answer gets time to flip before the celebration. The next game action clears the overlay immediately. Gentle reduces motion and Still keeps the result static. The live animations use the browser’s refresh timing. The recorded sound check is a separate 1080p60 preview.

The set follows the display resolution up to 4K. The browser moves the lights and reflections at its own refresh rate. For smooth playback, set the TV output to 60 Hz or higher, keep the display windows visible and enable graphics acceleration in the browser. If your HDMI connection only offers 30 Hz at 4K, try 1080p at 60 Hz.

[Watch the silent 60 fps rehearsal](previews/stage.mp4). The main TV is above the two team monitors. The preview samples the animations at fixed intervals. Actual playback depends on the display and computer.

With the local server running, use `npm run lighting` or `WEBKIT=1 npm run lighting` to check resizing, motion settings, buzzers and reveals. With Chrome installed, run `WIDTH=3840 npm run profile` for a five-second rendering trace with a 4K board and two 1080p score windows. Add `CUES=1` to include a buzz, reveal and round win. Use `WIDTH=3840 IMPACTS=1 npm run profile` to measure compositor draw gaps during each strike and a successful steal. Run `npm run display` to check the standalone test and reduced motion. Rebuild the static artwork with `node render-stage.js` on a machine with Chrome. The trace measures browser rendering. Check the HDMI output separately in the computer’s display settings.

## Connect the two team monitors

Use three independent browser windows. The [main TV](https://kulinich.tech/familyfeud/) plays audio and accepts USB buzzers. Open the [red score display](https://kulinich.tech/familyfeud/score1/) on one monitor and the [blue score display](https://kulinich.tech/familyfeud/score2/) on the other. The older red/ and blue/ addresses still work. Enter the same eight-character TV room code on all three. The iPad room dialog also has direct links. The host header counts connected displays and audience browsers.

Use extended desktop mode if all screens share a Mac. A simple HDMI splitter duplicates the same picture. If the computer cannot drive three independent displays, another internet-connected computer or browser device can run either score page. The score displays are silent and follow team names, scores, turns, steals, wins, corrections and undo. They receive no answer list.

Press **F** in each display for full screen. On a single computer, click back into the main TV window so the USB buzzers reach it. Press **R** on a score display to change rooms.

## Buy two buttons

Order two [ESL Monster USB Buttons, SKU MCESL100](https://esl-buzzer-game-systems.com/shop/e/Monster-USB-Button-p533816544). The store listed $99 each on December 8, 2026. Choose red with keystroke 1 and blue with keystroke 2. Choose the LED that lights on press and turn flicker off. Both connect to the TV computer. Allow for a hub or adapters if needed. Each includes a 3 m cable. No custom electronics or separate lockout software is needed.

### Use Little Bird Big Game Buttons on a Mac

[Big Game Buttons](https://github.com/littlebirdelectronics/big-red-button) (USB ID 8189:0019) both type Enter, so the Mac has to tell them apart. Use the supplied USB-A to USB-C cables. From this directory, with Xcode command line tools installed:

1. Run `npm run buttons -- setup` once. Press red, then blue. If asked, allow your terminal under Input Monitoring and run it again.
2. Run `npm run buttons` before each show and leave it open. Red sends 1 and blue sends 2, including after a button is unplugged and reconnected. Press Control-C to turn both back into Enter keys.

`npm run buttons -- status` shows what each button sends. `npm run buttons -- reset` restores Enter. Other keyboards are never changed. Assignments follow each button’s serial number, so either can move to another USB port. They are saved in `buttons.json` on this Mac only. Quit the Big Red Button app if you have it, since it silences both buttons.

### Test before the show

Before joining, expand **Test buzzers, music and display options** and tap **Test USB buttons**. Check both colors, then end the test. A normal keyboard works for rehearsal. The physical LEDs respond to presses. The TV indicates the winning side and ignores subsequent presses. Very close calls follow the computer’s input order. Reset or override on the iPad if needed.

## Recovery and privacy

The hosted game needs internet on both devices. They can use different networks. Keep the room code within the production team because it allows TV access and buzzing. Anyone can create an independent game. Only the browser that created a room has host access, via a 30-day browser cookie. Keep using that same browser or installed app. Avoid private browsing. Tap the room code to reconnect a display. If a browser reloads, resume the same game and enable TV audio again. Unsaved form edits can be lost. Export custom decks separately. There is no cross-device host recovery.

## Development

From this directory run `npm ci`, then `npm run dev -- --port 8797`. Open `http://localhost:8797/familyfeud/host/` and `http://localhost:8797/familyfeud/`. Local development uses separate local storage. The original root Node server is independent of this edition.

Run `npm test` for rules. With Playwright Chromium and WebKit installed, run `npm run browser`, `npm run survey` and `node test/setup.js` for separate host and TV sessions. Set BASE to a deployed URL ending in /familyfeud/ to rehearse in fresh rooms. CHROME_BIN can override the Chromium executable. Run `npm run crowd` against localhost port 8797 for a 100-voter rehearsal with the host disconnected. The QR encoder in assets/qr.js is the MIT-licensed qrcode-generator module by Kazuhiko Arase, copied from the pinned npm dependency for local delivery.

Cloudflare Worker `kulinich-family-feud` handles only /familyfeud and /familyfeud/* on kulinich.tech. Each room uses a SQLite-backed Durable Object with WebSockets, saved state and up to 32 undo steps. The Worker sends a filtered board to TVs. Deploy from here with `secret run -e CLOUDFLARE_API_TOKEN="Cloudflare - API Token - Kulinich" -- npm run deploy` using the Kulinich account. No Pages deployment is required.

Conrad Chu’s MIT notice is in assets/LICENSE.txt.

## Rendering the soundtrack

**Light It Up (Show Me!)** is the 120 BPM theme. Automatic plays the full 72-second song at the opening and for the champions. A short “Show me!” starts each round. Questions use an instrumental loop so the host can talk. A round win gets the eight-second ending, which dips under remaining answers.

The original lyrics and arrangement brief are in `music/composition.json`. Eleven Music v2.5 generated the performance, including vocals, in one take. The source recording stays outside the public assets. Rebuilding uses that recording locally and consumes no generation credits. The TV needs no external music service.

On the production Mac use afconvert, ffmpeg and Python with numpy, scipy, soundfile, pyloudnorm and pedalboard. Install the [Apple instruments](https://support.apple.com/en-ae/102034) Neon, After Party and Big Room. Set `LOGIC_SAMPLES` if the library differs from `~/Music/Logic Pro Library.bundle/Samples`.

From this directory, separate the recording once in an environment with Demucs, then run the mixer with the production Python environment.

```sh
python -m demucs -n htdemucs --shifts 0 --overlap .35 -d cpu --float32 -o /tmp/feud-stems music/light-it-up-source.mp3
python score.py /tmp/feud-stems/htdemucs/light-it-up-source
```

For the other 14 cues run `python sound_design.py`. This also needs legacy Fingerstyle Electric Bass and Alchemy Eleanor Stacc Aa samples. Set `DISCO_LOOPS` to the Apple Disco Funk folder containing `Down With It Funk Guitar 01.caf` if it differs from the script default.

With the local server running, use `npm run strikes` for the TV and both score monitors and `npm run music` for timing, interruptions and music settings. Repeat with `WEBKIT=1` for WebKit.

## Rehearse the entire show

See the [three-display review and frame measurements](DISPLAY-REVIEW.md).

Run `npm run guide` for a browser walkthrough from the opening through a phone vote, both Fast Money players and the champions. Run `npm run guide-expiry` to check an empty vote, pause, timeout and Undo. Run `npm run flip` and `WEBKIT=1 npm run flip` to inspect the numbered face, edge and answer at 4K, interrupt a turn with Undo and check reduced motion. Set `BASE` to test deployed pages.

Run `npm run show-profile` on an otherwise idle display computer. It replays game events through the actual display pages with a simulated room connection, a 3840 × 2160 board and two 1920 × 1080 team pages. It reports Chrome compositor draws per second, the 95th percentile and longest frame gaps, and gaps above 25 ms for each scene and screen. Short windows can vary by one frame. For separate visual captures, set `SHOTS` to an existing output directory. Keep screenshots separate from timing runs.

On the actual TV computer, refresh all three pages, select full motion and press **D** on each display to check its browser frame timing. Press **D** again to hide it. Check the operating system’s output resolution and refresh rate separately. Browser measurements cannot verify HDMI output, TV processing or physical panel refresh.

## Built-in TV browsers and separate displays

### Rehearse the three screens together

1. Open [kulinich.tech/familyfeud/check](https://kulinich.tech/familyfeud/check) on all three devices. Choose **Main TV** first. Choose the appropriate team color on each monitor and enter the six digits from the TV.
2. Start with **Automatic** on each device. For video, wait for **6/6 ready**. Turn up the main TV only. Select **Run all three screens**.
3. Watch the flips, each X, both steal outcomes, the Fast Money win and the championship. The run takes about 40 seconds. Any screen can stop it. Run twice to compare first use with replay.
4. Photograph the three result cards on the TV. If a screen stutters, change playback on that screen and run again. Try **Browser animation** and **TV video · 1080p60** before forcing 4K. Reload the game pages after choosing the smoothest mode on each device.

The rehearsal uses the same display code and a fixed sample game. It sends timing summaries to the three paired screens. The rehearsal number is separate from your game code. Pairing expires after 30 minutes. No live scores, pairing history or audience responses are changed. The schedule is sent in advance, so live host-to-screen network latency is outside this check. A late browser callback can span several displayed frames.

### Check a single screen

Open the [board rehearsal](https://kulinich.tech/familyfeud/listen/display.html), [red rehearsal](https://kulinich.tech/familyfeud/listen/display.html?screen=red) or [blue rehearsal](https://kulinich.tech/familyfeud/listen/display.html?screen=blue) on the corresponding screen. These tests play sound and never join a game. Turn down the score monitors first.

**Automatic** recognizes common TV browsers and uses silent 60 fps video for the six full-screen effects. On other browsers it keeps the original animated layers. Team names, points, sounds, card flips and game timing stay live. A larger screen gets 4K video automatically only when the browser reports smooth, power-efficient decoding. You can also select either resolution directly. If automatic detection misses a TV, try **TV video · 1080p60** first. This setting changes the effect footage alone.

Wait for **6/6 ready** when using video. Play twice and watch the first X, the third X and the crown. Compare the reported video drops and sample gaps with what you see. Try 1080p60 if 4K pauses. Try **Browser animation** if the TV struggles with video. If an automatic video cue stalls or playback is denied, that clip uses browser animation for the rest of the page session. Other clips remain available. The playback choice is saved by screen in that browser. Reload the game page after changing it. The iPad's softer motion settings and system reduced motion still take priority.

See [display measurements](DISPLAY-REVIEW.md) for test conditions and limitations.
