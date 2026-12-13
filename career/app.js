(function () {
  'use strict';
  var cfg = window.CAREERS_CONFIG || {};
  var app = document.getElementById('app');
  var jobs = [];
  var loaded = false; // true once jobs came from embedded data or the endpoint
  // A job is a US job when its Location line names the USA; those use the separate US application form.
  var US_LOCATION = /location\s*[:\-]?[^\n]*(?:\bUSA\b|\bU\.S\.A?\b|\bUnited States\b|,\s*US\b)/i;
  function isUS(j) { return (j.lines || []).some(function (l) { return US_LOCATION.test(l); }); }
  var filters = { q: '', Location: '', Experience: '', Shift: '' };
  var FILTER_FIELDS = ['Location', 'Experience', 'Shift'];
  var FIELD_LABELS = { Location: 'Location', Experience: 'Experience', Shift: 'Shift time' };
  var REFRESH_MS = 15 * 1000;

  var FIELD_PATTERNS = {
    Code: /\b(?:jd|job)\s*(?:code|id)\s*[:\-–]\s*([^\n,]+)/i,
    Company: /\b(?:company|client)(?:\s*name)?\s*[:\-–]\s*([^\n,]+)/i,
    WorkMode: /\bwork\s*mode\s*[:\-–]\s*([^\n,]+)/i,
    Location: /location\s*[:\-]?\s*([^\n,]+?)(?=\s{2,}|,|\bsalary\b|\bexperience\b|$)/i,
    Experience: /experience\s*[:\-]?\s*(\d[^\n,]*?)(?=\s{2,}|,|\bsalary\b|\blocation\b|$)/i,
    Shift: /shift\s*(?:time|timings?)?\s*[:\-]\s*([^\n,]+)/i
  };
  var HEADING = /^(role overview|key responsibilities|key skills|mandatory skills|preferred qualifications|additional skills[^.]*|soft skills|candidate submission|job description|what would you do\??|responsibilities|requirements|qualifications|skills|about the role|important:?)$/i;

  document.getElementById('year').textContent = new Date().getFullYear();
  var nav = document.getElementById('nav');

  var DEFAULT_DESCRIPTION = document.querySelector('meta[name="description"]').content;
  function setDescription(text) {
    document.querySelector('meta[name="description"]').content = text;
  }

  function setCanonical(url) {
    var link = document.querySelector('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.setAttribute('rel', 'canonical');
      document.head.appendChild(link);
    }
    link.setAttribute('href', url);
  }

  var SITE_BASE = 'https://careers.kirubintechnologies.biz';

  // Keeps a single JobPosting JSON-LD block in sync with the job being viewed (null removes it).
  function setJobPostingLd(j) {
    var old = document.getElementById('jobposting-ld');
    if (old) old.remove();
    if (!j) return;
    var ld = {
      '@context': 'https://schema.org', '@type': 'JobPosting', title: j.role,
      description: '<ul>' + lis(j.lines) + '</ul>',
      datePosted: j.Posted || new Date().toISOString().slice(0, 10),
      employmentType: 'FULL_TIME', directApply: true, url: SITE_BASE + '/?job=' + encodeURIComponent(j.id),
      hiringOrganization: { '@type': 'Organization', name: 'Kirubin Technologies', sameAs: 'https://kirubintechnologies.biz', logo: SITE_BASE + '/kirubinlogo-192.png' },
      jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: j.Location || (isUS(j) ? 'United States' : 'India'), addressCountry: isUS(j) ? 'US' : 'IN' } }
    };
    if (j.Code) ld.identifier = { '@type': 'PropertyValue', name: 'Kirubin Technologies', value: j.Code };
    var s = document.createElement('script');
    s.type = 'application/ld+json';
    s.id = 'jobposting-ld';
    s.textContent = JSON.stringify(ld);
    document.head.appendChild(s);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function lis(items) {
    return items.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('');
  }
  function isHeading(line) {
    return line.length <= 60 && (HEADING.test(line) || /:\s*-?\s*$/.test(line));
  }

  function normalize(raw) {
    var lines = (raw.lines || []).slice();
    if (lines.length && lines.at(0).toLowerCase() === raw.role.toLowerCase()) lines.shift();
    var j = { id: String(raw.id), role: raw.role, lines: lines, Posted: raw.posted || '', Code: '', Company: '', WorkMode: '', Location: '', Experience: '', Shift: '' };
    lines.forEach(function (line) {
      Object.keys(FIELD_PATTERNS).forEach(function (k) {
        var m = !j[k] && line.match(FIELD_PATTERNS[k]);
        if (m) j[k] = m.at(1).trim();
      });
    });
    j.text = raw.role + ' ' + lines.join(' ');
    return j;
  }

  // "2026-10-22" becomes "22 Oct 2026". Built from the parts so the viewer's time zone cannot shift the day.
  function postedText(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    return m ? +m[3] + ' ' + 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[m[2] - 1] + ' ' + m[1] : '';
  }

  var loadSeq = 0, appliedSeq = 0;
  function load() {
    if (!cfg.ENDPOINT) return Promise.reject(new Error('ENDPOINT not set'));
    var seq = ++loadSeq; // responses can arrive out of order; an older one must never replace a newer one
    return fetch(cfg.ENDPOINT, { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) {
        if (!d.ok) throw new Error(d.error || 'Bad response');
        if (seq < appliedSeq) return;
        appliedSeq = seq;
        jobs = (d.jobs || []).map(normalize);
        // Newest posted job first; jobs with no posted date go last. ISO dates compare correctly as text, and the
        // sort is stable, so jobs posted the same day keep their sheet order.
        jobs.sort(function (a, b) { return a.Posted < b.Posted ? 1 : a.Posted > b.Posted ? -1 : 0; });
        loaded = true;
      });
  }

  function unique(field) {
    var seen = {};
    jobs.forEach(function (j) { if (j[field]) seen[j[field]] = 1; });
    return Object.keys(seen).sort();
  }

  function matches(j) {
    for (var i = 0; i < FILTER_FIELDS.length; i++) {
      var f = FILTER_FIELDS[i];
      if (filters[f] && j[f] !== filters[f]) return false;
    }
    return !filters.q || j.text.toLowerCase().indexOf(filters.q.toLowerCase()) !== -1;
  }

  function navigateTo(url) {
    window.history.pushState({}, '', url);
    route();
  }

  function postedHtml(j) {
    var text = postedText(j.Posted);
    return text ? '<p class="posted-date">Posted on: ' + esc(text) + '</p>' : '';
  }

  function card(j, n) {
    var items = [['Company / Client', j.Company], ['Location', j.Location], ['Experience', j.Experience], ['Work mode', j.WorkMode], ['Shift time', j.Shift]]
      .filter(function (m) { return m.at(1); })
      .map(function (m) { return m.at(0) + ': ' + m.at(1); });
    return '<article class="network-card" style="animation-delay:' + (n % 6) * 0.08 + 's"><div class="network-card-head">' +
      '<span class="label">' + (j.Code ? 'JD Code: ' + esc(j.Code) : 'Role') + '</span><h4>' + esc(j.role) + '</h4></div>' + postedHtml(j) +
      (items.length ? '<ul class="network-card-list">' + lis(items) + '</ul>' : '<div class="card-gap"></div>') +
      '<div class="card-foot"><a class="btn ghost" data-spa-link href="?job=' + encodeURIComponent(j.id) + '">More Details</a></div></article>';
  }

  function renderList() {
    var opts = FILTER_FIELDS.map(function (f) {
      return '<select data-f="' + f + '" aria-label="' + FIELD_LABELS[f] + '"><option value="">All ' + FIELD_LABELS[f].toLowerCase() + 's</option>' +
        unique(f).map(function (v) {
          return '<option' + (filters[f] === v ? ' selected' : '') + '>' + esc(v) + '</option>';
        }).join('') + '</select>';
    }).join('');
    app.innerHTML = '<div class="page-head"><h1>Build Your Career. <span>Grow With Us.</span></h1><p>Explore current openings across IT, ITES, BPO and KPO and find the role that fits your skills and ambitions.</p></div><div class="filters"><input class="search" type="search" id="q" placeholder="Search job title, skill, keyword…" value="' +
      esc(filters.q) + '" aria-label="Search jobs" />' + opts + '</div><div id="results"></div>';
    document.getElementById('q').addEventListener('input', function (e) { filters.q = e.target.value; renderResults(); });
    app.querySelectorAll('select').forEach(function (s) {
      s.addEventListener('change', function () { filters[s.dataset.f] = s.value; renderResults(); });
    });
    renderResults();
  }

  function renderResults() {
    var res = jobs.filter(matches);
    document.getElementById('results').innerHTML = res.length
      ? '<p class="count">' + res.length + ' open position' + (res.length === 1 ? '' : 's') + '</p><div class="grid">' + res.map(card).join('') + '</div>'
      : '<div class="state">No openings match your search. Try clearing the filters.</div>';
  }

  function body(lines) {
    var out = '', group = [];
    function flush() { if (group.length) { out += '<ul class="network-card-list">' + lis(group) + '</ul>'; group = []; } }
    lines.forEach(function (line) {
      if (isHeading(line)) { flush(); out += '<h3>' + esc(line.replace(/\s*:?\s*-?\s*$/, '')) + '</h3>'; }
      else group.push(line);
    });
    flush();
    return out;
  }

  function renderDetail(id) {
    var j = jobs.find(function (x) { return String(x.id) === String(id); });
    if (!j && !loaded) {
      app.innerHTML = '<div class="state">Loading job…</div>';
      return;
    }
    if (!j) {
      app.innerHTML = '<div class="state"><p>This position is no longer available.</p><a class="btn" data-spa-link href="./">View all openings</a></div>';
      return;
    }
    document.title = j.role + ' | Careers | Kirubin Technologies';
    setDescription((j.Code ? 'JD Code ' + j.Code + '. ' : '') + 'Apply for ' + j.role + ' at Kirubin Technologies' + (j.Location ? ' - ' + j.Location : '') + (j.Experience ? ', ' + j.Experience + ' experience' : '') + '.');
    setCanonical(SITE_BASE + '/?job=' + encodeURIComponent(j.id));
    setJobPostingLd(j);
    app.innerHTML = '<div class="detail"><a class="back" data-spa-link href="./">&larr; All openings</a><article class="network-card">' +
      '<div class="network-card-head"><span class="label">' + (j.Code ? 'JD Code: ' + esc(j.Code) : 'Role') + '</span><h4>' + esc(j.role) + '</h4></div>' +
      postedHtml(j) +
      (j.lines.length ? body(j.lines) : '<div class="card-gap"></div>') +
      '<div class="apply-bar">' + (isUS(j)
        ? '<p class="apply-email"><strong>Send your resumes to <a href="mailto:recruitment@kirubintechnologies.biz?subject=' + encodeURIComponent((j.Code ? j.Code + ' - ' : '') + j.role) + '">recruitment@kirubintechnologies.biz</a></strong></p><p class="apply-note">By sending your resume you agree to our <a href="privacy-policy-us.html" target="_blank" rel="noopener">Privacy Policy (USA)</a>.</p>'
        : '<a class="btn" data-apply data-job-id="' + esc(j.id) + '" data-job-role="' + esc(j.role) + '" data-job-code="' + esc(j.Code) + '" href="jobapply.html?id=' + encodeURIComponent(j.id) + '&role=' + encodeURIComponent(j.role) + (j.Code ? '&code=' + encodeURIComponent(j.Code) : '') + '">Apply Now</a>') + '</div></article></div>';
  }

  function getActiveJobId() {
    var hashMatch = location.hash.match(/^#\/job\/(.+)$/);
    if (hashMatch) {
      var legacyId = decodeURIComponent(hashMatch.at(1)).trim();
      var cleanUrl = window.location.pathname + '?job=' + encodeURIComponent(legacyId);
      window.history.replaceState({}, '', cleanUrl);
      return legacyId;
    }

    var params = new URLSearchParams(window.location.search);
    var queryId = params.get('job');
    return queryId ? queryId.trim() : null;
  }

  var lastTracked = null;
  function trackPageView() {
    var loc = window.location.pathname + window.location.search;
    if (loc === lastTracked || typeof window.gtag !== 'function') return;
    lastTracked = loc;
    window.gtag('event', 'page_view', { page_title: document.title, page_location: window.location.href, page_path: loc });
  }

  function route() {
    window.scrollTo(0, 0);
    var jobId = getActiveJobId();
    nav.hidden = !jobId;
    // US jobs point to the US privacy policy; every other page keeps the general one.
    var openJob = jobId && jobs.filter(function (x) { return x.id === jobId; })[0];
    var policy = document.getElementById('privacyLink');
    if (policy) {
      var us = !!openJob && isUS(openJob);
      policy.href = us ? 'privacy-policy-us.html' : 'privacy-policy.html';
      policy.textContent = us ? 'Privacy Policy (USA)' : 'Privacy Policy';
    }
    if (jobId) {
      renderDetail(jobId);
    } else {
      document.title = 'Careers | Kirubin Technologies - IT, ITES, BPO & KPO Jobs';
      setDescription(DEFAULT_DESCRIPTION);
      setCanonical(SITE_BASE + '/');
      setJobPostingLd(null);
      renderList();
    }
    trackPageView();
  }

  // GA4 event when a candidate clicks "Apply Now" (page navigates away, so use a beacon).
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[data-apply]');
    if (!a || typeof window.gtag !== 'function') return;
    window.gtag('event', 'apply_click', {
      job_id: a.getAttribute('data-job-id'),
      job_role: a.getAttribute('data-job-role'),
      job_code: a.getAttribute('data-job-code') || '',
      transport_type: 'beacon'
    });
  });

  document.addEventListener('click', function (e) {
    var link = e.target.closest('a[data-spa-link]');
    if (!link) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigateTo(link.getAttribute('href'));
  });

  function start(silent) {
    var ssr = app.hasAttribute('data-ssr');
    if (!silent && !ssr) app.innerHTML = '<div class="state">Loading openings…</div>';
    load().then(function () {
      if (!silent || !document.activeElement || document.activeElement.id !== 'q') route();
      else if (document.getElementById('results')) renderResults(); // typing in the search box: update the results without losing the cursor
    })
      .catch(function () {
        if (loaded || jobs.length) return; // keep what is already shown
        if (!silent) app.innerHTML = '<div class="state">We could not load openings right now. Please try again shortly.</div>';
      });
  }

  // Render immediately from server-embedded data (search + filters show at once), refresh in background.
  if (Array.isArray(window.__JOBS__) && window.__JOBS__.length) {
    jobs = window.__JOBS__.map(normalize);
    loaded = true;
    route();
    start(true);
  } else {
    app.innerHTML = '<div class="state">Loading openings…</div>';
    start(false);
  }

  window.addEventListener('popstate', route);
  window.addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) start(true); });
  setInterval(function () { start(true); }, REFRESH_MS);
})();
