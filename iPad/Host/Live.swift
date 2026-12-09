import SwiftUI

struct LiveShow: View {
  @EnvironmentObject var r: Room
  @State private var confirmAward: Int?
  var body: some View {
    if r.phase == "fast" {
      FastMoney()
    } else {
      HStack(spacing: 12) {
        score(0)
        VStack {
          Text("BANK").font(.caption.bold())
          Text(String(r.game["pot"].int)).font(.title.bold())
        }.frame(width: 88)
        score(1)
      }
      if ["intro", "final"].contains(r.phase) {
        Columns {
          Panel(r.phase == "intro" ? "Opening" : "Champions") {
            Text(
              r.phase == "intro"
                ? "Ready for the face-off?" : r.team(r.game["winner"].int) + " wins!"
            ).font(.title.bold())
            Text(
              "Set team names and questions, or ask the audience to build the board. Start a round when your players are ready."
            )
            Action("Ask the audience") { r.page = .survey }
            Action("Connect displays") { r.pair = true }
          }
        } right: {
          Panel("Run the show") { ChooseRound() }
        }
      } else {
        Columns {
          board
        } right: {
          controls
        }
      }
    }
  }
  func score(_ i: Int) -> some View {
    HStack {
      Text(r.team(i)).font(.title2.bold())
      Spacer()
      Text(String(r.game["scores"][i].int)).font(.largeTitle.bold().monospacedDigit())
    }.padding(.horizontal, 20).frame(minHeight: 70).background(
      Color.team(i), in: RoundedRectangle(cornerRadius: 14)
    ).overlay(
      RoundedRectangle(cornerRadius: 14).stroke(
        !r.game["side"].empty && r.game["side"].int == i ? Color.gold : .clear, lineWidth: 3))
  }
  var board: some View {
    let q = r.question
    let sudden = r.game["sudden"].yes && r.phase != "won"
    return Panel(
      sudden
        ? "Sudden death · Only #1 wins"
        : "Round \(r.game["n"].int)  ·  \(r.game["mult"].int)× points"
    ) {
      Text(q["q"].text).font(.title2.bold())
      Action(r.game["visible"].yes ? "Hide question on TV" : "Show question on TV") {
        r.send("question")
      }
      Text(
        r.phase == "won"
          ? "Scores are locked. Reveal remaining answers for the audience."
          : "Select privately, then tap Reveal."
      ).foregroundStyle(.secondary).font(.subheadline)
      AnswerChoices()
    }
  }
  var controls: some View {
    let side = r.game["side"].int
    let who = r.team(side)
    let other = r.team(1 - side)
    return VStack(spacing: 14) {
      Panel("Next action") {
        // Keep this space after the server acknowledges a reveal. A second tap
        // must never land on a miss, even when the next team takes the turn.
        if ["face", "play", "steal", "won"].contains(r.phase) {
          let pick = r.selected
          Action(pick.map { "Reveal " + r.question["a"][$0][0].text } ?? "Reveal answer", .gold) {
            guard let pick, r.selected == pick else { return }
            r.send("reveal", pick)
          }.disabled(pick == nil)
          HStack {
            Text(
              pick == nil
                ? "Select an answer to reveal it."
                : r.phase == "won"
                  ? "Scores are locked." : "Clear the selection before calling a miss."
            )
            .font(.subheadline)
            Spacer()
            Button("Clear selection") { r.selected = nil }
              .buttonStyle(.bordered).disabled(pick == nil)
          }
        }
        switch r.phase {
        case "ready":
          Text(
            r.game["sudden"].yes
              ? "Sudden death. Only the top answer wins."
              : "Read the question, then arm the buzzers."
          ).font(.title3)
          Action("Arm buzzers", .gold) { r.send("arm") }
          if !r.game["sudden"].yes {
            Text("Or skip the face-off and start three-strike play").font(.subheadline)
            sides("play", "Play · ")
          }
        case "armed":
          Text("Listening for the first buzz").font(.title2.bold())
          Text("Use the physical buttons or choose the first player.")
          sides("hit", "")
        case "face":
          Text(who + " answers").font(.title.bold())
          if !r.game["sudden"].yes {
            Action("Strike 1 · " + who + " plays", .team(0)) { r.send("firstStrike") }.disabled(
              r.selected != nil)
            Text(
              "Strike 1 starts this team’s three-strike turn. Use Face-off miss to finish or continue the face-off without counting a strike."
            ).font(.subheadline)
          }
          Action("Face-off miss") { r.send("miss") }.disabled(r.selected != nil)
          Action("Reset buzzers") { r.send("arm") }
        case "choice":
          // Keep Play and Pass below the previous Reveal tap target.
          Label("Face-off complete", systemImage: "checkmark.circle.fill")
            .foregroundStyle(Color.gold).frame(maxWidth: .infinity, minHeight: 50)
          Text(who + " chooses").font(.title.bold())
          Action("Play · " + who, .gold) { r.send("play", side) }
          Action("Pass to " + other) { r.send("play", 1 - side) }
        case "play":
          Text(who + " plays").font(.title.bold())
          Text("\(r.game["strikes"].int) of 3 strikes")
          strikeMeter
          let next = r.game["strikes"].int + 1
          Action("Strike \(next)" + (next == 3 ? " · " + other + " can steal" : ""), .team(0)) {
            r.send("miss")
          }.disabled(r.selected != nil)
        case "steal":
          Text(who + " can steal").font(.title.bold())
          strikeMeter
          Text("One chance. Select and reveal a correct answer to win the bank plus that answer.")
            .font(.subheadline)
          Action("Miss · " + other + " keeps the bank", .team(0)) { r.send("miss") }.disabled(
            r.selected != nil)
        case "won":
          let pot = r.game["pot"].int
          Text(who + " wins \(pot) " + (pot == 1 ? "point" : "points")).font(.title.bold())
          Action("Reveal remaining answers") { r.send("rest") }.disabled(
            r.game["shown"].list.count == r.question["a"].list.count)
          ChooseRound()
        default: EmptyView()
        }
      }
      if r.phase != "won" {
        Panel("Round controls") {
          HStack {
            ForEach(1...3, id: \.self) { n in
              Action("\(n)×", r.game["mult"].int == n ? .gold : .steel) { r.send("mult", n) }
            }
          }
          DisclosureGroup("Override team or award bank") {
            VStack {
              Text("Choosing a team to play resets strikes.")
              sides("play", "Play · ")
              sides("award", "Award · ")
            }.padding(.top)
          }
        }
      }
    }.confirmationDialog(
      "Award the bank now?",
      isPresented: Binding(get: { confirmAward != nil }, set: { if !$0 { confirmAward = nil } }),
      presenting: confirmAward
    ) { i in Button("Award to " + r.team(i)) { r.send("award", i) } }
  }
  var strikeMeter: some View {
    HStack(spacing: 10) {
      ForEach(1...3, id: \.self) { i in
        let active = i <= r.game["strikes"].int
        Image(systemName: "xmark").font(.title.bold()).foregroundStyle(Color.red)
          .opacity(active ? 1 : 0).frame(width: 46, height: 46)
          .background(Color.ink, in: RoundedRectangle(cornerRadius: 5))
          .overlay(
            RoundedRectangle(cornerRadius: 5).stroke(active ? Color.red : Color.steel, lineWidth: 3)
          )
      }
    }.accessibilityElement(children: .ignore).accessibilityLabel(
      "Strike count \(r.game["strikes"].int)")
  }
  func sides(_ type: String, _ prefix: String) -> some View {
    HStack {
      ForEach(0..<2, id: \.self) { i in
        Action(prefix + r.team(i), .team(i)) {
          if type == "award" { confirmAward = i } else { r.send(type, i) }
        }
      }
    }
  }
}
struct ChooseRound: View {
  @EnvironmentObject var r: Room
  var body: some View {
    let deck = r.game["deck"].list
    let used = Set(r.game["used"].list.map(\.int))
    let available = deck.indices.filter { !used.contains($0) }
    let i = r.next ?? available.first(where: { deck[$0]["survey"].yes }) ?? available.first ?? 0
    Text("Next question").font(.subheadline).foregroundStyle(.secondary)
    Menu {
      ForEach(deck.indices, id: \.self) { j in
        Button(
          (used.contains(j) ? "✓ " : "") + (deck[j]["survey"].yes ? "Audience · " : "") + "\(j+1). "
            + deck[j]["q"].text
        ) { r.next = j }
      }
    } label: {
      HStack {
        Text(r.game["deck"][i]["q"].text).multilineTextAlignment(.leading)
        Spacer()
        Image(systemName: "chevron.up.chevron.down")
      }.padding().background(Color.ink, in: RoundedRectangle(cornerRadius: 11))
    }
    Action("Start round \(r.game["n"].int+1)", .gold) { r.send("start", i) }
    HStack {
      Action("Sudden death") { r.send("sudden", i) }
      Action("Crown winner") { r.send("finish") }.disabled(
        r.game["scores"][0].int == r.game["scores"][1].int)
    }
    if r.phase != "fast" { Action("Start Fast Money") { r.send("fast") } }
  }
}

