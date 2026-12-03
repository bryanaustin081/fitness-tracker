/**
 * IronIQ Training Tracker: Google Drive sync backend
 * Stores the tracker's data as one JSON file in your own Google Drive and merges every save,
 * so two devices can never overwrite each other.
 *
 * SETUP (once, about 3 minutes):
 *  1. Go to https://script.google.com  →  New project  →  delete the default code and paste this whole file.
 *  2. Change KEY below to any private phrase (letters and numbers, no spaces). Keep it to yourself.
 *  3. Click Deploy → New deployment → gear icon → type "Web app"
 *        Execute as:      Me
 *        Who has access:  Anyone
 *     → Deploy → Authorize access (it creates and edits one file in your Drive) → copy the Web app URL.
 *  4. In the tracker, Data tab → Cloud sync: paste the URL and the same KEY → Save & test.
 *     Repeat step 4 on each device (phone, laptop). Done.
 *
 *  Updating later: if you ever change this code, use Deploy → Manage deployments → edit → New version.
 */
var KEY = 'change-me-to-a-private-phrase';
var FILE_NAME = 'rebuild-tracker-state.json';

function getFile_() {
  var files = DriveApp.getFilesByName(FILE_NAME);
  if (files.hasNext()) return files.next();
  return DriveApp.createFile(FILE_NAME, '{}', MimeType.PLAIN_TEXT);
}
function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function authorized_(e) {
  return e && e.parameter && e.parameter.key === KEY;
}
function readState_() {
  var s = {};
  try { s = JSON.parse(getFile_().getBlob().getDataAsString() || '{}'); } catch (err) { s = {}; }
  return s;
}
function doGet(e) {
  if (!authorized_(e)) return out_({ error: 'unauthorized' });
  return out_({ ok: true, state: readState_() });
}
function doPost(e) {
  if (!authorized_(e)) return out_({ error: 'unauthorized' });
  var inc;
  try { inc = JSON.parse((e.postData && e.postData.contents) || ''); } catch (err) { return out_({ error: 'bad json' }); }
  if (!inc || typeof inc !== 'object' || !inc.keys) return out_({ error: 'bad shape' });
  var lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (err) { return out_({ error: 'busy, try again' }); }
  try {
    var merged = mergeStates(readState_(), inc);
    getFile_().setContent(JSON.stringify(merged));
    return out_({ ok: true, updatedAt: merged.updatedAt, state: merged });
  } finally {
    lock.releaseLock();
  }
}

/* Shared merge used by the Google Apps Script backend (and the local test server).
   Rule: union additions, honor deletion tombstones, never lose a logged set. */
