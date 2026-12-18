// Narrow hosted-fixture driver. No invocation occurs when this source is compiled.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
namespace Native435 {
 public static class Driver {
  [StructLayout(LayoutKind.Sequential)] public struct MouseInput { public int x,y; public uint data,flags,time; public UIntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] public struct KeyboardInput { public ushort vk,scan; public uint flags,time; public UIntPtr extra; }
  [StructLayout(LayoutKind.Explicit)] public struct InputUnion { [FieldOffset(0)] public MouseInput mouse; [FieldOffset(0)] public KeyboardInput keyboard; }
  [StructLayout(LayoutKind.Sequential)] public struct Input { public uint type; public InputUnion data; }
  [StructLayout(LayoutKind.Sequential)] struct Rect { public int l,t,r,b; }
  [StructLayout(LayoutKind.Sequential)] struct GuiInfo { public uint size,flags; public IntPtr active,focus,capture,menuOwner,moveSize,caret; public Rect caretRect; }
  delegate bool EnumCallback(IntPtr hwnd,IntPtr parameter);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumCallback callback,IntPtr parameter);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd,out uint pid);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
  [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr hwnd);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr hwnd,uint flag);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr hwnd,uint command);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowTextW(IntPtr hwnd,StringBuilder text,int count);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassNameW(IntPtr hwnd,StringBuilder text,int count);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hwnd,out Rect rect);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint thread,ref GuiInfo info);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
  [DllImport("user32.dll",SetLastError=true)] static extern uint SendInput(uint count,Input[] inputs,int size);
  public sealed class WindowObservation { public long hwnd,owner,root; public uint pid,thread; public bool visible,enabled,minimized,rectRead; public int left,top,right,bottom; public string caption,className; }
  public sealed class Observation { public int pid; public long[] visibleOwned,qualifiedTargets; public WindowObservation[] windows; public long hwnd,foreground,focusedRoot; public uint foregroundPid; public bool visible,enabled,minimized,guiInfoRead; }
  public sealed class Delivery { public string fixture; public int requested,inputSize,keyboardSize,unionOffset,extraOffset; public uint inserted,cleanupRequested,cleanupInserted; public int error; public long startTimestamp,endTimestamp,frequency; public Observation before,after; }
  public static bool DocumentCaption(string caption){return caption=="writer435.docx \u2014 Open Office Studio (Text)"||caption=="writer435.docx \u2022 \u2014 Open Office Studio (Text)";}
  public static long[] SelectCandidates(WindowObservation[] windows,int pid) {
   var selected=new List<long>();foreach(var w in windows)if(w.pid==(uint)pid&&w.hwnd>0&&w.thread>0&&w.owner==0&&w.root==w.hwnd&&w.visible&&w.enabled&&w.rectRead&&w.right>w.left&&w.bottom>w.top&&!String.IsNullOrEmpty(w.className)&&DocumentCaption(w.caption))selected.Add(w.hwnd);return selected.ToArray();
  }
  public static Observation Observe(int pid) {
   var rows=new List<WindowObservation>();bool truncated=false;EnumCallback callback=(h,p)=>{uint owner;uint thread=GetWindowThreadProcessId(h,out owner);if(owner==(uint)pid){if(rows.Count>=64){truncated=true;return true;}var title=new StringBuilder(512);var cls=new StringBuilder(256);GetWindowTextW(h,title,title.Capacity);GetClassNameW(h,cls,cls.Capacity);Rect rect;bool read=GetWindowRect(h,out rect);rows.Add(new WindowObservation{hwnd=h.ToInt64(),pid=owner,thread=thread,owner=GetWindow(h,4).ToInt64(),root=GetAncestor(h,2).ToInt64(),caption=title.ToString(),className=cls.ToString(),visible=IsWindowVisible(h),enabled=IsWindowEnabled(h),minimized=IsIconic(h),rectRead=read,left=rect.l,top=rect.t,right=rect.r,bottom=rect.b});}return true;};
   if(!EnumWindows(callback,IntPtr.Zero))throw new Exception("Window enumeration failed");GC.KeepAlive(callback);if(truncated)throw new Exception("Owned window inventory exceeded64 rows");
   var raw=rows.ToArray();var roots=new List<long>();foreach(var w in raw)if(w.visible)roots.Add(w.hwnd);var candidates=SelectCandidates(raw,pid);var o=new Observation{pid=pid,visibleOwned=roots.ToArray(),qualifiedTargets=candidates,windows=raw};
   if(candidates.Length==1){var h=new IntPtr(candidates[0]);o.hwnd=h.ToInt64();o.visible=IsWindowVisible(h);o.enabled=IsWindowEnabled(h);o.minimized=IsIconic(h);uint owner;uint thread=GetWindowThreadProcessId(h,out owner);var g=new GuiInfo{size=(uint)Marshal.SizeOf(typeof(GuiInfo))};o.guiInfoRead=GetGUIThreadInfo(thread,ref g);if(o.guiInfoRead&&g.focus!=IntPtr.Zero)o.focusedRoot=GetAncestor(g.focus,2).ToInt64();}
   var fg=GetForegroundWindow();o.foreground=fg.ToInt64();GetWindowThreadProcessId(fg,out o.foregroundPid);return o;
  }
  static void RequireOwned(Observation o,long expected,bool focus) {
   if(o.qualifiedTargets.Length!=1||o.hwnd==0||(expected!=0&&o.hwnd!=expected)||!o.visible||!o.enabled||o.minimized)throw new Exception("Unique qualified document root required");
   if(focus&&(o.foreground!=o.hwnd||o.foregroundPid!=(uint)o.pid||!o.guiInfoRead||o.focusedRoot!=o.hwnd))throw new Exception("Owned native foreground/focus fence failed");
  }
  public static void CheckWindow(Observation window,long expected,bool focus) {
   RequireOwned(window,expected,focus);
  }
  [StructLayout(LayoutKind.Sequential)] public struct Point {public int x,y;}
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h,out Rect rect);
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h,ref Point point);
  [DllImport("user32.dll")] static extern IntPtr WindowFromPhysicalPoint(Point point);
  [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool SetPhysicalCursorPos(int x,int y);
  [DllImport("user32.dll")] static extern bool GetPhysicalCursorPos(out Point point);
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int index);
  [DllImport("user32.dll",SetLastError=true)] static extern bool SetWindowPos(IntPtr hwnd,IntPtr insertAfter,int x,int y,int width,int height,uint flags);
  const uint NoSize=1,NoMove=2,NoActivate=16,NoOwnerOrder=512;
  public sealed class Activation {
   public bool orderAccepted;
   public int orderError;
   public uint orderFlags;
   public long orderTarget;
   public int x,y,width,height,clientWidth,clientHeight;
   public uint dpi,inserted,cleanupInserted;
   public Point screen,cursor;
   public long hitRoot,secondRoot;
  }
  public static void ValidatePoint(Activation a,long hwnd) {
   if(a.dpi!=96||a.width!=a.clientWidth||a.height!=a.clientHeight||a.x<0||a.y<0||a.x>=a.width||a.y>=a.height||hwnd<=0||a.hitRoot!=hwnd)
    throw new Exception("Unqualified client point or obscured window");
  }
  public static void Click(Activation a,int pid,long hwnd) {
   var h=new IntPtr(hwnd); Rect rect;
   RequireOwned(Observe(pid),hwnd,false);
   a.orderTarget=hwnd;
   a.orderFlags=NoSize|NoMove|NoActivate|NoOwnerOrder;
   // HWND_TOP in the normal window band. Never make a window topmost.
   a.orderAccepted=SetWindowPos(h,IntPtr.Zero,0,0,0,0,a.orderFlags);
   if(!a.orderAccepted){a.orderError=Marshal.GetLastWin32Error();throw new Exception("Document window ordering denied");}
   RequireOwned(Observe(pid),hwnd,false);
   if(GetSystemMetrics(23)!=0||IntPtr.Size!=8||Marshal.SizeOf(typeof(Input))!=40||!GetClientRect(h,out rect))
    throw new Exception("Expected x64, standard buttons and readable client");
   a.clientWidth=rect.r-rect.l;a.clientHeight=rect.b-rect.t;a.dpi=GetDpiForWindow(h);
   a.screen=new Point{x=a.x,y=a.y};
   if(!ClientToScreen(h,ref a.screen)) throw new Exception("No screen mapping");
   a.hitRoot=GetAncestor(WindowFromPhysicalPoint(a.screen),2).ToInt64();
   ValidatePoint(a,hwnd);
   RequireOwned(Observe(pid),hwnd,false);
   if(!SetPhysicalCursorPos(a.screen.x,a.screen.y)||!GetPhysicalCursorPos(out a.cursor)||a.cursor.x!=a.screen.x||a.cursor.y!=a.screen.y)
    throw new Exception("Physical pointer mismatch");
   var inputs=new Input[2];inputs[0].data.mouse.flags=2;inputs[1].data.mouse.flags=4;
   RequireOwned(Observe(pid),hwnd,false);
   var p=new Point{x=a.x,y=a.y};
   if(!ClientToScreen(h,ref p)||p.x!=a.screen.x||p.y!=a.screen.y||Pressed().Length!=0)
    throw new Exception("Target moved or input active");
   a.secondRoot=GetAncestor(WindowFromPhysicalPoint(p),2).ToInt64();
   if(a.secondRoot!=hwnd||!GetPhysicalCursorPos(out a.cursor)||a.cursor.x!=p.x||a.cursor.y!=p.y)
    throw new Exception("Physical hit test changed");
   a.inserted=SendInput(2,inputs,40);
   if(a.inserted==1)a.cleanupInserted=SendInput(1,new Input[]{inputs[1]},40);
   if(a.inserted!=2)throw new Exception("Incomplete click; no replay");
  }
  static Input Key(ushort vk,ushort scan,uint flags){return new Input{type=1,data=new InputUnion{keyboard=new KeyboardInput{vk=vk,scan=scan,flags=flags}}};}
  // Pure builder used by both the real sender and the no-UI layout regression.
  public static Input[] Build(string fixture) {
   if(fixture!="preflight"&&fixture!="canonical")throw new Exception("No arbitrary input fixture");
   string prefix=fixture=="canonical"?"CONTROL: ":"PREFLIGHT 435";var inputs=new List<Input>();
   foreach(char c in prefix){inputs.Add(Key(0,c,4));inputs.Add(Key(0,c,6));}
   if(fixture=="canonical"){inputs.Add(Key(0x11,0,0));inputs.Add(Key(0x56,0,0));inputs.Add(Key(0x56,0,2));inputs.Add(Key(0x11,0,2));}
   return inputs.ToArray();
  }
  public static int[] Pressed(){var down=new List<int>();for(int key=1;key<255;key++)if((GetAsyncKeyState(key)&0x8000)!=0)down.Add(key);return down.ToArray();}
  public static Input[] OwnReleases(Input[] inputs,uint inserted) {
   if(inserted>inputs.Length)throw new Exception("Invalid inserted count");var pending=new List<Input>();
   for(int i=0;i<inserted;i++){var key=inputs[i].data.keyboard;int at=pending.FindIndex(x=>x.data.keyboard.vk==key.vk&&x.data.keyboard.scan==key.scan);if((key.flags&2)!=0){if(at>=0)pending.RemoveAt(at);}else if(at<0)pending.Add(inputs[i]);}
   pending.Reverse();return pending.ConvertAll(x=>Key(x.data.keyboard.vk,x.data.keyboard.scan,x.data.keyboard.flags|2)).ToArray();
  }
  public static Delivery SendFixed(int pid,long hwnd,string fixture) {
   if(IntPtr.Size!=8||Marshal.SizeOf(typeof(Input))!=40)throw new Exception("Expected x64 INPUT ABI");
   var inputs=Build(fixture);var r=new Delivery{fixture=fixture,requested=inputs.Length,before=Observe(pid),frequency=Stopwatch.Frequency,inputSize=Marshal.SizeOf(typeof(Input)),keyboardSize=Marshal.SizeOf(typeof(KeyboardInput)),unionOffset=Marshal.OffsetOf(typeof(Input),"data").ToInt32(),extraOffset=Marshal.OffsetOf(typeof(KeyboardInput),"extra").ToInt32()};RequireOwned(r.before,hwnd,true);
   if(r.keyboardSize!=24||r.unionOffset!=8||r.extraOffset!=16)throw new Exception("Unexpected KEYBDINPUT union layout");
   if(Pressed().Length!=0)throw new Exception("Unexpected pressed input; no reset of foreign keys");
   r.startTimestamp=Stopwatch.GetTimestamp();r.inserted=SendInput((uint)inputs.Length,inputs,Marshal.SizeOf(typeof(Input)));r.error=Marshal.GetLastWin32Error();r.endTimestamp=Stopwatch.GetTimestamp();
   if(r.inserted!=inputs.Length&&r.inserted>0) {var release=OwnReleases(inputs,r.inserted);r.cleanupRequested=(uint)release.Length;if(release.Length>0)r.cleanupInserted=SendInput((uint)release.Length,release,Marshal.SizeOf(typeof(Input)));}
   r.after=Observe(pid);return r;
  }
 }
}
