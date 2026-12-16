/**
 * Newsletter signup for fulllotushealth.com.
 *
 * Bound to the Google Sheet named "Website Email Signup" in the
 * info@fulllotushealth.com account (Extensions > Apps Script on that sheet).
 * Each signup appends one row: timestamp, email, source page.
 *
 * The page posts JSON as text/plain and follows the script redirect, which is
 * how a browser can read this JSON. A normal form post of email, source, and
 * website works too.
 *
 * Deploy: Web app, Execute as Me, Who has access: Anyone.
 * Put the /exec URL in _src/config.json as signup_url, then rebuild.
 * After an edit: Deploy > Manage deployments > Edit > New version.
 */
var HEADERS = ['Timestamp', 'Email', 'Source'];

function doPost(e) {
  var data = read_(e);
  return json_(save_(data));
}

function doGet() {
  return json_({ ok: true, ready: true });
}

function read_(e) {
  var raw = (e && e.postData && e.postData.contents) || '';
  if (raw && raw.charAt(0) === '{') {
    try { return JSON.parse(raw); } catch (err) { return {}; }
  }
  return (e && e.parameter) || {};
}

function save_(data) {
  if (String(data.website || '').trim()) return { ok: true };
  var email = String(data.email || '').trim().toLowerCase();
  var source = String(data.source || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!emailOk_(email)) return { ok: false, error: 'email' };
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) return { ok: false, error: 'sheet' };
    var sh = ss.getSheets()[0];
    if (sh.getLastRow() === 0) {
      sh.appendRow(HEADERS);
      sh.setFrozenRows(1);
    }
    sh.appendRow([new Date(), cell_(email), cell_(source)]);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: 'save' };
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

function emailOk_(email) {
  return email.length > 0 && email.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
}

function cell_(value) {
  var s = String(value || '');
  if (/^[=+\-@]/.test(s)) return "'" + s;
  return s;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
