/**
 * McPherson University · 2026 Registry Lecture · Certificate issuing
 *
 * Lives inside the Google Form "Participant Feedback & Certificate Request".
 * When someone submits the form, this script:
 *   1. saves them to the "Certificates" sheet with a certificate number and a secret code
 *   2. emails them a personal link to their certificate on the event website
 * It also answers the website (as a web app) when a certificate page or the
 * verify page asks for a name by code or by certificate number.
 *
 * Re-submitting with the same email keeps the same certificate number and link,
 * updates the name to the latest spelling, and re-sends the email.
 */

var CONFIG = {
  SITE_URL: "https://registry-program-mcpherson.vercel.app",
  SENDER_NAME: "McU Registry Lecture",
  REPLY_TO: "registrar@mcu.edu.ng",
  SERIAL_PREFIX: "MCU-RL26-",
  SHEET_NAME: "Certificates",
  // Leave blank to detect automatically; or paste the exact question title from the form.
  NAME_QUESTION: "",
  EMAIL_QUESTION: ""
};

var HEADERS = ["Certificate No.", "Name", "Email", "Code", "First issued", "Last updated", "Email status"];
var COL = { serial: 1, name: 2, email: 3, code: 4, first: 5, updated: 6, status: 7 };

/* =========================================================
   1. Run this ONCE from the editor (select "setup", click Run)
   ========================================================= */
function setup() {
  var form = FormApp.getActiveForm();
  var props = PropertiesService.getScriptProperties();
  var ss = getSpreadsheet_(form);
  props.setProperty("FORM_ID", form.getId());

  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("onFormSubmitHandler").forForm(form).onFormSubmit().create();
  ScriptApp.newTrigger("retryQueued").timeBased().everyHours(1).create();

  var q = findQuestions_(form);
  Logger.log("Certificates sheet: " + ss.getUrl());
  Logger.log("Form link for the website: " + form.getPublishedUrl());
  Logger.log("Name question:  " + (q.name ? '"' + q.name.getTitle() + '"' : "NOT FOUND, set CONFIG.NAME_QUESTION"));
  Logger.log("Email question: " + (q.email ? '"' + q.email.getTitle() + '"' : (form.collectsEmail() ? "(form collects emails automatically)" : "NOT FOUND, set CONFIG.EMAIL_QUESTION")));
  Logger.log("Emails left today: " + MailApp.getRemainingDailyQuota());
}

/* Optional: issue certificates to everyone who submitted BEFORE setup was run. */
function issueExistingResponses() {
  var form = FormApp.getActiveForm();
  form.getResponses().forEach(function (r) { handleResponse_(form, r); });
}

/* =========================================================
   2. Runs automatically on every form submission
   ========================================================= */
function onFormSubmitHandler(e) {
  var form = FormApp.getActiveForm();
  handleResponse_(form, e.response);
}

function handleResponse_(form, response) {
  var q = findQuestions_(form);
  var email = "";
  try { email = response.getRespondentEmail() || ""; } catch (err) {}
  var name = "";
  response.getItemResponses().forEach(function (ir) {
    var id = ir.getItem().getId();
    if (q.name && id === q.name.getId()) name = String(ir.getResponse() || "");
    if (!email && q.email && id === q.email.getId()) email = String(ir.getResponse() || "");
  });
  email = email.trim().toLowerCase();
  name = tidyName_(name);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name) {
    Logger.log("Skipped a response with a missing name or email: " + email + " / " + name);
    return;
  }

  var sheet = getSheet_();
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  var rowIndex, row;
  try {
    var data = sheet.getDataRange().getValues();
    var now = new Date();
    for (var i = 1; i < data.length; i++) {
      if (String(data[i][COL.email - 1]).toLowerCase() === email) { rowIndex = i + 1; break; }
    }
    if (rowIndex) {
      sheet.getRange(rowIndex, COL.name).setValue(name);
      sheet.getRange(rowIndex, COL.updated).setValue(now);
    } else {
      var serials = {};
      for (var j = 1; j < data.length; j++) serials[data[j][COL.serial - 1]] = true;
      var serial;
      do { serial = CONFIG.SERIAL_PREFIX + randomString_(6); } while (serials[serial]);
      sheet.appendRow([serial, name, email, randomString_(20), now, now, "new"]);
      rowIndex = sheet.getLastRow();
    }
    SpreadsheetApp.flush();
    row = sheet.getRange(rowIndex, 1, 1, HEADERS.length).getValues()[0];
  } finally {
    lock.releaseLock();
  }
  sendCertificateEmail_(sheet, rowIndex, row);
}