private struct AnswerChoices: View {
  @EnvironmentObject var r: Room
  var picked: () -> Void = {}
  var body: some View {
    let q = r.question
    let can = ["face", "play", "steal", "won"].contains(r.phase)
    let sudden = r.game["sudden"].yes && r.phase != "won"
    ForEach(q["a"].list.indices, id: \.self) { i in
      let a = q["a"][i]
      let shown = r.game["shown"].list.contains { $0.int == i }
      Button {
        r.selected = i
        picked()
      } label: {
        HStack {
          Text(shown ? "✓" : String(i + 1)).foregroundStyle(Color.gold).frame(width: 25)
          Text(a[0].text)
          Spacer()
          Text(String(a[1].int)).bold()
        }.padding(13).background(
          r.selected == i ? Color.steel : Color.ink, in: RoundedRectangle(cornerRadius: 10)
        ).overlay(
          RoundedRectangle(cornerRadius: 10).stroke(
            r.selected == i ? Color.gold : .clear, lineWidth: 2))
      }.buttonStyle(.plain).disabled(!can || shown || (sudden && i != 0)).opacity(
        shown || (sudden && i != 0) ? 0.52 : 1
      ).accessibilityLabel(
        "Select " + a[0].text)
    }
  }
}

struct HostPrompt: View {
  @Environment(\.horizontalSizeClass) private var size
  let prompt: Value
  @State private var expanded = true
  @State private var showIntro = false
  @State private var keyboardVisible = false
  @State private var scriptHeight: CGFloat = 120

