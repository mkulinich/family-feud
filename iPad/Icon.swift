import AppKit

let space = CGColorSpaceCreateDeviceRGB()
let c = CGContext(
  data: nil, width: 1024, height: 1024, bitsPerComponent: 8, bytesPerRow: 0, space: space,
  bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
func color(_ hex: Int) -> CGColor {
  CGColor(
    red: CGFloat(hex >> 16) / 255, green: CGFloat((hex >> 8) & 255) / 255,
    blue: CGFloat(hex & 255) / 255, alpha: 1)
}
func gradient(_ colors: [Int], _ a: CGPoint, _ b: CGPoint) {
  c.drawLinearGradient(
    CGGradient(
      colorSpace: space, colorComponents: colors.flatMap { color($0).components! }, locations: nil,
      count: colors.count)!, start: a, end: b,
    options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])
}
gradient([0x040b29, 0x164db1, 0x092453], .init(x: 0, y: 0), .init(x: 200, y: 1024))
let gold = [0xffedab, 0xffb322, 0xffe18a, 0xce7006]
func ellipse(_ r: CGFloat, _ colors: [Int]) {
  c.saveGState()
  c.addEllipse(in: CGRect(x: 512 - r, y: 512 - r, width: 2 * r, height: 2 * r))
  c.clip()
  gradient(colors, .init(x: 240, y: 880), .init(x: 740, y: 100))
  c.restoreGState()
}
ellipse(423, gold)
ellipse(409, [0x351f24, 0x351f24])
ellipse(367, gold)
ellipse(358, [0x2378de, 0x061749])
for i in 0..<80 {
  let t = Double(i) * Double.pi / 40
  c.setFillColor(color(0xffdf79))
  c.fillEllipse(
    in: CGRect(x: 512 + 388 * cos(t) - 8, y: 512 + 388 * sin(t) - 8, width: 16, height: 16))
}
let mic = CGMutablePath()
mic.addRoundedRect(
  in: CGRect(x: 397, y: 438, width: 230, height: 362), cornerWidth: 115, cornerHeight: 115)
let stand = CGMutablePath()
stand.move(to: .init(x: 326, y: 575))
stand.addLine(to: .init(x: 326, y: 545))
stand.addArc(
  center: .init(x: 512, y: 545), radius: 186, startAngle: .pi, endAngle: 0, clockwise: false)
stand.addLine(to: .init(x: 698, y: 575))
stand.move(to: .init(x: 512, y: 352))
stand.addLine(to: .init(x: 512, y: 264))
stand.move(to: .init(x: 412, y: 264))
stand.addLine(to: .init(x: 612, y: 264))
mic.addPath(stand.copy(strokingWithWidth: 48, lineCap: .round, lineJoin: .round, miterLimit: 1))
c.saveGState()
c.addPath(mic)
c.clip()
gradient(gold, .init(x: 320, y: 740), .init(x: 710, y: 213))
c.restoreGState()
for y in [645, 595, 545] {
  for x in [384, 572] {
    c.addPath(
      CGPath(
        roundedRect: CGRect(x: x, y: y, width: 68, height: 21), cornerWidth: 10, cornerHeight: 10,
        transform: nil))
    c.setFillColor(color(0x123674))
    c.fillPath()
  }
}
try NSBitmapImageRep(cgImage: c.makeImage()!).representation(using: .png, properties: [:])!.write(
  to: URL(fileURLWithPath: "Host/Assets.xcassets/AppIcon.appiconset/Host.png"))
