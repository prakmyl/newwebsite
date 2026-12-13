(function () {
  'use strict';
  var cfg = window.CAREERS_CONFIG || {};
  var form = document.getElementById('applyForm');
  var msg = document.getElementById('formMsg');
  var btn = document.getElementById('submitBtn');
  var params = new URLSearchParams(location.search);
  var jobId = params.get('id') || '';
  var MAX_RESUME = 3 * 1024 * 1024;
  var MIN_AGE = 19;
  var RESUME_EXT = /\.(pdf|doc|docx)$/i;
  // Jobs whose Company / Client line names Bajaj Finserv ask extra screening questions. Keep in step with Code.gs.
  var EXTRA_CLIENT = /\b(?:company|client)(?:\s*name)?(?:\s*[:–]|\s+-)[^,\n]*?bajaj\s*finserv/i;
  var extraJob = false; // set once the job listing has been read
  var EXTRA_FIELDS = ['changeReason', 'offerInHand', 'sixDays', 'relocationReason', 'tenth', 'twelfth', 'graduation'];
  var PERCENTS = { tenth: '10th', twelfth: '12th', graduation: 'Graduation' };
  document.getElementById('year').textContent = new Date().getFullYear();
  // The footer shows when this page file was last changed on the server (its Last-Modified time), in IST.
  var modified = new Date(document.lastModified);
  if (!isNaN(modified)) {
    document.getElementById('updated').textContent = modified.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true
    }) + ' IST';
  }
  document.getElementById('role').value = params.get('role') || '';
  if (params.get('code')) document.getElementById('codeLabel').textContent = 'JD Code: ' + params.get('code');
  document.getElementById('backLink').href = jobId ? 'index.html#/job/' + encodeURIComponent(jobId) : 'index.html';

  // The phone field accepts only digits and "+": anything else is removed as it is typed or pasted.
  var phoneInput = document.getElementById('phone');
  phoneInput.addEventListener('input', function () { phoneInput.value = phoneInput.value.replace(/[^0-9+]/g, ''); });
  // Date boxes: digits are auto-slashed into DD/MM/YYYY.
  function slashDate(v) {
    return v.replace(/\D/g, '').slice(0, 8).replace(/^(\d{2})(\d)/, '$1/$2').replace(/^(\d{2}\/\d{2})(\d)/, '$1/$2');
  }
  // Reads DD/MM/YYYY; returns { date } or { problem }.
  function readDate(v) {
    var m = v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!m) return { problem: 'Enter the full date as DD/MM/YYYY, with a 4-digit year.' };
    var day = +m[1], month = +m[2], year = +m[3];
    var date = new Date(year, month - 1, day);
    // Date rolls impossible values over (31/02 becomes March), so compare the parts back.
    if (date.getDate() !== day || date.getMonth() !== month - 1 || date.getFullYear() !== year) return { problem: 'This date does not exist. Please check the day and month.' };
    return { date: date };
  }
  var dob = document.getElementById('dob');
  dob.addEventListener('input', function () {
    dob.value = slashDate(dob.value);
    // Once a warning is showing, clear it as soon as the entry becomes correct.
    if (!dobError.hidden && !dobProblem(dob.value)) showDobProblem('');
  });
  // The DOB is checked when the applicant leaves the box; a wrong or empty entry shows a red warning under it.
  var dobError = document.getElementById('dobError');
  function dobProblem(v) {
    if (!v) return 'Date of birth is required.';
    var read = readDate(v);
    if (read.problem) return read.problem;
    var date = read.date;
    if (date.getFullYear() < 1900 || date > new Date()) return 'Enter a valid year of birth.';
    var today = new Date();
    if (date > new Date(today.getFullYear() - MIN_AGE, today.getMonth(), today.getDate())) return 'You must be at least ' + MIN_AGE + ' years old to apply.';
    return '';
  }
  function showDateProblem(input, error, text) {
    error.textContent = text;
    error.hidden = !text;
    input.classList.toggle('invalid', !!text);
    input.setAttribute('aria-invalid', text ? 'true' : 'false');
  }
  function showDobProblem(text) {
    showDateProblem(dob, dobError, text);
    lockOtherFields(dob, !!text);
  }
  // While a date warning is showing, every other field is locked until the date is corrected. Submit stays
  // usable, and so does anything in "keep". Only controls locked here are unlocked again, so a button disabled
  // for another reason stays so.
  var locked = [], lockOwner = null;
  function unlockFields() {
    locked.forEach(function (el) { el.disabled = false; });
    locked = [];
    lockOwner = null;
  }
  function lockOtherFields(owner, lock, keep) {
    if (!lock) {
      if (lockOwner === owner) unlockFields();
      return;
    }
    if (lockOwner !== owner) unlockFields();
    lockOwner = owner;
    Array.prototype.forEach.call(form.elements, function (el) {
      if (el !== owner && el !== keep && el !== btn && !el.disabled) { el.disabled = true; locked.push(el); }
    });
  }
  dob.addEventListener('blur', function () {
    showDobProblem(dobProblem(dob.value));
    // Put the cursor back in the DOB box so it can be corrected straight away.
    if (!dobError.hidden) setTimeout(function () { if (!dobError.hidden) dob.focus(); }, 0);
  });
  // The last working date box is shown only while "Serving Notice" is selected, and is checked like the DOB.
  var noticeSelect = document.getElementById('notice');
  var lastWorking = document.getElementById('lastWorkingDate');
  var lastWorkingError = document.getElementById('lastWorkingError');
  function servingNotice() { return noticeSelect.value === 'Serving Notice'; }
  function lastWorkingProblem(v) {
    if (!v) return 'Last working date is required.';
    var read = readDate(v);
    if (read.problem) return read.problem;
    var today = new Date();
    if (read.date < new Date(today.getFullYear(), today.getMonth(), today.getDate())) return 'This date is in the past. Choose "Immediate Joiner" in Notice Period, or enter a future date.';
    return '';
  }
  // The Notice Period list stays usable during the warning, so "Immediate Joiner" can be chosen.
  function showLastWorkingProblem(text) {
    showDateProblem(lastWorking, lastWorkingError, text);
    lockOtherFields(lastWorking, !!text, noticeSelect);
  }
  function toggleLastWorking() {
    document.getElementById('lastWorkingBox').hidden = !servingNotice();
    if (!servingNotice()) showLastWorkingProblem('');
  }
  lastWorking.addEventListener('input', function () {
    lastWorking.value = slashDate(lastWorking.value);
    if (!lastWorkingError.hidden && !lastWorkingProblem(lastWorking.value)) showLastWorkingProblem('');
  });
  lastWorking.addEventListener('blur', function () {
    if (!servingNotice()) return;
    showLastWorkingProblem(lastWorkingProblem(lastWorking.value));
    // Put the cursor back in the box, unless the applicant moved to the Notice Period list.
    if (!lastWorkingError.hidden) setTimeout(function () {
      if (!lastWorkingError.hidden && document.activeElement !== noticeSelect) lastWorking.focus();
    }, 0);
  });
  noticeSelect.addEventListener('change', toggleLastWorking);
  toggleLastWorking(); // the browser may restore an earlier choice
  // Overall experience is checked against the requirement written in this job's listing. The listing is read
  // from the server by job id. If it cannot be read, or states no experience, the check does not block anyone.
  var expInput = document.getElementById('experience');
  var expError = document.getElementById('expError');
  var expPopup = document.getElementById('expPopup');
  var jobExp = null; // { min, max (null = no upper limit), text }
  var expLeft = false, poppedFor = null;
  var EXP_LABEL = /^[^a-z0-9]*(?:(?:total|overall|required)\s+)?(?:experience(?:\s+(?:required|range))?|exp)\s*[:\-–]\s*(\d.*)$/i;
  var EXP_ANY = /experience\s*[:\-]?\s*(\d[^\n,]*)/i;
  var EXP_RANGE = /^(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)?\s*\+?\s*(?:(?:-|–|—|to)\s*(\d+(?:\.\d+)?)\s*(\+)?\s*(?:years?|yrs?)?\s*(\+)?)?/i;

  // "4–6 Years" gives 4 to 6; "7+ Years", "4-5+ Years" and "6 Years" have no upper limit.
  function parseRequirement(lines) {
    function find(pattern) {
      for (var i = 0; i < lines.length; i++) {
        var m = lines[i].match(pattern);
        if (!m) continue;
        var value = m[1].replace(/\([^)]*\)/g, '');
        var r = value.match(EXP_RANGE);
        if (r && /\+|years?|yrs?/i.test(value)) {
          var min = +r[1], max = r[2] && !r[3] && !r[4] ? +r[2] : null;
          return { min: min, max: max, text: max === null ? min + '+ years' : min + ' to ' + max + ' years' };
        }
      }
      return null;
    }
    return find(EXP_LABEL) || find(EXP_ANY);
  }
  // Accepts "5", "5.5", "5+ years", "5 years 6 months", "8 months" or "Fresher"; returns years, or null.
  function parseYears(v) {
    v = v.trim().toLowerCase();
    if (v === 'fresher') return 0;
    var months = v.match(/^(\d{1,2})\s*(?:months?|mos?)$/);
    if (months) return months[1] / 12;
    var m = v.match(/^(\d{1,2}(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?\.?)?(?:\s*(?:,|and)?\s*(\d{1,2})\s*(?:months?|mos?))?$/);
    return m ? +m[1] + (m[2] ? m[2] / 12 : 0) : null;
  }
  function expProblem(v) {
    if (!v.trim()) return { text: 'Overall years of experience is required.' };
    var years = parseYears(v);
    if (years === null || years > 50) return { text: 'Enter your experience in years, for example 5 or 5.5 years.' };
    if (jobExp && (years < jobExp.min || (jobExp.max !== null && years > jobExp.max))) {
      return { text: 'Your experience does not match this job (required: ' + jobExp.text + ').', mismatch: true };
    }
    return null;
  }
  function showExpProblem(problem) {
    var text = problem ? problem.text : '';
    expError.textContent = text;
    expError.hidden = !text;
    expInput.classList.toggle('invalid', !!text);
    expInput.setAttribute('aria-invalid', text ? 'true' : 'false');
  }
  function openExpPopup() {
    poppedFor = expInput.value;
    document.getElementById('expPopupRequired').textContent = 'This job requires ' + jobExp.text + '.';
    expPopup.hidden = false;
    document.getElementById('expPopupOk').focus();
  }
  function checkExp() {
    var problem = expProblem(expInput.value);
    showExpProblem(problem);
    if (problem && problem.mismatch && poppedFor !== expInput.value) openExpPopup();
  }
  document.getElementById('expPopupOk').addEventListener('click', function () { expPopup.hidden = true; });
  expInput.addEventListener('blur', function () { expLeft = true; checkExp(); });
  expInput.addEventListener('input', function () {
    poppedFor = null;
    if (!expError.hidden && !expProblem(expInput.value)) showExpProblem(null);
  });
  // The extra questions start hidden and disabled (so they are not required on other jobs).
  function showExtraQuestions() {
    extraJob = true;
    Array.prototype.forEach.call(form.querySelectorAll('[data-extra]'), function (box) {
      var el = box.querySelector('input, textarea, select');
      box.hidden = false;
      // While a date warning has the form locked, leave the box locked until the date is corrected.
      if (!lockOwner) el.disabled = false; else locked.push(el);
    });
  }
  var jobReady = !jobId || !cfg.ENDPOINT;
  var jobLoad = jobReady ? Promise.resolve() : Promise.race([
    fetch(cfg.ENDPOINT, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (d) {
      var job = (d.jobs || []).filter(function (j) { return String(j.id) === jobId; })[0];
      if (job) {
        jobExp = parseRequirement(job.lines || []);
        if ((job.lines || []).some(function (line) { return EXTRA_CLIENT.test(line); })) showExtraQuestions();
      }
      if (expLeft) checkExp(); // the box was filled in before the listing arrived
    }),
    new Promise(function (resolve) { setTimeout(resolve, 20000); })
  ]).catch(function (err) { console.error('Could not read the job requirement:', err); })
    .then(function () { jobReady = true; });

  // Phone OTP uses Firebase Phone Authentication: Firebase texts the code, and after the applicant enters it
  // we get an ID token that the Apps Script checks with Firebase before saving the application.
  var phoneEl = document.getElementById('phone');
  var otpEl = document.getElementById('otp');
  var otpRow = document.getElementById('otpRow');
  var otpMsg = document.getElementById('otpMsg');
  var sendBtn = document.getElementById('sendOtp');
  var verifyBtn = document.getElementById('verifyOtp');
  var E164 = /^\+[0-9]{7,15}$/;
  var auth = null, recaptcha = null, confirmation = null;
  var idToken = '', verifiedPhone = '';

  if (cfg.FIREBASE && cfg.FIREBASE.apiKey && window.firebase) {
    firebase.initializeApp(cfg.FIREBASE);
    auth = firebase.auth();
  }
  function otpStatus(text, bad) { otpMsg.textContent = text; otpMsg.style.color = bad ? '#ffd2d2' : ''; }
  // The reCAPTCHA gets its own container that is replaced every time, because Google refuses to render
  // twice into the same element (which made every retry after a failure fail).
  function resetRecaptcha() {
    if (recaptcha) { try { recaptcha.clear(); } catch (e) { /* already cleared */ } }
    var old = document.getElementById('recaptcha-container');
    var fresh = document.createElement('div');
    fresh.id = 'recaptcha-container';
    old.parentNode.replaceChild(fresh, old);
    recaptcha = new firebase.auth.RecaptchaVerifier(fresh, { size: 'invisible' });
  }
  function authError(err, fallback) {
    var map = {
      'auth/invalid-phone-number': 'Enter the phone number with country code, for example +919876543210.',
      'auth/too-many-requests': 'Too many attempts. Please try again later.',
      'auth/invalid-verification-code': 'Incorrect code.',
      'auth/code-expired': 'The code has expired. Please request a new one.',
      'auth/quota-exceeded': 'SMS limit reached. Please try again later.',
      'auth/unauthorized-domain': 'This website is not authorised in Firebase yet (auth/unauthorized-domain).',
      'auth/operation-not-allowed': 'Phone sign-in is not enabled in Firebase (auth/operation-not-allowed).',
      'auth/billing-not-enabled': 'Firebase needs the Blaze plan to send SMS (auth/billing-not-enabled).'
    };
    console.error('Phone OTP error:', err);
    return map[err && err.code] || (fallback + (err && err.code ? ' (' + err.code + ')' : ''));
  }

  otpEl.addEventListener('input', function () { otpEl.value = otpEl.value.replace(/\D/g, ''); });
  phoneEl.addEventListener('input', function () {
    if (idToken && phoneEl.value !== verifiedPhone) {
      idToken = ''; verifiedPhone = ''; confirmation = null; otpRow.hidden = true; otpEl.value = '';
      sendBtn.hidden = false; sendBtn.textContent = 'Send OTP';
      otpStatus('Phone number changed. Please verify it again.', true);
    }
  });

  function clearMessages() { msg.textContent = ''; msg.className = 'form-msg'; otpStatus(''); }

  sendBtn.addEventListener('click', function () {
    clearMessages();
    var phone = phoneEl.value;
    if (!E164.test(phone)) { otpStatus('Enter the phone number with country code, for example +919876543210.', true); return; }
    if (!auth) { otpStatus('Verification is not available right now.', true); return; }
    sendBtn.disabled = true; otpStatus('Sending code…');
    resetRecaptcha();
    auth.signInWithPhoneNumber(phone, recaptcha).then(function (cr) {
      confirmation = cr;
      otpRow.hidden = false; otpEl.focus(); sendBtn.textContent = 'Resend OTP';
      otpStatus('Code sent to ' + phone + '.');
    }).catch(function (err) {
      resetRecaptcha();
      otpStatus(authError(err, 'Could not send the code. Please try again.'), true);
    }).then(function () { sendBtn.disabled = false; });
  });

  verifyBtn.addEventListener('click', function () {
    clearMessages();
    var code = otpEl.value.trim();
    if (!confirmation) { otpStatus('Request a code first.', true); return; }
    if (!/^\d{6}$/.test(code)) { otpStatus('Enter the 6-digit code.', true); return; }
    verifyBtn.disabled = true;
    confirmation.confirm(code).then(function (cred) { return cred.user.getIdToken(); }).then(function (token) {
      idToken = token; verifiedPhone = phoneEl.value;
      otpRow.hidden = true; sendBtn.hidden = true;
      otpStatus('Phone number verified \u2713');
      return auth.signOut();
    }).catch(function (err) {
      otpStatus(authError(err, 'Could not verify. Please try again.'), true);
    }).then(function () { verifyBtn.disabled = false; });
  });

  function post(payload) {
    // text/plain keeps this a "simple" request, which Apps Script web apps accept cross-origin.
    return fetch(cfg.ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json(); });
  }

  function validate() {
    var f = form.elements;
    if (!f.role.value.trim()) return 'Please open this form from a job page so the role is filled in.';
    var dobIssue = dobProblem(f.dob.value);
    showDobProblem(dobIssue);
    if (dobIssue) return dobIssue;
    var lastWorkingIssue = servingNotice() ? lastWorkingProblem(f.lastWorkingDate.value) : '';
    showLastWorkingProblem(lastWorkingIssue);
    if (lastWorkingIssue) return lastWorkingIssue;
    var required = ['fullName', 'relevantExperience', 'currentCompany', 'currentDesignation', 'currentLocation', 'preferredLocation', 'education', 'ctc', 'fixedCtc', 'variableCtc', 'ectc', 'notice'];
    for (var i = 0; i < required.length; i++) {
      if (!f[required[i]].value.trim()) return 'Please fill in all required fields.';
    }
    if (extraJob) {
      for (var j = 0; j < EXTRA_FIELDS.length; j++) {
        if (!f[EXTRA_FIELDS[j]].value.trim()) return 'Please fill in all required fields.';
      }
      for (var key in PERCENTS) {
        var pct = f[key].value.trim().match(/^(\d{1,3}(?:\.\d{1,2})?)\s*%?$/);
        if (!pct || +pct[1] <= 0 || +pct[1] > 100) return PERCENTS[key] + ' % must be a number up to 100, for example 75.5.';
      }
    }
    var expIssue = expProblem(f.experience.value);
    showExpProblem(expIssue);
    if (expIssue) {
      if (expIssue.mismatch) openExpPopup();
      return expIssue.text;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value.trim())) return 'Enter a valid email address.';
    if (!E164.test(f.phone.value)) return 'Primary phone number must include the country code, for example +919876543210 (numbers and + only).';
    if (!idToken || verifiedPhone !== f.phone.value) return 'Please verify your primary phone number with the OTP before submitting.';
    if (!/^https?:\/\//i.test(f.linkedin.value.trim())) return 'Linkedin must be a full link starting with https://';
    if (!f.consent.checked) return 'Please accept the Privacy Policy to continue.';
    var resume = f.resume.files[0];
    if (!resume) return 'Please upload your resume.';
    if (!RESUME_EXT.test(resume.name)) return 'Resume must be a PDF, DOC or DOCX file.';
    if (resume.size > MAX_RESUME) return 'Resume must be 3 MB or smaller.';
    return '';
  }

  function readFile(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve({ name: file.name, type: file.type, data: String(r.result).split(',')[1] }); };
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    msg.textContent = '';
    if (!jobReady) { // wait for the job's experience requirement, then submit again
      msg.textContent = 'Checking the job requirement…'; msg.className = 'form-msg';
      btn.disabled = true;
      jobLoad.then(function () { btn.disabled = false; form.requestSubmit(); });
      return;
    }
    var problem = validate();
    if (problem) { msg.textContent = problem; msg.className = 'form-msg err'; return; }
    if (!cfg.ENDPOINT) { msg.textContent = 'Applications are not available right now. Please try again later.'; msg.className = 'form-msg err'; return; }
    if (form.elements.website.value) return; // honeypot: bots fill this in

    btn.disabled = true; btn.textContent = 'Submitting…';
    var f = form.elements;
    readFile(f.resume.files[0]).then(function (resume) {
      var payload = {
        action: 'apply', jobId: jobId, jdCode: params.get('code') || '', role: f.role.value.trim(),
        fullName: f.fullName.value.trim(), dob: f.dob.value, experience: f.experience.value.trim(),
        relevantExperience: f.relevantExperience.value.trim(), currentCompany: f.currentCompany.value.trim(), currentDesignation: f.currentDesignation.value.trim(),
        currentLocation: f.currentLocation.value.trim(), preferredLocation: f.preferredLocation.value.trim(),
        email: f.email.value.trim(), phone: f.phone.value,
        education: f.education.value.trim(), ctc: f.ctc.value.trim(), fixedCtc: f.fixedCtc.value.trim(), variableCtc: f.variableCtc.value.trim(), ectc: f.ectc.value.trim(),
        notice: f.notice.value + (servingNotice() ? ' - Last working date: ' + f.lastWorkingDate.value : ''), linkedin: f.linkedin.value.trim(), resume: resume, idToken: idToken
      };
      if (extraJob) EXTRA_FIELDS.forEach(function (k) { payload[k] = f[k].value.trim(); });
      return post(payload);
    })
      .then(function (d) {
        if (!d.ok) throw new Error(d.error || 'Failed');
        var thanks = document.getElementById('thanks');
        thanks.hidden = false;
        document.getElementById('thanksOk').focus();
        document.getElementById('thanksOk').addEventListener('click', function () { location.href = 'index.html'; });
      })
      .catch(function (err) {
        if (/not verified/i.test(err.message)) { idToken = ''; verifiedPhone = ''; sendBtn.hidden = false; sendBtn.textContent = 'Send OTP'; otpStatus('Please verify your phone number again.', true); }
        msg.textContent = /already applied/i.test(err.message) ? 'You have already applied for this job with this phone number or email. Each person can apply only once per job.' : /not verified/i.test(err.message) ? 'Your phone verification could not be confirmed. Please verify your phone number again.' : 'We could not submit your application. Please check your connection and try again.' + (err.message ? ' (' + err.message + ')' : '');
        msg.className = 'form-msg err';
        btn.disabled = false; btn.textContent = 'Submit';
      });
  });
})();
