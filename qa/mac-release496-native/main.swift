// Frozen C2 wrapper. No app launch, arbitrary keys, grants, setters or dispatcher.
import AppKit
import ApplicationServices
import CryptoKit
import Foundation
import Darwin

var ownSignalSources:[DispatchSourceSignal]=[]
func installOwnAbortRelease(_ request:[String:Any]) throws {
    guard let root=request["root"] as? String else {throw C1InputError.blocked("Missing abort root")}
    let directory=C1NativeInput.canonical(root).appendingPathComponent("guard")
    try C1NativeInput.require(C1NativeInput.canonical(directory.path).path==directory.path,"Abort evidence path not owned")
    try FileManager.default.createDirectory(at:directory,withIntermediateDirectories:true)
    for number in [SIGTERM,SIGINT] {
        signal(number,SIG_IGN)
        let source=DispatchSource.makeSignalSource(signal:number,queue:DispatchQueue.global(qos:.userInteractive))
        source.setEventHandler {
            let releases=C2DownLedger.shared.abort()
            let record:[String:Any]=["signal":number,"onlyOwnReleaseEventsPosted":releases,"osDeliveryOrPhysicalReleaseProven":false,"functionalPass":false]
            if let data=try? JSONSerialization.data(withJSONObject:record,options:.sortedKeys) {
                try? data.write(to:directory.appendingPathComponent("signal-abort-\(getpid()).json"),options:.withoutOverwriting)
            }
            _exit(128+number)
        }
        source.resume();ownSignalSources.append(source)
    }
}

