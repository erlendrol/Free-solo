'use strict';
// The online screens in one size: node luke7/tools/cdp.js luke7/tools/scen_netlook.js <outdir> 1280 800 1 1
// The title with PÅ NETT, the online menu, the code pad, the room as the host sees it (a guest made up in seat 2)
// and as a guest sees it, and a battle on the host: its own turn, the guest's turn, the room's notes, the pause menu,
// the result. (The real two-device run is net_test.html / scen_net.js.)
module.exports = async (page, base) => {
  const shot = (n) => page.shot(n);
  await page.goto(base + 'luke7/?fresh=1&lang=' + (process.env.LANG7 || 'no'), 2000);
  await page.eval("KAL.NAME = 'ERLEND'; 1");
  await shot('n1_title');
  await page.eval("G.setScene('net', {}); 1"); await page.sleep(400);
  await shot('n2_menu');
  await page.eval("G.scene.go('code'); G.scene.digit('4'); G.scene.digit('7'); 1"); await page.sleep(300);
  await shot('n3_code');
  // the host's room, with a guest in seat 2
  await page.eval("G.setScene('net', {}); G.scene.makeRoom(); 1");
  for (let i = 0; i < 30; i++) { if (await page.eval('!!(G.krig && G.krig.open())')) break; await page.sleep(300); }
  await page.eval("const N = G.krig; N.seats[1] = { kind: 'guest', f: 'troll', name: 'MARTE', peer: 'gfake', was: 'cpu1' }; N.seats[2].kind = 'cpu2'; N.changed(); 1");
  await page.sleep(400);
  await shot('n4_room_host');
  console.log('host room buttons:', await page.eval("G.scene.buttons.filter((b) => !b.hidden).map((b) => typeof b.label === 'function' ? b.label() : b.label).join(' | ')"));
  // the battle on the host: the host's turn first
  await page.eval("G.krig.seats[2].kind = 'off'; G.krig.setOpt('theme', 'bakklandet'); G.krig.start(); 1");
  await page.sleep(400);
  // the guest's turn (the host skips its own until then), its arm shown as it aims
  for (let i = 0; i < 80; i++) {
    const st = await page.eval("(() => { const m = G.scene.m, b = m.b; if (b.phase !== 'act') return 'wait'; if (b.team().i === 1) return 'theirs'; if (m.canAct()) m.cmd({ k: 'skip' }); return 'skip'; })()");
    if (st === 'theirs') break;
    await page.sleep(400);
  }
  for (let k = 0; k < 20; k++) { await page.eval("G.scene.m.remoteAim({ turn: G.scene.m.b.turn, f: -1, e: 0.7, p: 0.55, w: 'cone', d: 1 }); 1"); await page.sleep(100); }
  await shot('n5_their_turn');
  // then the host's turn (the guest skips, as if from its device)
  for (let i = 0; i < 80; i++) {
    if (await page.eval('G.scene.m.canAct()')) break;
    await page.eval("(() => { const m = G.scene.m, b = m.b; if (b.phase === 'act' && b.team().i === 1) m.net.queue.push({ c: { k: 'skip', turn: b.turn }, from: 'gfake' }); return 1; })()");
    await page.sleep(400);
  }
  await page.sleep(1500);
  await shot('n6_my_turn');
  await page.eval("G.scene.netNote('MARTE ' + G.say('mistet nettet · CPU spiller så lenge', 'lost the network · the CPU plays meanwhile')); 1");
  await page.sleep(300);
  await shot('n7_note');
  await page.eval('G.scene.pause(); 1'); await page.sleep(300);
  await shot('n8_pause');
  console.log('pause buttons:', await page.eval("G.scene.buttons.map((b) => typeof b.label === 'function' ? b.label() : b.label).join(' | ')"));
  await page.eval("G.scene.resume(); G.scene.m.b.cmd({ k: 'give', ti: 1 }); 1");
  for (let i = 0; i < 30; i++) { if (await page.eval("G.scene.state === 'result'")) break; await page.sleep(500); }
  await page.sleep(1500);
  await shot('n9_result_host');
  console.log('result buttons:', await page.eval("G.scene.buttons.map((b) => typeof b.label === 'function' ? b.label() : b.label).join(' | ')"));
  // the room as a guest sees it (a made-up session: the screens only)
  await page.eval("G.krig.close(); 1");
  await page.eval(`(() => {
    const N = Object.assign(Object.create(G.KrigSession.prototype), { host: false, status: 'lobby', me: 1, code: '4721',
      seats: [{ kind: 'host', f: 'nisse', name: 'ERLEND' }, { kind: 'guest', f: 'troll', name: 'MARTE' }, { kind: 'cpu1', f: 'snomann', name: '' }, { kind: 'off', f: 'pepper', name: '' }],
      setup: { theme: 'random', seed: 77, per: 3, hp: 100, turnTime: 45, sudden: 12, wind: 1, crates: true },
      room: { toHost() {}, close() {}, awayLeft() { return 18; }, send() {}, broadcast() {}, peerIds() { return []; } } });
    G.krig = N; G.setScene('setup', { net: true }); return 1; })()`);
  await page.sleep(600);
  await shot('n10_room_guest');
  // the guest's result screen
  await page.eval(`(() => { const N = G.krig; G.setScene('play', { cfg: { theme: 'torvet', seed: 9, teams: [{ faction: 'nisse', color: 0, ctrl: 'human', name: 'ERLEND' }, { faction: 'troll', color: 1, ctrl: 'human', name: 'MARTE' }], per: 2 }, mode: 'net', net: { id: 5, who: [{ seat: 0, human: true }, { seat: 1, human: true }] } }); return 1; })()`);
  await page.sleep(500);
  await page.eval("const L = G.scene.m.net; L.safe = 1e9; G.scene.m.b.cmd({ k: 'give', ti: 0 }); 1");
  for (let i = 0; i < 30; i++) { if (await page.eval("G.scene.state === 'result'")) break; await page.sleep(500); }
  await page.sleep(1500);
  await shot('n11_result_guest');
  await page.eval('G.krig = null; 1');
};
