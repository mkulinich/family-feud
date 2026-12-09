import SwiftUI
import UniformTypeIdentifiers

private struct BoardTitle: View {
  @EnvironmentObject var r: Room
  @State private var draft = ""
  private let fallback = "THE BIG BOARD"
  private var current: String {
    let title = r.game["boardTitle"].text
    return title.isEmpty ? fallback : title
  }
  var body: some View {
    Panel("TV board title") {
      Text(current).font(.title2.bold()).accessibilityIdentifier("currentTitle")
      TextField("WOODMARK CHURCH", text: $draft)
        .accessibilityLabel("New board title")
        .accessibilityIdentifier("boardTitle")
        .textFieldStyle(.roundedBorder)
        .textInputAutocapitalization(.characters)
        .autocorrectionDisabled()
        .submitLabel(.done)
        .onSubmit(save)
      Text("Shown when the TV has the room code and on the opening board. Use up to 40 characters.")
        .font(.subheadline).foregroundStyle(.secondary)
      Action("Save title", .gold, action: save)
      Button("Restore THE BIG BOARD") {
        draft = ""
        r.send("boardTitle", "")
      }.disabled(current == fallback && draft.isEmpty)
    }
    .onChange(of: current) { _, _ in draft = "" }
  }
  private func save() {
    let value = draft.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !value.isEmpty else {
      r.message = "Enter a title or tap Restore THE BIG BOARD."
      return
    }
    r.send("boardTitle", value)
  }
}

private struct PromptSettings: View {
  @EnvironmentObject var r: Room
  @State private var draft: String?
  private var current: String { r.game["venue"].text }
  private var value: String { (draft ?? current).trimmingCharacters(in: .whitespacesAndNewlines) }
  var body: some View {
    Panel("Host prompt") {
      Text(
        "Where did you ask the audience? This name is only in your spoken introduction. Leave it blank to skip the location."
      )
      .foregroundStyle(.secondary)
      TextField("Place or group", text: Binding(get: { draft ?? current }, set: { draft = $0 }))
        .accessibilityIdentifier("promptVenue").textFieldStyle(.roundedBorder)
        .autocorrectionDisabled().submitLabel(.done)
      Action("Save location", .gold) { r.send("venue", value) }
        .disabled(value == current || value.utf16.count > 40)
      Text(
        value.utf16.count > 40
          ? "Use up to 40 characters."
          : (current.isEmpty ? "Saved without a location." : "Saved location · " + current)
      )
      .font(.subheadline).foregroundStyle(.secondary)
    }.onChange(of: current) { _, _ in draft = nil }
  }
}

