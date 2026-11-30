import assert from 'node:assert/strict';
export function scopeGuard(s){
 assert(s.platform==='linux'&&s.githubActions==='true'&&s.runnerEnvironment==='github-hosted');
 assert(/^:\d+(?:\.0)?$/.test(s.display)&&s.display.replace(/\.0$/,'')===s.ownedDisplay,'Wrong X DISPLAY');
 assert(s.xvfbPid>0&&s.parentIsAncestor&&s.uidMatches&&s.authorityMatches,'Not our isolated Xvfb/authority');
}
export function byteGuard(expected,actual){assert(Buffer.isBuffer(actual)&&actual.equals(Buffer.from(expected,'utf8')),'Clipboard UTF8 readback mismatch');}
export function targetGuard(text,s){
 assert(s.focused&&s.documentHasFocus&&s.tag==='TEXTAREA'&&!s.readOnly&&!s.disabled,'Wrong native paste target');
 assert(s.requiredTitle===''&&s.sendDisabled,'Feedback must stay invalid');
 assert.equal(s.value,text,'Full native pasted Unicode source required');assert.equal(s.start,text.length);assert.equal(s.end,text.length);
}
export function cleanupGuard(s){assert(s.foreground&&s.ownedChild&&s.exited,'Owned foreground clipboard child not fully cleaned');}
