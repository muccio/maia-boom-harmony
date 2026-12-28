import Cocoa
import CoreGraphics

// Generates a crisp 1024x1024 macOS app icon PNG for Maia Boom Harmony 22
let size: CGFloat = 1024
let colorSpace = CGColorSpaceCreateDeviceRGB()
guard let ctx = CGContext(
    data: nil,
    width: Int(size),
    height: Int(size),
    bitsPerComponent: 8,
    bytesPerRow: 0,
    space: colorSpace,
    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
) else {
    fatalError("Failed to create CGContext")
}

// Background macOS squircle with subtle Harmony dark-slate gradient
let inset: CGFloat = 76
let rect = CGRect(x: inset, y: inset, width: size - inset * 2, height: size - inset * 2)
let radius: CGFloat = 196
let path = CGPath(roundedRect: rect, cornerWidth: radius, cornerHeight: radius, transform: nil)

ctx.saveGState()
ctx.addPath(path)
ctx.clip()

let bgColors = [
    CGColor(red: 0.13, green: 0.14, blue: 0.17, alpha: 1.0),
    CGColor(red: 0.21, green: 0.22, blue: 0.26, alpha: 1.0),
] as CFArray
if let grad = CGGradient(colorsSpace: colorSpace, colors: bgColors, locations: [0.0, 1.0]) {
    ctx.drawLinearGradient(grad, start: CGPoint(x: 0, y: 0), end: CGPoint(x: size, y: size), options: [])
}

// Subtle blue radial glow in top center
let glowColors = [
    CGColor(red: 0.18, green: 0.56, blue: 0.92, alpha: 0.35),
    CGColor(red: 0.18, green: 0.56, blue: 0.92, alpha: 0.0),
] as CFArray
if let glow = CGGradient(colorsSpace: colorSpace, colors: glowColors, locations: [0.0, 1.0]) {
    ctx.drawRadialGradient(
        glow,
        startCenter: CGPoint(x: size * 0.5, y: size * 0.65),
        startRadius: 0,
        endCenter: CGPoint(x: size * 0.5, y: size * 0.55),
        endRadius: 460,
        options: [.drawsBeforeStartLocation]
    )
}
ctx.restoreGState()

// Crisp border stroke
ctx.saveGState()
ctx.addPath(path)
ctx.setStrokeColor(CGColor(red: 0.36, green: 0.67, blue: 0.98, alpha: 0.55))
ctx.setLineWidth(14)
ctx.strokePath()
ctx.restoreGState()

// Harmony-inspired stylized "M" + animation arc + keyframe dots
ctx.saveGState()
let mPath = CGMutablePath()
mPath.move(to: CGPoint(x: 245, y: 300))
mPath.addLine(to: CGPoint(x: 245, y: 740))
mPath.addLine(to: CGPoint(x: 355, y: 740))
mPath.addLine(to: CGPoint(x: 512, y: 495))
mPath.addLine(to: CGPoint(x: 669, y: 740))
mPath.addLine(to: CGPoint(x: 779, y: 740))
mPath.addLine(to: CGPoint(x: 779, y: 300))
mPath.addLine(to: CGPoint(x: 665, y: 300))
mPath.addLine(to: CGPoint(x: 665, y: 548))
mPath.addLine(to: CGPoint(x: 542, y: 360))
mPath.addLine(to: CGPoint(x: 482, y: 360))
mPath.addLine(to: CGPoint(x: 359, y: 548))
mPath.addLine(to: CGPoint(x: 359, y: 300))
mPath.closeSubpath()

ctx.addPath(mPath)
ctx.clip()
let mColors = [
    CGColor(red: 0.22, green: 0.74, blue: 0.97, alpha: 1.0),
    CGColor(red: 0.16, green: 0.45, blue: 0.88, alpha: 1.0),
] as CFArray
if let mGrad = CGGradient(colorsSpace: colorSpace, colors: mColors, locations: [0.0, 1.0]) {
    ctx.drawLinearGradient(mGrad, start: CGPoint(x: 245, y: 740), end: CGPoint(x: 779, y: 300), options: [])
}
ctx.restoreGState()

// Timeline accent bar + red keyframe dots at bottom
ctx.saveGState()
let barRect = CGRect(x: 230, y: 195, width: 564, height: 30)
let barPath = CGPath(roundedRect: barRect, cornerWidth: 15, cornerHeight: 15, transform: nil)
ctx.addPath(barPath)
ctx.setFillColor(CGColor(red: 0.10, green: 0.10, blue: 0.12, alpha: 0.85))
ctx.fillPath()

ctx.setStrokeColor(CGColor(red: 0.38, green: 0.65, blue: 0.98, alpha: 0.9))
ctx.setLineWidth(6)
ctx.move(to: CGPoint(x: 280, y: 210))
ctx.addLine(to: CGPoint(x: 744, y: 210))
ctx.strokePath()

let kfXs: [CGFloat] = [280, 512, 744]
for x in kfXs {
    ctx.setFillColor(CGColor(red: 0.94, green: 0.27, blue: 0.27, alpha: 1.0))
    ctx.fillEllipse(in: CGRect(x: x - 18, y: 210 - 18, width: 36, height: 36))
    ctx.setStrokeColor(CGColor(red: 1, green: 1, blue: 1, alpha: 0.9))
    ctx.setLineWidth(4)
    ctx.strokeEllipse(in: CGRect(x: x - 18, y: 210 - 18, width: 36, height: 36))
}
ctx.restoreGState()

// "22" badge top right
let badgeRect = CGRect(x: 685, y: 760, width: 175, height: 110)
let badgePath = CGPath(roundedRect: badgeRect, cornerWidth: 28, cornerHeight: 28, transform: nil)
ctx.saveGState()
ctx.addPath(badgePath)
ctx.setFillColor(CGColor(red: 0.41, green: 0.65, blue: 0.29, alpha: 1.0))
ctx.fillPath()
ctx.restoreGState()

let rep = NSBitmapImageRep(cgImage: ctx.makeImage()!)
let nsImg = NSImage(size: NSSize(width: size, height: size))
nsImg.addRepresentation(rep)

nsImg.lockFocus()
let attrs: [NSAttributedString.Key: Any] = [
    .font: NSFont.systemFont(ofSize: 68, weight: .black),
    .foregroundColor: NSColor.white,
]
let text = NSAttributedString(string: "22", attributes: attrs)
let tSize = text.size()
text.draw(at: NSPoint(x: badgeRect.midX - tSize.width / 2, y: badgeRect.midY - tSize.height / 2 + 2))
nsImg.unlockFocus()

guard let tiff = nsImg.tiffRepresentation,
      let bitmap = NSBitmapImageRep(data: tiff),
      let pngData = bitmap.representation(using: .png, properties: [:]) else {
    fatalError("Failed to encode PNG")
}

let outPath = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "icon_1024.png"
try! pngData.write(to: URL(fileURLWithPath: outPath))
print("Icon written to \(outPath)")
