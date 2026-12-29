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
 *
 * Only emails in the "Authorised emails" tab get a certificate. Anyone else gets a
 * polite "not on the list" email and is saved in the "Not on list" tab. If the Registry
 * later adds their email to "Authorised emails", they get their certificate within the hour.
 */

var CONFIG = {
  SITE_URL: "https://registry-program-mcpherson.vercel.app",
  SENDER_NAME: "McU Registry Lecture",
  REPLY_TO: "registrar@mcu.edu.ng",
  SERIAL_PREFIX: "MCU-RL26-",
  WS_PREFIX: "MCU-RW26-",               // workshop certificates (Registry Week)
  WORKSHOP_SHEET: "Workshops",          // paste Name | Email | Workshop here, one row per person per workshop
  SHEET_NAME: "Certificates",
  AUTH_SHEET: "Authorised emails",      // only these emails get a certificate; add more by typing in this tab
  PENDING_SHEET: "Not on list",         // form submissions from emails not on the list (re-checked hourly)
  // Leave blank to detect automatically; or paste the exact question title from the form.
  NAME_QUESTION: "",
  EMAIL_QUESTION: ""
};

var HEADERS = ["Certificate No.", "Name", "Email", "Code", "First issued", "Last updated", "Email status", "Workshop"];
var COL = { serial: 1, name: 2, email: 3, code: 4, first: 5, updated: 6, status: 7, workshop: 8 };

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

/* Run once after pasting this version: creates/updates the "Authorised emails" tab. */
function loadAuthorisedList() {
  var sh = authSheet_();
  var have = {};
  sh.getDataRange().getValues().slice(1).forEach(function (r) { have[normEmail_(r[0])] = true; });
  var add = AUTHORISED.filter(function (e) { return !have[normEmail_(e)]; });
  if (add.length) sh.getRange(sh.getLastRow() + 1, 1, add.length, 1).setValues(add.map(function (e) { return [e]; }));
  Logger.log("Authorised emails: " + (sh.getLastRow() - 1) + " (" + add.length + " added now)");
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

  if (!isAuthorised_(email)) {
    notOnList_(name, email);
    return;
  }
  issueTo_(name, email);
}

