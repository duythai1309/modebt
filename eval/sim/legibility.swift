import Foundation
import Vision
import ImageIO
// One local OCR result per input path. No network, model service or credentials.
let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.usesCPUOnly = true
request.revision = VNRecognizeTextRequestRevision3
request.usesLanguageCorrection = false
let supported = (try? request.supportedRecognitionLanguages()) ?? []
request.recognitionLanguages = ["vi-VN", "en-US"].filter { supported.contains($0) }
if request.recognitionLanguages.isEmpty { request.recognitionLanguages = ["en-US"] }
for path in CommandLine.arguments.dropFirst() {
    do {
        let handler = VNImageRequestHandler(url: URL(fileURLWithPath: path), options: [:])
        try handler.perform([request])
        let text = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n")
        let json: [String: Any] = ["path": path, "text": text, "languages": request.recognitionLanguages]
        let data = try JSONSerialization.data(withJSONObject: json, options: [.sortedKeys])
        print(String(data: data, encoding: .utf8)!)
    } catch {
        let data = try! JSONSerialization.data(withJSONObject: ["path": path, "error": String(describing: error)], options: [.sortedKeys])
        print(String(data: data, encoding: .utf8)!)
    }
}
