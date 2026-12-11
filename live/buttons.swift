// Makes two Little Bird Big Game Buttons work as the red and blue buzzers.
//
// Each button is a one-key USB keyboard (LinTx, 8189:0019) that types Enter.
// The TV board listens for 1 (red) and 2 (blue). macOS can remap keys for one
// keyboard at a time, so this remaps these buttons by serial number and never
// touches any other keyboard. Nothing is written to the buttons.
//
//   npm run buttons -- setup   press red, then blue, to say which is which
//   npm run buttons            keep both mapped, including after a replug
//   npm run buttons -- status  show what is connected and mapped
//   npm run buttons -- reset   turn both back into Enter keys
import Foundation
import IOKit.hid

setbuf(stdout, nil)

let vendor = 0x8189
let product = 0x0019
let teams = ["red", "blue"]
// Keyboard usages for 1 and 2, in team order.
let teamKeys: [UInt64] = [0x7_0000_001E, 0x7_0000_001F]
// Usage 0 on the keyboard page produces no key event.
let silent: UInt64 = 0x7_0000_0000
let file = URL(fileURLWithPath: "buttons.json")

func fail(_ message: String) -> Never {
  print(message)
  exit(1)
}

/// Serial numbers in team order, red first.
func load() -> [String]? {
  guard let data = try? Data(contentsOf: file),
    let saved = try? JSONDecoder().decode([String: String].self, from: data)
  else { return nil }
  let serials = teams.compactMap { saved[$0] }
  return serials.count == teams.count && serials[0] != serials[1] ? serials : nil
}

@discardableResult
func hidutil(_ arguments: [String]) -> (ok: Bool, output: String) {
  let process = Process()
  let pipe = Pipe()
  process.executableURL = URL(fileURLWithPath: "/usr/bin/hidutil")
  process.arguments = arguments
  process.standardOutput = pipe
  process.standardError = pipe
  do { try process.run() } catch { return (false, error.localizedDescription) }
  let data = pipe.fileHandleForReading.readDataToEndOfFile()
  process.waitUntilExit()
  return (process.terminationStatus == 0, String(decoding: data, as: UTF8.self))
}

func matching(_ serial: String) -> String {
  "{\"VendorID\":\(vendor),\"ProductID\":\(product),\"SerialNumber\":\"\(serial)\"}"
}

/// Sends every ordinary key on this one button to `key`. nil restores Enter.
@discardableResult
func map(_ serial: String, to key: UInt64?) -> Bool {
  let entries = key.map { key in
    (UInt64(0x04)...0x65).map {
      "{\"HIDKeyboardModifierMappingSrc\":\(0x7_0000_0000 | $0),\"HIDKeyboardModifierMappingDst\":\(key)}"
    }
  }
  let mapping = (entries ?? []).joined(separator: ",")
  return hidutil([
    "property", "--matching", matching(serial), "--set", "{\"UserKeyMapping\":[\(mapping)]}",
  ]).ok
}

func mapped(_ serial: String) -> String {
  let output = hidutil(["property", "--matching", matching(serial), "--get", "UserKeyMapping"]).output
  for (i, key) in teamKeys.enumerated()
  where output.contains("HIDKeyboardModifierMappingDst = \(key)") {
    return "\(i + 1)"
  }
  return output.contains("HIDKeyboardModifierMappingDst") ? "another key" : "Enter"
}

func serial(_ device: IOHIDDevice) -> String? {
  IOHIDDeviceGetProperty(device, kIOHIDSerialNumberKey as CFString) as? String
}

func makeManager() -> IOHIDManager {
  let manager = IOHIDManagerCreate(kCFAllocatorDefault, IOOptionBits(kIOHIDOptionsTypeNone))
  IOHIDManagerSetDeviceMatching(
    manager,
    [
      kIOHIDVendorIDKey: vendor, kIOHIDProductIDKey: product,
      kIOHIDDeviceUsagePageKey: kHIDPage_GenericDesktop,
      kIOHIDDeviceUsageKey: kHIDUsage_GD_Keyboard,
    ] as CFDictionary)
  IOHIDManagerScheduleWithRunLoop(
    manager, CFRunLoopGetMain(), CFRunLoopMode.defaultMode.rawValue)
  return manager
}

func connected(_ manager: IOHIDManager) -> [String] {
  let devices = IOHIDManagerCopyDevices(manager) as? Set<IOHIDDevice> ?? []
  return Set(devices.compactMap(serial)).sorted()
}

var signals: [DispatchSourceSignal] = []
func onQuit(_ action: @escaping () -> Void) {
  for number in [SIGINT, SIGTERM, SIGHUP] {
    signal(number, SIG_IGN)
    let source = DispatchSource.makeSignalSource(signal: number, queue: .main)
    source.setEventHandler(handler: action)
    source.resume()
    signals.append(source)
  }
}

let manager = makeManager()

// MARK: - Setup

var learned: [String] = []

