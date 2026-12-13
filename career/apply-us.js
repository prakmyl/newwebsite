(function () {
  'use strict';
  var cfg = window.CAREERS_CONFIG || {};
  var form = document.getElementById('applyForm');
  var msg = document.getElementById('formMsg');
  var btn = document.getElementById('submitBtn');
  var params = new URLSearchParams(location.search);
  var jobId = params.get('id') || '';
  var MAX_RESUME = 3 * 1024 * 1024;
  var RESUME_EXT = /\.(pdf|doc|docx)$/i;
  // US mobile numbers only: +1, then a 10-digit number whose area code does not start with 0 or 1.
  var US_PHONE = /^\+1[2-9][0-9]{9}$/;
  var POLICY_VERSION = 'US-2026-12';

  document.getElementById('year').textContent = new Date().getFullYear();
  document.getElementById('role').value = params.get('role') || '';
  if (params.get('code')) document.getElementById('codeLabel').textContent = 'JD Code: ' + params.get('code');
  document.getElementById('backLink').href = jobId ? 'index.html#/job/' + encodeURIComponent(jobId) : 'index.html';

  // The phone field accepts only digits and "+"; a bare 10-digit number gets "+1" in front when the box is left.
  var phoneEl = document.getElementById('phone');
  phoneEl.addEventListener('input', function () { phoneEl.value = phoneEl.value.replace(/[^0-9+]/g, ''); });
  phoneEl.addEventListener('blur', function () {
    if (/^[2-9][0-9]{9}$/.test(phoneEl.value)) { phoneEl.value = '+1' + phoneEl.value; phoneEl.dispatchEvent(new Event('input')); }
  });

  var expInput = document.getElementById('experience');
  var expError = document.getElementById('expError');
  function showProblem(input, error, text) {
    error.textContent = text;
    error.hidden = !text;
    input.classList.toggle('invalid', !!text);
    input.setAttribute('aria-invalid', text ? 'true' : 'false');
  }
  // Accepts "8", "8.5", "8 years", "8+ years", "8 years 6 months" or "6 months"; returns years, or null.
  function parseYears(v) {
    v = v.trim().toLowerCase();
    var months = v.match(/^(\d{1,2})\s*(?:months?|mos?)$/);
    if (months) return months[1] / 12;
    var m = v.match(/^(\d{1,2}(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?\.?)?(?:\s*(?:,|and)?\s*(\d{1,2})\s*(?:months?|mos?))?$/);
    return m ? +m[1] + (m[2] ? m[2] / 12 : 0) : null;
  }
  function expProblem(v) {
    if (!v.trim()) return 'Total years of experience is required.';
    var years = parseYears(v);
    return years === null || years > 50 ? 'Enter your experience in years, for example 8 or 8.5 years.' : '';
  }
  expInput.addEventListener('blur', function () { showProblem(expInput, expError, expProblem(expInput.value)); });
  expInput.addEventListener('input', function () { if (!expError.hidden && !expProblem(expInput.value)) showProblem(expInput, expError, ''); });

  // Phone OTP uses Firebase Phone Authentication: Firebase texts the code, and after the applicant enters it
  // we get an ID token that the Apps Script checks with Firebase before saving the application.
  var otpEl = document.getElementById('otp');
  var otpRow = document.getElementById('otpRow');
  var otpMsg = document.getElementById('otpMsg');
  var sendBtn = document.getElementById('sendOtp');
  var verifyBtn = document.getElementById('verifyOtp');
  var auth = null, recaptcha = null, confirmation = null;
  var idToken = '', verifiedPhone = '';
  var PHONE_HELP = 'Enter a US number such as +12025550123. We will text you a 6-digit code. Message and data rates may apply.';

  if (cfg.FIREBASE && cfg.FIREBASE.apiKey && window.firebase) {
    firebase.initializeApp(cfg.FIREBASE);
    auth = firebase.auth();
    auth.languageCode = 'en';
  }
  function otpStatus(text, bad) { otpMsg.textContent = text; otpMsg.style.color = bad ? '#ffd2d2' : ''; }
  // The reCAPTCHA gets a fresh container each time, because Google refuses to render twice into one element.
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
      'auth/invalid-phone-number': 'Enter a US phone number with +1, for example +12025550123.',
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
  function clearMessages() { msg.textContent = ''; msg.className = 'form-msg'; otpStatus(PHONE_HELP); }

  sendBtn.addEventListener('click', function () {
    clearMessages();
    var phone = phoneEl.value;
    if (!US_PHONE.test(phone)) { otpStatus('Enter a US phone number with +1, for example +12025550123.', true); return; }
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
      otpStatus('Phone number verified ✓');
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
    var required = ['firstName', 'lastName', 'city', 'state', 'workAuth', 'sponsorship', 'availability'];
    for (var i = 0; i < required.length; i++) {
      if (!f[required[i]].value.trim()) return 'Please fill in all required fields.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value.trim())) return 'Enter a valid email address.';
    var expIssue = expProblem(f.experience.value);
    showProblem(expInput, expError, expIssue);
    if (expIssue) return expIssue;
    if (f.linkedin.value.trim() && !/^https?:\/\//i.test(f.linkedin.value.trim())) return 'LinkedIn must be a full link starting with https://';
    if (!US_PHONE.test(f.phone.value)) return 'Enter a US mobile number with +1, for example +12025550123.';
    if (!idToken || verifiedPhone !== f.phone.value) return 'Please verify your mobile number with the OTP before submitting.';
    if (!f.consent.checked) return 'Please accept the Privacy Policy (USA) to continue.';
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
    var problem = validate();
    if (problem) { msg.textContent = problem; msg.className = 'form-msg err'; return; }
    if (!cfg.ENDPOINT) { msg.textContent = 'Applications are not available right now. Please try again later.'; msg.className = 'form-msg err'; return; }
    if (form.elements.website.value) return; // honeypot: bots fill this in

    btn.disabled = true; btn.textContent = 'Submitting…';
    var f = form.elements;
    readFile(f.resume.files[0]).then(function (resume) {
      return post({
        action: 'applyUS', jobId: jobId, jdCode: params.get('code') || '', role: f.role.value.trim(),
        firstName: f.firstName.value.trim(), lastName: f.lastName.value.trim(), email: f.email.value.trim(), phone: f.phone.value,
        city: f.city.value.trim(), state: f.state.value, workAuth: f.workAuth.value, sponsorship: f.sponsorship.value,
        experience: f.experience.value.trim(), availability: f.availability.value,
        linkedin: f.linkedin.value.trim(), consent: true, policyVersion: POLICY_VERSION, resume: resume, idToken: idToken
      });
    })
      .then(function (d) {
        if (!d.ok) throw new Error(d.error || 'Failed');
        document.getElementById('thanks').hidden = false;
        document.getElementById('thanksOk').focus();
        document.getElementById('thanksOk').addEventListener('click', function () { location.href = 'index.html'; });
      })
      .catch(function (err) {
        if (/not verified/i.test(err.message)) { idToken = ''; verifiedPhone = ''; sendBtn.hidden = false; sendBtn.textContent = 'Send OTP'; otpStatus('Please verify your mobile number again.', true); }
        msg.textContent = /already applied/i.test(err.message) ? 'You have already applied for this job with this phone number or email. Each person can apply only once per job.' : /not verified/i.test(err.message) ? 'Your phone verification could not be confirmed. Please verify your mobile number again.' : 'We could not submit your application. Please check your connection and try again.' + (err.message ? ' (' + err.message + ')' : '');
        msg.className = 'form-msg err';
        btn.disabled = false; btn.textContent = 'Submit';
      });
  });
})();
