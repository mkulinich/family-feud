import CoreImage.CIFilterBuiltins
import SwiftUI

private struct AudienceCodeEditor: View {
  @EnvironmentObject var r: Room
  @State private var draft = ""
  @State private var editing = false
  var body: some View {
    DisclosureGroup("Choose audience code", isExpanded: $editing) {
      VStack(alignment: .leading, spacing: 12) {
        TextField("JESUS or 2027", text: $draft)
          .accessibilityIdentifier("customCode")
          .accessibilityLabel("New audience code")
          .textFieldStyle(.roundedBorder)
          .textInputAutocapitalization(.characters)
          .autocorrectionDisabled()
          .submitLabel(.done)
          .onSubmit(save)
        Text(
          "Use 3–12 letters or digits. Uppercase and lowercase both work. Saving updates the audience code, QR and share link. Custom codes last 30 days."
        ).font(.subheadline)
        Action("Save audience code", .gold, action: save).disabled(
          draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
        if r.survey["customCode"].yes {
          Text(
            "Your original code " + r.survey["permanentCode"].text
              + " still works. Changing or releasing this custom code frees it for another game."
          ).font(.subheadline).foregroundStyle(.secondary)
          Action("Use original code") { r.send("audienceCode", "") }
        }
      }.padding(.vertical, 10)
    }.onChange(of: r.survey["code"].text) { _, _ in
      draft = ""
      editing = false
    }
  }
  private func save() {
    let value = draft.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !value.isEmpty else { return }
    r.send("audienceCode", value)
  }
}

private struct LiveAnswers: View {
  @EnvironmentObject var r: Room
  var body: some View {
    let p = r.survey
    let rows = r.totals["liveRows"].empty ? p["rows"] : r.totals["liveRows"]
    let hidden = Set(p["hidden"].list.map(\.int))
    Text(
      p["shareAnswers"].yes
        ? "Hiding an answer removes it from phones. Its votes remain for your private review."
        : "Typed answers are private."
    ).font(.subheadline).foregroundStyle(.secondary)
    ForEach(p["questions"].list.indices, id: \.self) { i in
      let q = p["questions"][i]
      let list = rows[i].list.sorted { $0["id"].int < $1["id"].int }
      Text(q["q"].text).font(.title3.bold())
      if list.isEmpty { Text("Waiting for answers…").foregroundStyle(.secondary) }
      ForEach(list.indices, id: \.self) { j in
        let row = list[j]
        let id = row["id"].int
        let suppressed = hidden.contains(id)
        HStack {
          Text(row["label"].text).strikethrough(suppressed)
          Spacer()
          Text(String(row["count"].int)).bold().foregroundStyle(Color.gold)
          if p["shareAnswers"].yes && q["options"].list.isEmpty {
            Button(suppressed ? "Show on phones" : "Hide from phones") {
              r.send(
                "pollHide", ["poll": p["id"].text, "id": id, "hide": !suppressed] as [String: Any])
            }.buttonStyle(.bordered).accessibilityLabel(
              (suppressed ? "Show " : "Hide ") + row["label"].text)
          }
        }
      }
      Divider()
    }
  }
}

struct Surveys: View {
  @EnvironmentObject var r: Room
  @State private var discard = false
  var body: some View {
    let p = r.survey
    Columns {
      switch p["phase"].text {
      case "open":
        Panel("Accepting answers") {
          TimelineView(.periodic(from: .now, by: 1)) { _ in
            let t = r.remaining(p["until"].int)
            Text(String(format: "%d:%02d", t / 60, t % 60)).font(
              .system(size: 60, weight: .bold, design: .rounded)
            ).monospacedDigit()
          }
          Action("Close voting now", .gold) { r.send("pollClose") }
          LiveAnswers()
        }
      case "review": ReviewSurvey()
      default: composer
      }
    } right: {
      VStack {
        Panel("Audience access") {
          let code = p["code"].text
          let url = r.votingURL
          Text(code).accessibilityIdentifier("audienceCode").font(.largeTitle.bold().monospaced())
            .lineLimit(1).minimumScaleFactor(0.55).textSelection(.enabled)
          if p["customCode"].yes {
            Text(url.absoluteString).font(.subheadline).textSelection(.enabled)
          }
          AudienceCodeEditor()
          if let image = qr(url.absoluteString) {
            Image(uiImage: image).interpolation(.none).resizable().scaledToFit().frame(
              maxHeight: 180
            ).padding(12).background(.white).clipShape(RoundedRectangle(cornerRadius: 10)).frame(
              maxWidth: .infinity)
          }
          ShareLink(item: url) { Label("Share audience link", systemImage: "square.and.arrow.up") }
          Action(p["display"].yes ? "Hide survey on TV" : "Show audience QR on TV") {
            r.send("pollDisplay", !p["display"].yes)
          }
          Text("\(r.totals["people"].int) participating   ·   \(r.totals["answers"].int) answers")
            .font(.headline)
          Text("Phones can stay connected between rounds. Keep the separate TV code private.")
            .foregroundStyle(.secondary)
        }
        if !p["id"].text.isEmpty {
          Button("Discard survey", role: .destructive) { discard = true }.padding()
        }
      }
    }.confirmationDialog("Discard all responses?", isPresented: $discard) {
      Button("Discard", role: .destructive) { r.send("pollDiscard") }
    }
  }
  func qr(_ s: String) -> UIImage? {
    let filter = CIFilter.qrCodeGenerator()
    filter.message = Data(s.utf8)
    guard let ci = filter.outputImage, let cg = CIContext().createCGImage(ci, from: ci.extent)
    else { return nil }
    return UIImage(cgImage: cg)
  }
  var composer: some View {
    Panel("New survey") {
      Text("Ask the audience").font(.title.bold())
      ForEach($r.prompts) { $p in
        VStack(alignment: .leading, spacing: 10) {
          Text("Question").font(.headline)
          TextEditor(text: $p.question).frame(height: 76).clipShape(
            RoundedRectangle(cornerRadius: 8)
          )
          .accessibilityLabel("Enter a question").accessibilityIdentifier("prompt")
          DisclosureGroup("Multiple choice") {
            Text("One option per line").foregroundStyle(.secondary)
            TextEditor(text: $p.options).frame(height: 120).clipShape(
              RoundedRectangle(cornerRadius: 8)
            )
            .accessibilityLabel("One option per line")
          }
          if r.prompts.count > 1 {
            Button("Remove question", role: .destructive) { r.prompts.removeAll { $0.id == p.id } }
          }
          Divider()
        }
      }
      Button("Add question", systemImage: "plus") { r.prompts.append(Prompt()) }.disabled(
        r.prompts.count >= 10)
      HStack {
        Text("Time in seconds")
        Spacer()
        TextField("Seconds", value: $r.duration, format: .number).keyboardType(.numberPad)
          .textFieldStyle(.roundedBorder).frame(width: 105)
      }
      HStack {
        ForEach([30, 60, 120, 180, 300], id: \.self) { n in
          Action(n < 60 ? "30s" : "\(n/60)m", r.duration == n ? .gold : .steel) { r.duration = n }
        }
      }
      if r.prompts.count == 1 { Toggle("Also show the question on TV", isOn: $r.showPrompt) }
      Toggle("Let the audience vote for submitted answers", isOn: $r.shareAnswers)
      Text(
        "Typed answers appear immediately on phones when sharing is on. Only you see counts. Multiple choice keeps your fixed options. All questions share one deadline."
      )
      .foregroundStyle(.secondary)
      let allowed = ["intro", "won", "final", "ready"].contains(r.phase)
      if !allowed {
        Text("Finish this round before sending the survey. You can prepare questions now.")
          .foregroundStyle(Color.gold)
      }
      Action("Send to audience", .gold) {
        let questions: [[String: Any]] = r.prompts.map {
          ["q": $0.question, "options": $0.options.split(separator: "\n").map(String.init)]
        }
        r.send(
          "pollOpen",
          [
            "shareAnswers": r.shareAnswers, "duration": r.duration,
            "showPrompt": r.showPrompt && r.prompts.count == 1,
            "questions": questions,
          ] as [String: Any])
      }.disabled(!allowed)
    }
  }
}
private struct Ranked: Identifiable {
  let id: Int
  var label: String
  var points: Int
}
struct ReviewSurvey: View {
  @EnvironmentObject var r: Room
  private func ranked(_ i: Int) -> [Ranked] {
    var groups = [String: Ranked]()
    for row in r.survey["rows"][i].list {
      let id = row["id"].int
      let edit = r.edits[String(id)]
      let text = (edit ?? row["label"].text).precomposedStringWithCompatibilityMapping.split(
        whereSeparator: { $0.isWhitespace }).joined(separator: " ")
      let key = text.lowercased().replacingOccurrences(
        of: "[’']", with: "", options: .regularExpression
      ).replacingOccurrences(of: "[.!?,;:]+$", with: "", options: .regularExpression)
      if key.isEmpty { continue }
      let old = groups[key]
      groups[key] = Ranked(
        id: min(id, old?.id ?? id), label: edit ?? old?.label ?? text,
        points: (old?.points ?? 0) + row["count"].int)
    }
    return Array(
      groups.values.sorted { $0.points == $1.points ? $0.id < $1.id : $0.points > $1.points }
        .prefix(8))
  }
  var body: some View {
    Panel("Private results") {
      Text("Review the top eight").font(.title.bold())
      let hidden = Set(r.survey["hidden"].list.map(\.int))
      if !hidden.isEmpty {
        Text("Answers hidden from phones still count. Exclude any you want to leave off the board.")
          .foregroundStyle(Color.gold)
      }
      Text(
        "Use the same label to combine answers. Clear a label to exclude it. Each vote earns one point."
      ).foregroundStyle(.secondary)
      ForEach(r.survey["questions"].list.indices, id: \.self) { i in
        Text(r.survey["questions"][i]["q"].text).font(.title3.bold())
        ForEach(ranked(i)) { a in
          HStack {
            Text(a.label)
            Spacer()
            Text(String(a.points)).foregroundStyle(Color.gold)
          }.padding(10).background(Color.steel, in: RoundedRectangle(cornerRadius: 8))
        }
        DisclosureGroup("Edit and group answers") {
          ForEach(r.survey["rows"][i].list.indices, id: \.self) { j in
            let row = r.survey["rows"][i][j]
            let id = String(row["id"].int)
            HStack {
              Text(
                row["label"].text + " × " + String(row["count"].int)
                  + (hidden.contains(row["id"].int) ? " (hidden on phones)" : "")
              ).frame(
                maxWidth: .infinity, alignment: .leading)
              TextField(
                "Excluded",
                text: Binding(get: { r.edits[id] ?? row["label"].text }, set: { r.edits[id] = $0 })
              ).textFieldStyle(.roundedBorder)
              Button {
                r.edits[id] = ""
              } label: {
                Image(systemName: "minus.circle")
              }.accessibilityLabel("Exclude " + row["label"].text)
            }.padding(.vertical, 4)
          }
        }
        Divider()
      }
      Action("Save and play first board", .gold) { publish(true) }
      Action("Save boards for later") { publish(false) }
    }.onChange(of: r.edits) { _, v in
      if !r.survey["id"].text.isEmpty {
        UserDefaults.standard.set(v, forKey: "edits." + r.survey["id"].text)
      }
    }
  }
  func publish(_ play: Bool) {
    r.send(
      "pollPublish",
      [
        "play": play,
        "edits": r.edits.mapValues { $0.trimmingCharacters(in: .whitespacesAndNewlines) },
      ] as [String: Any])
  }
}
