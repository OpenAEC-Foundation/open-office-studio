// One pinned pure Python child. No AX, app start, input, grants or generic executor.
import Foundation
import Darwin

final class PlannerCompletion: @unchecked Sendable {
    private let lock=NSLock()
    private var value:Double?
    func finished(){lock.lock();value=ProcessInfo.processInfo.systemUptime;lock.unlock()}
    func observed()->Double? {lock.lock();defer{lock.unlock()};return value}
}

enum PlannerTransport {
    static let stdoutLimit=8191,stderrLimit=8191,seconds=5.0
    static func exclusive(_ path:URL) throws -> FileHandle {
        let fd=Darwin.open(path.path,O_WRONLY|O_CREAT|O_EXCL|O_NOFOLLOW,mode_t(0o600))
        try C1NativeInput.require(fd>=0,"Exclusive own planner output unavailable")
        return FileHandle(fileDescriptor:fd,closeOnDealloc:true)
    }
    static func size(_ path:URL) throws -> Int {
        let attrs=try FileManager.default.attributesOfItem(atPath:path.path)
        try C1NativeInput.require(attrs[.type] as? FileAttributeType == .typeRegular,"Planner output is not a regular file")
        guard let n=attrs[.size] as? NSNumber else {throw C1InputError.blocked("No planner output size")}
        return n.intValue
    }
    static func role(_ request:[String:Any]) throws -> URL {
        let env=ProcessInfo.processInfo.environment
        guard let path=request["plannerExecutable"] as? String,let h=request["plannerExecutableSha256"] as? String,
              let version=request["plannerVersion"] as? String,let expected=env["OOS_PLANNER_PYTHON_PATH"] else {throw C1InputError.blocked("No pinned planner role")}
        let exe=C1NativeInput.canonical(path)
        try C1NativeInput.require(path.hasPrefix("/") && exe==C1NativeInput.canonical(expected),"Planner is not the bound setup-python role")
        try C1NativeInput.require(h.range(of:"^[a-f0-9]{64}$",options:.regularExpression) != nil && h==env["OOS_PLANNER_PYTHON_SHA256"] && (try C1NativeInput.sha(exe))==h,"Planner executable bytes changed")
        try C1NativeInput.require(version.range(of:"^3\\.12\\.[0-9]+$",options:.regularExpression) != nil && version==env["OOS_PLANNER_PYTHON_VERSION"],"Planner version role differs")
        return exe
    }
    static func run(_ payload:Data,request:[String:Any],policy:URL,policySHA:String,synthetic:Bool=false) throws -> (Data,Int32,[String:Any]) {
        try C1NativeInput.require(payload.count<=8*1024*1024,"Oversized live state")
        try C1NativeInput.require(try C1NativeInput.sha(policy)==policySHA,"Planner source hash differs")
        let exe=try role(request)
        guard let root=request["root"] as? String else {throw C1InputError.blocked("Missing own planner root")}
        let own=C1NativeInput.canonical(root),folder=own.appendingPathComponent("guard")
        try C1NativeInput.require(C1NativeInput.canonical(folder.path).path==folder.path && C1NativeInput.inside(folder,own),"Planner directory not owned")
        try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:true)
        let stem=UUID().uuidString,base=folder.appendingPathComponent(stem)
        let inputURL=base.appendingPathExtension("input.json"),outURL=base.appendingPathExtension("stdout"),errURL=base.appendingPathExtension("stderr"),recordURL=base.appendingPathExtension("transport.json")
        try payload.write(to:inputURL,options:.withoutOverwriting)
        let input=try FileHandle(forReadingFrom:inputURL),output=try exclusive(outURL),errors=try exclusive(errURL)
        defer {try? input.close();try? output.close();try? errors.close()}
        let child=Process(),completion=PlannerCompletion()
        child.executableURL=exe;child.arguments=["-I","-S",policy.path]
        child.environment=["PATH":"/usr/bin:/bin","LANG":"en_US.UTF-8","PYTHONNOUSERSITE":"1","PYTHONDONTWRITEBYTECODE":"1"]
        child.standardInput=input;child.standardOutput=output;child.standardError=errors
        child.terminationHandler={_ in completion.finished()}
        let wall=Date().timeIntervalSince1970,start=ProcessInfo.processInfo.systemUptime,deadline=start+seconds
        var failure:String?,exitAt:Double?,started=false,forced=false
        do {
            try child.run();started=true
            while true {
                let now=ProcessInfo.processInfo.systemUptime
                if now>=deadline {failure="Own pure planner timeout; no input sent";break}
                if try size(outURL)>stdoutLimit || size(errURL)>stderrLimit {failure="Own pure planner output limit; no input sent";break}
                if !child.isRunning {exitAt=now;break}
                Thread.sleep(forTimeInterval:min(0.01,deadline-now))
            }
        } catch {failure=String(describing:error)}
        if started && child.isRunning {
            forced=true;child.terminate()
            let stop=ProcessInfo.processInfo.systemUptime+0.5
            while child.isRunning && ProcessInfo.processInfo.systemUptime<stop {Thread.sleep(forTimeInterval:0.01)}
            if child.isRunning {
                _=Darwin.kill(child.processIdentifier,SIGKILL)
                let killed=ProcessInfo.processInfo.systemUptime+0.5
                while child.isRunning && ProcessInfo.processInfo.systemUptime<killed {Thread.sleep(forTimeInterval:0.01)}
            }
        }
        let stopped = !started || !child.isRunning
        try? input.close();try? output.close();try? errors.close()
        var record:[String:Any]=["source":C1NativeInput.source,"syntheticTransportOnly":synthetic,"functionalPass":false,
            "executable":exe.path,"executableSha256":request["plannerExecutableSha256"]!,"version":request["plannerVersion"]!,
            "policySha256":policySHA,"payloadSha256":try C1NativeInput.sha(inputURL),"payloadBytes":payload.count,
            "startedUTCSeconds":wall,"startedUptime":start,"deadlineUptime":deadline,"maximumSeconds":seconds,
            "childStarted":started,"childPid":started ? child.processIdentifier : 0,"exitObservedUptime":exitAt.map{$0 as Any} ?? NSNull(),
            "callbackObservedUptime":completion.observed().map{$0 as Any} ?? NSNull(),"ownChildStopped":stopped,"forcedOwnChildStop":forced,
            "outerGroupDrainRequired":true,"outerGroupDrainObservedHere":false,
            "stdoutPath":outURL.path,"stderrPath":errURL.path,
            "limits":["Own child exit is observed directly; callback timing is diagnostic, not a substitute for exit.","Outer Commands supervisor must additionally prove its own group drained; no descendant-group claim from this receipt."]]
        if let failure {record["error"]=failure}
        if stopped {
            record["exitCode"] = started ? child.terminationStatus as Any : NSNull()
            record["stdoutBytes"]=try size(outURL);record["stderrBytes"]=try size(errURL)
            record["stdoutSha256"]=try C1NativeInput.sha(outURL);record["stderrSha256"]=try C1NativeInput.sha(errURL)
        } else {record["error"]="Own planner child did not drain; no input or stable output claim"}
        let raw=try JSONSerialization.data(withJSONObject:record,options:.sortedKeys)
        try raw.write(to:recordURL,options:.withoutOverwriting)
        try C1NativeInput.require(stopped && failure==nil && exitAt != nil,"Pure planner blocked; see own transport receipt "+stem)
        try C1NativeInput.require(try size(outURL)<=stdoutLimit && size(errURL)<=stderrLimit,"Pure planner output exceeded bounds")
        return (try Data(contentsOf:outURL),child.terminationStatus,record)
    }
}
