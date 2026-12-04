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
func maximize(_ request:[String:Any]) throws -> [String:Any] {
    let live=try C1NativeInput.observe(request)
    try C1NativeInput.require(live.value["treeComplete"] as? Bool == true && live.value["active"] as? Bool == true && AXIsProcessTrusted(),"Complete active own tree required")
    try C1NativeInput.require(try C1NativeInput.freshModals(live.window).isEmpty,"Modal blocks Maximize")
    guard let nodes=live.value["nodes"] as? [[String:Any]],let root=request["root"] as? String else {throw C1InputError.blocked("No Maximize context")}
    let matches=nodes.enumerated().filter {_,n in n["role"] as? String=="AXButton" && [n["title"] as? String,n["description"] as? String].contains("Maximize") && n["enabled"] as? Bool==true && n["hidden"] as? Bool==false}
    try C1NativeInput.require(matches.count==1,"Unique native Maximize control required")
    let target=live.elements[matches[0].offset]
    let identity="\(request["pid"]!)/\(request["birth"]!)"
    let id=SHA256.hash(data:Data(identity.utf8)).map {String(format:"%02x",$0)}.joined()
    let folder=C1NativeInput.canonical(root).appendingPathComponent("guard")
    try C1NativeInput.require(C1NativeInput.canonical(folder.path).path==folder.path,"Unknown Maximize marker path")
    try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:true)
    try Data("one native Maximize attempt".utf8).write(to:folder.appendingPathComponent("maximize-"+id+".txt"),options:.withoutOverwriting)
    var actions:CFArray?
    try C1NativeInput.stillOwned(request,live,preserveFocus:false)
    try C1NativeInput.require(CGEventSource.flagsState(.combinedSessionState).intersection([.maskCommand,.maskAlternate,.maskControl,.maskShift,.maskSecondaryFn]).isEmpty,"Held modifier blocks Maximize")
    try C1NativeInput.require(try C1NativeInput.freshModals(live.window).isEmpty,"New modal blocks Maximize")
    let role=try C1NativeInput.strictString(target,kAXRoleAttribute,required:true)
    let title=try C1NativeInput.strictString(target,kAXTitleAttribute),description=try C1NativeInput.strictString(target,kAXDescriptionAttribute)
    try C1NativeInput.require(role=="AXButton" && [title,description].contains("Maximize") && (try C1NativeInput.strictBool(target,kAXEnabledAttribute))==true,"Maximize target changed")
    try C1NativeInput.stillOwned(request,live,preserveFocus:false)
    try C1NativeInput.require(AXUIElementCopyActionNames(target,&actions) == .success && (actions as? [String] ?? []).contains(kAXPressAction),"No native Maximize action")
    try C1NativeInput.require(AXUIElementPerformAction(target,kAXPressAction as CFString) == .success,"Native Maximize rejected")
    return ["status":"maximize-attempted","before":live.value,"after":try C1NativeInput.observe(request).value,"noSizeSetter":true,"functionalPass":false]
}
var result:[String:Any]=[:];var exitCode:Int32=0
do {
    let args=CommandLine.arguments
    try C1NativeInput.require(args.count>=3,"Operation and explicit request file required")
    let operation=args[1],data=try Data(contentsOf:URL(fileURLWithPath:args[2])),request=try C1NativeInput.json(data)
    try check(request,cleanup:["identity-cleanup","list-cleanup"].contains(operation))
    try installOwnAbortRelease(request)
    switch operation {
    case "capabilities":
        result=["status":"observed","accessibility":AXIsProcessTrusted(),"eventPosting":CGPreflightPostEventAccess(),"screenCapture":CGPreflightScreenCaptureAccess(),"noInputSent":true,"source":C1NativeInput.source]
    case "list": result=["status":"observed","apps":identities(),"noInputSent":true]
    case "list-cleanup": result=["status":"observed","apps":identities(),"noInputSent":true]
    case "identity-cleanup":result=try cleanupIdentity(request)
    case "inspect": result=try C1NativeInput.observe(request).value
    case "maximize-once":result=try maximize(request)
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
} catch {result=["status":"blocked","error":String(describing:error),"functionalPass":false];exitCode=3}
do {let raw=try JSONSerialization.data(withJSONObject:result,options:[.sortedKeys]);print(String(data:raw,encoding:.utf8)!)}
catch {print("{\"status\":\"serialization-blocked\",\"functionalPass\":false}");exitCode=3}
exit(exitCode)
