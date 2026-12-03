// Geef het venster van de proefapp terug of lees zichtbare tekst uit zijn schermafbeelding.
import AppKit
import ApplicationServices
import CoreGraphics
import Foundation
import Vision

enum ProbeError: Error { case noWindow, invalidArguments }

let args = CommandLine.arguments
guard args.count == 3 else { throw ProbeError.invalidArguments }
switch args[1] {
case "window", "bounds":
    let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements],
                                              kCGNullWindowID) as? [[String: Any]] ?? []
    guard let pid = Int(args[2]),
          let window = windows.first(where: {
              ($0[kCGWindowOwnerPID as String] as? Int) == pid &&
              ($0[kCGWindowLayer as String] as? Int) == 0 &&
              (($0[kCGWindowBounds as String] as? [String: Any])?["Width"] as? Double ?? 0) >= 600
          }),
          let id = window[kCGWindowNumber as String] as? Int else { exit(1) }
    if args[1] == "bounds" {
        guard let bounds = window[kCGWindowBounds as String] as? [String: NSNumber],
              let x = bounds["X"], let y = bounds["Y"], let w = bounds["Width"], let h = bounds["Height"]
        else { throw ProbeError.noWindow }
        print([x, y, w, h].map { String($0.intValue) }.joined(separator: ","))
    } else { print(id) }
case "ax-title":
    guard let pid = Int32(args[2]) else { throw ProbeError.invalidArguments }
    guard AXIsProcessTrusted() else { print("unavailable"); break }
    var window: CFTypeRef?
    let app = AXUIElementCreateApplication(pid)
    guard AXUIElementCopyAttributeValue(app, kAXFocusedWindowAttribute as CFString, &window) == .success,
          let focused = window else { print("no-focused-window"); break }
    var title: CFTypeRef?
    let result = AXUIElementCopyAttributeValue(focused as! AXUIElement, kAXTitleAttribute as CFString, &title)
    print(result == .success ? (title as? String ?? "") : "no-title")
case "quit":
    guard let pid = Int32(args[2]), let app = NSRunningApplication(processIdentifier: pid), app.terminate()
    else { throw ProbeError.noWindow }
case "text":
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["en-US"]
    try VNImageRequestHandler(url: URL(fileURLWithPath: args[2])).perform([request])
    for result in request.results ?? [] {
        if let text = result.topCandidates(1).first?.string { print(text) }
    }
default:
    throw ProbeError.invalidArguments
}