  var body: some View {
    // Keep the timed question readable while the host types an answer.
    let compact = keyboardVisible && prompt["action"].text != "nextAsk"
    let reading = expanded && !compact
    let intro = prompt["intro"].text
    let line = prompt["line"].text
    let script = showIntro && !intro.isEmpty ? intro : line
    let layout =
      size == .compact ? AnyLayout(VStackLayout(spacing: 8)) : AnyLayout(HStackLayout(spacing: 20))
    layout {
      VStack(alignment: .leading, spacing: 4) {
        HStack {
          Label("HOST PROMPT", systemImage: "mic.fill")
            .font(.caption.bold()).tracking(1.4).foregroundStyle(Color.gold)
          Spacer()
          if reading && !intro.isEmpty && intro != line {
            Button(showIntro ? "Live cue" : "Round intro") { showIntro.toggle() }
              .frame(minHeight: 44)
          }
          Button {
            if compact {
              UIApplication.shared.sendAction(
                #selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
              expanded = true
            } else {
              expanded.toggle()
            }
          } label: {
            Image(systemName: reading ? "chevron.down" : "chevron.up")
              .frame(width: 44, height: 44)
          }.accessibilityLabel(reading ? "Hide host prompt" : "Show host prompt")
        }
        if reading {
          let parts = script.split(separator: "\n", maxSplits: 1)
          let question =
            parts.count > 1
            ? Text(verbatim: "\n" + parts[1]).bold().foregroundColor(.gold) : Text("")
          ScrollView {
            (Text(verbatim: String(parts.first ?? "")) + question).font(.title3.weight(.semibold))
              .lineSpacing(4).fixedSize(horizontal: false, vertical: true)
              .frame(maxWidth: .infinity, alignment: .leading)
              .accessibilityIdentifier("hostPrompt")
              .onGeometryChange(for: CGFloat.self) {
                $0.size.height
              } action: {
                if $0.isFinite && $0 > 0 { scriptHeight = $0 }
              }
          }.id(script).frame(height: min(170, ceil(scriptHeight))).padding(.bottom, 6)
          if !prompt["hint"].text.isEmpty {
            Text("HOST ONLY   ·   " + prompt["hint"].text).font(.subheadline.weight(.medium))
              .foregroundStyle(Color.gold).fixedSize(horizontal: false, vertical: true).padding(
                .bottom, 10)
          }
        }
      }.frame(maxWidth: .infinity)
      PromptStep(prompt: prompt, expanded: $expanded, reviewing: $showIntro)
        .frame(maxWidth: size == .compact ? .infinity : 280)
        .padding(.vertical, 10)
    }
    .padding(.horizontal, 24)
    .background(Color.panel)
    .overlay(alignment: .top) { Rectangle().fill(Color.gold).frame(height: 2) }
    .accessibilityElement(children: .contain)
    .accessibilityIdentifier("promptPanel")
    .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification))
    { _ in keyboardVisible = true }
    .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification))
    { _ in keyboardVisible = false }
    .onChange(of: line) { _, _ in showIntro = false }
  }
}

