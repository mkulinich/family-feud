import Foundation
import SwiftUI

// The wire format uses mixed arrays for answer and score pairs.
struct Value {
  let raw: Any
  init(_ value: Any? = nil) { raw = value ?? NSNull() }
  subscript(_ key: String) -> Value { Value((raw as? [String: Any])?[key]) }
  subscript(_ index: Int) -> Value {
    guard let a = raw as? [Any], a.indices.contains(index) else { return Value() }
    return Value(a[index])
  }
  var list: [Value] { (raw as? [Any] ?? []).map { Value($0) } }
  var text: String { raw as? String ?? "" }
  var int: Int { raw as? Int ?? 0 }
  var yes: Bool { raw as? Bool ?? false }
  var empty: Bool { raw is NSNull }
}
enum Page: String, CaseIterable {
  case play = "Live show"
  case survey = "Audience"
  case setup = "Teams & questions"
  case effects = "Stage & sound"
}
@MainActor final class Room: ObservableObject {
  static let base = URL(string: "https://kulinich.tech/familyfeud/")!
  @Published var rooms = UserDefaults.standard.stringArray(forKey: "rooms") ?? []
  @Published var id = ""
  @Published var status = "Ready"
  @Published var message = ""
  @Published var live = false
  @Published var busy = false
  @Published var connecting = false
  @Published var game = Value()
  @Published var survey = Value()
  @Published var counts = [0, 0, 0, 0]
  @Published var totals = Value()
  @Published var undo = false
  @Published var page = Page.play
  @Published var selected: Int?
  @Published var next: Int?
  @Published var pair = false
  @Published var focusQuestion: UUID?
  @Published var prompts = [Prompt()]
  @Published var duration = 120
  @Published var shareAnswers = true
  @Published var showPrompt = false
  @Published var edits = [String: String]()
  @Published var answers = Array(repeating: "", count: 5)
  @Published var points = Array(repeating: 0, count: 5)
  private var socket: URLSessionWebSocketTask?, runner: Task<Void, Never>?,
    heartbeat: Task<Void, Never>?
  private(set) var revision = 0
  private var arm = 0, offset: Double = 0, lastReply = Date()
  var phase: String { game["phase"].text }
  var question: Value { game["deck"][game["i"].int] }
  func team(_ i: Int) -> String { game["names"][i].text }
  func url(_ path: String) -> URL { URL(string: path, relativeTo: Self.base)!.absoluteURL }
  var votingURL: URL {
    let prefix = survey["customCode"].yes ? "vote/" : "vote/?code="
    return url(prefix + survey["code"].text)
  }
  var now: Double { Date().timeIntervalSince1970 * 1000 + offset }
  func remaining(_ until: Int) -> Int { max(0, Int(ceil((Double(until) - now) / 1000))) }
  func create() async {
    connecting = true
    defer { connecting = false }
    do {
      var req = URLRequest(url: url("create"))
      req.httpMethod = "POST"
      req.setValue("https://kulinich.tech", forHTTPHeaderField: "Origin")
      let (data, res) = try await URLSession.shared.data(for: req)
      guard (res as? HTTPURLResponse)?.statusCode == 200,
        let code = (try JSONSerialization.jsonObject(with: data) as? [String: String])?["id"]
      else { throw URLError(.badServerResponse) }
      rooms.insert(code, at: 0)
      rooms = Array(rooms.prefix(12))
      UserDefaults.standard.set(rooms, forKey: "rooms")
      open(code)
      pair = true
    } catch { message = "Could not create a room. Check your connection and try again." }
  }
  func stop() {
    runner?.cancel()
    heartbeat?.cancel()
    socket?.cancel(with: .goingAway, reason: nil)
    socket = nil
    live = false
    busy = false
  }
  func leave() {
    stop()
    id = ""
    game = Value()
    survey = Value()
    pair = false
    page = .play
    next = nil
    selected = nil
    edits = [:]
    prompts = [Prompt()]
    duration = 120
    showPrompt = false
    shareAnswers = true
    counts = [0, 0, 0, 0]
    UIApplication.shared.isIdleTimerDisabled = false
  }
  func open(_ code: String) {
    stop()
    id = code
    status = "Connecting…"
    UIApplication.shared.isIdleTimerDisabled = true
    runner = Task { [weak self] in
      guard let self else { return }
      while !Task.isCancelled {
        do { try await self.listen(code) } catch {}
        if Task.isCancelled { return }
        self.live = false
        self.busy = false
        self.heartbeat?.cancel()
        self.socket?.cancel(with: .goingAway, reason: nil)
        self.status = "Reconnecting… Check internet or create a new room if access expired."
        try? await Task.sleep(for: .seconds(2))
      }
    }
  }
  private func listen(_ code: String) async throws {
    let endpoint = url("room/" + code + "?role=host")
    var req = URLRequest(
      url: URL(
        string: endpoint.absoluteString.replacingOccurrences(of: "https://", with: "wss://"))!)
    req.setValue("https://kulinich.tech", forHTTPHeaderField: "Origin")
    let cookies = HTTPCookieStorage.shared.cookies(for: endpoint) ?? []
    for (k, v) in HTTPCookie.requestHeaderFields(with: cookies) {
      req.setValue(v, forHTTPHeaderField: k)
    }
    let ws = URLSession.shared.webSocketTask(with: req)
    ws.maximumMessageSize = 4_000_000
    socket = ws
    lastReply = Date()
    ws.resume()
    heartbeat = Task { [weak self] in
      while !Task.isCancelled {
        try? await Task.sleep(for: .seconds(12))
        guard !Task.isCancelled, let self, self.socket === ws else { return }
        if Date().timeIntervalSince(self.lastReply) > 32 {
          ws.cancel(with: .goingAway, reason: nil)
          return
        }
        try? await ws.send(.string("ping"))
      }
    }
    while !Task.isCancelled {
      let packet = try await ws.receive()
      guard socket === ws, !Task.isCancelled else { return }
      lastReply = Date()
      let data: Data
      switch packet {
      case .string(let text): data = Data(text.utf8)
      case .data(let bytes): data = bytes
      @unknown default: continue
      }
      accept(Value(try JSONSerialization.jsonObject(with: data)))
    }
  }
  func send(_ type: String, _ value: Any = 0) {
    guard let ws = socket, live, !busy else { return }
    // Also reject a queued miss if the host just selected an answer.
    if selected != nil && (type == "miss" || type == "firstStrike") { return }
    let cmd: [String: Any] = ["type": type, "v": value, "rev": revision, "arm": arm]
    guard let data = try? JSONSerialization.data(withJSONObject: cmd),
      let text = String(data: data, encoding: .utf8)
    else { return }
    guard text.utf16.count <= 90000 else {
      message =
        "This update is too large for the game server. Shorten the deck or edits and try again."
      return
    }
    busy = true
    Task {
      do { try await ws.send(.string(text)) } catch { if self.socket === ws { self.open(self.id) } }
    }
  }
  private func accept(_ m: Value) {
    if m["now"].int > 0 { offset = Double(m["now"].int) - Date().timeIntervalSince1970 * 1000 }
    if !m["error"].empty {
      busy = false
      message = m["error"].text
    }
    if !m["count"].empty { counts = [m["count"].int] + m["screens"].list.map(\.int) }
    if !m["tally"].empty { totals = m["tally"] }
    let g = m["s"]
    guard !g.empty else { return }
    let old = game
    let previous = survey
    game = g
    survey = m["survey"]
    totals = survey["totals"]
    revision = m["rev"].int
    arm = m["arm"].int
    undo = m["undo"].yes
    live = true
    busy = false
    status = "Live"
    if previous["id"].text != survey["id"].text {
      edits =
        UserDefaults.standard.dictionary(forKey: "edits." + survey["id"].text) as? [String: String]
        ?? [:]
      if !previous["id"].text.isEmpty {
        UserDefaults.standard.removeObject(forKey: "edits." + previous["id"].text)
        prompts = [Prompt()]
      }
    }
    if !old.empty && g["deck"].list.count > old["deck"].list.count
      && g["deck"].list.last?["survey"].yes == true
    {
      page = .play
      next = old["deck"].list.count
    }
    if old["side"].int != g["side"].int { selected = nil }
    if old["n"].int != g["n"].int || old["phase"].text != phase {
      selected = nil
      next = nil
    }
    if let selected, g["shown"].list.contains(where: { $0.int == selected }) { self.selected = nil }
    if !old["fast"].empty && !g["fast"].empty
      && old["fast"]["player"].int == g["fast"]["player"].int
    {
      if old["fast"]["rows"].raw as? NSArray != g["fast"]["rows"].raw as? NSArray { loadFast() }
    } else {
      loadFast()
    }
  }
  func loadFast() {
    let f = game["fast"]
    let rows = f["rows"][f["player"].int]
    answers = (0..<5).map { rows[$0][0].text == "Pass" ? "" : rows[$0][0].text }
    points = (0..<5).map { rows[$0][1].int }
  }
}
struct Prompt: Identifiable {
  let id = UUID()
  var question = "", options = ""
}