function issueTo_(name, email) {
  email = String(email).trim().toLowerCase();
  var sheet = getSheet_();
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  var rowIndex, row;
  try {
    var data = sheet.getDataRange().getValues();
    var now = new Date();
    for (var i = 1; i < data.length; i++) {
      if (String(data[i][COL.email - 1]).toLowerCase() === email && !String(data[i][COL.workshop - 1] || "")) { rowIndex = i + 1; break; }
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
    row = sheet.getRange(rowIndex, 1, 1, COL.status).getValues()[0];
  } finally {
    lock.releaseLock();
  }
  sendCertificateEmail_(sheet, rowIndex, row);
}

/* Hourly: sends any emails that were held back by Gmail's daily limit. */
function retryQueued() {
  recheckNotOnList_();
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
  var ws = String(sheet.getRange(rowIndex, COL.workshop).getValue() || "");
  if (ws) { sendWorkshopEmail_(sheet, name, email, [{ row: rowIndex, serial: serial, code: code, workshop: ws }]); return; }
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
    out = hit ? { status: "found", n: hit[COL.name - 1], s: hit[COL.serial - 1], w: String(hit[COL.workshop - 1] || "") } : { status: (p.code || p.s) ? "not-found" : "live" };
  } catch (err) {
    out = { status: "error" };
  }
  var json = JSON.stringify(out);
  if (p.callback && /^[A-Za-z_$][\w$]*$/.test(p.callback)) {
    return ContentService.createTextOutput(p.callback + "(" + json + ");").setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}


/* =========================================================
   4. Workshop certificates (Registry Week)
      Paste the list into the "Workshops" tab (Name | Email | Workshop),
      one row per person per workshop, then run issueWorkshopCertificates.
      Running it again only emails people who haven't been emailed yet.
   ========================================================= */
function issueWorkshopCertificates() {
  var ws = workshopSheet_(), vals = ws.getDataRange().getValues();
  if (vals.length < 2) {
    Logger.log('The "Workshops" tab is ready in the Certificates sheet. Paste Name | Email | Workshop from row 2 (one row per person per workshop), then run this again.');
    return;
  }
  var sheet = getSheet_();
  if (!String(sheet.getRange(1, COL.workshop).getValue())) sheet.getRange(1, COL.workshop).setValue("Workshop").setFontWeight("bold");

  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  var toSend = {}, counts = {}, counted = {}, skipped = 0;
  try {
    var data = sheet.getDataRange().getValues(), serials = {}, now = new Date();
    for (var j = 1; j < data.length; j++) serials[data[j][COL.serial - 1]] = true;
    for (var i = 1; i < vals.length; i++) {
      var name = tidyName_(vals[i][0]), email = String(vals[i][1] || "").trim().toLowerCase(), w = normWorkshop_(vals[i][2]);
      if (!name && !email && !w) continue;
      if (!name || !w || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { ws.getRange(i + 1, 4).setValue("skipped: missing or bad name/email/workshop"); skipped++; continue; }
      var rowIndex = 0, status = "";
      for (var k = 1; k < data.length; k++) {
        if (String(data[k][COL.email - 1]).toLowerCase() === email && String(data[k][COL.workshop - 1] || "") === w) { rowIndex = k + 1; status = String(data[k][COL.status - 1]); break; }
      }
      var serial, code;
      if (rowIndex) {
        sheet.getRange(rowIndex, COL.name).setValue(name);
        serial = data[rowIndex - 1][COL.serial - 1]; code = data[rowIndex - 1][COL.code - 1];
      } else {
        do { serial = CONFIG.WS_PREFIX + randomString_(6); } while (serials[serial]);
        serials[serial] = true; code = randomString_(20);
        sheet.appendRow([serial, name, email, code, now, now, "new", w]);
        rowIndex = sheet.getLastRow(); status = "new";
        data.push([serial, name, email, code, now, now, "new", w]);
      }
      ws.getRange(i + 1, 4).setValue(serial);
      if (!counted[email + "|" + w]) { counted[email + "|" + w] = true; counts[w] = (counts[w] || 0) + 1; }
      if (status.indexOf("sent") !== 0 && !(toSend[email] && toSend[email].items.some(function (x) { return x.serial === serial; }))) {
        (toSend[email] = toSend[email] || { name: name, items: [] }).items.push({ row: rowIndex, serial: serial, code: code, workshop: w });
      }
    }
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }

  var sent = 0, held = 0;
  Object.keys(toSend).forEach(function (email) {
    var r = sendWorkshopEmail_(sheet, toSend[email].name, email, toSend[email].items);
    if (r) sent++; else held++;
  });
  Logger.log("Workshop names used (check these look right):");
  Object.keys(counts).forEach(function (w) { Logger.log("  " + counts[w] + " × " + w); });
  Logger.log("Emails sent now: " + sent + (held ? " · held for later (daily limit or error, retried hourly): " + held : "") + (skipped ? " · rows skipped: " + skipped : ""));
}

function sendWorkshopEmail_(sheet, name, email, items) {
  if (MailApp.getRemainingDailyQuota() < 1) {
    items.forEach(function (it) { sheet.getRange(it.row, COL.status).setValue("queued (daily email limit), retries hourly"); });
    return false;
  }
  var many = items.length > 1;
  var subject = many ? "Your Registry Week workshop certificates, McPherson University" : "Your workshop certificate: " + items[0].workshop + ", McPherson University";
  var listText = items.map(function (it) {
    return "- " + it.workshop + "\n  " + CONFIG.SITE_URL + "/certificate?c=" + encodeURIComponent(it.code) + "\n  Certificate No.: " + it.serial;
  }).join("\n\n");
  var listHtml = items.map(function (it) {
    var link = CONFIG.SITE_URL + "/certificate?c=" + encodeURIComponent(it.code);
    return '<div style="border:1px solid #B9E0D0;border-left:4px solid #11705B;border-radius:4px;padding:14px 16px;margin:0 0 14px">' +
      '<p style="margin:0 0 6px;font-style:italic;color:#11705B;font-weight:bold">' + esc_(it.workshop) + "</p>" +
      '<p style="margin:0 0 10px;font-family:Arial,sans-serif;font-size:13px;color:#4a5568">Certificate No. <strong style="color:#0C1C35">' + esc_(it.serial) + "</strong></p>" +
      '<a href="' + link + '" style="background:#11705B;color:#fff;font-family:Arial,sans-serif;font-weight:bold;text-decoration:none;padding:10px 18px;border-radius:4px;display:inline-block">View and download</a></div>';
  }).join("");
  var intro = "Thank you for taking part in the workshop" + (many ? "s" : "") + " held during the Maiden McPherson University Registry Week (16th to 20th November 2026).";
  var text = "Dear " + name + ",\n\n" + intro + "\n\nYour Certificate" + (many ? "s" : "") + " of Participation " + (many ? "are" : "is") + " ready. Open the link" + (many ? "s" : "") + " below to view and download:\n\n" + listText +
    "\n\nName spelt wrongly? Reply to this email with the correct spelling.\n\nOffice of the Registrar\nMcPherson University, Seriki Sotayo, Ogun State";
  var html = '<div style="font-family:Georgia,serif;color:#0C1C35;max-width:560px;margin:0 auto;line-height:1.55">' +
    '<div style="border-top:4px solid #11705B;padding:24px 0 8px"><p style="font-family:Arial,sans-serif;font-weight:bold;letter-spacing:.12em;font-size:12px;color:#11705B;margin:0">McPHERSON UNIVERSITY · REGISTRY WEEK WORKSHOP' + (many ? "S" : "") + "</p></div>" +
    "<p>Dear " + esc_(name) + ",</p><p>" + intro + "</p><p>Your <strong>Certificate" + (many ? "s" : "") + " of Participation</strong> " + (many ? "are" : "is") + " ready:</p>" + listHtml +
    '<p style="font-size:14px;color:#4a5568">Name spelt wrongly? Reply to this email with the correct spelling.</p>' +
    '<p style="font-size:14px;color:#4a5568;border-top:1px solid #e2e8f0;padding-top:16px;margin-top:28px">Office of the Registrar<br>McPherson University, Seriki Sotayo, Ogun State</p></div>';
  try {
    MailApp.sendEmail({ to: email, subject: subject, body: text, htmlBody: html, name: CONFIG.SENDER_NAME, replyTo: CONFIG.REPLY_TO });
    var stamp = "sent " + Utilities.formatDate(new Date(), "Africa/Lagos", "d MMM yyyy, HH:mm");
    items.forEach(function (it) { sheet.getRange(it.row, COL.status).setValue(stamp); });
    return true;
  } catch (err) {
    items.forEach(function (it) { sheet.getRange(it.row, COL.status).setValue("failed: " + err.message + " (retries hourly)"); });
    return false;
  }
}

function workshopSheet_() {
  var ss = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty("SHEET_ID"));
  var sh = ss.getSheetByName(CONFIG.WORKSHOP_SHEET);
  if (!sh) {
    sh = ss.insertSheet(CONFIG.WORKSHOP_SHEET);
    sh.appendRow(["Name (as it should appear)", "Email", "Workshop", "Certificate No. (filled in by the script)"]);
    sh.setFrozenRows(1); sh.getRange(1, 1, 1, 4).setFontWeight("bold");
    sh.setColumnWidth(1, 260); sh.setColumnWidth(2, 260); sh.setColumnWidth(3, 420); sh.setColumnWidth(4, 220);
  }
  return sh;
}

/* Maps the many ways a workshop might be written to its official title. */
function normWorkshop_(raw) {
  var t = String(raw || "").replace(/\s+/g, " ").trim(), l = t.toLowerCase();
  if (!t) return "";
  if (/artificial intelligence for work|ai for work/.test(l)) return "Artificial Intelligence for Work & Business";
  if (/smart university registry|digital workflows/.test(l)) return "The Smart University Registry: Using AI, Digital Workflows and Data to Work Faster, Serve Better and Make Smarter Decisions";
  if (/introduc.*regix|regix.*introduc/.test(l)) return "Introducing the Registry Automation Solution (REGIX)";
  if (/working with.*regix|regix.*working/.test(l)) return "Working with the Registry Automation Solution (REGIX)";
  return t.replace(/\s+(I|II|III|1|2|3)$/, "");
}

/* ---------- authorised list ---------- */
var AUTHORISED = [];  // the real list is pasted only into the Google copy of this script, never committed here

function authSheet_() {
  var ss = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty("SHEET_ID"));
  var sh = ss.getSheetByName(CONFIG.AUTH_SHEET);
  if (!sh) {
    sh = ss.insertSheet(CONFIG.AUTH_SHEET);
    sh.appendRow(["Email (one per row; add more here)"]);
    sh.setFrozenRows(1); sh.getRange(1, 1).setFontWeight("bold"); sh.setColumnWidth(1, 360);
    sh.getRange(2, 1, AUTHORISED.length, 1).setValues(AUTHORISED.map(function (e) { return [e]; }));
  }
  return sh;
}