/* Hourly: sends any emails that were held back by Gmail's daily limit. */
function retryQueued() {
  var sheet = getSheet_();
  var data = sheet.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    var status = String(data[i][COL.status - 1]);
    if (status.indexOf("queued") === 0 || status.indexOf("failed") === 0) {
      if (MailApp.getRemainingDailyQuota() < 1) return;
      sendCertificateEmail_(sheet, i + 1, data[i]);
    }
  }
}

function sendCertificateEmail_(sheet, rowIndex, row) {
  var serial = row[COL.serial - 1], name = row[COL.name - 1], email = row[COL.email - 1], code = row[COL.code - 1];
  if (MailApp.getRemainingDailyQuota() < 1) {
    sheet.getRange(rowIndex, COL.status).setValue("queued (daily email limit), retries hourly");
    return;
  }
  var link = CONFIG.SITE_URL + "/certificate?c=" + encodeURIComponent(code);
  var subject = "Your Certificate of Participation: 2026 Registry Lecture, McPherson University";
  var text =
    "Dear " + name + ",\n\n" +
    "Thank you for attending the 2026 Registry Lecture of McPherson University, and for your feedback.\n\n" +
    "Your Certificate of Participation is ready. Open this link to view and download it:\n" + link + "\n\n" +
    "Certificate No.: " + serial + "\n\n" +
    "Name spelt wrongly? Fill the form again with this same email address and the correct name. Your link stays the same.\n\n" +
    "Office of the Registrar\nMcPherson University, Seriki Sotayo, Ogun State";
  var html =
    '<div style="font-family:Georgia,serif;color:#0C1C35;max-width:560px;margin:0 auto;line-height:1.55">' +
    '<div style="border-top:4px solid #DFBF66;padding:24px 0 8px"><p style="font-family:Arial,sans-serif;font-weight:bold;letter-spacing:.12em;font-size:12px;color:#8a6d1f;margin:0">McPHERSON UNIVERSITY · REGISTRY LECTURE 2026</p></div>' +
    "<p>Dear " + esc_(name) + ",</p>" +
    "<p>Thank you for attending the 2026 Registry Lecture of McPherson University, and for your feedback.</p>" +
    "<p>Your <strong>Certificate of Participation</strong> is ready.</p>" +
    '<p style="margin:28px 0"><a href="' + link + '" style="background:#DFBF66;color:#0C1C35;font-family:Arial,sans-serif;font-weight:bold;text-decoration:none;padding:14px 26px;border-radius:4px;display:inline-block">View and download your certificate</a></p>' +
    '<p style="font-family:Arial,sans-serif;font-size:14px;color:#4a5568">Certificate No. <strong style="color:#0C1C35">' + esc_(serial) + "</strong></p>" +
    '<p style="font-size:14px;color:#4a5568">Name spelt wrongly? Fill the form again with this same email address and the correct name. Your link stays the same.</p>' +
    '<p style="font-size:14px;color:#4a5568;border-top:1px solid #e2e8f0;padding-top:16px;margin-top:28px">Office of the Registrar<br>McPherson University, Seriki Sotayo, Ogun State</p></div>';
  try {
    MailApp.sendEmail({ to: email, subject: subject, body: text, htmlBody: html, name: CONFIG.SENDER_NAME, replyTo: CONFIG.REPLY_TO });
    sheet.getRange(rowIndex, COL.status).setValue("sent " + Utilities.formatDate(new Date(), "Africa/Lagos", "d MMM yyyy, HH:mm"));
  } catch (err) {
    sheet.getRange(rowIndex, COL.status).setValue("failed: " + err.message + " (retries hourly)");
  }
}

