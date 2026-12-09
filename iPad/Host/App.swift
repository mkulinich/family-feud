import CoreImage.CIFilterBuiltins
import SwiftUI

extension Color {
  static let gold = Color(red: 1, green: 0.78, blue: 0.32)
  static let ink = Color(red: 0.035, green: 0.067, blue: 0.14)
  static let panel = Color(red: 0.073, green: 0.125, blue: 0.22)
  static let steel = Color(red: 0.15, green: 0.24, blue: 0.39)
  static func team(_ i: Int) -> Color {
    i == 0 ? Color(red: 0.66, green: 0.14, blue: 0.24) : Color(red: 0.09, green: 0.31, blue: 0.72)
  }
}
struct Action: View {
  @Environment(\.isEnabled) var enabled
  let title: String
  let color: Color
  let action: () -> Void
  init(_ title: String, _ color: Color = .steel, action: @escaping () -> Void) {
    self.title = title
    self.color = color
    self.action = action
  }
  var body: some View {
    Button(action: action) {
      Text(title).font(.headline).frame(maxWidth: .infinity, minHeight: 30).padding(10)
        .foregroundStyle(color == .gold ? Color.ink : .white).background(
          color, in: RoundedRectangle(cornerRadius: 12))
    }.buttonStyle(.plain).opacity(enabled ? 1 : 0.48)
  }
}
struct Panel<Content: View>: View {
  let title: String
  let content: Content
  init(_ title: String, @ViewBuilder content: () -> Content) {
    self.title = title
    self.content = content()
  }
  var body: some View {
    VStack(alignment: .leading, spacing: 15) {
      Text(title.uppercased()).font(.caption.bold()).tracking(1.6).foregroundStyle(Color.gold)
      content
    }.padding(20).frame(maxWidth: .infinity, alignment: .leading).background(
      Color.panel, in: RoundedRectangle(cornerRadius: 19)
    ).overlay(RoundedRectangle(cornerRadius: 19).stroke(.white.opacity(0.09)))
  }
}
struct Columns<A: View, B: View>: View {
  @Environment(\.horizontalSizeClass) var size
  let left: A
  let right: B
  init(@ViewBuilder _ a: () -> A, @ViewBuilder right b: () -> B) {
    left = a()
    right = b()
  }
  var body: some View {
    if size == .compact {
      VStack(spacing: 16) {
        right
        left
      }
    } else {
      HStack(alignment: .top, spacing: 18) {
        left.frame(maxWidth: .infinity)
        right.frame(maxWidth: .infinity)
      }
    }
  }
}
@main struct SurveyHostApp: App {
  @StateObject private var room = Room()
  var body: some Scene {
    WindowGroup { Home().environmentObject(room).preferredColorScheme(.dark).tint(.gold) }
  }
}
struct Home: View {
  @EnvironmentObject var r: Room
  @Environment(\.scenePhase) var scene
  var body: some View {
    NavigationStack {
      ZStack {
        LinearGradient(
          colors: [Color(red: 0.055, green: 0.13, blue: 0.29), .ink], startPoint: .topLeading,
          endPoint: .bottomTrailing
        ).ignoresSafeArea()
        if r.id.isEmpty { welcome } else { console }
      }
      .toolbar(.hidden, for: .navigationBar)
    }.sheet(isPresented: $r.pair) { Pairing().environmentObject(r) }
      .alert(
        "Survey Host",
        isPresented: Binding(get: { !r.message.isEmpty }, set: { if !$0 { r.message = "" } })
      ) {
        Button("OK") { r.message = "" }
      } message: {
        Text(r.message)
      }
      .onChange(of: scene) { _, s in if s == .active && !r.id.isEmpty { r.open(r.id) } }
  }
  var welcome: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 22) {
        Label("KULINICH TECH", systemImage: "mic.fill").font(.headline).tracking(2).foregroundStyle(
          Color.gold)
        Text("Survey Show Host").font(.system(size: 44, weight: .black, design: .rounded))
        Text(
          "Run the show from your iPad. Keep answers private while the TV and team screens follow every reveal."
        ).font(.title3).foregroundStyle(.secondary)
        Action(r.connecting ? "Creating…" : "Create a game", .gold) { Task { await r.create() } }
          .disabled(r.connecting)
        if !r.rooms.isEmpty {
          Panel("Resume on this iPad") {
            ForEach(r.rooms, id: \.self) { id in Action("Resume " + id) { r.open(id) } }
          }
        }
        Panel("Before the show") {
          Text(
            "Open kulinich.tech/familyfeud on the TV computer. Enter the code you get here, enable sound, and keep the TV window focused for buzzers 1 and 2."
          )
          Text("Internet is required. Games created in Safari stay in Safari.").foregroundStyle(
            .secondary)
        }
      }.frame(maxWidth: 570).padding(32).padding(.top, 55).frame(maxWidth: .infinity)
    }
  }
  var console: some View {
    VStack(spacing: 12) {
      HStack {
        Button {
          r.leave()
        } label: {
          Image(systemName: "house.fill").padding(10)
        }.accessibilityLabel("Games")
        Text("KT  /  HOST").font(.headline.bold())
        Spacer()
        Circle().fill(r.live ? .green : .orange).frame(width: 9, height: 9)
        Text(r.status).font(.subheadline)
        Button {
          r.pair = true
        } label: {
          Label(r.id, systemImage: "tv").monospaced().padding(8)
        }.buttonStyle(.bordered).accessibilityLabel("Connect screens")
      }.padding(.horizontal, 16)
      Picker("Console", selection: $r.page) {
        ForEach(Page.allCases, id: \.self) { Text($0.rawValue).tag($0) }
      }.pickerStyle(.segmented).padding(.horizontal, 22)
      if !r.game.empty {
        HStack {
          Text(
            "\(r.counts[0]) TV    ·    \(r.counts[1]) red    ·    \(r.counts[2]) blue    ·    \(r.counts[3]) audience"
          ).foregroundStyle(.secondary).font(.subheadline)
          Spacer()
          if r.game["muted"].yes { Button("Unmute TV") { r.send("mute") } }
          Button {
            r.send("undo")
          } label: {
            Label("Undo", systemImage: "arrow.uturn.backward")
          }.disabled(!r.undo || !r.live || r.busy || r.survey["display"].yes)
        }.padding(.horizontal, 24)
        ScrollView {
          VStack(spacing: 16) {
            if r.game["rules"].int >= 0 && !r.survey["display"].yes && r.page == .play {
              Action("Instructions on TV · Return to board", .gold) { r.send("rules", -1) }
            }
            if r.survey["display"].yes && r.page != .survey {
              Action("Audience screen on TV · Manage survey", .gold) { r.page = .survey }
            }
            switch r.page {
            case .play: LiveShow().disabled(r.survey["display"].yes)
            case .survey: Surveys()
            case .setup: Setup()
            case .effects: Effects()
            }
          }.padding(.horizontal, 22).padding(.bottom, 40).disabled(!r.live || r.busy)
        }.scrollDismissesKeyboard(.immediately).id(r.page)
          .toolbar {
            ToolbarItemGroup(placement: .keyboard) {
              Spacer()
              Button("Done") {
                UIApplication.shared.sendAction(
                  #selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
              }
            }
          }
        // Keep the prompt outside the scroll view's hit area, including
        // while the software keyboard changes the available height.
        if r.page == .play || r.page == .survey { GuidedPrompt().layoutPriority(1) }
      } else {
        Spacer()
        ProgressView()
        Text("Waiting for the game…")
        Spacer()
      }
    }.padding(.top, 10)
  }
}
struct Pairing: View {
  @EnvironmentObject var r: Room
  @Environment(\.dismiss) var dismiss
  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(spacing: 16) {
          Panel("Private TV room code") {
            Text(r.id).font(.system(size: 40, weight: .bold, design: .monospaced)).textSelection(
              .enabled)
            Text(
              "Open kulinich.tech/familyfeud on the main TV computer and enter this code. Keep the TV window focused for buzzers. Use extended desktops for separate red and blue scores."
            )
            ForEach(["", "red/", "blue/"], id: \.self) { path in
              ShareLink(item: r.url(path + "?room=" + r.id)) {
                Label(
                  path.isEmpty
                    ? "Share TV link" : path == "red/" ? "Share red display" : "Share blue display",
                  systemImage: "square.and.arrow.up"
                ).padding(6)
              }
            }
          }
          if !r.survey["code"].text.isEmpty {
            Panel("Public audience link") {
              Text("Share this separate code with voters.")
              Text(r.survey["code"].text).font(.title.bold())
              ShareLink(item: r.votingURL) {
                Label("Share voting link", systemImage: "qrcode")
              }
            }
          }
        }.padding()
      }.navigationTitle("Connect displays").toolbar { Button("Done") { dismiss() } }
    }
  }
}