func check(_ request: [String:Any], cleanup: Bool = false) throws {
    try C1NativeInput.require(request["approved"] as? Bool == true && request["allowInput"] as? Bool == true && request["source"] as? String == C1NativeInput.source, "Disabled/wrong C2 helper request")
    guard let nonce=request["nonce"] as? String, nonce.range(of:"^[a-f0-9]{32}$",options:.regularExpression) != nil,
          let root=request["root"] as? String, let temp=ProcessInfo.processInfo.environment["RUNNER_TEMP"] else { throw C1InputError.blocked("Missing own root") }
    let env=ProcessInfo.processInfo.environment
    try C1NativeInput.require(env["GITHUB_ACTIONS"]=="true" && env["OOS_MAC496_NATIVE_ALLOW"]==nonce, "No separate CI allocation")
    try C1NativeInput.require(C1NativeInput.canonical(root).path == C1NativeInput.canonical(temp).appendingPathComponent("mac496-"+nonce).path, "Wrong canonical own root")
    if !cleanup {
        let now=Date().timeIntervalSince1970
        guard let start=request["issued"] as? Double,let end=request["expires"] as? Double else { throw C1InputError.blocked("Missing helper time bounds") }
        try C1NativeInput.require(start.isFinite && end.isFinite && start<=now && now<end && end-start>0 && end-start<=3600,"Expired helper request")
    }
}
func identities() -> [[String:Any]] {
    NSWorkspace.shared.runningApplications.compactMap { app in
        guard app.bundleIdentifier=="org.openaec.office-studio",let exe=app.executableURL,let birth=app.launchDate else {return nil}
        return ["pid":app.processIdentifier,"birth":birth.timeIntervalSince1970,"executable":C1NativeInput.canonical(exe.path).path,"active":app.isActive]
    }
}
func cleanupIdentity(_ request:[String:Any]) throws -> [String:Any] {
    // Read-only ownership query may outlive input expiry so own cleanup stays possible.
    guard let pid=request["pid"] as? Int32, let expected=request["executable"] as? String,
          let root=request["root"] as? String else {throw C1InputError.blocked("No owned PID")}
    let exe=C1NativeInput.canonical(expected)
    try C1NativeInput.require(C1NativeInput.inside(exe,C1NativeInput.canonical(root).appendingPathComponent("installed")),"Cleanup path outside own install")
    guard let app=NSRunningApplication(processIdentifier:pid), !app.isTerminated else {return ["status":"not-running","pid":pid,"exitCodeObserved":false]}
    try C1NativeInput.require(app.bundleIdentifier=="org.openaec.office-studio" && app.executableURL.map {C1NativeInput.canonical($0.path)}==exe && app.launchDate?.timeIntervalSince1970==request["birth"] as? Double,"Cleanup PID identity changed")
    try C1NativeInput.require(try C1NativeInput.sha(exe)==request["executableSha256"] as? String,"Cleanup executable bytes changed")
    return ["status":"owned-running","pid":pid,"birth":app.launchDate!.timeIntervalSince1970,"executable":exe.path,"noInputSent":true]
}
// Every helper invocation performs at most one complete read-only preparation.
// Python may request another only with a typed pre-marker/no-action receipt.
func maxMarkerPresent(_ path:URL) throws -> Bool {
    var status=stat()
    let (result,code)=path.path.withCString {pointer -> (Int32,Int32) in
        let result=lstat(pointer,&status);return (result,errno)
    }
    if result == 0 {return true}
    if code == ENOENT {return false}
    throw C1InputError.blocked("Unreadable Maximize marker metadata, errno=\(code)")
}
final class MaxReadinessLedger {
    let deadline:Double
    let expected:[String:Any]
    let request:[String:Any]
    let marker:URL
    let directory:URL
    var sequence=0
    var state:[String:Any]
    init(_ request:[String:Any]) throws {
        guard let r=request["maxReadiness"] as? [String:Any],let expected=r["identity"] as? [String:Any],
              let attempt=r["attempt"] as? Int,(1...3).contains(attempt),
              let start=r["launchStartedUTCSeconds"] as? Double,let end=r["launchDeadlineUTCSeconds"] as? Double,
              let expiry=request["expires"] as? Double,let root=request["root"] as? String else {throw C1InputError.blocked("Missing original launch readiness scope")}
        try C1NativeInput.require(start.isFinite && end.isFinite && start<=Date().timeIntervalSince1970 && end>start && end-start<=45 && end<=expiry,"Invalid/extended original launch deadline")
        for key in ["pid","birth","executable","executableSha256","document","windowTitle"] {
            guard let value=expected[key],let other=request[key] else {throw C1InputError.blocked("Missing readiness identity: "+key)}
            try C1NativeInput.require(NSDictionary(dictionary:["v":value]).isEqual(NSDictionary(dictionary:["v":other])),"Readiness identity differs: "+key)
        }
        let identity="\(request["pid"]!)/\(request["birth"]!)"
        let id=SHA256.hash(data:Data(identity.utf8)).map {String(format:"%02x",$0)}.joined()
        let folder=C1NativeInput.canonical(root).appendingPathComponent("guard")
        try C1NativeInput.require(C1NativeInput.canonical(folder.path).path==folder.path,"Unknown Maximize marker path")
        let marker=folder.appendingPathComponent("maximize-"+id+".txt")
        let directory=folder.appendingPathComponent("max-readiness-"+id+"-"+String(attempt))
        let markerAlreadyPresent=try maxMarkerPresent(marker)
        try C1NativeInput.require(!markerAlreadyPresent,"Existing exclusive Maximize marker")
        // Duplicate preparation numbers are not a way to reset the three-call quota.
        let preparationAlreadyPresent=try maxMarkerPresent(directory)
        try C1NativeInput.require(!preparationAlreadyPresent,"Existing Maximize preparation number")
        try FileManager.default.createDirectory(at:directory,withIntermediateDirectories:false)
        try C1NativeInput.require(C1NativeInput.canonical(directory.path).path==directory.path,"Unknown Maximize ledger directory")
        self.marker=marker;self.directory=directory;self.deadline=end;self.expected=expected;self.request=request
        self.state=["identity":expected,"attempt":attempt,"launchStartedUTCSeconds":start,"launchDeadlineUTCSeconds":end,
            "phase":"maximize.pre.anchor","markerExistsBefore":false,"markerCreated":false,"markerPresent":false,
            "inputNotReached":true,"actionNotReached":true,"axPressCalled":false,"axPressResult":NSNull(),"ledgerDurable":true]
        try record("created")
    }
    func checkTime() throws {try C1NativeInput.require(Date().timeIntervalSince1970<deadline,"Original launch/work deadline exhausted")}
    func record(_ event:String) throws {
        sequence+=1;state["event"]=event;state["at"]=Date().timeIntervalSince1970
        do {
            state["markerPresent"]=try maxMarkerPresent(marker)
            try JSONSerialization.data(withJSONObject:state,options:[.sortedKeys]).write(to:directory.appendingPathComponent(String(format:"%03d.json",sequence)),options:.withoutOverwriting)
        } catch {state["ledgerDurable"]=false;throw error}
    }
    func phase(_ phase:String) throws {try checkTime();state["phase"]=phase;try record("phase")}
    func failure(_ error:Error) {
        state["error"]=String(describing:error)
        if let ax=error as? C1AXReadFailure {state["axReadFailure"]=ax.record}
        // No action follows a logging failure. The catch still returns the state.
        do {try record("failure")} catch {state["ledgerDurable"]=false;state["ledgerError"]=String(describing:error)}
    }
}
var currentMaxLedger:MaxReadinessLedger?

