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

  func testGuidedShow() {
    continueAfterFailure = false
    let a = XCUIApplication()
    XCUIDevice.shared.orientation = .landscapeLeft
    a.launch()
    func tap(_ title: String) {
      let b = a.buttons[title].firstMatch
      XCTAssertTrue(b.waitForExistence(timeout: 15), title)
      b.tap()
    }
    func step(_ title: String) {
      let b = a.buttons["promptNext"]
      expectation(
        for: NSPredicate(format: "label == %@ AND enabled == YES", "Next step, " + title),
        evaluatedWith: b)
      waitForExpectations(timeout: 15)
      b.tap()
    }
    func choose(_ title: String) {
      let b = a.otherElements["stepChoices"].buttons[title].firstMatch
      XCTAssertTrue(b.waitForExistence(timeout: 12), title)
      b.tap()
    }
    func shot(_ label: String) {
      let image = XCTAttachment(screenshot: a.screenshot())
      image.name = label
      image.lifetime = .keepAlways
      add(image)
    }
    tap("Create a game")
    closePairing(a)
    shot("Opening")
    step("Choose how to start")
    choose("Explain rules on TV")
    for title in [
      "Explain the face-off", "Explain strikes and steals", "Explain how to win",
      "Return TV to board",
    ] { step(title) }
    step("Choose how to start")
    choose("Ask the audience")
    step("Show audience QR on TV")
    step("Enter question 1")
    let q = a.textViews["prompt"].firstMatch
    q.typeText("Name a fruit")
    if a.buttons["Done"].firstMatch.isHittable { tap("Done") }
    step("Open voting")
    XCTAssertTrue(a.buttons["Close voting now"].waitForExistence(timeout: 12))
    vote(a.staticTexts["audienceCode"].label, ["Apple"])
    shot("Voting")
    step("Close voting early")
    choose("Close voting now")
    step("Choose how to use results")
    choose("Save and play first board")
    step("Show question on TV")
    step("Arm buzzers")
    step("Wait for buzz or pick team")
    choose("Red")
    step("Judge Red’s answer")
    choose("Select Apple")
    step("Reveal Apple")
    step("Next round or finish")
    choose("Start Fast Money")
    for player in 1...2 {
      step("Start " + (player == 1 ? "20" : "25") + "s and ask question 1")
      step("Ask question 2")
      shot("Fast Money player " + String(player))
      if player == 1 {
        tap("Finish questions and review")
      } else {
        expectation(
          for: NSPredicate(format: "label == %@", "Next step, Save five answers"),
          evaluatedWith: a.buttons["promptNext"])
        waitForExpectations(timeout: 34)
        XCTAssertFalse(a.buttons["Pause clock"].exists)
      }
      step("Save five answers")
      choose("Save five passes")
      for i in 1...5 {
        step("Reveal answer " + String(i))
        step("Reveal points " + String(i))
      }
      if player == 1 { step("Hide board for player 2") }
    }
    step("Show champions")
    step("Wrap up or keep playing")
    choose("Leave champions on TV")
    XCTAssertTrue(a.buttons["Show host prompt"].waitForExistence(timeout: 10))
  }
  func testPromptNextStep() {
    continueAfterFailure = false
    let a = XCUIApplication()
    XCUIDevice.shared.orientation = .landscapeLeft
    a.launch()
    func tap(_ label: String) {
      let b = a.buttons[label].firstMatch
      XCTAssertTrue(b.waitForExistence(timeout: 12), label)
      b.tap()
    }
    func choose(_ label: String) {
      let b = a.otherElements["stepChoices"].buttons[label].firstMatch
      XCTAssertTrue(b.waitForExistence(timeout: 12), label)
      b.tap()
    }
    func step(_ title: String, double: Bool = false) {
      let b = a.buttons["promptNext"]
      expectation(
        for: NSPredicate(format: "label == %@ AND enabled == YES", "Next step, " + title),
        evaluatedWith: b)
      waitForExpectations(timeout: 12)
      XCTAssertTrue(b.isHittable, title)
      if double { b.doubleTap() } else { b.tap() }
    }
    tap("Create a game")
    closePairing(a)
    tap("Start round 1")
    XCTAssertTrue(a.buttons["promptNext"].waitForExistence(timeout: 12))
    let shot = XCTAttachment(screenshot: a.otherElements["promptPanel"].firstMatch.screenshot())
    shot.name = "Next step in host prompt"
    shot.lifetime = .keepAlways
    add(shot)
    step("Show question on TV", double: true)
    step("Arm buzzers")
    step("Wait for buzz or pick team")
    choose("Red")
    step("Judge Red’s answer")
    choose("Select Refrigerator")
    step("Reveal Refrigerator", double: true)
    step("Choose play or pass")
    choose("Pass to Blue")
    step("Judge Blue’s answer")
    choose("Strike 1")
    step("Judge Blue’s answer")
    choose("Strike 2")
    step("Judge Blue’s answer")
    choose("Strike 3 · Red can steal")
    step("Judge Red’s steal")
    choose("Select Stove")
    step("Reveal Stove")
    step("Reveal remaining answers")
    step("Next round or finish")
    choose("Start round 2")
    XCTAssertTrue(a.buttons["Arm buzzers"].waitForExistence(timeout: 12))
  }

  func testCorrectRevealsReachTV() {
    continueAfterFailure = false
    let a = XCUIApplication()
    XCUIDevice.shared.orientation = .landscapeLeft
    a.launch()
    func tap(_ label: String) {
      let b = a.buttons[label].firstMatch
      XCTAssertTrue(b.waitForExistence(timeout: 15), label)
      b.tap()
    }
    tap("Create a game")
    let code = a.staticTexts.matching(NSPredicate(format: "label MATCHES '[A-Z2-9]{8}'")).firstMatch
    XCTAssertTrue(code.waitForExistence(timeout: 15))
    var req = URLRequest(
      url: URL(string: "wss://kulinich.tech/familyfeud/room/" + code.label + "?role=tv")!)
    req.setValue("https://kulinich.tech", forHTTPHeaderField: "Origin")
    let tv = URLSession.shared.webSocketTask(with: req)
    let connected = expectation(description: "TV connected")
    let finished = expectation(description: "TV saw the correct steal")
    tv.resume()
    defer { tv.cancel(with: .normalClosure, reason: nil) }
    Task {
      do {
        var joined = false
        var events = [String]()
        while true {
          guard case .string(let data) = try await tv.receive(),
            let packet = try JSONSerialization.jsonObject(with: Data(data.utf8)) as? [String: Any],
            let state = packet["s"] as? [String: Any]
          else { continue }
          if !joined {
            joined = true
            connected.fulfill()
          }
          guard let cue = packet["cue"] as? String,
            ["ding", "clear", "strike", "failed"].contains(cue)
          else { continue }
          let tiles = (state["tiles"] as? [Any] ?? []).compactMap {
            ($0 as? [Any])?.first as? String
          }
          events.append(
            "\(cue) \(state["strikes"] as? Int ?? -1) \(state["pot"] as? Int ?? -1) "
              + tiles.joined(separator: ","))
          if state["phase"] as? String == "won" {
            XCTAssertEqual(
              events,
              [
                "ding 0 22 Stove",
                "ding 0 60 Refrigerator,Stove",
                "strike 1 60 Refrigerator,Stove",
                "ding 1 74 Refrigerator,Stove,Sink",
                "strike 2 74 Refrigerator,Stove,Sink",
                "strike 3 74 Refrigerator,Stove,Sink",
                "clear 3 85 Refrigerator,Stove,Sink,Microwave",
              ])
            XCTAssertEqual(state["scores"] as? [Int], [85, 0])
            finished.fulfill()
            return
          }
        }
      } catch { XCTFail("Lost TV connection during reveal test") }
    }
    wait(for: [connected], timeout: 15)
    closePairing(a)
    tap("Start round 1")
    tap("Arm buzzers")
    tap("Red")
    tap("Select Stove")
    XCTAssertFalse(a.buttons["Strike 1 · Red plays"].isEnabled)
    XCTAssertFalse(a.buttons["Face-off miss"].isEnabled)
    tap("Clear selection")
    XCTAssertTrue(a.buttons["Face-off miss"].isEnabled)
    tap("Select Stove")
    let reveal = a.buttons["Reveal Stove"]
    let position = reveal.frame.midY
    reveal.doubleTap()
    XCTAssertTrue(a.staticTexts["Blue answers"].waitForExistence(timeout: 10))
    XCTAssertEqual(a.buttons["Reveal answer"].frame.midY, position, accuracy: 2)
    XCTAssertFalse(a.buttons["Reveal answer"].isEnabled)
    tap("Select Refrigerator")
    let top = a.buttons["Reveal Refrigerator"]
    XCTAssertTrue(top.waitForExistence(timeout: 10))
    top.doubleTap()
    tap("Play · Blue")
    tap("Strike 1")
    tap("Select Sink")
    XCTAssertFalse(a.buttons["Strike 2"].isEnabled)
    tap("Reveal Sink")
    tap("Strike 2")
    tap("Strike 3 · Red can steal")
    tap("Select Microwave")
    XCTAssertFalse(a.buttons["Miss · Blue keeps the bank"].isEnabled)
    tap("Reveal Microwave")
    wait(for: [finished], timeout: 15)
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
    expectation(
      for: NSPredicate(format: "label CONTAINS %@", "one person at Woodmark"), evaluatedWith: prompt
    )
    waitForExpectations(timeout: 12)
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
    XCTAssertTrue(prompt.exists)
    XCTAssertEqual(a.buttons["promptNext"].label, "Next step, Ask question 2")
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
    expectation(
      for: NSPredicate(format: "label CONTAINS %@", "12 people at Woodmark"), evaluatedWith: prompt)
    waitForExpectations(timeout: 12)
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