private struct PromptStep: View {
  @EnvironmentObject var r: Room
  let prompt: Value
  @Binding var expanded: Bool
  @Binding var reviewing: Bool
  @State private var choosing = false
  @State private var cooling = false

  // Only deterministic steps run immediately. A missed answer, a team
  // decision or the end of the game always needs an explicit choice.
  private enum Step: Equatable {
    case liveCue
    case send(String, String, Int)
    case choose(String)
    case local(String, String)
    var title: String {
      switch self {
      case .liveCue: return "Return to live cue"
      case .send(let title, _, _), .choose(let title), .local(let title, _): return title
      }
    }
  }

  private var step: Step {
    let action = prompt["action"].text
    let title = prompt["label"].text
    switch action {
    case "": break
    case "rules", "timer", "nextAsk", "flip", "second", "finish":
      return .send(title, action, prompt["value"].int)
    case "manage", "returnGame", "enter", "showQR", "openVote": return .local(title, action)
    case "saveFast"
    where r.answers.contains(where: { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }):
      return .local(title, action)
    default: return .choose(title)
    }
    if reviewing { return .liveCue }
    if r.game["rules"].int >= 0 { return .send("Return TV to board", "rules", -1) }
    if let i = r.selected {
      return .send("Reveal " + r.question["a"][i][0].text, "reveal", i)
    }
    let who = r.team(r.game["side"].int)
    switch r.phase {
    case "ready":
      return r.game["visible"].yes
        ? .send("Arm buzzers", "arm", 0)
        : .send("Show question on TV", "question", 0)
    case "armed": return .choose("Wait for buzz or pick team")
    case "choice": return .choose("Choose play or pass")
    case "steal": return .choose("Judge " + who + "’s steal")
    case "won":
      if r.game["shown"].list.count < r.question["a"].list.count {
        return .send("Reveal remaining answers", "rest", 0)
      }
      return .choose("Next round or finish")
    default: return .choose("Judge " + who + "’s answer")
    }
  }