/* Gmail ignores dots and +tags, so compare Gmail addresses without them. */
function normEmail_(e) {
  e = String(e || "").trim().toLowerCase();
  var m = e.match(/^([^@]+)@(gmail\.com|googlemail\.com)$/);
  if (m) e = m[1].split("+")[0].replace(/\./g, "") + "@gmail.com";
  return e;
}

function isAuthorised_(email) {
  var n = normEmail_(email), vals = authSheet_().getDataRange().getValues();
  for (var i = 1; i < vals.length; i++) {
    var cell = String(vals[i][0] || "");
    var parts = cell.split(/[,;\s]+/);
    for (var j = 0; j < parts.length; j++) if (parts[j] && normEmail_(parts[j]) === n) return true;
  }
  return false;
}

function pendingSheet_() {
  var ss = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty("SHEET_ID"));
  var sh = ss.getSheetByName(CONFIG.PENDING_SHEET);
  if (!sh) {
    sh = ss.insertSheet(CONFIG.PENDING_SHEET);
    sh.appendRow(["Name", "Email", "Submitted", "Status"]);
    sh.setFrozenRows(1); sh.getRange(1, 1, 1, 4).setFontWeight("bold");
  }
  return sh;
}

function notOnList_(name, email) {
  var sh = pendingSheet_(), vals = sh.getDataRange().getValues(), n = normEmail_(email), row = 0;
  for (var i = 1; i < vals.length; i++) if (normEmail_(vals[i][1]) === n) { row = i + 1; break; }
  if (row) sh.getRange(row, 1, 1, 3).setValues([[name, email, new Date()]]);
  else { sh.appendRow([name, email, new Date(), "waiting"]); row = sh.getLastRow(); }
  if (MailApp.getRemainingDailyQuota() < 1) { sh.getRange(row, 4).setValue("waiting (no reply sent: daily limit)"); return; }
  var text =
    "Dear " + name + ",\n\n" +
    "Thank you for filling the Participant Feedback & Certificate Request form for the 2026 Registry Lecture of McPherson University.\n\n" +
    "We could not find " + email + " on the list of registered participants, so we could not issue a certificate to this address yet.\n\n" +
    "If you attended, please fill the form again using the email address you registered with. Or reply to this email with your full name and institution, and the Registry will check and send your certificate.\n\n" +
    "Office of the Registrar\nMcPherson University, Seriki Sotayo, Ogun State";
  try {
    MailApp.sendEmail({ to: email, subject: "Your certificate request: 2026 Registry Lecture, McPherson University", body: text, name: CONFIG.SENDER_NAME, replyTo: CONFIG.REPLY_TO });
    sh.getRange(row, 4).setValue("waiting (told not on list)");
  } catch (err) {
    sh.getRange(row, 4).setValue("waiting (reply failed: " + err.message + ")");
  }
}

/* Hourly: anyone in "Not on list" whose email has since been added gets their certificate. */
function recheckNotOnList_() {
  var sh = pendingSheet_(), vals = sh.getDataRange().getValues(), form = null;
  for (var i = vals.length - 1; i >= 1; i--) {
    var status = String(vals[i][3]);
    if (status.indexOf("issued") === 0) continue;
    if (isAuthorised_(vals[i][1])) {
      issueTo_(vals[i][0], vals[i][1]);
      sh.getRange(i + 1, 4).setValue("issued " + Utilities.formatDate(new Date(), "Africa/Lagos", "d MMM yyyy, HH:mm"));
    }
  }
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
