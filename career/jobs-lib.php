<?php
// Shared helpers: fetch job list from the Apps Script endpoint (cached) and parse fields.
const SITE_BASE = 'https://careers.kirubintechnologies.biz';
const CACHE_DIR = __DIR__ . '/cache';
const CACHE_TTL = 30; // seconds; matches the browser's 30-second refresh in app.js

function endpoint_url() {
    $cfg = @file_get_contents(__DIR__ . '/config.js');
    if ($cfg && preg_match("~ENDPOINT:\s*'([^']+)'~", $cfg, $m)) return $m[1];
    return null;
}

function cache_init() {
    if (!is_dir(CACHE_DIR)) {
        @mkdir(CACHE_DIR, 0755, true);
        @file_put_contents(CACHE_DIR . '/.htaccess', "Require all denied\nDeny from all\n");
    }
}

function cache_stale($store, $ttl = CACHE_TTL) { return time() - ($store['fetched'] ?? 0) > $ttl; }

// Call after the response has been sent: refreshes the cache without making the visitor wait.
function refresh_cache_after_response() {
    if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
    else { @ob_flush(); @flush(); }
    ignore_user_abort(true);
    set_time_limit(90);
    get_jobs(true);
}
function cache_is_stale() {
    $file = CACHE_DIR . '/jobs.json';
    $store = is_file($file) ? json_decode(@file_get_contents($file), true) : null;
    return !is_array($store) || cache_stale($store);
}

// Returns array of ['id','role','lines','posted','sheetPosted'] (Y-m-d). sheetPosted is the date from the sheet ('' if none);
// posted is that date, or the first-seen date when the sheet has none.
// $maxAge: how old the cached list may be before it is fetched again (job.php passes a smaller value when it cannot find a job).
function get_jobs($fetch = true, $maxAge = CACHE_TTL, $timeout = 60) {
    cache_init();
    $file = CACHE_DIR . '/jobs.json';
    $store = is_file($file) ? json_decode(@file_get_contents($file), true) : null;
    if (!is_array($store)) $store = ['fetched' => 0, 'jobs' => [], 'seen' => []];

    if ($fetch && cache_stale($store, $maxAge)) {
        $url = endpoint_url();
        if ($url) {
            $ch = curl_init($url);
            curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_TIMEOUT => $timeout]);
            $res = curl_exec($ch);
            curl_close($ch);
            $d = $res ? json_decode($res, true) : null;
            if (is_array($d) && !empty($d['ok']) && !empty($d['jobs'])) {
                $today = date('Y-m-d');
                $store['jobs'] = $d['jobs'];
                foreach ($d['jobs'] as $j) {
                    $id = (string)$j['id'];
                    if (!isset($store['seen'][$id])) $store['seen'][$id] = $today;
                }
                $store['fetched'] = time();
                @file_put_contents($file, json_encode($store), LOCK_EX);
            } else {
                // keep stale data; retry in a minute
                $store['fetched'] = time() - CACHE_TTL + 15;
                @file_put_contents($file, json_encode($store), LOCK_EX);
            }
        }
    }
    $out = [];
    foreach ($store['jobs'] as $j) {
        $id = (string)$j['id'];
        $lines = $j['lines'] ?? [];
        if ($lines && strtolower($lines[0]) === strtolower($j['role'])) array_shift($lines);
        $sheet = preg_match('/^\d{4}-\d{2}-\d{2}$/', $j['posted'] ?? '') ? $j['posted'] : '';
        $out[] = ['id' => $id, 'role' => $j['role'], 'lines' => $lines, 'posted' => $sheet ?: ($store['seen'][$id] ?? date('Y-m-d')), 'sheetPosted' => $sheet];
    }
    // Newest posted job first; jobs with no posted date go last. Ties keep sheet order (the index breaks them,
    // because usort is not stable before PHP 8).
    foreach ($out as $i => &$row) $row['_i'] = $i;
    unset($row);
    usort($out, function ($a, $b) { return strcmp($b['sheetPosted'], $a['sheetPosted']) ?: $a['_i'] <=> $b['_i']; });
    return $out;
}

function job_field($lines, $pattern) {
    foreach ($lines as $l) if (preg_match($pattern, $l, $m)) return trim($m[1]);
    return '';
}
function job_code($job)     { return job_field($job['lines'], '/\b(?:jd|job)\s*(?:code|id)\s*[:\-–]\s*([^\n,]+)/iu'); }
function job_location($job) { return job_field($job['lines'], '/location\s*[:\-]?\s*([^\n,]+?)(?=\s{2,}|,|\bsalary\b|\bexperience\b|$)/iu'); }
// A job is a US job when its Location line names the USA; those use the separate US application form.
function job_is_us($job) {
    foreach ($job['lines'] as $l) if (preg_match('/location\s*[:\-]?[^\n]*(?:\bUSA\b|\bU\.S\.A?\b|\bUnited States\b|,\s*US\b)/iu', $l)) return true;
    return false;
}
function job_experience($job) { return job_field($job['lines'], '/experience\s*[:\-]?\s*(\d[^\n,]*?)(?=\s{2,}|,|\bsalary\b|\blocation\b|$)/iu'); }

