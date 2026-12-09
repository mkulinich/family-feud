import SwiftUI

extension Room {
  var fastRows: [[Any]] {
    (0..<5).map { [answers[$0].isEmpty ? "Pass" : answers[$0], points[$0]] }
  }
  var fastDirty: Bool {
    let f = game["fast"]
    return (fastRows as NSArray) != (f["rows"][f["player"].int].raw as? NSArray)
  }
  var blankQuestion: Int? {
    prompts.firstIndex { $0.question.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
  }
  var canSurvey: Bool { ["intro", "won", "final", "ready"].contains(phase) }
  var hasSurveyAnswers: Bool {
    survey["rows"].list.flatMap { $0.list }.contains { row in
      !(edits[String(row["id"].int)] ?? row["label"].text).trimmingCharacters(
        in: .whitespacesAndNewlines
      ).isEmpty
    }
  }
  func openSurvey() {
    let questions: [[String: Any]] = prompts.map {
      ["q": $0.question, "options": $0.options.split(separator: "\n").map(String.init)]
    }
    send(
      "pollOpen",
      [
        "shareAnswers": shareAnswers, "duration": duration,
        "showPrompt": showPrompt && prompts.count == 1, "questions": questions,
      ] as [String: Any])
  }
  func publish(_ play: Bool) {
    send(
      "pollPublish",
      [
        "play": play,
        "edits": edits.mapValues { $0.trimmingCharacters(in: .whitespacesAndNewlines) },
      ] as [String: Any])
  }
  // The server chooses the script. Only the clock, unsaved edits and active
  // page can change the next action between room updates.
  var currentPrompt: Value {
    let g = game["guide"]
    if page == .survey || survey["display"].yes {
      guard var c = g["survey"].raw as? [String: Any] else { return Value() }
      if page != .survey {
        c["action"] = "manage"
        c["label"] = "Manage audience voting"
      } else if c["action"] as? String == "openVote", let i = blankQuestion {
        c["action"] = "enter"
        c["label"] = "Enter question " + String(i + 1)
        c["hint"] = "Type the question, then check the voting time."
      } else if c["action"] as? String == "closeVote" {
        c["hint"] =
          "\(remaining(survey["until"].int))s left · \(totals["people"].int) participating · Voting closes automatically."
      }
      return Value(c)
    }
    var cue = g["show"]
    if cue.empty { return game["hostPrompt"] }
    if phase == "fast" && game["rules"].int < 0 {
      let t = remaining(game["fast"]["until"].int)
      if cue["action"].text == "nextAsk" {
        if t == 0 {
          cue = g["expired"]
        } else if var c = cue.raw as? [String: Any] {
          c["hint"] = "\(t)s left · " + cue["hint"].text
          return Value(c)
        }
      }
      if ["flip", "second", "finish", "roundMenu"].contains(cue["action"].text) && fastDirty {
        return g["dirty"]
      }
    }
    return cue
  }
}

struct GuidedPrompt: View {
  @EnvironmentObject var r: Room
  var body: some View {
    let timed = r.survey["phase"].text == "open" || r.game["fast"]["until"].int > 0
    TimelineView(.animation(minimumInterval: 0.25, paused: !timed)) { _ in
      let cue = r.currentPrompt
      if !cue.empty { HostPrompt(prompt: cue) }
    }
  }
}
