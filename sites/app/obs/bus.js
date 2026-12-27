/* ============================================================
   GameFilmNow Intros — how the control dock talks to the overlay

   Both are pages from this same site, opened inside OBS (the dock as a
   Custom Browser Dock, the overlay as a Browser source). A message is
   sent every way that can work, and the first copy to arrive wins:
     1. BroadcastChannel       (same browser, the usual way inside OBS)
     2. a localStorage change  (same browser, older builds)
     3. postMessage            (the try-it page, where the overlay is a frame)
     4. OBS WebSocket          (optional: Tools → WebSocket Server Settings.
                                OBS itself hands the message to every Browser source)

   var bus = GFNBus('dock' | 'overlay');  bus.on(fn(msg));  bus.send(type, data)
   bus.obs.connect({ port, password }) → Promise · bus.obs.call(type, data) → Promise
   ============================================================ */
window.GFNBus = function (role) {
  var me = Math.random().toString(36).slice(2, 10), seen = {}, subs = [], n = 0, NAME = 'gfn-intros', KEY = 'gfn_intros_bus';
  var bc = null; try { bc = new BroadcastChannel(NAME); } catch (e) {}
  function deliver(m, via) { if (!m || typeof m !== 'object' || !m.id || m.from === me || seen[m.id]) return; seen[m.id] = 1; m.via = via; subs.forEach(function (f) { try { f(m); } catch (e) { console.error(e); } }); }
  if (bc) bc.onmessage = function (e) { deliver(e.data, 'channel'); };
  addEventListener('storage', function (e) { if (e.key === KEY && e.newValue) { try { deliver(JSON.parse(e.newValue), 'storage'); } catch (x) {} } });
  addEventListener('message', function (e) { if (e.origin === location.origin && e.data && e.data.gfnbus) deliver(e.data.gfnbus, 'frame'); });
  addEventListener(NAME, function (e) { deliver(e.detail, 'obs'); }); // OBS hands a WebSocket message to the page as an event with this name

  /* ---- OBS WebSocket (version 5, built into OBS 28 and later) ---- */
  var ws = null, wsOk = false, wsWait = {}, wsState = 'off', wsSubs = [];
  function setWs(s, why) { wsState = s; wsSubs.forEach(function (f) { f(s, why || ''); }); }
  function b64(buf) { var s = '', a = new Uint8Array(buf); for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function sha(t) { return crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)).then(b64); }
  function wsCall(type, data) { return new Promise(function (ok, no) { if (!ws || !wsOk) return no(new Error('OBS isn\'t connected.')); var id = 'r' + (++n) + me;
    wsWait[id] = { ok: ok, no: no }; ws.send(JSON.stringify({ op: 6, d: { requestType: type, requestId: id, requestData: data || {} } })); setTimeout(function () { if (wsWait[id]) { delete wsWait[id]; no(new Error('OBS didn\'t answer.')); } }, 6000); }); }
  function wsConnect(o) {
    o = o || {}; if (ws) { try { ws.onclose = null; ws.close(); } catch (e) {} } wsOk = false;
    return new Promise(function (ok, no) {
      var done = false, fail = function (why) { setWs('off', why); if (!done) { done = true; no(new Error(why)); } };
      try { ws = new WebSocket('ws://' + (o.host || '127.0.0.1') + ':' + (o.port || 4455)); } catch (e) { return fail('This page can\'t open a connection to OBS.'); }
      setWs('connecting');
      ws.onerror = function () { fail('Couldn\'t reach OBS. Turn it on in OBS: Tools → WebSocket Server Settings → Enable WebSocket server.'); };
      ws.onclose = function (e) { wsOk = false; fail(e.code === 4009 ? 'That\'s not the WebSocket password. Find it in OBS: Tools → WebSocket Server Settings → Show Connect Info.' : 'OBS closed the connection.'); };
      ws.onmessage = function (e) { var m; try { m = JSON.parse(e.data); } catch (x) { return; }
        if (m.op === 0) { var a = m.d.authentication, idf = function (auth) { ws.send(JSON.stringify({ op: 1, d: { rpcVersion: 1, authentication: auth, eventSubscriptions: 0 } })); };
          if (!a) idf(); else if (!window.crypto || !crypto.subtle) fail('This page can\'t sign in to OBS here.'); else sha((o.password || '') + a.salt).then(function (s) { return sha(s + a.challenge); }).then(idf); }
        else if (m.op === 2) { wsOk = true; done = true; setWs('on'); ok(); }
        else if (m.op === 7) { var w = wsWait[m.d.requestId]; if (w) { delete wsWait[m.d.requestId]; if (m.d.requestStatus && m.d.requestStatus.result) w.ok(m.d.responseData || {}); else w.no(new Error((m.d.requestStatus && m.d.requestStatus.comment) || 'OBS said no.')); } } };
    });
  }

  function send(type, data) {
    var m = { id: me + '-' + (++n), from: me, role: role, type: type, data: data === undefined ? null : data, at: Date.now() }; seen[m.id] = 1;
    try { if (bc) bc.postMessage(m); } catch (e) {}
    try { var s = JSON.stringify(m); if (s.length < 400000) localStorage.setItem(KEY, s); } catch (e) {}
    try { if (parent !== window) parent.postMessage({ gfnbus: m }, location.origin); } catch (e) {}
    try { for (var i = 0; i < frames.length; i++) frames[i].postMessage({ gfnbus: m }, location.origin); } catch (e) {}
    if (wsOk && role === 'dock') wsCall('CallVendorRequest', { vendorName: 'obs-browser', requestType: 'emit_event', requestData: { event_name: NAME, event_data: m } }).catch(function () {});
    return m;
  }
  return { id: me, role: role, send: send, on: function (f) { subs.push(f); },
    obs: { connect: wsConnect, call: wsCall, on: function (f) { wsSubs.push(f); }, state: function () { return wsState; }, close: function () { if (ws) { try { ws.onclose = null; ws.close(); } catch (e) {} } wsOk = false; setWs('off'); } } };
};