func setup(wait: Double) -> Never {
  let found = connected(manager)
  guard found.count == 2 else {
    fail("Found \(found.count) of 2 buttons. Use the USB-A to USB-C cables that came with them, through a hub if needed.")
  }
  let previous = load()
  func restore() {
    for id in found { map(id, to: previous?.firstIndex(of: id).map { teamKeys[$0] }) }
  }
  // Presses are read before remapping, so silence Enter while learning. It
  // could otherwise submit whatever has the keyboard focus.
  for id in found { map(id, to: silent) }
  onQuit {
    restore()
    fail("\nSetup stopped. Nothing changed.")
  }
  IOHIDManagerRegisterInputValueCallback(
    manager,
    { _, _, _, value in
      let element = IOHIDValueGetElement(value)
      guard IOHIDElementGetUsagePage(element) == UInt32(kHIDPage_KeyboardOrKeypad),
        (4...0x65).contains(IOHIDElementGetUsage(element)),
        IOHIDValueGetIntegerValue(value) != 0,
        let id = serial(IOHIDElementGetDevice(element)),
        !learned.contains(id), learned.count < teams.count
      else { return }
      learned.append(id)
      print("Got \(teams[learned.count - 1]) (\(id)).")
      if learned.count < teams.count {
        print("Now press the \(teams[learned.count].uppercased()) button.")
      } else {
        CFRunLoopStop(CFRunLoopGetMain())
      }
    }, nil)
  guard IOHIDManagerOpen(manager, IOOptionBits(kIOHIDOptionsTypeNone)) == kIOReturnSuccess,
    IOHIDCheckAccess(kIOHIDRequestTypeListenEvent) == kIOHIDAccessTypeGranted
  else {
    restore()
    IOHIDRequestAccess(kIOHIDRequestTypeListenEvent)
    fail("Allow this terminal under System Settings → Privacy & Security → Input Monitoring, reopen it, then run setup again.")
  }
  print("Press the RED button.")
  let deadline = Date().addingTimeInterval(wait)
  while learned.count < teams.count, deadline.timeIntervalSinceNow > 0 {
    CFRunLoopRunInMode(.defaultMode, min(1, deadline.timeIntervalSinceNow), false)
  }
  guard learned.count == teams.count else {
    restore()
    fail("No press from the \(teams[learned.count]) button. Nothing changed.")
  }
  let encoder = JSONEncoder()
  encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
  do {
    try encoder.encode(Dictionary(uniqueKeysWithValues: zip(teams, learned))).write(to: file)
  } catch {
    restore()
    fail("Could not save buttons.json: \(error.localizedDescription)")
  }
  for (i, id) in learned.enumerated() where !map(id, to: teamKeys[i]) {
    fail("Saved, but macOS refused the mapping for \(teams[i]).")
  }
  print("Saved. Red sends 1 and blue sends 2. Run “npm run buttons” before the show to keep it that way after a replug.")
  exit(0)
}

// MARK: - Run

var assigned: [String] = []

func run() -> Never {
  guard let saved = load() else { fail("Run “npm run buttons -- setup” first.") }
  assigned = saved
  IOHIDManagerRegisterDeviceMatchingCallback(
    manager,
    { _, _, _, device in
      guard let id = serial(device), let i = assigned.firstIndex(of: id) else {
        print("Ignored an unknown button. Run setup to use it.")
        return
      }
      print("\(teams[i].capitalized) connected. Sends \(i + 1).")
      // The key service can appear a moment after the device does.
      for delay in [0, 0.5, 2] {
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) { map(id, to: teamKeys[i]) }
      }
    }, nil)
  IOHIDManagerRegisterDeviceRemovalCallback(
    manager,
    { _, _, _, device in
      guard let id = serial(device), let i = assigned.firstIndex(of: id) else { return }
      print("\(teams[i].uppercased()) DISCONNECTED. Check its cable.")
    }, nil)
  onQuit {
    for id in assigned { map(id, to: nil) }
    print("\nStopped. Both buttons are Enter keys again.")
    exit(0)
  }
  let here = connected(manager)
  for (i, id) in saved.enumerated() where !here.contains(id) {
    print("\(teams[i].uppercased()) is not connected.")
  }
  print("Buttons ready. Keep the main TV window in front. Press Control-C to stop.")
  CFRunLoopRun()
  exit(0)
}

func status() {
  let here = connected(manager)
  let saved = load()
  if saved == nil { print("Not set up yet.") }
  for id in here {
    let team = saved?.firstIndex(of: id).map { teams[$0] } ?? "unassigned"
    print("\(team): connected, sends \(mapped(id)) (\(id))")
  }
  for (i, id) in (saved ?? []).enumerated() where !here.contains(id) {
    print("\(teams[i]): not connected (\(id))")
  }
  if here.isEmpty { print("No buttons connected.") }
}

switch CommandLine.arguments.dropFirst().first {
case "setup": setup(wait: CommandLine.arguments.dropFirst(2).first.flatMap(Double.init) ?? 120)
case nil: run()
case "status": status()
case "reset":
  for id in connected(manager) { map(id, to: nil) }
  status()
default: fail("Use setup, status or reset, or no word at all to run.")
}
