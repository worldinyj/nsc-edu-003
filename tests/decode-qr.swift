import Foundation
import Vision

enum VerificationError: Error {
    case expectedOneImageArgument
    case expectedOneQrCode
}

guard CommandLine.arguments.count == 2 else {
    throw VerificationError.expectedOneImageArgument
}
let image = URL(fileURLWithPath: CommandLine.arguments[1])
let request = VNDetectBarcodesRequest()
request.symbologies = [.qr]
try VNImageRequestHandler(url: image).perform([request])
guard let results = request.results, results.count == 1,
      let address = results.first?.payloadStringValue else {
    throw VerificationError.expectedOneQrCode
}
print(address)
