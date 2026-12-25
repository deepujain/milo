// SPDX-License-Identifier: Apache-2.0
// Draw plain transcripts offscreen. No window, web view, HTML or network access.
import AppKit

struct Card: Decodable {
    let side, title, setup, verdict, transcript: String
    let good, bad: [String]
}
let card = try JSONDecoder().decode(Card.self, from: FileHandle.standardInput.readDataToEndOfFile())
func color(_ hex: Int) -> NSColor {
    NSColor(srgbRed: CGFloat(hex >> 16)/255, green: CGFloat((hex >> 8) & 255)/255,
            blue: CGFloat(hex & 255)/255, alpha: 1)
}
let red = color(0xff928a), green = color(0x7ee787), muted = color(0x9daebe)
let accent = card.side == "after" ? green : red
let width: CGFloat = 1100
var y: CGFloat = 22
var rows: [(NSAttributedString, CGRect)] = []
let options: NSString.DrawingOptions = [.usesLineFragmentOrigin, .usesFontLeading]
func row(_ value: String, _ ink: NSColor, _ size: CGFloat = 15, bold: Bool = false) {
    if value.isEmpty { return }
    let font = bold ? NSFont.systemFont(ofSize: size, weight: .semibold) : NSFont.monospacedSystemFont(ofSize: size, weight: .regular)
    let style = NSMutableParagraphStyle()
    style.lineBreakMode = .byCharWrapping
    let line = NSAttributedString(string: value, attributes: [.font: font, .foregroundColor: ink, .paragraphStyle: style])
    let bounds = line.boundingRect(with: NSSize(width: width-52, height: 12000), options: options)
    let height = ceil(bounds.height)+2
    rows.append((line, CGRect(x: 26, y: y, width: width-52, height: height)))
    y += height+4
}
row(card.title, accent, 20, bold: true)
row(card.setup, muted, 14)
row(card.verdict, accent, 16, bold: true)
y += 10
for line in card.transcript.components(separatedBy: .newlines) {
    if line.hasPrefix("## ") {
        y += 8
        row(String(line.dropFirst(3)), .white, 17, bold: true)
    } else if line.hasPrefix("$ #") || line.hasPrefix("[exit=") || line.hasPrefix("[took ") {
        row(line, muted, 14)
    } else if line.hasPrefix("$ ") {
        row(line, color(0x87caff))
    } else {
        let good = card.good.contains { !$0.isEmpty && line.contains($0) }
        let bad = card.bad.contains { !$0.isEmpty && line.contains($0) }
        row(line, good ? green : bad ? red : color(0xd7e0ec))
    }
}
let height = ceil(y)+16
guard height <= 2700, let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(width)*2,
    pixelsHigh: Int(height)*2, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
    colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0) else { fatalError("Shorten the transcript") }
bitmap.size = NSSize(width: width, height: height)
guard let context = NSGraphicsContext(bitmapImageRep: bitmap) else { fatalError("Bitmap context unavailable") }
NSGraphicsContext.current = context
color(0x0d1117).setFill()
NSRect(x: 0, y: 0, width: width, height: height).fill()
accent.setFill()
NSRect(x: 0, y: 0, width: 4, height: height).fill()
for (text, rect) in rows {
    text.draw(with: rect.offsetBy(dx: 0, dy: height-rect.maxY-rect.minY), options: options)
}
guard let png = bitmap.representation(using: .png, properties: [:]) else { fatalError("PNG encoding failed") }
FileHandle.standardOutput.write(png)
