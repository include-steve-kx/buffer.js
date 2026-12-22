import test from 'node:test';
import assert from 'node:assert/strict';
import { LoginScreen, loginLayout } from '../computer/login.js';
import { Buffer } from '../src/index.js';
import { ComputerUI } from '../computer/text-ui.js';
import { themes } from '../src/themes.js';

test('login return collapses to the screensaver without authenticating and clears sensitive fields', async () => {
  const login = new LoginScreen(); login.open(0); login.tick(260);
  login.password = 'transient'; login.showPassword = true; login.error = 'old error';
  assert.equal(login.cancel(300), true); assert.equal(login.state, 'returning');
  assert.equal(login.password, ''); assert.equal(login.showPassword, false); assert.equal(login.error, '');
  assert.equal(login.visibility(400), .5); login.tick(500);
  assert.equal(login.state, 'screensaver'); assert.equal(login.active, false);
  assert.equal(await login.submit(), false); assert.equal(login.cancel(510), false);
  login.open(600); login.tick(600, true); assert.equal(login.state, 'ready'); login.dispose();
});

test('login return reverses partial expansion without a visible size jump and supports reduced motion', () => {
  const login = new LoginScreen(); login.open(0);
  assert.equal(login.visibility(130), .5); login.cancel(130);
  assert.equal(login.visibility(130), .5); assert.equal(login.visibility(180), .25);
  login.tick(230); assert.equal(login.state, 'screensaver');
  login.open(500); login.tick(500, true); login.cancel(501); login.tick(501, true);
  assert.equal(login.state, 'screensaver'); login.dispose();
});

test('login return invalidates pending verification so a late success cannot open the desktop', async () => {
  let finish;
  const login = new LoginScreen({ username: 'admin', hasPassword: true, verify: () => new Promise(resolve => { finish = resolve; }) });
  login.open(0); login.tick(260); await login.submit(); login.tick(260, true); login.password = 'temporary';
  const pending = login.submit(); assert.equal(login.state, 'checking'); assert.equal(login.visibility(300), 1);
  login.cancel(300); login.tick(500); finish(true);
  assert.equal(await pending, false); assert.equal(login.state, 'screensaver'); assert.equal(login.password, ''); login.dispose();
});

test('login return arrow and submit fit the narrowest supported form without overlapping', () => {
  for (const cols of [22, 25, 27, 80]) for (const hasPassword of [false, true]) {
    const login = new LoginScreen({ username: 'admin', hasPassword }), buffer = new Buffer(cols, 30), ui = new ComputerUI(buffer);
    ui.begin(themes.blue, null); login.open(0); login.tick(260); login.paint(ui, 260, () => {});
    const back = ui.controls().find(region => region.id === 'login-back'), enter = ui.controls().find(region => region.id === 'login-submit');
    assert.ok(back.loginBack); assert.ok(back.hoverOnly); assert.ok(back.x + back.width <= enter.x);
    assert.ok(enter.x + enter.width < cols); assert.equal(back.y, enter.y);
    assert.match(buffer.text(), /ESC/); login.dispose(); buffer.dispose();
  }
});


test('password expansion preserves the avatar position, gates input and respects reduced motion', async () => {
  let now=260,calls=0;
  const login=new LoginScreen({username:'admin',hasPassword:true,verify:async()=>{calls++;return true;}},{now:()=>now});
  const buffer=new Buffer(80,40),ui=new ComputerUI(buffer);buffer.cellAspect=.45;
  const paint=()=>{ui.begin(themes.blue,null);login.paint(ui,now,()=>{});return ui.controls().find(r=>r.id==='login-user');};
  login.open(0);login.tick(now);const before=paint();
  assert.equal(await login.submit(),false);assert.equal(calls,0);assert.equal(login.animating,true);
  now+=90;login.tick(now);assert.ok(login.passwordReveal>0&&login.passwordReveal<1);paint();assert.equal(ui.controls().some(r=>r.input),false);
  assert.equal(await login.submit(),false);assert.equal(calls,0);
  login.tick(now,true);const after=paint();assert.deepEqual([after.x,after.y],[before.x,before.y]);
  assert.equal(login.passwordReveal,1);assert.equal(login.animating,false);assert.ok(ui.controls().some(r=>r.id==='login-password'));
  login.password='fixture';assert.equal(await login.submit(),true);assert.equal(calls,1);
  login.open(now+1);assert.equal(login.passwordExpanded,false);assert.equal(login.passwordReveal,0);assert.equal(login.password,'');
  login.dispose();buffer.dispose();
});

test('account icon halves its previous side within one grid cell', () => {
  for(const aspect of [.28,.45,.65]) {
    const layout=loginLayout(80,40,false,0,{aspect});
    assert.equal(layout.avatarHeight,4);
    assert.ok(Math.abs(layout.avatarHeight-7/2)<=.5);
    assert.ok(Math.abs(layout.avatarWidth*aspect-7/2)<=.5+aspect/2);
  }
});

test('avatar stays approximately square across cell proportions and short/narrow layouts', () => {
  for(const cols of [22,27,80])for(const rows of [14,26,40])for(const aspect of [.28,.45,.65]){
    const buffer=new Buffer(cols,rows),ui=new ComputerUI(buffer),login=new LoginScreen({username:'admin',hasPassword:true});buffer.cellAspect=aspect;
    ui.begin(themes.blue,null);login.open(0);login.tick(260);login.paint(ui,260,()=>{});
    const width=login.avatar[0].length,height=login.avatar.length;
    assert.ok(Math.abs(width*aspect-height)<=aspect+.01);
    assert.ok(login.avatar.some(line=>/[█▀▄▘▝▖▗▌▐▚▞▛▜▙▟]/.test(line)));
    for(const r of ui.controls())assert.ok(r.x>=0&&r.y>=0&&r.x+r.width<=cols&&r.y+r.height<=rows);
    login.dispose();buffer.dispose();
  }
});
