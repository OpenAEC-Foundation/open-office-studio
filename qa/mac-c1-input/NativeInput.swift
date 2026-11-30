// C1 QA module, not a CLI: no top-level app/input/permission/dispatch operation.
// Compile/native capability verification is still required on a separately allocated Mac.
import AppKit
import ApplicationServices
import CryptoKit
import Foundation
import Darwin

enum C1InputError: Error { case blocked(String) }
enum C1NativeInput {
    static let source = "7d34e682694dd5c9f4afaf525abd1627863e9883"
    static func require(_ ok: Bool, _ why: String) throws {
        if !ok { throw C1InputError.blocked(why) }
    }
    static func sha(_ url: URL) throws -> String {
        let file = try FileHandle(forReadingFrom: url); defer { try? file.close() }
        var hash = SHA256()
        while let data = try file.read(upToCount: 1_048_576), !data.isEmpty { hash.update(data: data) }
        return hash.finalize().map { String(format: "%02x", $0) }.joined()
    }
    static func canonical(_ path: String) -> URL {
        URL(fileURLWithPath: path).standardizedFileURL.resolvingSymlinksInPath()
    }
    static func inside(_ path: URL, _ root: URL) -> Bool { path.path.hasPrefix(root.path + "/") }
    static func json(_ data: Data) throws -> [String: Any] {
        guard let value = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            throw C1InputError.blocked("JSON object required")
        }
        return value
    }
    static func rectangle(_ frame: CGRect) -> [String: Double] {
        ["x": Double(frame.minX), "y": Double(frame.minY), "width": Double(frame.width), "height": Double(frame.height)]
    }
    struct Live {
        var value: [String: Any]
        var elements: [AXUIElement]
        var app: AXUIElement
        var window: AXUIElement
        var focus: AXUIElement
    }
    static func attribute(_ element: AXUIElement, _ name: String) -> CFTypeRef? {
        var value: CFTypeRef?
        return AXUIElementCopyAttributeValue(element, name as CFString, &value) == .success ? value : nil
    }
    static func element(_ value: CFTypeRef?) -> AXUIElement? {
        guard let value, CFGetTypeID(value) == AXUIElementGetTypeID() else { return nil }
        return (value as! AXUIElement)
    }
    static func string(_ element: AXUIElement, _ name: String) -> String { attribute(element, name) as? String ?? "" }
    static func frame(_ element: AXUIElement) -> CGRect? {
        guard let p = attribute(element, kAXPositionAttribute), let s = attribute(element, kAXSizeAttribute),
              CFGetTypeID(p) == AXValueGetTypeID(), CFGetTypeID(s) == AXValueGetTypeID() else { return nil }
        var point = CGPoint.zero; var size = CGSize.zero
        guard AXValueGetValue(p as! AXValue, .cgPoint, &point), AXValueGetValue(s as! AXValue, .cgSize, &size),
              point.x.isFinite, point.y.isFinite, size.width.isFinite, size.height.isFinite,
              size.width > 0, size.height > 0 else { return nil }
        return CGRect(origin: point, size: size)
    }
    static func windows(_ app: AXUIElement) -> [AXUIElement]? {
        attribute(app, kAXWindowsAttribute) as? [AXUIElement]
    }
    static func initial(_ request: [String: Any]) throws -> (NSRunningApplication, URL, URL) {
        let env = ProcessInfo.processInfo.environment
        // Default disabled, including on a local developer machine. No grant prompts.
        try require(request["approved"] as? Bool == true && request["allowInput"] as? Bool == true, "Request disabled")
        guard let nonce = request["nonce"] as? String, nonce.range(of: "^[a-f0-9]{32}$", options: .regularExpression) != nil,
              let issued = request["issued"] as? Double, let expiry = request["expires"] as? Double,
              let number = request["pid"] as? Int32, number > 0,
              let own = request["root"] as? String, let temp = env["RUNNER_TEMP"],
              let path = request["executable"] as? String, let document = request["document"] as? String,
              let running = NSRunningApplication(processIdentifier: number) else { throw C1InputError.blocked("Missing frozen owned request") }
        let now = Date().timeIntervalSince1970
        try require(issued.isFinite && expiry.isFinite && issued <= now && now < expiry && expiry-issued > 0 && expiry-issued <= 3600, "Request expired")
        try require(env["GITHUB_ACTIONS"] == "true" && env["OOS_C1_NATIVE_ALLOW"] == nonce && request["source"] as? String == source, "No separate CI input approval")
        let root = canonical(own), expected = canonical(temp).appendingPathComponent("mac-c1-" + nonce)
        let exe = canonical(path), doc = canonical(document)
        try require(root.path == expected.path && inside(exe, root.appendingPathComponent("installed")) && inside(doc, root.appendingPathComponent("documents")), "Own canonical root differs")
        let expectedName = request["context"] as? String == "presentation" ? "C1 Presentation.pptx" : "C1 Writer.docx"
        try require(doc.lastPathComponent == expectedName && FileManager.default.fileExists(atPath: doc.path), "Wrong synthetic document")
        try require(running.executableURL.map { canonical($0.path) } == exe && running.bundleIdentifier == "org.openaec.office-studio", "Wrong process executable/bundle")
        try require(try sha(exe) == request["executableSha256"] as? String, "Actual MachO hash differs")
        return (running, root, exe)
    }
    static func observe(_ request: [String: Any]) throws -> Live {
        let (running, root, exe) = try initial(request)
        let app = AXUIElementCreateApplication(running.processIdentifier)
        AXUIElementSetMessagingTimeout(app, 0.05)
        guard let all = windows(app), all.count == 1, let window = all.first,
              let focusedWindow = element(attribute(app, kAXFocusedWindowAttribute)), CFEqual(window, focusedWindow),
              let focus = element(attribute(app, kAXFocusedUIElementAttribute)), let bounds = frame(window),
              let bundle = running.bundleURL.flatMap({ Bundle(url: $0) }) else { throw C1InputError.blocked("Unique focused owned window required") }
        let cg = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
        let matches = cg.filter { row in
            guard row[kCGWindowOwnerPID as String] as? Int32 == running.processIdentifier,
                  row[kCGWindowLayer as String] as? Int == 0,
                  let raw = row[kCGWindowBounds as String] as? NSDictionary,
                  let f = CGRect(dictionaryRepresentation: raw as CFDictionary) else { return false }
            return abs(f.minX-bounds.minX) < 1 && abs(f.minY-bounds.minY) < 1 && abs(f.width-bounds.width) < 1 && abs(f.height-bounds.height) < 1
        }
        try require(matches.count == 1, "Unique original onscreen CG window required")
        guard let birth = running.launchDate?.timeIntervalSince1970,
              let frontmost = NSWorkspace.shared.frontmostApplication?.processIdentifier,
              let identifier = running.bundleIdentifier,
              let version = bundle.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String,
              let windowID = matches[0][kCGWindowNumber as String] as? Int else { throw C1InputError.blocked("Incomplete live identity") }
        let deadline = Date().addingTimeInterval(3)
        var queue: [(AXUIElement, Int?, Int)] = [(window, nil, 0)]
        var nodes: [[String: Any]] = []; var elements: [AXUIElement] = []
        var complete = true; var focusIndex: Int?
        while nodes.count < queue.count {
            if Date() >= deadline || nodes.count >= 12000 { complete = false; break }
            let index = nodes.count, (e, parent, depth) = queue[index]
            if depth > 48 || elements.contains(where: { CFEqual($0, e) }) { complete = false; break }
            elements.append(e)
            if CFEqual(e, focus) { focusIndex = index }
            var n: [String: Any] = ["index": index, "parent": parent.map { $0 as Any } ?? NSNull(),
                "role": string(e, kAXRoleAttribute), "subrole": string(e, kAXSubroleAttribute),
                "title": string(e, kAXTitleAttribute), "description": string(e, kAXDescriptionAttribute),
                "identifier": string(e, kAXIdentifierAttribute), "enabled": attribute(e, kAXEnabledAttribute) as? Bool == true,
                "hidden": attribute(e, "AXHidden") as? Bool == true,
                "secure": string(e, kAXSubroleAttribute) == "AXSecureTextField",
                "modal": attribute(e, kAXModalAttribute) as? Bool == true]
            if let f = frame(e) { n["frame"] = rectangle(f) }
            // Never read/log secure or arbitrary document field contents.
            if n["role"] as? String == "AXTextField" && (n["title"] as? String == "Title" || n["description"] as? String == "Title") && n["secure"] as? Bool == false {
                n["value"] = string(e, kAXValueAttribute)
            }
            nodes.append(n)
            var childValue: CFTypeRef?
            let status = AXUIElementCopyAttributeValue(e, kAXChildrenAttribute as CFString, &childValue)
            if status == .success {
                guard let children = childValue as? [AXUIElement], children.count <= 12000-queue.count else { complete = false; break }
                queue.append(contentsOf: children.map { ($0, Optional(index), depth+1) })
            } else if status != .attributeUnsupported && status != .noValue { complete = false; break }
        }
        if Date() >= deadline || nodes.count != queue.count { complete = false }
        var value: [String: Any] = ["pid": running.processIdentifier, "birth": birth,
            "frontmostPid": frontmost,
            "active": running.isActive, "trusted": AXIsProcessTrusted(), "posting": CGPreflightPostEventAccess(),
            "capture": CGPreflightScreenCaptureAccess(), "bundleIdentifier": identifier,
            "version": version,
            "executable": exe.path, "executableSha256": try sha(exe), "ownRootVerified": true, "documentOwned": true,
            "windowTitle": string(window, kAXTitleAttribute), "window": rectangle(bounds),
            "windowId": windowID, "onscreen": true,
            "screen": rectangle(CGDisplayBounds(CGMainDisplayID())), "treeComplete": complete,
            "nodes": nodes, "focus": focusIndex.map { $0 as Any } ?? NSNull()]
        if let proof = request["proof"] as? [String: Any], let path = proof["imagePath"] as? String {
            let image = canonical(path)
            value["proofPathOwned"] = inside(image, root.appendingPathComponent("proof"))
            if value["proofPathOwned"] as? Bool == true { value["proofImageSha256"] = try sha(image) }
        }
        value["at"] = Date().timeIntervalSince1970
        return Live(value: value, elements: elements, app: app, window: window, focus: focus)
    }
    static func guardedPlan(_ request: [String: Any], _ live: Live, policy: URL, policySHA: String) throws -> [String: Any] {
        // The future reviewed consumer must pin BOTH this module and the policy SHA.
        try require(try sha(policy) == policySHA, "Planner source hash differs")
        let payload = try JSONSerialization.data(withJSONObject: ["request": request, "observation": live.value])
        try require(payload.count <= 8*1024*1024, "Oversized live state")
        let process = Process(); process.executableURL = URL(fileURLWithPath: "/usr/bin/python3")
        process.arguments = [policy.path]
        process.environment = ["PATH": "/usr/bin:/bin", "LANG": "en_US.UTF-8", "PYTHONNOUSERSITE": "1", "PYTHONDONTWRITEBYTECODE": "1"]
        let input = Pipe(), output = Pipe(), errors = Pipe()
        process.standardInput = input; process.standardOutput = output; process.standardError = errors
        let done = DispatchSemaphore(value: 0); process.terminationHandler = { _ in done.signal() }
        try process.run()
        defer {
            try? input.fileHandleForWriting.close()
            if process.isRunning {
                process.terminate()
                if done.wait(timeout: .now()+0.5) != .success {
                    _ = Darwin.kill(process.processIdentifier, SIGKILL)
                    _ = done.wait(timeout: .now()+0.5)
                }
            }
        }
        try input.fileHandleForWriting.write(contentsOf: payload)
        try input.fileHandleForWriting.close()
        if done.wait(timeout: .now()+5) != .success {
            process.terminate()
            if done.wait(timeout: .now()+0.5) != .success {
                _ = Darwin.kill(process.processIdentifier, SIGKILL)
                _ = done.wait(timeout: .now()+0.5)
            }
            throw C1InputError.blocked("Own pure planner timeout; no input sent")
        }
        let data = try output.fileHandleForReading.read(upToCount: 8193) ?? Data()
        try require(data.count < 8192 && process.terminationStatus == 0, "Pure planner rejected live state")
        let result = try json(data)
        guard result["allowed"] as? Bool == true, let plan = result["plan"] as? [String: Any] else { throw C1InputError.blocked("No exact input plan") }
        return plan
    }
    static func stillOwned(_ request: [String: Any], _ live: Live, preserveFocus: Bool) throws {
        guard let pid = request["pid"] as? Int32, let running = NSRunningApplication(processIdentifier: pid),
              running.isActive, NSWorkspace.shared.frontmostApplication?.processIdentifier == pid,
              running.launchDate?.timeIntervalSince1970 == request["birth"] as? Double,
              running.executableURL.map({ canonical($0.path).path }) == request["executable"] as? String,
              let windows = windows(live.app), windows.count == 1, CFEqual(windows[0], live.window),
              let window = element(attribute(live.app, kAXFocusedWindowAttribute)), CFEqual(window, live.window) else { throw C1InputError.blocked("Ownership/window changed") }
        if preserveFocus {
            guard let focus = element(attribute(live.app, kAXFocusedUIElementAttribute)), CFEqual(focus, live.focus) else { throw C1InputError.blocked("Actual text focus changed") }
        }
        try require(frame(live.window).map { rectangle($0) } == (live.value["window"] as? [String: Double]), "Window geometry changed")
        try require(Date().timeIntervalSince1970 < (request["expires"] as? Double ?? 0), "Input approval expired")
    }
    static func perform(_ data: Data, policy: URL, policySHA: String) throws -> [String: Any] {
        let request = try json(data), live = try observe(request)
        let plan = try guardedPlan(request, live, policy: policy, policySHA: policySHA)
        try stillOwned(request, live, preserveFocus: true)
        let flags = CGEventSource.flagsState(.combinedSessionState)
        try require(flags.intersection([.maskCommand, .maskAlternate, .maskControl, .maskShift]).isEmpty, "Preexisting held modifier; no input")
        var receipt: [String: Any] = ["status": "blocked", "functionalPass": false, "source": source, "plan": plan, "before": live.value]
        var posted = 0
        do {
        if plan["kind"] as? String == "click", let x = plan["x"] as? Double, let y = plan["y"] as? Double,
           let count = plan["count"] as? Int, (1...2).contains(count) {
            try require(!CGEventSource.buttonState(.combinedSessionState, button: .left), "Preexisting held mouse button")
            let point = CGPoint(x: x, y: y)
            guard let move = CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: point, mouseButton: .left) else { throw C1InputError.blocked("No mouse event") }
            // Create every event before posting any down; no forced AX focus/value setter.
            var clicks: [(CGEvent, CGEvent)] = []
            for number in 1...count {
                guard let down = CGEvent(mouseEventSource: nil, mouseType: .leftMouseDown, mouseCursorPosition: point, mouseButton: .left),
                      let up = CGEvent(mouseEventSource: nil, mouseType: .leftMouseUp, mouseCursorPosition: point, mouseButton: .left) else { throw C1InputError.blocked("No balanced mouse events") }
                down.setIntegerValueField(.mouseEventClickState, value: Int64(number)); up.setIntegerValueField(.mouseEventClickState, value: Int64(number))
                clicks.append((down, up))
            }
            if let index = plan["targetIndex"] as? Int {
                try require(live.elements.indices.contains(index), "Invalid live target index")
                var hit: AXUIElement?
                try require(AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(), Float(x), Float(y), &hit) == .success && hit.map({ CFEqual($0, live.elements[index]) }) == true, "Field/Cancel is not the actual hit-tested control")
            }
            move.post(tap: .cghidEventTap); posted += 1; Thread.sleep(forTimeInterval: 0.05)
            guard let cursor = CGEvent(source: nil)?.location, abs(cursor.x-x) < 2, abs(cursor.y-y) < 2 else { throw C1InputError.blocked("HID cursor did not reach target") }
            for (down, up) in clicks {
                try stillOwned(request, live, preserveFocus: false)
                down.post(tap: .cghidEventTap); posted += 1; Thread.sleep(forTimeInterval: 0.03)
                // Always release OUR posted down even if focus subsequently changes.
                up.post(tap: .cghidEventTap); posted += 1; Thread.sleep(forTimeInterval: 0.04)
            }
        } else {
            let targetKeys: [CGKeyCode] = [0, 51, 124, 6, 55, 56, 58]
            try require(targetKeys.allSatisfy { !CGEventSource.keyState(.combinedSessionState, key: $0) }, "Preexisting held key")
            func stroke(_ code: CGKeyCode, modifiers: [CGKeyCode], unicode: String? = nil) throws {
                let allowed: [CGKeyCode: CGEventFlags] = [55: .maskCommand, 56: .maskShift, 58: .maskAlternate]
                var held: [CGKeyCode] = []; var allFlags: CGEventFlags = []
                var downEvents: [(CGKeyCode, CGEvent)] = []; var upEvents: [CGKeyCode: CGEvent] = [:]
                for key in modifiers + [code] {
                    guard let down = CGEvent(keyboardEventSource: nil, virtualKey: key, keyDown: true),
                          let up = CGEvent(keyboardEventSource: nil, virtualKey: key, keyDown: false) else { throw C1InputError.blocked("No balanced key events") }
                    if let flag = allowed[key], modifiers.contains(key) { allFlags.insert(flag) }
                    down.flags = allFlags; up.flags = []
                    if key == code, let unicode {
                        let units = Array(unicode.utf16)
                        down.keyboardSetUnicodeString(stringLength: units.count, unicodeString: units)
                        up.keyboardSetUnicodeString(stringLength: units.count, unicodeString: units)
                    }
                    downEvents.append((key, down)); upEvents[key] = up
                }
                defer { for key in held.reversed() { upEvents[key]?.post(tap: .cghidEventTap); posted += 1 } }
                for (key, event) in downEvents {
                    try stillOwned(request, live, preserveFocus: true)
                    event.post(tap: .cghidEventTap); posted += 1; held.append(key)
                }
            }
            if plan["kind"] as? String == "unicode", plan["text"] as? String == "C1 feedback marker" {
                for character in "C1 feedback marker" { try stroke(0, modifiers: [], unicode: String(character)); Thread.sleep(forTimeInterval: 0.01) }
            } else if plan["kind"] as? String == "key", let code = plan["code"] as? UInt16, let mods = plan["modifiers"] as? [UInt16] {
                let exact: [(UInt16, [UInt16])] = [(51, []), (51, [58]), (124, [55]), (6, [55]), (6, [55, 56])]
                try require(exact.contains(where: { $0.0 == code && $0.1 == mods }), "Nonbounded key plan")
                try stroke(code, modifiers: mods)
            } else { throw C1InputError.blocked("Unsupported native plan") }
        }
        receipt["status"] = "input-sent-not-functional-proof"
        let after = try observe(request)
        receipt["after"] = after.value
        if request["action"] as? String == "focus-body" || request["action"] as? String == "focus-feedback" {
            var check = request
            check["action"] = request["context"] as? String == "feedback" ? "type-feedback" : "line-end"
            // Plan-only check of the *actual* new focus. Never posts an extra key.
            _ = try guardedPlan(check, after, policy: policy, policySHA: policySHA)
            receipt["focusMatchedAfterClick"] = true
        }
        } catch {
            receipt["status"] = "aborted-no-functional-pass"
            receipt["error"] = String(describing: error)
        }
        receipt["eventsPosted"] = posted
        receipt["releaseEventsPostedForOwnDowns"] = true
        receipt["limits"] = ["No receiver/serializer/save/reopen or OS release-state PASS from event posting", "Visible body proof must be generated by the future reviewed original-capture/OCR consumer", "Swift compile/capabilities/native focus applicability remain unverified until separately allocated"]
        return receipt
    }
}