function job_posted_text($job) { return $job['sheetPosted'] ? date('j M Y', strtotime($job['sheetPosted'])) : ''; }

function posted_html($job) { $t = job_posted_text($job); return $t ? '<p class="posted-date">Posted on: ' . h($t) . '</p>' : ''; }

function job_url($id) { return SITE_BASE . '/?job=' . rawurlencode($id); }

function h($s) { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }

function job_company($job)  { return job_field($job['lines'], '/\b(?:company|client)(?:\s*name)?\s*[:\-–]\s*([^\n,]+)/iu'); }
function job_workmode($job) { return job_field($job['lines'], '/\bwork\s*mode\s*[:\-–]\s*([^\n,]+)/iu'); }
function job_shift($job)    { return job_field($job['lines'], '/shift\s*(?:time|timings?)?\s*[:\-]\s*([^\n,]+)/iu'); }

// ---- Markup identical to app.js (card(), body(), renderDetail()) so SSR and JS look the same ----
function is_heading($line) {
    return mb_strlen($line) <= 60 && (preg_match('/^(role overview|key responsibilities|key skills|mandatory skills|preferred qualifications|additional skills[^.]*|soft skills|candidate submission|job description|what would you do\??|responsibilities|requirements|qualifications|skills|about the role|important:?)$/iu', $line) || preg_match('/:\s*-?\s*$/u', $line));
}
function lis_html($items) { $o = ''; foreach ($items as $i) $o .= '<li>' . h($i) . '</li>'; return $o; }

function body_html($lines) {
    $out = ''; $group = [];
    $flush = function () use (&$out, &$group) { if ($group) { $out .= '<ul class="network-card-list">' . lis_html($group) . '</ul>'; $group = []; } };
    foreach ($lines as $line) {
        if (is_heading($line)) { $flush(); $out .= '<h3>' . h(preg_replace('/\s*:?\s*-?\s*$/u', '', $line)) . '</h3>'; }
        else $group[] = $line;
    }
    $flush();
    return $out;
}

function card_html($j, $n) {
    $code = job_code($j);
    $pairs = [['Company / Client', job_company($j)], ['Location', job_location($j)], ['Experience', job_experience($j)], ['Work mode', job_workmode($j)], ['Shift time', job_shift($j)]];
    $items = [];
    foreach ($pairs as $p) if ($p[1]) $items[] = $p[0] . ': ' . $p[1];
    return '<article class="network-card" style="animation-delay:' . (($n % 6) * 0.08) . 's"><div class="network-card-head">' .
        '<span class="label">' . ($code ? 'JD Code: ' . h($code) : 'Role') . '</span><h4>' . h($j['role']) . '</h4></div>' . posted_html($j) .
        ($items ? '<ul class="network-card-list">' . lis_html($items) . '</ul>' : '<div class="card-gap"></div>') .
        '<div class="card-foot"><a class="btn ghost" data-spa-link href="?job=' . h(rawurlencode($j['id'])) . '">More Details</a></div></article>';
}

function detail_html($j) {
    $code = job_code($j);
    return '<div class="detail"><a class="back" data-spa-link href="./">&larr; All openings</a><article class="network-card">' .
        '<div class="network-card-head"><span class="label">' . ($code ? 'JD Code: ' . h($code) : 'Role') . '</span><h4>' . h($j['role']) . '</h4></div>' .
        posted_html($j) .
        ($j['lines'] ? body_html($j['lines']) : '<div class="card-gap"></div>') .
        '<div class="apply-bar">' . (job_is_us($j)
        ? '<p class="apply-email"><strong>Send your resumes to <a href="mailto:recruitment@kirubintechnologies.biz?subject=' . h(rawurlencode(($code ? $code . ' - ' : '') . $j['role'])) . '">recruitment@kirubintechnologies.biz</a></strong></p><p class="apply-note">By sending your resume you agree to our <a href="privacy-policy-us.html" target="_blank" rel="noopener">Privacy Policy (USA)</a>.</p>'
        : '<a class="btn" href="jobapply.html?id=' . h(rawurlencode($j['id'])) . '&amp;role=' . h(rawurlencode($j['role'])) . ($code ? '&amp;code=' . h(rawurlencode($code)) : '') . '">Apply Now</a>') . '</div></article></div>';
}

// Inline the job list so app.js can render search + details instantly without waiting on the network.
function inject_jobs($html, $jobs) {
    $raw = [];
    foreach ($jobs as $j) $raw[] = ['id' => $j['id'], 'role' => $j['role'], 'lines' => $j['lines'], 'posted' => $j['sheetPosted']];
    $json = json_encode($raw, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP);
    return str_replace('<script src="config.js"></script>', '<script>window.__JOBS__=' . $json . ';</script>' . "
" . '<script src="config.js"></script>', $html);
}