func maxAnchor(_ request:[String:Any]) throws {
    let (running,_,_)=try C1NativeInput.initial(request)
    try C1NativeInput.require(running.launchDate?.timeIntervalSince1970==request["birth"] as? Double && running.isActive && NSWorkspace.shared.frontmostApplication?.processIdentifier==running.processIdentifier,"Maximize owner/focus changed")
    try C1NativeInput.require(AXIsProcessTrusted() && CGPreflightPostEventAccess() && CGPreflightScreenCaptureAccess(),"Maximize capabilities unavailable; no grant")
    try C1NativeInput.require(CGEventSource.flagsState(.combinedSessionState).intersection([.maskCommand,.maskAlternate,.maskControl,.maskShift,.maskSecondaryFn]).isEmpty,"Held modifier blocks Maximize")
    let version=running.bundleURL.flatMap({Bundle(url:$0)})?.object(forInfoDictionaryKey:"CFBundleShortVersionString") as? String
    try C1NativeInput.require(version == "2026.49.6","Maximize version changed")
}
func controlContext(_ nodes:[[String:Any]],_ index:Int,_ phase:String) throws -> C1AXReadContext {
    var path:[Int]=[],current=index,visited:Set<Int>=[]
    while let parent=nodes[current]["parent"] as? Int {
        try C1NativeInput.require(parent>=0 && parent<nodes.count && visited.insert(current).inserted && path.count<48,"Invalid Maximize ancestry")
        let siblings=nodes.indices.filter {nodes[$0]["parent"] as? Int == parent}
        guard let ordinal=siblings.firstIndex(of:current) else {throw C1InputError.blocked("Missing Maximize ancestry")}
        path.insert(ordinal,at:0);current=parent
    }
    return C1AXReadContext(phase:phase,nodeIndex:index,path:path,role:nodes[index]["role"] as? String)
}
func prepareMaximize(_ request:[String:Any],_ ledger:MaxReadinessLedger) throws -> (C1NativeInput.Live,AXUIElement,C1AXReadContext) {
    try ledger.checkTime();try maxAnchor(request)
    try ledger.phase("maximize.pre.observe")
    let live=try C1NativeInput.observe(request,phase:"maximize.pre.observe",until:ledger.deadline,expectedWindow:ledger.expected)
    try ledger.checkTime()
    try C1NativeInput.require(live.value["treeComplete"] as? Bool == true && live.value["active"] as? Bool == true,"Complete active own tree required")
    for key in ["pid","birth","executable","executableSha256","windowId","windowTitle","window","screen"] {
        guard let value=live.value[key],let expected=ledger.expected[key] else {throw C1InputError.blocked("Missing Maximize window identity: "+key)}
        try C1NativeInput.require(NSDictionary(dictionary:["v":value]).isEqual(NSDictionary(dictionary:["v":expected])),"Maximize window/geometry identity changed: "+key)
    }
    try C1NativeInput.stillOwned(request,live,preserveFocus:false)
    try ledger.phase("maximize.pre.modals")
    try C1NativeInput.require(try C1NativeInput.freshModals(live.window,phase:"maximize.pre.modals",deadline:ledger.deadline).isEmpty,"Modal blocks Maximize")
    guard let nodes=live.value["nodes"] as? [[String:Any]] else {throw C1InputError.blocked("No Maximize tree")}
    let matches=nodes.enumerated().filter {_,n in n["role"] as? String=="AXButton" && [n["title"] as? String,n["description"] as? String].contains("Maximize") && n["enabled"] as? Bool==true && n["hidden"] as? Bool==false}
    try C1NativeInput.require(matches.count==1,"Unique native Maximize control required")
    try ledger.phase("maximize.pre.control")
    let index=matches[0].offset,target=live.elements[index],context=try controlContext(nodes,index,"maximize.pre.control")
    let role=try C1NativeInput.strictString(target,kAXRoleAttribute,required:true,context:context)
    let title=try C1NativeInput.strictString(target,kAXTitleAttribute,context:context),description=try C1NativeInput.strictString(target,kAXDescriptionAttribute,context:context)
    let enabled=try C1NativeInput.strictBool(target,kAXEnabledAttribute,context:context),hidden=try C1NativeInput.strictBool(target,"AXHidden",context:context)
    try C1NativeInput.require(role=="AXButton" && [title,description].contains("Maximize") && enabled==true && hidden != true,"Maximize target changed")
    try C1NativeInput.stillOwned(request,live,preserveFocus:false);try ledger.checkTime()
    return (live,target,context)
}
func maximizePreparedStep(_ request:[String:Any]) throws -> [String:Any] {
    let ledger=try MaxReadinessLedger(request);currentMaxLedger=ledger
    // Read-only preparation is structurally separate. No marker/action on error.
    let (live,target,preContext)=try prepareMaximize(request,ledger)
    try ledger.phase("maximize.marker")
    try Data("one native Maximize attempt".utf8).write(to:ledger.marker,options:.withoutOverwriting)
    ledger.state["markerCreated"]=true;try ledger.record("marker-created")
    try ledger.phase("maximize.finalChecks");try maxAnchor(request)
    var actions:CFArray?
    try C1NativeInput.stillOwned(request,live,preserveFocus:false)
    try C1NativeInput.require(try C1NativeInput.freshModals(live.window,phase:"maximize.finalChecks",deadline:ledger.deadline).isEmpty,"New modal blocks Maximize")
    var context=preContext;context.phase="maximize.finalChecks"
    let role=try C1NativeInput.strictString(target,kAXRoleAttribute,required:true,context:context)
    let title=try C1NativeInput.strictString(target,kAXTitleAttribute,context:context),description=try C1NativeInput.strictString(target,kAXDescriptionAttribute,context:context)
    try C1NativeInput.require(role=="AXButton" && [title,description].contains("Maximize") && (try C1NativeInput.strictBool(target,kAXEnabledAttribute,context:context))==true,"Maximize target changed")
    try C1NativeInput.stillOwned(request,live,preserveFocus:false)
    let namesOutcome=AXUIElementCopyActionNames(target,&actions);ledger.state["actionNamesReadResult"]=Int(namesOutcome.rawValue)
    if namesOutcome != .success {throw C1AXReadFailure(error:namesOutcome,attribute:"AXActionNames",context:context)}
    try C1NativeInput.require((actions as? [String] ?? []).contains(kAXPressAction),"No native Maximize action")
    try ledger.phase("maximize.press")
    ledger.state["inputNotReached"]=false;ledger.state["actionNotReached"]=false;ledger.state["axPressCalled"]=NSNull()
    try ledger.record("about-to-call-AXPress")
    try ledger.checkTime()
    let outcome=AXUIElementPerformAction(target,kAXPressAction as CFString)
    ledger.state["axPressCalled"]=true;ledger.state["axPressResult"]=Int(outcome.rawValue);try ledger.record("AXPress-returned")
    try C1NativeInput.require(outcome == .success,"Native Maximize rejected")
    try ledger.phase("maximize.post.observe")
    let after=try C1NativeInput.observe(request,phase:"maximize.post.observe",until:ledger.deadline).value
    try ledger.checkTime();try ledger.record("completed")
    return ["status":"maximize-attempted","before":live.value,"after":after,"noSizeSetter":true,"functionalPass":false,"maxReadiness":ledger.state]
}
// One synchronous helper operation per process; no persistent cross-inspect AX identity.
var currentPassiveFocusReceipt:[String:Any]?
var result:[String:Any]=[:];var exitCode:Int32=0
do {
    let args=CommandLine.arguments
    try C1NativeInput.require(args.count>=3,"Operation and explicit request file required")
    let operation=args[1],data=try Data(contentsOf:URL(fileURLWithPath:args[2])),request=try C1NativeInput.json(data)
    if let mode=request["passiveFocusContract"] {
        try C1NativeInput.require(operation=="inspect" && ["WRITER_PASSIVE_ALL_ORDINALS_V1",C1NativeInput.passiveV2].contains(mode as? String ?? ""),"Passive focus contract cannot authorize input or another operation")
    }
    try check(request,cleanup:["identity-cleanup","list-cleanup"].contains(operation))
    try installOwnAbortRelease(request)
    switch operation {
    case "capabilities":
        result=["status":"observed","accessibility":AXIsProcessTrusted(),"eventPosting":CGPreflightPostEventAccess(),"screenCapture":CGPreflightScreenCaptureAccess(),"noInputSent":true,"source":C1NativeInput.source]
    case "list": result=["status":"observed","apps":identities(),"noInputSent":true]
    case "list-cleanup": result=["status":"observed","apps":identities(),"noInputSent":true]
    case "identity-cleanup":result=try cleanupIdentity(request)
    case "inspect": result=try C1NativeInput.observe(request,passiveFocusedV2:request["passiveFocusContract"] as? String==C1NativeInput.passiveV2).value
    case "maximize-prepared-step":result=try maximizePreparedStep(request)
    case "planner-transport-preflight":
        try C1NativeInput.require(args.count==5 && request["syntheticTransportOnly"] as? Bool==true,"Explicit synthetic transport-only preflight required")
        let sample:[String:Any]=["request":["approved":false,"allowInput":false],"observation":[:],"syntheticTransportOnly":true,"inertPadding":String(repeating:"x",count:102904)]
        let payload=try JSONSerialization.data(withJSONObject:sample)
        let (data,code,record)=try PlannerTransport.run(payload,request:request,policy:URL(fileURLWithPath:args[3]),policySHA:args[4],synthetic:true)
        let denial=try C1NativeInput.json(data)
        try C1NativeInput.require(code==3 && denial["allowed"] as? Bool==false,"Synthetic disabled request must produce a denied plan")
        result=["status":"synthetic-transport-denial-only","functionalPass":false,"noNativeInput":true,"expectedDenial":denial,"transport":record]
    case "perform":
        try C1NativeInput.require(args.count==5,"Explicit frozen policy path/hash required")
        result=try C1NativeInput.perform(data,policy:URL(fileURLWithPath:args[3]),policySHA:args[4])
        if result["status"] as? String != "input-sent-not-functional-proof" {exitCode=3}
    default:throw C1InputError.blocked("Unsupported bounded C2 operation")
    }
} catch {
    result=["status":"blocked","error":String(describing:error),"functionalPass":false]
    if let receipt=currentPassiveFocusReceipt {result["nativeFocusReadReceipt"]=receipt}
    if let ax=error as? C1AXReadFailure {result["axReadFailure"]=ax.record}
    if let ledger=currentMaxLedger {
        // A read error cannot stand in for currently valid owner/capability guards.
        if error is C1AXReadFailure {
            do {try maxAnchor(ledger.request)} catch {ledger.state["readinessGuardFailure"]=String(describing:error)}
        }
        ledger.failure(error);result["maxReadiness"]=ledger.state
    }
    exitCode=3
}
do {let raw=try JSONSerialization.data(withJSONObject:result,options:[.sortedKeys]);print(String(data:raw,encoding:.utf8)!)}
catch {print("{\"status\":\"serialization-blocked\",\"functionalPass\":false}");exitCode=3}
exit(exitCode)
