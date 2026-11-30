// C1 QA module, not a CLI: no top-level app/input/permission/dispatch operation.
// Compile/native capability verification is still required on a separately allocated Mac.
import AppKit
import ApplicationServices
import CryptoKit
import Foundation
import Darwin

enum C1InputError: Error { case blocked(String) }
// Only this helper's actual posted downs are eligible for abort releases.
// A separate signal queue can release them even while the main AX call is blocked.
final class C2DownLedger: @unchecked Sendable {
    static let shared = C2DownLedger()
    private let lock = NSLock()
    private var held: [String:CGEvent] = [:]
    private var order: [String] = []
    private var cancelled = false
    func down(_ id:String,_ event:CGEvent,_ release:CGEvent) throws {
        lock.lock(); defer {lock.unlock()}
        if cancelled || held[id] != nil {throw C1InputError.blocked("Cancelled/duplicate own down")}
        event.post(tap:.cghidEventTap);held[id]=release;order.append(id)
    }
    func up(_ id:String) {
        lock.lock();defer {lock.unlock()}
        if let event=held.removeValue(forKey:id) {event.post(tap:.cghidEventTap)}
        order.removeAll {$0==id}
    }
    func abort() -> [String] {
        lock.lock();defer {lock.unlock()};cancelled=true
        let owned=order
        for id in order.reversed() {held[id]?.post(tap:.cghidEventTap)}
        held.removeAll();order.removeAll();return owned
    }
}
enum C1NativeInput {
    static let source = "fe4796f778524115e3769fcb88059b0588684d52"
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
    static func strictAttribute(_ element: AXUIElement, _ name: String, required: Bool = false) throws -> CFTypeRef? {
        var value: CFTypeRef?
        let error = AXUIElementCopyAttributeValue(element, name as CFString, &value)
        if error == .success, let value { return value }
        if !required && (error == .attributeUnsupported || error == .noValue) { return nil }
        throw C1InputError.blocked("Unreadable AX attribute: " + name)
    }
    static func strictString(_ element: AXUIElement, _ name: String, required: Bool = false) throws -> String {
        guard let raw = try strictAttribute(element, name, required: required) else { return "" }
        guard let text = raw as? String, !required || !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { throw C1InputError.blocked("Bad AX string: " + name) }
        return text
    }
    static func strictBool(_ element: AXUIElement, _ name: String) throws -> Bool? {
        guard let raw = try strictAttribute(element, name) else { return nil }
        try require(CFGetTypeID(raw) == CFBooleanGetTypeID(), "Bad AX boolean: " + name)
        return (raw as! Bool)
    }
    static func isModal(_ e: AXUIElement) throws -> Bool {
        let role = try strictString(e, kAXRoleAttribute, required: true)
        let sub = try strictString(e, kAXSubroleAttribute)
        let id = try strictString(e, kAXIdentifierAttribute)
        let declared = try strictBool(e, kAXModalAttribute)
        return ["AXDialog", "AXSheet"].contains(role) || sub.contains("Dialog") || declared == true || ["open-panel", "save-panel"].contains(id)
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
            AXUIElementSetMessagingTimeout(e, 0.05)
            if depth > 48 || elements.contains(where: { CFEqual($0, e) }) { complete = false; break }
            elements.append(e)
            if CFEqual(e, focus) { focusIndex = index }
            let observedRole = try strictString(e,kAXRoleAttribute,required:true)
            let observedSubrole = try strictString(e,kAXSubroleAttribute)
            var n: [String: Any] = ["index": index, "parent": parent.map { $0 as Any } ?? NSNull(),
                "role": observedRole, "subrole": observedSubrole,
                "title": string(e, kAXTitleAttribute), "description": string(e, kAXDescriptionAttribute),
                "identifier": try strictString(e, kAXIdentifierAttribute), "enabled": attribute(e, kAXEnabledAttribute) as? Bool == true,
                "hidden": attribute(e, "AXHidden") as? Bool == true,
                "secure": observedSubrole == "AXSecureTextField",
                "modal": try strictBool(e, kAXModalAttribute) == true, "discriminatorsComplete": true]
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
        let physicalFlags = CGEventSource.flagsState(.combinedSessionState)
        let namedFlags: [(String,CGEventFlags)] = [("command",.maskCommand),("option",.maskAlternate),("control",.maskControl),("shift",.maskShift),("fn",.maskSecondaryFn)]
        var value: [String: Any] = ["pid": running.processIdentifier, "birth": birth,
            "frontmostPid": frontmost,
            "active": running.isActive, "trusted": AXIsProcessTrusted(), "posting": CGPreflightPostEventAccess(),
            "capture": CGPreflightScreenCaptureAccess(), "bundleIdentifier": identifier,
            "version": version,
            "executable": exe.path, "executableSha256": try sha(exe), "ownRootVerified": true, "documentOwned": true,
            "windowTitle": string(window, kAXTitleAttribute), "window": rectangle(bounds),
            "windowId": windowID, "onscreen": true,
            "screen": rectangle(CGDisplayBounds(CGMainDisplayID())), "treeComplete": complete,
            "nodes": nodes, "focus": focusIndex.map { $0 as Any } ?? NSNull(),
            "unsafeModifiers": namedFlags.filter { physicalFlags.contains($0.1) }.map { $0.0 }]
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
        process.arguments = ["-I", "-S", policy.path]
        process.environment = ["PATH": "/usr/bin:/bin", "LANG": "en_US.UTF-8", "PYTHONNOUSERSITE": "1", "PYTHONDONTWRITEBYTECODE": "1"]
        guard let rootPath = request["root"] as? String else { throw C1InputError.blocked("Missing own root") }
        let own = canonical(rootPath), folder = own.appendingPathComponent("guard")
        try require(canonical(folder.path).path == folder.path && inside(folder, own), "Guard directory is not owned")
        var directory: ObjCBool = false
        if FileManager.default.fileExists(atPath: folder.path, isDirectory: &directory) {
            try require(directory.boolValue, "Guard path is not an owned directory")
        } else { try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: false) }
        let payloadURL = folder.appendingPathComponent(UUID().uuidString + ".json")
        try payload.write(to: payloadURL, options: .withoutOverwriting)
        // A regular finite file cannot pipe-block before the child deadline.
        // Retain original payload under own nonce root for case evidence/cleanup.
        let input = try FileHandle(forReadingFrom: payloadURL)
        defer { try? input.close() }
        let output = Pipe(), errors = Pipe()
        process.standardInput = input; process.standardOutput = output; process.standardError = errors
        let done = DispatchSemaphore(value: 0); process.terminationHandler = { _ in done.signal() }
        try process.run()
        defer {
            if process.isRunning {
                process.terminate()
                if done.wait(timeout: .now()+0.5) != .success {
                    _ = Darwin.kill(process.processIdentifier, SIGKILL)
                    _ = done.wait(timeout: .now()+0.5)
                }
            }
        }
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
    static func freshModals(_ window: AXUIElement) throws -> [AXUIElement] {
        let until = Date().addingTimeInterval(1.5)
        var queue: [(AXUIElement, Int)] = [(window, 0)], visited: [AXUIElement] = [], found: [AXUIElement] = []
        while visited.count < queue.count {
            try require(Date() < until && queue.count <= 12000, "Fresh modal tree timed out/truncated")
            let (e, depth) = queue[visited.count]
            AXUIElementSetMessagingTimeout(e, 0.05)
            try require(depth <= 48 && !visited.contains(where: { CFEqual($0, e) }), "Incomplete/cyclic fresh modal tree")
            visited.append(e)
            if try isModal(e) { found.append(e) }
            if let raw = try strictAttribute(e, kAXChildrenAttribute) {
                guard let children = raw as? [AXUIElement] else { throw C1InputError.blocked("Unreadable fresh children") }
                queue.append(contentsOf: children.map { ($0, depth+1) })
            }
        }
        try require(Date() < until, "Fresh modal tree exceeded deadline")
        return found
    }
    static func beforeDown(_ request: [String: Any], _ live: Live, _ plan: [String: Any], ownFlags: CGEventFlags = []) throws -> [String: Any] {
        let clicking = plan["kind"] as? String == "click"
        try stillOwned(request, live, preserveFocus: !clicking)
        let unsafe: CGEventFlags = [.maskCommand, .maskAlternate, .maskControl, .maskShift, .maskSecondaryFn]
        try require(CGEventSource.flagsState(.combinedSessionState).intersection(unsafe).subtracting(ownFlags).isEmpty, "Unexpected physical modifier before down")
        let modals = try freshModals(live.window)
        let feedback = request["context"] as? String == "feedback"
        if feedback {
            guard let originalNodes = live.value["nodes"] as? [[String:Any]] else { throw C1InputError.blocked("Missing original tree") }
            let original = originalNodes.enumerated().filter { _, n in
                ["AXDialog","AXSheet"].contains(n["role"] as? String ?? "") || (n["subrole"] as? String ?? "").contains("Dialog") || n["modal"] as? Bool == true || ["open-panel","save-panel"].contains(n["identifier"] as? String ?? "")
            }.map { live.elements[$0.offset] }
            try require(original.count == 1 && modals.count == 1 && CFEqual(original[0], modals[0]), "Feedback modal changed")
            let title = try strictString(modals[0], kAXTitleAttribute), description = try strictString(modals[0], kAXDescriptionAttribute)
            try require([title, description].contains("Send feedback") && (try strictBool(modals[0], kAXEnabledAttribute)) == true, "Original feedback modal no longer enabled")
            guard let actualFocus = element(attribute(live.app, kAXFocusedUIElementAttribute)) else { throw C1InputError.blocked("No fresh feedback focus") }
            var cursor: AXUIElement? = actualFocus, chain: [AXUIElement] = []
            while let e = cursor, !CFEqual(e, modals[0]) {
                try require(chain.count < 48 && !chain.contains(where: { CFEqual($0,e) }), "Broken fresh focus ancestry")
                try require(!(try isModal(e)), "Unknown nearest focused modal")
                chain.append(e); cursor = element(try strictAttribute(e, kAXParentAttribute, required: true))
            }
            try require(cursor.map { CFEqual($0, modals[0]) } == true, "Focus moved behind feedback modal")
        } else {
            try require(modals.isEmpty, "New unknown modal blocks document input")
            guard let proof = request["proof"] as? [String: Any], let at = proof["at"] as? Double else { throw C1InputError.blocked("Missing current body proof") }
            try require(Date().timeIntervalSince1970-at <= 10, "Body proof expired before down")
        }
        if clicking, let x = plan["x"] as? Double, let y = plan["y"] as? Double {
            let point = CGPoint(x:x,y:y)
            guard let cursor = CGEvent(source:nil)?.location else { throw C1InputError.blocked("No actual HID cursor") }
            try require(abs(cursor.x-x)<2 && abs(cursor.y-y)<2, "Cursor moved before down")
            let visible = CGWindowListCopyWindowInfo([.optionOnScreenOnly,.excludeDesktopElements], kCGNullWindowID) as? [[String:Any]] ?? []
            let top = visible.first { row in
                guard row[kCGWindowLayer as String] as? Int == 0, let raw = row[kCGWindowBounds as String] as? NSDictionary,
                      let f = CGRect(dictionaryRepresentation:raw as CFDictionary) else { return false }
                return f.contains(point)
            }
            try require(top?[kCGWindowOwnerPID as String] as? Int32 == request["pid"] as? Int32 && top?[kCGWindowNumber as String] as? Int == live.value["windowId"] as? Int, "Topmost window changed")
            if plan["targetIndex"] as? Int != nil {
                guard let index = plan["targetIndex"] as? Int, live.elements.indices.contains(index),
                      let oldNodes = live.value["nodes"] as? [[String:Any]] else { throw C1InputError.blocked("No original field target") }
                let target = live.elements[index]
                let action = request["action"] as? String
                let expectedLabel = action == "open-feedback" ? "Send feedback" : (action == "cancel-feedback" ? "Cancel" : "Title")
                let role = try strictString(target,kAXRoleAttribute,required:true)
                let title = try strictString(target,kAXTitleAttribute), description = try strictString(target,kAXDescriptionAttribute)
                try require(role == (expectedLabel == "Title" ? "AXTextField" : "AXButton") && [title,description].contains(expectedLabel), "Field changed into another control")
                try require((try strictBool(target,kAXEnabledAttribute)) == true && (try strictBool(target,"AXHidden")) != true, "Field no longer visible/enabled")
                try require((try strictString(target,kAXSubroleAttribute)) != "AXSecureTextField", "Fresh click target is secure")
                try require(frame(target).map { rectangle($0) } == oldNodes[index]["frame"] as? [String:Double], "Field geometry changed before down")
                var hit: AXUIElement?
                try require(AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(),Float(x),Float(y),&hit) == .success && hit.map { CFEqual($0,target) } == true, "Fresh field hit test failed; no fallback")
            }
        } else {
            let role = try strictString(live.focus,kAXRoleAttribute,required:true)
            let title = try strictString(live.focus,kAXTitleAttribute), description = try strictString(live.focus,kAXDescriptionAttribute)
            let expected = feedback ? "Title" : (request["context"] as? String == "writer" ? "Document input" : "Slide text")
            try require(role == (feedback ? "AXTextField" : "AXTextArea") && [title,description].contains(expected), "Fresh text focus semantics changed")
            try require((try strictBool(live.focus,kAXEnabledAttribute)) == true && (try strictString(live.focus,kAXSubroleAttribute)) != "AXSecureTextField", "Fresh text input disabled/secure")
        }
        // The complete scan can take time. Recheck ownership and physical flags
        // again AFTER it, directly before the caller posts this one down event.
        try stillOwned(request, live, preserveFocus: !clicking)
        try require(CGEventSource.flagsState(.combinedSessionState).intersection(unsafe).subtracting(ownFlags).isEmpty, "Physical modifier changed during fresh scan")
        return ["at":Date().timeIntervalSince1970,"freshCompleteModalScan":true,"modalCount":modals.count,"targetAndFocusRechecked":true,"finalOwnershipAndModifiersRechecked":true]
    }
    static func perform(_ data: Data, policy: URL, policySHA: String) throws -> [String: Any] {
        let request = try json(data), live = try observe(request)
        let plan = try guardedPlan(request, live, policy: policy, policySHA: policySHA)
        try stillOwned(request, live, preserveFocus: true)
        let flags = CGEventSource.flagsState(.combinedSessionState)
        try require(flags.intersection([.maskCommand, .maskAlternate, .maskControl, .maskShift, .maskSecondaryFn]).isEmpty, "Preexisting held modifier; no input")
        var receipt: [String: Any] = ["status": "blocked", "functionalPass": false, "source": source, "plan": plan, "before": live.value]
        var posted = 0
        var downChecks: [[String: Any]] = []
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
                downChecks.append(try beforeDown(request,live,plan))
                try C2DownLedger.shared.down("mouse-left",down,up); posted += 1; Thread.sleep(forTimeInterval: 0.03)
                // Always release OUR posted down even if focus subsequently changes.
                C2DownLedger.shared.up("mouse-left"); posted += 1; Thread.sleep(forTimeInterval: 0.04)
            }
        } else {
            let targetKeys: [CGKeyCode] = [0, 1, 12, 51, 124, 6, 55, 56, 58, 63]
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
                defer { for key in held.reversed() { C2DownLedger.shared.up("key-\(key)"); posted += 1 } }
                for (key, event) in downEvents {
                    var heldFlags: CGEventFlags = []
                    for modifier in held { if let f = allowed[modifier] { heldFlags.insert(f) } }
                    downChecks.append(try beforeDown(request,live,plan,ownFlags:heldFlags))
                    guard let up=upEvents[key] else {throw C1InputError.blocked("Missing own release")}
                    try C2DownLedger.shared.down("key-\(key)",event,up); posted += 1; held.append(key)
                }
            }
            if plan["kind"] as? String == "unicode", plan["text"] as? String == "C1 feedback marker" {
                for character in "C1 feedback marker" { try stroke(0, modifiers: [], unicode: String(character)); Thread.sleep(forTimeInterval: 0.01) }
            } else if plan["kind"] as? String == "key", let code = plan["code"] as? UInt16, let mods = plan["modifiers"] as? [UInt16] {
                let exact: [(UInt16, [UInt16])] = [(51, []), (51, [58]), (124, [55]), (6, [55]), (6, [55, 56]), (1, [55]), (12, [55])]
                try require(exact.contains(where: { $0.0 == code && $0.1 == mods }), "Nonbounded key plan")
                try stroke(code, modifiers: mods)
            } else { throw C1InputError.blocked("Unsupported native plan") }
        }
        receipt["status"] = "input-sent-not-functional-proof"
        if request["action"] as? String == "quit" {
            receipt["quitKeyPostedOnly"] = true
            receipt["normalExitMustBeProvenByConsumer"] = true
        } else {
        let after = try observe(request)
        receipt["after"] = after.value
        if request["action"] as? String == "focus-body" || request["action"] as? String == "focus-feedback" {
            var check = request
            check["action"] = request["context"] as? String == "feedback" ? "type-feedback" : "line-end"
            // Plan-only check of the *actual* new focus. Never posts an extra key.
            _ = try guardedPlan(check, after, policy: policy, policySHA: policySHA)
            receipt["focusMatchedAfterClick"] = true
        }
        }
        } catch {
            receipt["status"] = "aborted-no-functional-pass"
            receipt["error"] = String(describing: error)
        }
        receipt["eventsPosted"] = posted
        receipt["preDownChecks"] = downChecks
        receipt["releaseEventsPostedForOwnDowns"] = true
        receipt["limits"] = ["No receiver/serializer/save/reopen or OS release-state PASS from event posting", "Visible body proof must be generated by the future reviewed original-capture/OCR consumer", "Swift compile/capabilities/native focus applicability remain unverified until separately allocated"]
        return receipt
    }
}
