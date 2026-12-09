import SwiftUI

struct FastMoney: View {
  @EnvironmentObject var r: Room
  var f: Value { r.game["fast"] }
  var k: Int { f["player"].int }
  var step: Int { f["steps"][k].int }
  var total: Int {
    var n = 0
    for p in 0...1 {
      for i in 0..<5 where f["steps"][p].int > 2 * i + 1 { n += f["rows"][p][i][1].int }
    }
    return n
  }
  var rows: [[Any]] {
    (0..<5).map { [r.answers[$0].isEmpty ? "Pass" : r.answers[$0], r.points[$0]] }
  }
  var dirty: Bool { (rows as NSArray) != (f["rows"][k].raw as? NSArray) }
  var body: some View {
    Columns {
      Panel("Player \(k+1) · Private answers") {
        ForEach(0..<5, id: \.self) { i in
          let q = f["bank"][i]
          Text("\(i+1). " + q["q"].text).font(.headline)
          if k == 1 {
            Text("First player · " + f["rows"][0][i][0].text).foregroundStyle(.secondary)
          }
          HStack {
            TextField(
              "Pass",
              text: Binding(
                get: { r.answers[i] },
                set: { value in
                  r.answers[i] = value
                  r.points[i] =
                    q["a"].list.first(where: {
                      $0[0].text.caseInsensitiveCompare(value) == .orderedSame
                    })?[1].int ?? 0
                })
            ).textFieldStyle(.roundedBorder)
            TextField("Points", value: $r.points[i], format: .number).keyboardType(.numberPad)
              .textFieldStyle(.roundedBorder).frame(width: 68)
            Menu("Scores") {
              ForEach(q["a"].list.indices, id: \.self) { j in
                let a = q["a"][j]
                Button(a[0].text + " · " + String(a[1].int)) {
                  r.answers[i] = a[0].text
                  r.points[i] = a[1].int
                }
              }
            }
          }
          Divider()
        }
      }
    } right: {
      Panel("Fast Money · Player \(k+1)") {
        TimelineView(.periodic(from: .now, by: 0.25)) { _ in
          let t =
            f["until"].int == 0
            ? Int(ceil(Double(f["left"].int) / 1000)) : r.remaining(f["until"].int)
          Text("\(t) s").font(.system(size: 60, weight: .bold, design: .rounded)).monospacedDigit()
        }
        if step == 0 {
          HStack {
            Action(f["until"].int == 0 ? "Start clock" : "Pause clock", .gold) { r.send("timer") }
            Action("Reset clock") { r.send("clockReset") }
          }
        }
        if k == 1 { Action("Duplicate sound") { r.send("duplicate") } }
        Text("\(total) / 200 points").font(.title.bold())
        Action(dirty ? "Save answers" : "Answers saved") { r.send("save", rows) }.disabled(!dirty)
        if step < 10 {
          Action("Reveal " + (step % 2 == 0 ? "answer " : "points ") + String(1 + step / 2), .gold)
          { r.send("flip") }.disabled(dirty)
        } else if k == 0 {
          Action("Hide board for player 2", .gold) { r.send("second") }.disabled(dirty)
        } else {
          Action("Show champions", .gold) { r.send("finish") }
        }
        Text(
          "Save changes before revealing. The first player’s answers stay hidden during the second run."
        ).foregroundStyle(.secondary)
      }
    }
  }
}
