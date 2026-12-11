/** Actual shortcut matcher; pure adapter packets, no browser/clipboard execution. */
import {expect,it} from 'vitest';
import {past} from '../../src/lint/sneltoetsen';
import {macPlainPacket} from './mac-input.mjs';
it('functional Mac packet hits the real Writer plain-intent modifier matcher',()=>{
  const packet=macPlainPacket('rawKeyDown');
  const e={key:packet.key,code:packet.code,ctrlKey:Boolean(packet.modifiers&2),metaKey:Boolean(packet.modifiers&4),shiftKey:Boolean(packet.modifiers&8),altKey:Boolean(packet.modifiers&1)};
  expect(past('Ctrl+Shift+V',e)).toBe(true);expect(past('Ctrl+V',e)).toBe(false);
});
it('native Option chord is explicitly not the Writer intent setter',()=>{
  expect(past('Ctrl+Shift+V',{key:'V',code:'KeyV',ctrlKey:false,metaKey:true,shiftKey:true,altKey:true})).toBe(false);
});
it('ordinary Mac paste retains its real matcher and does not arm plain intent',()=>{
  const e={key:'v',code:'KeyV',ctrlKey:false,metaKey:true,shiftKey:false,altKey:false};expect(past('Ctrl+V',e)).toBe(true);expect(past('Ctrl+Shift+V',e)).toBe(false);
});