function mergeStates(cur, inc) {
  cur = (cur && cur.keys) ? cur : { updatedAt: 0, keys: {} };
  inc = (inc && inc.keys) ? inc : { updatedAt: 0, keys: {} };
  var ck = cur.keys, ik = inc.keys;
  var incNewer = (inc.updatedAt || 0) >= (cur.updatedAt || 0);
  var delArr = [].concat(Array.isArray(ck.deleted) ? ck.deleted : [], Array.isArray(ik.deleted) ? ik.deleted : []);
  var del = {}; delArr.forEach(function (id) { if (id) del[id] = true; });
  var out = { updatedAt: Math.max(cur.updatedAt || 0, inc.updatedAt || 0, Date.now()), keys: {} };
  Object.keys(ck).forEach(function (k) { out.keys[k] = ck[k]; });
  Object.keys(ik).forEach(function (k) { out.keys[k] = ik[k]; });
  var seen = {}; out.keys.deleted = Object.keys(del).filter(function (id) { if (seen[id]) return false; seen[id] = true; return true; }).slice(-500);

  function union(a, b, sig) {
    var byId = {}, order = [], sigs = {};
    [].concat(Array.isArray(a) ? a : [], Array.isArray(b) ? b : []).forEach(function (x) {
      if (!x || !x.id || del[x.id]) return;
      var s = sig(x);
      if (byId[x.id]) { byId[x.id] = x; return; }      /* same id: the later copy (incoming) wins */
      if (sigs[s]) return;                             /* same content under a different id: skip */
      sigs[s] = true; byId[x.id] = x; order.push(x.id);
    });
    return order.map(function (id) { return byId[id]; });
  }
  out.keys['body-weights'] = union(ck['body-weights'], ik['body-weights'], function (x) { return x.date + '|' + x.w; })
    .sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0); });
  out.keys['body-glucose'] = union(ck['body-glucose'], ik['body-glucose'], function (x) { return x.date + '|' + x.slot + '|' + x.v; })
    .sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : (a.slot === b.slot ? 0 : (a.slot === 'AM' ? -1 : 1))); });

  /* workout log: a new training block (different log epoch) replaces the log wholesale, newest snapshot wins */
  var ce = ck['log-epoch'] || '', ie = ik['log-epoch'] || '';
  if (ce !== ie) {
    var win = incNewer ? ik : ck;
    out.keys['log-epoch'] = win['log-epoch'] || '';
    out.keys['workout-log'] = win['workout-log'] || {};
    out.keys['log-meta'] = win['log-meta'] || {};
    out.keys.program = win.program || ik.program || ck.program;
    out.keys['program-at'] = win['program-at'] || 0;
  } else {
    /* per training day: the device that edited it last wins (so removed sets and un-checked sets stick);
       days no device has stamped fall back to a fill-in-the-blanks union */
    var has = function (s) { return !!(s && (s.done || s.skipped || (s.w !== '' && s.w != null) || (s.r !== '' && s.r != null))); };
    var cl = ck['workout-log'] || {}, il = ik['workout-log'] || {}, ol = {};
    var cm = ck['log-meta'] || {}, im = ik['log-meta'] || {}, om = {};
    var keys = {}; Object.keys(cl).forEach(function (k) { keys[k] = 1; }); Object.keys(il).forEach(function (k) { keys[k] = 1; });
    Object.keys(cm).forEach(function (k) { keys[k] = 1; }); Object.keys(im).forEach(function (k) { keys[k] = 1; });
    Object.keys(keys).forEach(function (key) {
      var ct = cm[key] || 0, it = im[key] || 0;
      if (it > ct) { if (il[key] !== undefined) ol[key] = il[key]; om[key] = it; return; }
      if (ct > it) { if (cl[key] !== undefined) ol[key] = cl[key]; om[key] = ct; return; }
      if (ct > 0 && it > 0) { ol[key] = il[key] !== undefined ? il[key] : cl[key]; om[key] = ct; return; }
      var a = Array.isArray(cl[key]) ? cl[key] : [], b = Array.isArray(il[key]) ? il[key] : [];
      var n = Math.max(a.length, b.length), arr = [];
      for (var i = 0; i < n; i++) {
        var ea = a[i], eb = b[i];
        if (!ea && !eb) { arr.push(null); continue; }
        if (!ea) { arr.push(eb); continue; }
        if (!eb) { arr.push(ea); continue; }
        if (!Array.isArray(ea.sets) || !Array.isArray(eb.sets)) { arr.push({ done: !!(ea.done || eb.done) }); continue; }
        var m = Math.max(ea.sets.length, eb.sets.length), sets = [];
        for (var j = 0; j < m; j++) {
          var sa = ea.sets[j], sb = eb.sets[j];
          sets.push(has(sb) ? sb : (has(sa) ? sa : (sb || sa || { w: '', r: '', rir: '', done: false })));
        }
        var merged = {}; Object.keys(ea).forEach(function (k) { merged[k] = ea[k]; }); Object.keys(eb).forEach(function (k) { merged[k] = eb[k]; }); merged.sets = sets;
        arr.push(merged);
      }
      if (n) ol[key] = arr;
    });
    out.keys['workout-log'] = ol;
    out.keys['log-meta'] = om;
    /* program: the device that edited it last; older clients without stamps fall back to newest snapshot */
    var cpa = ck['program-at'] || 0, ipa = ik['program-at'] || 0;
    if (ipa > cpa) { out.keys.program = ik.program || ck.program; out.keys['program-at'] = ipa; }
    else if (cpa > ipa) { out.keys.program = ck.program || ik.program; out.keys['program-at'] = cpa; }
    else { out.keys.program = (incNewer && ik.program) ? ik.program : (ck.program || ik.program); out.keys['program-at'] = cpa; }
  }
  var am = {}, ao = [];
  [].concat(Array.isArray(ck.archives) ? ck.archives : [], Array.isArray(ik.archives) ? ik.archives : []).forEach(function (x) {
    if (x && x.archivedAt && !am[x.archivedAt]) { am[x.archivedAt] = x; ao.push(x); }
  });
  out.keys.archives = ao;
  return out;
}