/* =========================================================
   3. Web app: the website asks for a certificate here
      ?code=CODE → certificate page    ?s=SERIAL → verify page
      (not "c": Google reserves that name and rejects the request)
   ========================================================= */
function doGet(e) {
  var p = (e && e.parameter) || {}, out;
  try {
    var data = getSheet_().getDataRange().getValues(), hit = null;
    if (p.code) {
      var code = String(p.code).trim();
      for (var i = 1; i < data.length; i++) if (String(data[i][COL.code - 1]) === code) { hit = data[i]; break; }
    } else if (p.s) {
      var s = String(p.s).trim().toUpperCase().replace(/\s+/g, "");
      for (var j = 1; j < data.length; j++) if (String(data[j][COL.serial - 1]).toUpperCase() === s) { hit = data[j]; break; }
    }
    out = hit ? { status: "found", n: hit[COL.name - 1], s: hit[COL.serial - 1] } : { status: (p.code || p.s) ? "not-found" : "live" };
  } catch (err) {
    out = { status: "error" };
  }
  var json = JSON.stringify(out);
  if (p.callback && /^[A-Za-z_$][\w$]*$/.test(p.callback)) {
    return ContentService.createTextOutput(p.callback + "(" + json + ");").setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- helpers ---------- */
function getSpreadsheet_(form) {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty("SHEET_ID");
  if (id) return SpreadsheetApp.openById(id);
  var ss = null;
  try {
    if (form.getDestinationType() === FormApp.DestinationType.SPREADSHEET) ss = SpreadsheetApp.openById(form.getDestinationId());
  } catch (err) {}
  if (!ss) ss = SpreadsheetApp.create("Registry Lecture 2026 · Certificates");
  props.setProperty("SHEET_ID", ss.getId());
  var sh = ss.getSheetByName(CONFIG.SHEET_NAME) || ss.insertSheet(CONFIG.SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
  }
  return ss;
}

function getSheet_() {
  var id = PropertiesService.getScriptProperties().getProperty("SHEET_ID");
  if (!id) throw new Error("Run setup() first.");
  return SpreadsheetApp.openById(id).getSheetByName(CONFIG.SHEET_NAME);
}

function findQuestions_(form) {
  var items = form.getItems(), name = null, email = null, best = 0;
  items.forEach(function (it) {
    var t = it.getTitle().toLowerCase();
    var type = it.getType();
    if (type !== FormApp.ItemType.TEXT && type !== FormApp.ItemType.PARAGRAPH_TEXT) return;
    if (CONFIG.NAME_QUESTION && it.getTitle().trim() === CONFIG.NAME_QUESTION.trim()) { name = it; best = 99; }
    if (CONFIG.EMAIL_QUESTION && it.getTitle().trim() === CONFIG.EMAIL_QUESTION.trim()) email = it;
    if (!CONFIG.EMAIL_QUESTION && !email && /e-?mail/.test(t)) email = it;
    if (!CONFIG.NAME_QUESTION && /name/.test(t) && !/e-?mail/.test(t)) {
      var score = 1 + (/certificate/.test(t) ? 2 : 0) + (/full/.test(t) ? 1 : 0);
      if (score > best) { best = score; name = it; }
    }
  });
  return { name: name, email: email };
}

/* Tidies spacing; fixes ALL-CAPS or all-lowercase names into Title Case. */
function tidyName_(s) {
  s = String(s || "").replace(/\s+/g, " ").trim();
  if (s && (s === s.toUpperCase() || s === s.toLowerCase())) {
    s = s.toLowerCase().replace(/(^|[\s\-'’.(])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); });
  }
  return s.slice(0, 80);
}

function randomString_(n) {
  var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", out = "";
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid() + Date.now());
  for (var i = 0; i < n; i++) out += chars.charAt(((bytes[i % bytes.length] + 256) % 256) % chars.length);
  return out;
}

function esc_(s) {
  return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
}
