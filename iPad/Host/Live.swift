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
    let can = ["face", "play", "steal", "won"].contains(r.phase)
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
      ForEach(q["a"].list.indices, id: \.self) { i in
        let a = q["a"][i]
        let shown = r.game["shown"].list.contains { $0.int == i }
        Button {
          r.selected = i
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
    Action("Start Fast Money") { r.send("fast") }
  }
}

struct HostPrompt: View {
  let prompt: Value
  @State private var expanded = true
  @State private var showIntro = false
  @State private var scriptHeight: CGFloat = 120

  var body: some View {
    let intro = prompt["intro"].text
    let line = prompt["line"].text
    let script = showIntro ? intro : line
    VStack(alignment: .leading, spacing: 4) {
      HStack {
        Label("HOST PROMPT", systemImage: "mic.fill")
          .font(.caption.bold()).tracking(1.4).foregroundStyle(Color.gold)
        Spacer()
        if expanded && intro != line {
          Button(showIntro ? "Live cue" : "Round intro") { showIntro.toggle() }
            .frame(minHeight: 44)
        }
        Button {
          expanded.toggle()
        } label: {
          Image(systemName: expanded ? "chevron.down" : "chevron.up")
            .frame(width: 44, height: 44)
        }.accessibilityLabel(expanded ? "Hide host prompt" : "Show host prompt")
      }
      if expanded {
        let parts = script.split(separator: "\n", maxSplits: 1)
        let question =
          parts.count > 1 ? Text(verbatim: "\n" + parts[1]).bold().foregroundColor(.gold) : Text("")
        ScrollView {
          (Text(verbatim: String(parts.first ?? "")) + question).font(.title3.weight(.semibold))
            .lineSpacing(4).fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityIdentifier("hostPrompt")
            .onGeometryChange(for: CGFloat.self) {
              $0.size.height
            } action: {
              scriptHeight = $0
            }
        }.id(script).frame(height: min(170, ceil(scriptHeight))).padding(.bottom, 12)
      }
    }
    .padding(.horizontal, 24)
    .background(Color.panel)
    .overlay(alignment: .top) { Rectangle().fill(Color.gold).frame(height: 2) }
    .accessibilityElement(children: .contain)
    .accessibilityIdentifier("promptPanel")
    .onChange(of: line) { _, _ in showIntro = false }
  }
}
