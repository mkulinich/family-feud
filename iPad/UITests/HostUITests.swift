import XCTest

final class HostUITests: XCTestCase {
  private func closePairing(_ app: XCUIApplication) {
    // Wait for room data before tapping the newly presented sheet.
    XCTAssertTrue(app.buttons["Share voting link"].firstMatch.waitForExistence(timeout: 20))
    let done = app.buttons["Done"].firstMatch
    done.tap()
    if !done.waitForNonExistence(timeout: 2) && done.isHittable { done.tap() }
    XCTAssertTrue(done.waitForNonExistence(timeout: 10))
  }

  func testThreeStrikes() {
    continueAfterFailure = false
    let a = XCUIApplication()
    XCUIDevice.shared.orientation = .landscapeLeft
    a.launch()
    func tap(_ label: String) {
      let b = a.buttons[label].firstMatch
      XCTAssertTrue(b.waitForExistence(timeout: 20), label)
      b.tap()
    }
    tap("Create a game")
    closePairing(a)
    tap("Start round 1")
    tap("Show question on TV")
    tap("Arm buzzers")
    tap("Red")
    tap("Strike 1 · Red plays")
    tap("Select Refrigerator")
    tap("Reveal Refrigerator")
    tap("Strike 2")
    tap("Strike 3 · Blue can steal")
    tap("Miss · Red keeps the bank")
    XCTAssertTrue(a.staticTexts["Red wins 38 points"].waitForExistence(timeout: 10))
    tap("Undo")
    tap("Select Stove")
    tap("Reveal Stove")
    XCTAssertTrue(a.staticTexts["Blue wins 60 points"].waitForExistence(timeout: 10))
  }

  func testRehearsal() {
    continueAfterFailure = false
    let a = XCUIApplication()
    XCUIDevice.shared.orientation = .landscapeLeft
    a.launch()
    func tap(_ label: String) {
      let b = a.buttons[label].firstMatch
      XCTAssertTrue(b.waitForExistence(timeout: 20), label)
      b.tap()
    }
    tap("Create a game")
    closePairing(a)
    tap("Start round 1")
    tap("Show question on TV")
    tap("Arm buzzers")
    XCTAssertTrue(a.staticTexts["Listening for the first buzz"].waitForExistence(timeout: 10))
    a.terminate()
    a.launch()
    a.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Resume '")).firstMatch.tap()
    XCTAssertTrue(a.staticTexts["Listening for the first buzz"].waitForExistence(timeout: 15))
    tap("Undo")
    tap("Stage & sound")
    let title = a.staticTexts["currentTitle"]
    XCTAssertEqual(title.label, "THE BIG BOARD")
    let field = a.textFields["boardTitle"]
    field.tap()
    field.typeText("Woodmark Church")
    tap("Save title")
    let saved = NSPredicate(format: "label == %@", "WOODMARK CHURCH")
    expectation(for: saved, evaluatedWith: title)
    waitForExpectations(timeout: 10)
    tap("Restore THE BIG BOARD")
    expectation(for: NSPredicate(format: "label == %@", "THE BIG BOARD"), evaluatedWith: title)
    waitForExpectations(timeout: 10)
    tap("Gentle")
    tap("Show")
    XCUIDevice.shared.orientation = .portrait
    tap("Teams & questions")
    tap("Save teams and scores")
    tap("Live show")
    XCTAssertTrue(a.buttons["Arm buzzers"].waitForExistence(timeout: 10))
  }
  func testSurvey() {
    continueAfterFailure = false
    let a = XCUIApplication()
    XCUIDevice.shared.orientation = .landscapeLeft
    a.launch()
    func tap(_ label: String) {
      let b = a.buttons[label].firstMatch
      XCTAssertTrue(b.waitForExistence(timeout: 20), label)
      b.tap()
    }
    tap("Create a game")
    closePairing(a)
    tap("Audience")
    let original = a.staticTexts["audienceCode"].label
    let custom = "QA" + String(UUID().uuidString.prefix(6))
    tap("Choose audience code")
    let field = a.textFields["customCode"]
    field.tap()
    field.typeText(custom.lowercased())
    tap("Save audience code")
    expectation(
      for: NSPredicate(format: "label == %@", custom), evaluatedWith: a.staticTexts["audienceCode"])
    waitForExpectations(timeout: 10)
    let q = a.textViews["prompt"].firstMatch
    XCTAssertTrue(q.waitForExistence(timeout: 10))
    q.tap()
    q.typeText("Name a fruit")
    a.swipeUp()
    XCTAssertEqual(q.value as? String, "Name a fruit")
    tap("Send to audience")
    XCTAssertTrue(a.buttons["Close voting now"].waitForExistence(timeout: 10))
    let code = a.staticTexts["audienceCode"].label
    vote(code, ["Apple"])
    tap("Hide Apple")
    tap("Show Apple")
    tap("Choose audience code")
    tap("Use original code")
    expectation(
      for: NSPredicate(format: "label == %@", original),
      evaluatedWith: a.staticTexts["audienceCode"])
    waitForExpectations(timeout: 10)
    tap("Close voting now")
    XCTAssertTrue(a.staticTexts["Review the top eight"].waitForExistence(timeout: 10))
    tap("Save and play first board")
    let prompt = a.staticTexts["hostPrompt"]
    XCTAssertTrue(prompt.waitForExistence(timeout: 10))
    XCTAssertTrue(prompt.label.contains("one person at Woodmark"))
    XCTAssertTrue(prompt.label.contains("Name a fruit"))
    XCTAssertTrue(prompt.frame.midY > a.frame.height * 0.65)
    tap("Hide host prompt")
    tap("Show host prompt")
    tap("Arm buzzers")
    tap("Red")
    tap("Round intro")
    XCTAssertTrue(prompt.label.contains("one person at Woodmark"))
    tap("Live cue")
    XCTAssertTrue(prompt.label.contains("Red"))
    XCTAssertTrue(prompt.label.contains("Name a fruit"))

    tap("Select Apple")
    tap("Reveal Apple")
    XCTAssertTrue(a.staticTexts["Red wins 1 point"].waitForExistence(timeout: 10))
    XCTAssertTrue(a.buttons["Start Fast Money"].waitForExistence(timeout: 10))
    tap("Start Fast Money")
    tap("Start clock")
    XCTAssertFalse(prompt.exists)
    tap("Pause clock")
    tap("Reveal answer 1")
    tap("Reveal points 1")
  }

