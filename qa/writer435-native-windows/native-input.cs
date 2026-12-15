// Narrow hosted-fixture driver. No invocation occurs when this source is compiled.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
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
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint thread,ref GuiInfo info);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr hwnd,int command);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
  [DllImport("user32.dll",SetLastError=true)] static extern uint SendInput(uint count,Input[] inputs,int size);
  public sealed class Observation { public int pid; public long[] visibleOwned; public long hwnd,foreground,focusedRoot; public uint foregroundPid; public bool visible,enabled,minimized,guiInfoRead; }
  public sealed class Preparation { public Observation before,after; public bool restored,foregroundRequested,foregroundAccepted; }
  public sealed class Delivery { public string fixture; public int requested,inputSize,keyboardSize,unionOffset,extraOffset; public uint inserted,cleanupRequested,cleanupInserted; public int error; public long startTimestamp,endTimestamp,frequency; public Observation before,after; }
  public static Observation Observe(int pid) {
   var roots=new List<long>(); EnumCallback callback=(h,p)=>{uint owner;GetWindowThreadProcessId(h,out owner);if(owner==(uint)pid&&IsWindowVisible(h))roots.Add(h.ToInt64());return true;};
   if(!EnumWindows(callback,IntPtr.Zero))throw new Exception("Window enumeration failed");GC.KeepAlive(callback);
   var o=new Observation{pid=pid,visibleOwned=roots.ToArray()};
   if(roots.Count==1){var h=new IntPtr(roots[0]);o.hwnd=h.ToInt64();o.visible=IsWindowVisible(h);o.enabled=IsWindowEnabled(h);o.minimized=IsIconic(h);uint owner;uint thread=GetWindowThreadProcessId(h,out owner);var g=new GuiInfo{size=(uint)Marshal.SizeOf(typeof(GuiInfo))};o.guiInfoRead=GetGUIThreadInfo(thread,ref g);if(o.guiInfoRead&&g.focus!=IntPtr.Zero)o.focusedRoot=GetAncestor(g.focus,2).ToInt64();}
   var fg=GetForegroundWindow();o.foreground=fg.ToInt64();GetWindowThreadProcessId(fg,out o.foregroundPid);return o;
  }
  static void RequireOwned(Observation o,long expected,bool focus) {
   if(o.visibleOwned.Length!=1||o.hwnd==0||(expected!=0&&o.hwnd!=expected)||!o.visible||!o.enabled||o.minimized)throw new Exception("Unique visible enabled owned window required");
   if(focus&&(o.foreground!=o.hwnd||o.foregroundPid!=(uint)o.pid||!o.guiInfoRead||o.focusedRoot!=o.hwnd))throw new Exception("Owned native foreground/focus fence failed");
  }
  public static Preparation Prepare(int pid) {
   var r=new Preparation{before=Observe(pid)};
   if(r.before.visibleOwned.Length!=1||!r.before.enabled)throw new Exception("Unique enabled owned window required before activation");
   var h=new IntPtr(r.before.hwnd);if(r.before.minimized){ShowWindow(h,9);r.restored=true;}
   if(GetForegroundWindow()!=h){r.foregroundRequested=true;r.foregroundAccepted=SetForegroundWindow(h);if(!r.foregroundAccepted)throw new Exception("Windows denied foreground activation; no fallback");}
   r.after=Observe(pid);RequireOwned(r.after,r.before.hwnd,true);return r;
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
