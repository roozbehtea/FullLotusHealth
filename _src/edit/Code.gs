/**
 * Full Lotus Health page editor, as a Google Apps Script web app.
 *
 * Deploy: Deploy > New deployment > Web app, Execute as: Me, Who has access: Only myself.
 * Google's own sign-in is the lock: only the owner's Google account can open it, and every
 * server function below checks that account again. edit.fulllotushealth.com forwards here.
 *
 * Script properties:
 *   GITHUB_KEY      set from the editor's one-time setup screen. A fine-grained GitHub key for
 *                   roozbehtea/fulllotushealth only, Contents: read and write. Never sent to the browser.
 *   ALLOWED_EMAILS  optional, comma-separated. Default: the account that owns the script.
 *
 * Files: Code.gs (this), Editor.html (the page). Source of both: _src/edit/ in the site repo.
 * The edit rules (assets/site-edits.js) and the page list (assets/edit-pages.json) come from the site.
 */
var OWNER = 'roozbehtea', REPO = 'fulllotushealth', BRANCH = 'main';
var API = 'https://api.github.com/repos/' + OWNER + '/' + REPO;

function doGet() {
  if (!allowed_()) {
    return HtmlService.createHtmlOutput('<p style="font:16px system-ui;padding:2rem">This page is private.</p>').setTitle('Private');
  }
  return HtmlService.createHtmlOutputFromFile('Editor')
    .setTitle('Edit the site | Full Lotus Health')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setFaviconUrl('https://www.fulllotushealth.com/assets/favicon-64.png');
}

function allowed_() {
  var me = String(Session.getActiveUser().getEmail() || '').toLowerCase();
  if (!me) return false;
  var list = String(PropertiesService.getScriptProperties().getProperty('ALLOWED_EMAILS') || Session.getEffectiveUser().getEmail() || '')
    .toLowerCase().split(',').map(function (s) { return s.trim(); }).filter(String);
  return list.indexOf(me) >= 0;
}
function guard_() { if (!allowed_()) throw new Error('private'); }
function key_() {
  var k = PropertiesService.getScriptProperties().getProperty('GITHUB_KEY');
  if (!k) throw new Error('nokey');
  return k;
}

function gh_(method, url, body, token, raw) {
  var opt = {
    method: method, muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + (token || key_()), Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
  };
  if (body !== undefined) { opt.contentType = 'application/json'; opt.payload = JSON.stringify(body); }
  var r = UrlFetchApp.fetch(url.indexOf('https://') === 0 ? url : API + url, opt);
  return { code: r.getResponseCode(), text: r.getContentText('UTF-8') };
}
function ok_(r) {
  if (r.code >= 200 && r.code < 300) return r.text ? JSON.parse(r.text) : null;
  throw new Error(String(r.code));
}

/* ---------- called from the page ---------- */

function status() {
  guard_();
  return { email: Session.getActiveUser().getEmail(), hasKey: !!PropertiesService.getScriptProperties().getProperty('GITHUB_KEY') };
}

/** One-time setup: checks the key against GitHub, then keeps it in the script's properties. */
function setKey(k) {
  guard_();
  k = String(k || '').trim();
  var user = gh_('GET', 'https://api.github.com/user', undefined, k);
  if (user.code === 401) return { ok: false, msg: "GitHub didn't accept this key. Check that you copied all of it." };
  if (user.code !== 200) return { ok: false, msg: "Couldn't reach GitHub just now. Try again in a minute." };
  var login = JSON.parse(user.text).login;
  if (String(login).toLowerCase() !== OWNER) return { ok: false, msg: 'This key belongs to ' + login + ', not ' + OWNER + '.' };
  var repo = gh_('GET', '', undefined, k);
  if (repo.code !== 200) return { ok: false, msg: "This key can't open the website's files. Pick fulllotushealth under Repository access." };
  PropertiesService.getScriptProperties().setProperty('GITHUB_KEY', k);
  return { ok: true };
}

function forgetKey() { guard_(); PropertiesService.getScriptProperties().deleteProperty('GITHUB_KEY'); return true; }

function head() { guard_(); return ok_(gh_('GET', '/git/ref/heads/' + BRANCH)).object.sha; }

/** Several files at one commit: { path: text or null }. */
function files(paths, sha) {
  guard_();
  var token = key_();
  var reqs = paths.map(function (p) {
    return {
      url: API + '/contents/' + p.split('/').map(encodeURIComponent).join('/') + '?ref=' + encodeURIComponent(sha),
      method: 'get', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github.raw+json', 'X-GitHub-Api-Version': '2022-11-28' }
    };
  });
  var out = {};
  UrlFetchApp.fetchAll(reqs).forEach(function (r, i) {
    var c = r.getResponseCode();
    if (c === 404) out[paths[i]] = null;
    else if (c === 200) out[paths[i]] = r.getContentText('UTF-8');
    else throw new Error(String(c));
  });
  return out;
}

/**
 * One commit on top of `sha`: text files, base64 files (photos), message.
 * Returns { ok: true, sha } or { conflict: true } when the site changed meanwhile.
 */
function publish(sha, textFiles, binFiles, message) {
  guard_();
  var base = ok_(gh_('GET', '/git/commits/' + sha));
  var tree = textFiles.map(function (f) { return { path: f.path, mode: '100644', type: 'blob', content: f.content }; });
  (binFiles || []).forEach(function (f) {
    var b = ok_(gh_('POST', '/git/blobs', { content: f.base64, encoding: 'base64' }));
    tree.push({ path: f.path, mode: '100644', type: 'blob', sha: b.sha });
  });
  var t = ok_(gh_('POST', '/git/trees', { base_tree: base.tree.sha, tree: tree }));
  var c = ok_(gh_('POST', '/git/commits', { message: message, tree: t.sha, parents: [sha] }));
  var r = gh_('PATCH', '/git/refs/heads/' + BRANCH, { sha: c.sha, force: false });
  if (r.code === 422) return { conflict: true };
  ok_(r);
  return { ok: true, sha: c.sha };
}
