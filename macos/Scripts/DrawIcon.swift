// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import AppKit
import CoreGraphics
import ImageIO

let destination = URL(fileURLWithPath: CommandLine.arguments[1])
let capture = URL(fileURLWithPath: CommandLine.arguments[2])
guard let source = CGImageSourceCreateWithURL(capture as CFURL, nil),
      let frame = CGImageSourceCreateImageAtIndex(source, 0, nil), frame.width == frame.height else {
    throw CocoaError(.fileReadCorruptFile)
}
let space = CGColorSpace(name: CGColorSpace.sRGB)!
func rgb(_ r: Double, _ g: Double, _ b: Double, _ a: Double = 1) -> CGColor {
    CGColor(srgbRed: r, green: g, blue: b, alpha: a)
}

func draw(size: Int) throws -> Data {
    let context = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
                            space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    let factor = Double(size) / 1024
    context.scaleBy(x: factor, y: factor)
    let plate = CGRect(x: 79, y: 79, width: 866, height: 866)
    let squircle = CGPath(roundedRect: plate, cornerWidth: 192, cornerHeight: 192, transform: nil)
    context.setShadow(offset: CGSize(width: 0, height: -15), blur: 34, color: rgb(0, 0, 0, 0.24))
    context.setFillColor(rgb(1, 1, 1))
    context.addPath(squircle)
    context.fillPath()
    context.setShadow(offset: .zero, blur: 0)

    context.interpolationQuality = .high
    let picture = plate.insetBy(dx: 56, dy: 56)
    // The 32-unit header mark has radius 15 and a 0.8-unit rim stroke.
    let rimInset = picture.width * (16 - 15.4) / 32
    context.addEllipse(in: picture.insetBy(dx: rimInset, dy: rimInset))
    context.clip()
    context.draw(frame, in: picture)
    guard let image = context.makeImage(),
          let data = NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:]) else {
        throw CocoaError(.fileWriteUnknown)
    }
    return data
}

// Each ICNS entry is a four-byte type, a big-endian record length and PNG data.
func record(_ type: String, _ bytes: Data) -> Data {
    var length = UInt32(bytes.count + 8).bigEndian
    var data = Data(type.utf8)
    withUnsafeBytes(of: &length) { data.append(contentsOf: $0) }
    data.append(bytes)
    return data
}

let icons = [("icp4", 16), ("icp5", 32), ("ic07", 128), ("ic08", 256), ("ic09", 512),
             ("ic11", 32), ("ic12", 64), ("ic13", 256), ("ic14", 512), ("ic10", 1024)]
var contents = Data()
for (type, pixels) in icons {
    contents.append(record(type, try draw(size: pixels)))
}
try record("icns", contents).write(to: destination)