  var body: some View {
    let current = step
    let revision = r.revision
    Button {
      guard r.live, !r.busy, revision == r.revision, current == step,
        !cooling
      else { return }
      // Don't let a second tap trigger the next command after a quick reply.
      cooling = true
      Task {
        try? await Task.sleep(for: .milliseconds(450))
        cooling = false
      }
      switch current {
      case .liveCue: reviewing = false
      case .send(_, let command, let value): r.send(command, value)
      case .local(_, let action):
        switch action {
        case "manage": r.page = .survey
        case "returnGame":
          if r.survey["display"].yes { r.send("pollDisplay", false) }
          r.page = .play
        case "enter": if let i = r.blankQuestion { r.focusQuestion = r.prompts[i].id }
        case "showQR": r.send("pollDisplay", true)
        case "openVote": r.openSurvey()
        case "saveFast": r.send("save", r.fastRows)
        default: break
        }
      case .choose: choosing = true
      }
    } label: {
      HStack(spacing: 12) {
        VStack(alignment: .leading, spacing: 3) {
          Text("NEXT STEP").font(.caption.bold()).tracking(1.4)
          Text(current.title).font(.title3.bold()).multilineTextAlignment(.leading)
            .fixedSize(horizontal: false, vertical: true)
        }
        Spacer(minLength: 0)
        Image(systemName: "arrow.right.circle.fill").font(.title)
      }.padding(16).foregroundStyle(Color.ink)
        .background(
          LinearGradient(
            colors: [.yellow.opacity(0.95), .gold], startPoint: .top, endPoint: .bottom),
          in: RoundedRectangle(cornerRadius: 14))
    }.buttonStyle(.plain)
      .accessibilityLabel("Next step, " + current.title)
      .accessibilityIdentifier("promptNext")
      .disabled(!r.live || r.busy || cooling)
      .opacity(r.live && !r.busy && !cooling ? 1 : 0.5)
      .onChange(of: r.revision) { _, _ in choosing = false }
      .onChange(of: r.live) { _, _ in choosing = false }
      .sheet(isPresented: $choosing) {
        NavigationStack {
          ScrollView {
            VStack(spacing: 14) { choices }
              .padding(22).disabled(!r.live || r.busy)
              .accessibilityElement(children: .contain).accessibilityIdentifier("stepChoices")
          }
          .navigationTitle(current.title).navigationBarTitleDisplayMode(.inline)
          .toolbar {
            ToolbarItem(placement: .cancellationAction) {
              Button("Cancel") { choosing = false }
            }
          }
        }.preferredColorScheme(.dark)
      }
  }

  @ViewBuilder private var choices: some View {
    switch prompt["action"].text {
    case "closeVote":
      Text("End voting for everyone now? You can review the answers before playing.")
      Action("Close voting now", .gold) { r.send("pollClose") }
    case "publish":
      if r.hasSurveyAnswers {
        Text(
          "Checked the rankings? You can play the first board now or keep the questions for a later round."
        )
        Action("Save and play first board", .gold) { r.publish(true) }.disabled(!r.canSurvey)
        Action("Save boards for later") { r.publish(false) }
      } else {
        Text(
          "No eligible answers. Cancel to check any exclusions. Discarding permanently removes all responses."
        )
        Button("Discard survey and responses", role: .destructive) { r.send("pollDiscard") }
          .padding()
      }
    case "saveFast":
      Text("All five answers are blank. Save them as passes?")
      Action("Save five passes") { r.send("save", r.fastRows) }
    case "roundMenu": roundMenu
    default: roundChoices
    }
  }
  @ViewBuilder private var roundMenu: some View {
    if r.phase == "final" {
      Action("Leave champions on TV") {
        expanded = false
        choosing = false
      }
    }
    if r.phase == "intro" { Action("Explain rules on TV") { r.send("rules", 0) } }
    if r.canSurvey {
      Action("Ask the audience") {
        choosing = false
        r.page = .survey
      }
    }
    ChooseRound()
  }
  @ViewBuilder private var roundChoices: some View {
    let side = r.game["side"].int
    let who = r.team(side)
    let other = r.team(1 - side)
    switch r.phase {
    case "armed":
      Text(
        "Buzzers are live. If a player buzzes in, this closes automatically. You can also choose who was first."
      )
      ForEach(0..<2, id: \.self) { i in
        Action(r.team(i), .team(i)) { r.send("hit", i) }
      }
    case "choice":
      Text(who + " has control.")
      Action("Play · " + who, .gold) { r.send("play", side) }
      Action("Pass to " + other) { r.send("play", 1 - side) }
    case "won": roundMenu
    case "face", "play", "steal":
      Text(r.question["q"].text).font(.title2.bold())
      Text("Pick an answer privately. Tap Reveal in the host prompt to put it on TV.")
      AnswerChoices { choosing = false }
      Divider()
      if r.phase == "face" {
        Action("Face-off miss", .team(0)) { r.send("miss") }
        if !r.game["sudden"].yes {
          Action("Strike 1 · " + who + " plays", .team(0)) { r.send("firstStrike") }
        }
      } else if r.phase == "steal" {
        Action("Miss · " + other + " keeps the bank", .team(0)) { r.send("miss") }
      } else {
        let n = r.game["strikes"].int + 1
        Action("Strike \(n)" + (n == 3 ? " · " + other + " can steal" : ""), .team(0)) {
          r.send("miss")
        }
      }
    default: EmptyView()
    }
  }
}
