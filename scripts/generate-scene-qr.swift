import CoreImage
import Foundation

let origin = "https://culture-spot.ai.studio"
let sceneIds = ["briefing", "handover", "raising-concerns", "operating-experience"]
let assets = URL(fileURLWithPath: "public/assets", isDirectory: true)
let context = CIContext()
for scene in sceneIds {
    guard let filter = CIFilter(name: "CIQRCodeGenerator") else {
        fatalError("QR generator unavailable")
    }
    filter.setValue(Data("\(origin)/#classroom-\(scene)".utf8), forKey: "inputMessage")
    filter.setValue("M", forKey: "inputCorrectionLevel")
    guard let output = filter.outputImage else { fatalError("Could not encode \(scene)") }
    let margin = output.extent.insetBy(dx: -4, dy: -4)
    let image = output.composited(over: CIImage(color: .white).cropped(to: margin))
        .transformed(by: CGAffineTransform(scaleX: 12, y: 12))
    try context.writePNGRepresentation(of: image, to: assets.appendingPathComponent("classroom-qr-\(scene).png"),
        format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!)
}