struct Effects: View {
  @EnvironmentObject var r: Room
  @State private var volume = 0.0
  var body: some View {
    Columns {
      VStack(spacing: 16) {
        BoardTitle()
        Panel("Stage lighting") {
          Text("All three displays").font(.title.bold())
          ForEach(["full", "soft", "off"], id: \.self) { mode in
            Action(
              ["full": "Show", "soft": "Gentle", "off": "Still"][mode]!,
              r.game["motion"].text == mode ? .gold : .steel
            ) { r.send("motion", mode) }
          }
          Text(
            "Show follows the action with moving lights. Gentle slows the beams. Each screen respects Reduce Motion."
          ).foregroundStyle(.secondary)
        }
      }
      Panel("Instructions on TV") {
        ForEach(0..<4, id: \.self) { i in
          Action(
            ["The game", "Face-off", "Strikes", "Winning"][i],
            r.game["rules"].int == i ? .gold : .steel
          ) { r.send("rules", i) }
        }
        Action("Return to board") { r.send("rules", -1) }
      }.disabled(r.survey["display"].yes)
    } right: {
      VStack(spacing: 16) {
        PromptSettings()
        Panel("Main TV audio") {
          Text("Show music").font(.title.bold())
          ForEach(["auto", "theme", "off"], id: \.self) { mode in
            Action(
              ["auto": "Automatic", "theme": "Play theme", "off": "Music off"][mode]!,
              r.game["music"].text == mode ? .gold : .steel
            ) { r.send("music", mode) }
          }
          Text(
            "Automatic follows the opening, questions, Fast Money and the win. Enable audio when joining on the TV."
          )
          Text("Volume · \(Int(volume))%")
          Slider(value: $volume, in: 0...100, step: 1) { editing in
            if !editing { r.send("volume", Int(volume)) }
          }.accessibilityLabel("TV volume")
          Action(r.game["muted"].yes ? "Unmute audio" : "Mute TV") { r.send("mute") }
        }.onChange(of: r.game["volume"].int, initial: true) { _, n in volume = Double(n) }
      }
    }
  }
}
private struct CSV: FileDocument {
  static var readableContentTypes: [UTType] { [.commaSeparatedText] }
  var text: String
  init(_ deck: [Value]) {
    var lines = ["question,answer,points"]
    for q in deck {
      for row in q["a"].list {
        let fields = [q["q"].text, row[0].text, String(row[1].int)]
        lines.append(
          fields.map { "\"" + $0.replacingOccurrences(of: "\"", with: "\"\"") + "\"" }.joined(
            separator: ","))
      }
    }
    text = lines.joined(separator: "\r\n")
  }
  init(configuration: ReadConfiguration) throws {
    text = String(decoding: configuration.file.regularFileContents ?? Data(), as: UTF8.self)
  }
  func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
    FileWrapper(regularFileWithContents: Data(text.utf8))
  }
}
struct Setup: View {
  @EnvironmentObject var r: Room
  @State private var names = ["", ""]
  @State private var scores = ["", ""]
  @State private var pending = ""
  @State private var csv = ""
  @State private var reading = false
  @State private var writing = false
  var body: some View {
    Columns {
      Panel("Teams and scores") {
        ForEach(0..<2, id: \.self) { i in
          Text(i == 0 ? "Red team" : "Blue team").font(.headline)
          HStack {
            TextField("Team name", text: $names[i])
            TextField("Points", text: $scores[i]).keyboardType(.numberPad).frame(width: 100)
          }.textFieldStyle(.roundedBorder)
        }
        Action("Save teams and scores", .gold) {
          guard let a = Int(scores[0]), let b = Int(scores[1]),
            [a, b].allSatisfy({ (0...99999).contains($0) }),
            names.allSatisfy({
              (1...18).contains($0.trimmingCharacters(in: .whitespacesAndNewlines).count)
            })
          else {
            r.message = "Use names of 1–18 characters and scores from 0 to 99,999."
            return
          }
          r.send("teams", [names[0], names[1], a, b] as [Any])
        }.disabled(r.survey["display"].yes)
      }
      Panel("New match") {
        Action("Reset scores and rounds", .team(0)) { pending = "reset" }.disabled(
          r.survey["display"].yes)
      }
    } right: {
      Panel("Question deck") {
        Text("\(r.game["deck"].list.count) questions").font(.title.bold())
        Text(
          "Export a copy to edit. Use one row per answer with question, answer and points. Each board holds up to eight answers. The starter scores are illustrative."
        )
        Action("Export questions") { writing = true }
        Action("Import CSV and restart") { reading = true }.disabled(r.survey["display"].yes)
        Action("Restore starter questions") { pending = "starter" }.disabled(
          r.survey["display"].yes)
      }
    }
    .onChange(of: r.game["names"].list.map(\.text), initial: true) { _, n in
      if n.count == 2 { names = n }
    }
    .onChange(of: r.game["scores"].list.map(\.int), initial: true) { _, s in
      if s.count == 2 { scores = s.map(String.init) }
    }
    .fileExporter(
      isPresented: $writing, document: CSV(r.game["deck"].list), contentType: .commaSeparatedText,
      defaultFilename: "Show questions"
    ) { result in if case .failure(let error) = result { r.message = error.localizedDescription } }
    .fileImporter(isPresented: $reading, allowedContentTypes: [.commaSeparatedText, .plainText]) {
      result in
      do {
        let url = try result.get()
        let access = url.startAccessingSecurityScopedResource()
        defer { if access { url.stopAccessingSecurityScopedResource() } }
        guard (try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0) < 1_000_000 else {
          r.message = "Choose a smaller CSV."
          return
        }
        csv = try String(contentsOf: url, encoding: .utf8)
        pending = "import"
      } catch { r.message = error.localizedDescription }
    }
    .confirmationDialog(
      "Restart this match?",
      isPresented: Binding(get: { !pending.isEmpty }, set: { if !$0 { pending = "" } }),
      titleVisibility: .visible, presenting: pending
    ) { op in
      Button("Restart", role: .destructive) {
        r.next = nil
        r.send(op, op == "import" ? csv : "")
      }
    } message: { op in
      Text(
        op == "reset"
          ? "Scores and rounds will reset. Your deck stays."
          : "This replaces all questions and resets scores and rounds. Export your questions first if you want to keep them."
      )
    }
  }
}