  private func vote(_ code: String, _ answers: [String]) {
    let done = expectation(description: "Audience response")
    Task {
      defer { done.fulfill() }
      do {
        for answer in answers {
          var req = URLRequest(
            url: URL(string: "wss://kulinich.tech/familyfeud/room/" + code + "?role=vote")!)
          req.setValue("https://kulinich.tech", forHTTPHeaderField: "Origin")
          let voter = URLSession.shared.webSocketTask(with: req)
          voter.resume()
          defer { voter.cancel(with: .normalClosure, reason: nil) }
          guard case .string(let first) = try await voter.receive(),
            let obj = try JSONSerialization.jsonObject(with: Data(first.utf8)) as? [String: Any],
            let state = obj["s"] as? [String: Any], let id = state["id"] as? String
          else {
            XCTFail("Missing ballot")
            return
          }
          try await voter.send(
            .string(#"{"type":"identify","v":"\#(UUID().uuidString.lowercased())"}"#))
          _ = try await voter.receive()
          try await voter.send(
            .string(#"{"type":"vote","v":{"id":"\#(id)","index":0,"answer":"\#(answer)"}}"#))
          _ = try await voter.receive()
        }
      } catch { XCTFail("Audience connection failed") }
    }
    wait(for: [done], timeout: 60)

  }

  func testSongPrompt() {
    continueAfterFailure = false
    let a = XCUIApplication()
    XCUIDevice.shared.orientation = .landscapeLeft
    a.launch()
    func tap(_ label: String) {
      let b = a.buttons[label].firstMatch
      XCTAssertTrue(b.waitForExistence(timeout: 20), label)
      b.tap()
    }
    tap("Create a game")
    closePairing(a)
    tap("Audience")
    let q = a.textViews["prompt"].firstMatch
    XCTAssertTrue(q.waitForExistence(timeout: 10))
    q.tap()
    q.typeText("What is the song of the year?")
    a.swipeUp()
    tap("Send to audience")
    XCTAssertTrue(a.buttons["Close voting now"].waitForExistence(timeout: 10))
    vote(
      a.staticTexts["audienceCode"].label,
      [
        "Gratitude", "Gratitude", "Gratitude", "Gratitude", "Holy Forever", "Holy Forever",
        "Holy Forever", "Goodness of God", "Goodness of God", "Firm Foundation", "Firm Foundation",
        "Praise",
      ])
    tap("Close voting now")
    tap("Save and play first board")
    let prompt = a.staticTexts["hostPrompt"]
    XCTAssertTrue(prompt.waitForExistence(timeout: 10))
    XCTAssertTrue(prompt.label.contains("12 people at Woodmark"))
    XCTAssertTrue(prompt.label.contains("5 answers"))
    XCTAssertTrue(prompt.label.contains("What is the song of the year?"))
    let panel = a.otherElements["promptPanel"].firstMatch
    XCTAssertTrue(panel.exists)
    let shot = XCTAttachment(screenshot: panel.screenshot())
    shot.name = "Woodmark host prompt"
    shot.lifetime = .keepAlways
    add(shot)
    let y = panel.frame.minY
    a.swipeUp()
    XCTAssertEqual(panel.frame.minY, y, accuracy: 2)
    XCUIDevice.shared.orientation = .portrait
    XCTAssertTrue(prompt.isHittable)
    tap("Stage & sound")
    let field = a.textFields["promptVenue"]
    field.tap()
    // iPad may select the existing text on focus. Replace the entire location.
    field.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: "Woodmark".count))
    field.typeText("Woodmark Church")
    XCTAssertEqual(field.value as? String, "Woodmark Church")
    tap("Save location")
    XCTAssertTrue(a.staticTexts["Saved location · Woodmark Church"].waitForExistence(timeout: 10))
    tap("Live show")
    XCTAssertTrue(prompt.label.contains("12 people at Woodmark Church"))
  }
}
