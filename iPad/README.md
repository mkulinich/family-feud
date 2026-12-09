# KT Survey Show Host

Native SwiftUI console for iPadOS 17 or later. The iPad, TV, team displays and audience phones need internet. The iPad stays private. All show audio comes from the main TV browser.

1. Install **KT Survey Show Host** through TestFlight. Its home screen label is **KT Survey Host**.
2. Tap **Create a game**. A Safari game stays with the browser that created it. To reuse questions, export the CSV there and import it under **Teams & questions** before starting a match.
3. Enter the private eight-character code on the [TV](https://kulinich.tech/familyfeud/), [red monitor](https://kulinich.tech/familyfeud/red/) and [blue monitor](https://kulinich.tech/familyfeud/blue/). Tap the TV icon on the iPad to reopen the links. Extend the desktop so each screen has its own window. Enable sound on the TV and leave that window focused for USB keys 1 and 2.
4. Set names and scores under **Teams & questions**. Use **Stage & sound** to change motion, music, volume and on-screen rules. **Live show** runs the face-off, reveals, strikes, steals and Fast Money.
5. Under **Audience**, share only the public QR or public voting code. Enter one or more questions and a duration. Close early or wait for the deadline. Review the private results, combine equivalent labels, then save or play. One vote earns one point before the round multiplier.
6. After closing the app, select **Resume** on the same iPad. The app lists the twelve most recent games. Host access expires after 30 days and can be lost if the app is deleted. Export important decks. Keep a charger handy because the console keeps the screen awake.

### Read the host prompt

![Host prompt for a rehearsal with 12 votes and five answers](HostPrompt.png)

Read the white host line aloud. Gold **Host only** notes are private directions. The gold **Next step** button names the action before you tap and stays available when you collapse the script. Manual controls remain available throughout. When the software keyboard opens, the prompt makes room for editing. The timed Fast Money question stays visible.

1. **Open the show.** Introduce both teams. Tap **Choose how to start** for the four TV rules pages, a prepared question or **Ask the audience**.
2. **Run a survey.** Show the QR code, enter questions and set the time. Open voting and watch the countdown. Voting closes automatically. Ending early requires confirmation. Review the rankings, merge matching answers and exclude unwanted entries. Play the first board now or save the boards for later.
3. **Play a round.** Show the question and arm the buzzers. Wait for a buzz or choose the team. Select the answer privately, then tap **Reveal**. A miss or strike always takes a separate choice. After play or pass, strikes and a possible steal, reveal the remaining answers and choose what comes next.
4. **Run Fast Money.** Keep player two out of earshot. Start the 20-second clock and advance one question at a time. Enter answers during the run or afterward. At timeout or after the fifth question, check the scores and save. Reveal each answer and its points separately. Hide the board before bringing back player two for 25 seconds. Use **Duplicate sound** for repeats.
5. **Close the show.** The Fast Money target is 200. The championship uses the regular team scores. Break a tie with Sudden Death. Announce the champions and leave them on TV or keep playing.

Select an answer privately and tap the gold **Reveal** button. While an answer is selected, the iPad disables all miss and strike buttons. Tap **Clear selection** to call a miss instead. In Sudden Death, only the top answer can be revealed until the round ends.

For a three-strike turn, tap **Play · [team]** before arming, or buzz in and tap **Strike 1 · [team] plays** to count the first miss. **Face-off miss** keeps standard face-off rules and does not add a strike. During play the red button counts up. At three strikes, the other team gets one guess. Reveal a correct answer to award the bank plus that answer, or tap **Miss** to give the original team the bank. [Watch the rehearsal and preview each sound](https://kulinich.tech/familyfeud/listen/). Choose **Automatic** in **Stage & sound** for the pop soundtrack. **Music off** keeps the effects. The TV loads the sounds when you join.

Start a round in **Live show**. The private **Host prompt** stays at the bottom as you scroll. Read the introduction, arm the buzzers and ask the question. After a buzz, the script follows the face-off, play or pass, strikes, steal and round result. Tap **Round intro** to reread the opening and **Live cue** to return. Collapse the panel when you need more room.

The wording rotates each round. The host can call out a number one answer, react to a pass, build suspense at two strikes and celebrate a steal or a successful defense. Reconnecting keeps the same line, and Undo restores the previous cue.

The location defaults to **Woodmark**. Change or clear it under **Stage & sound → Host prompt** on iPad or **Music & rules → Host prompt** in Safari. Tap **Save location**. This setting is separate from the public TV title.

For each newly saved audience board, the introduction counts everyone who submitted or voted on that question once, including votes outside the final eight. It uses the final board size and current multiplier. Older boards without a saved count say “our audience.” Starter and CSV questions omit the audience count. The prompt is for the host to read aloud and never appears on the TV, score monitors or audience phones.

### Let people vote for each other’s answers

In **Audience**, sharing is on by default for new surveys. A typed answer appears immediately on other audience phones. Each person can enter a new answer or tap **Vote** beside an existing one. Both count as one vote. Only the host sees the counts. Multiple-choice questions still use your fixed options.

For private responses, turn off **Let the audience vote for submitted answers** before sending. During voting, use **Hide from phones** to remove an answer from the live list. Its existing votes remain. Exclude the answer in the private review if it should stay off the board.

### Choose an audience code

Open **Audience → Choose audience code**, enter 3–12 letters or digits, then tap **Save audience code**. The TV QR and share links update automatically. For example, **2027** gives you `kulinich.tech/familyfeud/vote/2027`. Lowercase works too. Your original six-character code remains valid.

Tap **Use original code** before moving a custom code to another room. Custom codes expire after 30 days. After a change or expiry, someone else can reuse that short link. Keep the private TV code separate.

### Customize the TV title

In **Stage & sound → TV board title**, enter an event or group name and tap **Save title**. The title appears above the logo once the TV knows the room code and in the opening board banner. Titles use uppercase and can be up to 40 characters. Each room remembers its own title. Tap **Restore THE BIG BOARD** for the default.

[Console preview](HostPreview.png) · [Three-screen motion preview](../live/previews/stage.mp4) · [Game guide](../live/README.md)

## Development

Open SurveyHost.xcodeproj and run the SurveyHost scheme on an iPad simulator. Regenerate with XcodeGen after changing project.yml or adding source files. The release configuration uses manual App Store distribution signing. Signing material stays outside the repository.

The UI tests create isolated rooms on the live service. They exercise restart and resume, stage controls, a separate audience voter, publishing and revealing a scored board, and the Fast Money clock. They do not exercise physical buzzers, HDMI or speaker output.
