// NATTFRAKT's calendar picture: the title screen with only the logo (no buttons, no lines of text);
// kalender/tools/cdp_shot.js runs it after the page has loaded, the frame is taken a moment later
(() => {
  const s = G.scenes.title, orig = s.render;
  s.render = function (ctx) { const T = G.ui.text, B = this.buttons; G.ui.text = () => {}; this.buttons = []; orig.call(this, ctx); G.ui.text = T; this.buttons = B; };
  return G.sceneName;
})()
