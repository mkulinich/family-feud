import XCTest

final class HostUITests: XCTestCase {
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
    tap("Done")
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
    tap("Done")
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
    tap("Send to audience")
    XCTAssertTrue(a.buttons["Close voting now"].waitForExistence(timeout: 10))
    let code = a.staticTexts["audienceCode"].label
    let done = expectation(description: "Audience response")
    Task {
      defer { done.fulfill() }
      do {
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
          .string(#"{"type":"vote","v":{"id":"\#(id)","index":0,"answer":"Apple"}}"#))
        _ = try await voter.receive()
      } catch { XCTFail("Audience connection failed") }
    }
    wait(for: [done], timeout: 20)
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
    tap("Arm buzzers")
    tap("Red")
    tap("Select Apple")
    tap("Reveal Apple")
    XCTAssertTrue(a.staticTexts["Red wins 1 point"].waitForExistence(timeout: 10))
    XCTAssertTrue(a.buttons["Start Fast Money"].waitForExistence(timeout: 10))
    tap("Start Fast Money")
    tap("Start clock")
    tap("Pause clock")
    tap("Reveal answer 1")
    tap("Reveal points 1")
  }
}
