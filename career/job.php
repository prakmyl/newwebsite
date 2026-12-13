<?php
// Server-side rendering of /?job=ID: serves index.html with job-specific head tags,
// JobPosting JSON-LD and crawlable content. app.js then takes over in the browser.
require __DIR__ . '/jobs-lib.php';

$html = file_get_contents(__DIR__ . '/index.html');
$id = isset($_GET['job']) ? trim((string)$_GET['job']) : '';
$job = null;
$allJobs = get_jobs(true, CACHE_TTL, 6); // refreshes a stale list first (the feed answers in a second or two); after 6 seconds the old list is used
foreach ($allJobs as $j) if ($j['id'] === $id) { $job = $j; break; }

header('Content-Type: text/html; charset=utf-8');
// A job missing from the cache may have been added to the sheet moments ago: fetch the list now (at most every 10 seconds)
// before deciding it does not exist, so a new post does not show "no longer available" for minutes.
if (!$job) {
    $allJobs = get_jobs(true, 10, 12);
    foreach ($allJobs as $j) if ($j['id'] === $id) { $job = $j; break; }
}
if (!$job && !$allJobs) {
    // Cache not warm yet: serve the plain shell; app.js loads the job from the endpoint.
    echo $html;
    if (cache_is_stale()) refresh_cache_after_response();
    exit;
}
if (!$job) {
    http_response_code(404);
    header('X-Robots-Tag: noindex');
    $html = str_replace('<main class="page" id="app" aria-live="polite"></main>',
        '<main class="page" id="app"><p>This position is no longer available.</p><a href="/">View all openings</a></main>', $html);
    echo inject_jobs($html, $allJobs);
    exit;
}

$role = $job['role'];
$code = job_code($job);
$loc = job_location($job);
$exp = job_experience($job);
$url = job_url($id);
$title = $role . ' | Careers | Kirubin Technologies';
$desc = ($code ? "JD Code $code. " : '') . "Apply for $role at Kirubin Technologies" . ($loc ? " - $loc" : '') . ($exp ? ", $exp experience" : '') . '.';

$items = '';
foreach ($job['lines'] as $l) $items .= '<li>' . h($l) . '</li>';
$descHtml = '<ul>' . $items . '</ul>';

$ld = [
    '@context' => 'https://schema.org',
    '@type' => 'JobPosting',
    'title' => $role,
    'description' => $descHtml,
    'datePosted' => $job['posted'],
    'employmentType' => 'FULL_TIME',
    'directApply' => true,
    'url' => $url,
    'hiringOrganization' => ['@type' => 'Organization', 'name' => 'Kirubin Technologies', 'sameAs' => 'https://kirubintechnologies.biz', 'logo' => SITE_BASE . '/kirubinlogo-192.png'],
    'jobLocation' => ['@type' => 'Place', 'address' => ['@type' => 'PostalAddress', 'addressLocality' => $loc ?: (job_is_us($job) ? 'United States' : 'India'), 'addressCountry' => job_is_us($job) ? 'US' : 'IN']],
];
if ($code) $ld['identifier'] = ['@type' => 'PropertyValue', 'name' => 'Kirubin Technologies', 'value' => $code];
$ldJson = json_encode($ld, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG);

$html = preg_replace('~<title>.*?</title>~s', '<title>' . h($title) . '</title>', $html, 1);
$html = preg_replace('~(<meta name="description" content=")[^"]*(")~', '$1' . h($desc) . '$2', $html, 1);
$html = preg_replace('~(<link rel="canonical"[^>]*href=")[^"]*(")~', '$1' . h($url) . '$2', $html, 1);
$html = preg_replace('~(<meta property="og:url" content=")[^"]*(")~', '$1' . h($url) . '$2', $html, 1);
$html = preg_replace('~(<meta property="og:title" content=")[^"]*(")~', '$1' . h($title) . '$2', $html, 1);
$html = preg_replace('~(<meta property="og:description" content=")[^"]*(")~', '$1' . h($desc) . '$2', $html, 1);
$html = str_replace('</head>', '<script type="application/ld+json" id="jobposting-ld">' . $ldJson . "</script>\n</head>", $html);
$body = '<main class="page" id="app" aria-live="polite" data-ssr="1">' . detail_html($job) . '</main>';
$html = str_replace('<main class="page" id="app" aria-live="polite"></main>', $body, $html);
if (job_is_us($job)) $html = str_replace('<a href="privacy-policy.html" id="privacyLink">Privacy Policy</a>', '<a href="privacy-policy-us.html" id="privacyLink">Privacy Policy (USA)</a>', $html);
$html = str_replace('<nav class="nav" id="nav" hidden>', '<nav class="nav" id="nav">', $html);
echo inject_jobs($html, $allJobs);
if (cache_is_stale()) refresh_cache_after_response();
