// C1 QA module, not a CLI: no top-level app/input/permission/dispatch operation.
// Compile/native capability verification is still required on a separately allocated Mac.
import AppKit
import ApplicationServices
import CryptoKit
import Foundation
import Darwin

enum C1InputError: Error { case blocked(String) }
struct C1AXReadContext: Sendable {
    var phase:String = "unscoped"
    var nodeIndex:Int? = nil
    var path:[Int] = []
    var role:String? = nil
}
struct C1AXReadFailure: Error, CustomStringConvertible {
    let error:AXError
    let attribute:String
    let context:C1AXReadContext
    var description:String { "Unreadable AX attribute: \(attribute), rawValue=\(error.rawValue), phase=\(context.phase)" }
    var record:[String:Any] {
        ["rawValue":Int(error.rawValue),"name":error == .cannotComplete ? "cannotComplete" : "other",
         "readUnavailable":error == .cannotComplete,"attribute":attribute,"phase":context.phase,
         "nodeIndex":context.nodeIndex.map {$0 as Any} ?? NSNull(),"path":context.path,
         "role":context.role.map {$0 as Any} ?? NSNull(),"successWithoutValue":error == .success]
    }
}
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
    static let source = "460c5dd9fb22db337cbfcb00f49d68a88cb253d1"
    static let passiveV2 = "WRITER_PASSIVE_FOCUSED_LEAF_ENUMERATION_V2"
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
    static func strictAttribute(_ element: AXUIElement, _ name: String, required: Bool = false, context:C1AXReadContext = C1AXReadContext()) throws -> CFTypeRef? {
        var value: CFTypeRef?
        let error = AXUIElementCopyAttributeValue(element, name as CFString, &value)
        if error == .success, let value { return value }
        if !required && (error == .attributeUnsupported || error == .noValue) { return nil }
        throw C1AXReadFailure(error:error,attribute:name,context:context)
    }
    static func strictString(_ element: AXUIElement, _ name: String, required: Bool = false, context:C1AXReadContext = C1AXReadContext()) throws -> String {
        guard let raw = try strictAttribute(element, name, required: required,context:context) else { return "" }
        guard let text = raw as? String, !required || !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { throw C1InputError.blocked("Bad AX string: " + name) }
        return text
    }
    static func strictBool(_ element: AXUIElement, _ name: String, context:C1AXReadContext = C1AXReadContext()) throws -> Bool? {
        guard let raw = try strictAttribute(element, name,context:context) else { return nil }
        try require(CFGetTypeID(raw) == CFBooleanGetTypeID(), "Bad AX boolean: " + name)
        return (raw as! Bool)
    }
    static func rejectKnownMaxModal(_ context:C1AXReadContext,role:String? = nil,subrole:String? = nil,identifier:String? = nil,declared:Bool? = nil) throws {
        // Max-only short circuit: a known modal cannot be hidden by a later
        // unreadable attribute or sibling. Generic/Feedback scans keep semantics.
        if context.phase.hasPrefix("maximize.") {
            try require(!["AXDialog","AXSheet"].contains(role ?? "") && !(subrole?.contains("Dialog") ?? false) && !["open-panel","save-panel"].contains(identifier ?? "") && declared != true,"Known modal blocks Maximize")
        }
    }
    static func isModal(_ e: AXUIElement, context:C1AXReadContext = C1AXReadContext(), knownRole:String? = nil) throws -> Bool {
        var context=context
        let role:String
        if let knownRole { role=knownRole } else { role=try strictString(e, kAXRoleAttribute, required: true,context:context) }
        context.role=role
        try rejectKnownMaxModal(context,role:role)
        let sub = try strictString(e, kAXSubroleAttribute,context:context)
        try rejectKnownMaxModal(context,subrole:sub)
        let id = try strictString(e, kAXIdentifierAttribute,context:context)
        try rejectKnownMaxModal(context,identifier:id)
        let declared = try strictBool(e, kAXModalAttribute,context:context)
        try rejectKnownMaxModal(context,declared:declared)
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
        try require(env["GITHUB_ACTIONS"] == "true" && env["OOS_MAC496_NATIVE_ALLOW"] == nonce && request["source"] as? String == source, "No separate CI input approval")
        let root = canonical(own), expected = canonical(temp).appendingPathComponent("mac496-" + nonce)
        let exe = canonical(path), doc = canonical(document)
        try require(root.path == expected.path && inside(exe, root.appendingPathComponent("installed")) && inside(doc, root.appendingPathComponent("documents")), "Own canonical root differs")
        try require(request["context"] as? String == "writer","Only the frozen Writer context is executable")
        let expectedName = "Mac496 Writer.docx"
        try require(doc.lastPathComponent == expectedName && FileManager.default.fileExists(atPath: doc.path), "Wrong synthetic document")
        try require(running.executableURL.map { canonical($0.path) } == exe && running.bundleIdentifier == "org.openaec.office-studio", "Wrong process executable/bundle")
        try require(try sha(exe) == request["executableSha256"] as? String, "Actual MachO hash differs")
        try writerEndpointUnchanged(request,document:doc)
        return (running, root, exe)
    }
    static func writerEndpointUnchanged(_ request:[String:Any],document:URL? = nil) throws {
        if request["action"] as? String != "document-end" {return}
        guard let value=request["writerEndpoint"] as? [String:Any],let expected=value["fileSha256"] as? String,
              let path=request["document"] as? String else {throw C1InputError.blocked("Missing Writer endpoint file binding")}
        try require(request["context"] as? String == "writer" && value["sourceFixtureSha256"] as? String == "0ade183fe9fae3e871b0590996afba8338f02e7fa59d2cf1699a0857d688c6dd","Wrong Writer endpoint fixture")
        try require(try sha(document ?? canonical(path))==expected,"Writer endpoint document changed before input")
    }
    static func observedFocus(_ app:AXUIElement,passiveV2:Bool,stage:String) throws -> AXUIElement? {
        if !passiveV2 {return element(attribute(app,kAXFocusedUIElementAttribute))}
        let context=C1AXReadContext(phase:"inspect.v2."+stage+"-focus")
        var row:[String:Any]=["phase":context.phase,"startedUTCSeconds":Date().timeIntervalSince1970]
        currentPassiveFocusReceipt?[stage+"Read"]=row
        var value:CFTypeRef?
        let outcome=AXUIElementCopyAttributeValue(app,kAXFocusedUIElementAttribute as CFString,&value)
        let focus=element(value)
        row["completedUTCSeconds"]=Date().timeIntervalSince1970;row["rawValue"]=Int(outcome.rawValue);row["typeValid"]=focus != nil
        currentPassiveFocusReceipt?[stage+"Read"]=row
        if outcome != .success {throw C1AXReadFailure(error:outcome,attribute:kAXFocusedUIElementAttribute,context:context)}
        guard let focus else {throw C1InputError.blocked("V2 native focused element has wrong/missing type")}
        return focus
    }
    static func observe(_ request: [String: Any], phase:String = "observe", until:Double? = nil, expectedWindow:[String:Any]? = nil, passiveFocusedV2:Bool = false) throws -> Live {
        let (running, root, exe) = try initial(request)
        let app = AXUIElementCreateApplication(running.processIdentifier)
        AXUIElementSetMessagingTimeout(app, 0.05)
        if passiveFocusedV2 {
            try require(phase=="observe" && expectedWindow==nil && request["context"] as? String=="writer","V2 only in own passive Writer inspect")
            currentPassiveFocusReceipt=["contract":passiveV2,"helperPid":Int(getpid()),"ownerPid":running.processIdentifier,"noInputSent":true,"status":"STARTED"]
        }
        guard let all = windows(app), all.count == 1, let window = all.first,
              let focusedWindow = element(attribute(app, kAXFocusedWindowAttribute)), CFEqual(window, focusedWindow),
              let focus = try observedFocus(app,passiveV2:passiveFocusedV2,stage:"initial"), let bounds = frame(window),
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
        if passiveFocusedV2 {currentPassiveFocusReceipt?["ownerBirth"]=birth}
        // For Maximize, a failed tree read must not conceal a changed window.
        // Bind native identity/geometry before any retry-eligible traversal.
        if let expected=expectedWindow {
            try require(running.isActive && frontmost==running.processIdentifier && AXIsProcessTrusted() && CGPreflightPostEventAccess() && CGPreflightScreenCaptureAccess(),"Maximize focus/capability changed before traversal")
            let ownTitle=try strictString(window,kAXTitleAttribute,required:true,context:C1AXReadContext(phase:phase+".identity",nodeIndex:0,path:[]))
            let actual:[String:Any]=["pid":running.processIdentifier,"birth":birth,"executable":exe.path,"executableSha256":try sha(exe),
                "windowId":windowID,"windowTitle":ownTitle,"window":rectangle(bounds),"screen":rectangle(CGDisplayBounds(CGMainDisplayID()))]
            for key in ["pid","birth","executable","executableSha256","windowId","windowTitle","window","screen"] {
                guard let value=actual[key],let reference=expected[key] else {throw C1InputError.blocked("Missing pre-traversal Maximize identity")}
                try require(NSDictionary(dictionary:["v":value]).isEqual(NSDictionary(dictionary:["v":reference])),"Maximize identity/geometry changed before traversal: "+key)
            }
        }
        let originalDeadline = min(Date().addingTimeInterval(3),until.map {Date(timeIntervalSince1970:$0)} ?? .distantFuture)
        let deadline = passiveFocusedV2 ? min(originalDeadline,Date(timeIntervalSince1970:request["expires"] as? Double ?? 0)) : originalDeadline
        var queue: [(AXUIElement, Int?, Int,[Int])] = [(window, nil, 0,[])]
        var nodes: [[String: Any]] = []; var elements: [AXUIElement] = []
        var complete = true; var focusIndex: Int?
        while nodes.count < queue.count {
            if Date() >= deadline || nodes.count >= 12000 { complete = false; break }
            let index = nodes.count, (e, parent, depth,path) = queue[index]
            AXUIElementSetMessagingTimeout(e, 0.05)
            if depth > 48 || elements.contains(where: { CFEqual($0, e) }) { complete = false; break }
            elements.append(e)
            if CFEqual(e, focus) { focusIndex = index }
            var context=C1AXReadContext(phase:phase,nodeIndex:index,path:path)
            let observedRole = try strictString(e,kAXRoleAttribute,required:true,context:context);context.role=observedRole
            try rejectKnownMaxModal(context,role:observedRole)
            let observedSubrole = try strictString(e,kAXSubroleAttribute,context:context)
            try rejectKnownMaxModal(context,subrole:observedSubrole)
            let title:String,description:String,enabled:Bool,hidden:Bool
            if expectedWindow != nil {
                title=try strictString(e,kAXTitleAttribute,context:context);description=try strictString(e,kAXDescriptionAttribute,context:context)
                enabled=(try strictBool(e,kAXEnabledAttribute,context:context)) == true;hidden=(try strictBool(e,"AXHidden",context:context)) == true
            } else {
                title=string(e,kAXTitleAttribute);description=string(e,kAXDescriptionAttribute)
                enabled=attribute(e,kAXEnabledAttribute) as? Bool == true;hidden=attribute(e,"AXHidden") as? Bool == true
            }
            let observedIdentifier=try strictString(e,kAXIdentifierAttribute,context:context)
            try rejectKnownMaxModal(context,identifier:observedIdentifier)
            let declaredModal=try strictBool(e,kAXModalAttribute,context:context)
            try rejectKnownMaxModal(context,declared:declaredModal)
            var n: [String: Any] = ["index": index, "parent": parent.map { $0 as Any } ?? NSNull(),
                "role": observedRole, "subrole": observedSubrole,
                "title": title, "description": description,
                "identifier": observedIdentifier, "enabled": enabled,
                "hidden": hidden,
                "secure": observedSubrole == "AXSecureTextField",
                "modal": declaredModal == true, "discriminatorsComplete": true]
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
                queue.append(contentsOf: children.enumerated().map { ($0.element, Optional(index), depth+1,path+[$0.offset]) })
            } else if status != .attributeUnsupported && status != .noValue { throw C1AXReadFailure(error:status,attribute:kAXChildrenAttribute,context:context) }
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
        if passiveFocusedV2 {
            currentPassiveFocusReceipt?["deadlineUTCSeconds"]=deadline.timeIntervalSince1970
            currentPassiveFocusReceipt?["treeComplete"]=complete
            currentPassiveFocusReceipt?["focusIndex"]=focusIndex.map {$0 as Any} ?? NSNull()
            try require(complete && focusIndex != nil,"V2 incomplete current native focus mapping")
            let remaining=deadline.timeIntervalSinceNow
            try require(remaining>0,"V2 original AX/work deadline exhausted before final focus read")
            AXUIElementSetMessagingTimeout(app,Float(min(0.05,remaining)))
            guard let finalFocus=try observedFocus(app,passiveV2:true,stage:"final") else {throw C1InputError.blocked("No V2 final native focus")}
            let same=CFEqual(focus,finalFocus);currentPassiveFocusReceipt?["nativeCFEqual"]=same
            try require(Date()<deadline,"V2 original AX/work deadline exhausted after final focus read")
            try require(same,"V2 actual native focus changed during snapshot")
            currentPassiveFocusReceipt?["status"]="NATIVE_FINAL_FOCUS_CONFIRMED"
            guard let receipt=currentPassiveFocusReceipt else {throw C1InputError.blocked("Missing V2 native read receipt")}
            value["nativeFocusReadReceipt"]=receipt
        }
        value["at"] = Date().timeIntervalSince1970
        if passiveFocusedV2 {try require(Date()<deadline,"V2 original AX/work deadline exhausted before output")}
        return Live(value: value, elements: elements, app: app, window: window, focus: focus)
    }
    static func guardedPlan(_ request: [String: Any], _ live: Live, policy: URL, policySHA: String) throws -> [String: Any] {
        let payload = try JSONSerialization.data(withJSONObject:["request":request,"observation":live.value])
        let (data,code,_)=try PlannerTransport.run(payload,request:request,policy:policy,policySHA:policySHA)
        try require(data.count<8192 && code==0,"Pure planner rejected live state; see own transport receipt")
        let result = try json(data)
        guard result["allowed"] as? Bool == true, let plan = result["plan"] as? [String: Any] else { throw C1InputError.blocked("No exact input plan") }
        return plan
    }
    static func stillOwned(_ request: [String: Any], _ live: Live, preserveFocus: Bool) throws {
        try writerEndpointUnchanged(request)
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
    static func freshModals(_ window: AXUIElement, phase:String = "freshModals", deadline:Double? = nil) throws -> [AXUIElement] {
        let until = min(Date().addingTimeInterval(1.5),deadline.map {Date(timeIntervalSince1970:$0)} ?? .distantFuture)
        var queue: [(AXUIElement, Int,[Int])] = [(window, 0,[])], visited: [AXUIElement] = [], found: [AXUIElement] = []
        while visited.count < queue.count {
            try require(Date() < until && queue.count <= 12000, "Fresh modal tree timed out/truncated")
            let index=visited.count, (e, depth,path) = queue[index]
            AXUIElementSetMessagingTimeout(e, 0.05)
            try require(depth <= 48 && !visited.contains(where: { CFEqual($0, e) }), "Incomplete/cyclic fresh modal tree")
            visited.append(e)
            var context=C1AXReadContext(phase:phase,nodeIndex:index,path:path)
            let role=try strictString(e,kAXRoleAttribute,required:true,context:context);context.role=role
            if try isModal(e,context:context,knownRole:role) { found.append(e) }
            if let raw = try strictAttribute(e, kAXChildrenAttribute,context:context) {
                guard let children = raw as? [AXUIElement] else { throw C1InputError.blocked("Unreadable fresh children") }
                queue.append(contentsOf: children.enumerated().map { ($0.element, depth+1,path+[$0.offset]) })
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
            let targetKeys: [CGKeyCode] = [0, 1, 12, 51, 124, 125, 6, 55, 56, 58, 63]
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
                let exact: [(UInt16, [UInt16])] = [(51, []), (51, [58]), (125, [55]), (6, [55]), (6, [55, 56]), (1, [55]), (12, [55])]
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
            check["action"] = request["context"] as? String == "feedback" ? "type-feedback" : "backspace"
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
