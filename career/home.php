<?php
// Server-side rendering of the careers home page: the job list is in the HTML so Google
// sees real content. app.js then takes over in the browser.
require __DIR__ . '/jobs-lib.php';

$html = file_get_contents(__DIR__ . '/index.html');
$jobs = get_jobs(true, CACHE_TTL, 6); // refreshes a stale list first (the feed answers in a second or two); after 6 seconds the old list is used

header('Content-Type: text/html; charset=utf-8');

$count = count($jobs);
$cards = '';
foreach ($jobs as $n => $j) $cards .= card_html($j, $n);
$body = '<main class="page" id="app" aria-live="polite" data-ssr="1"><div class="page-head"><h1>Build Your Career. <span>Grow With Us.</span></h1>' .
    '<p>Explore current openings across IT, ITES, BPO and KPO and find the role that fits your skills and ambitions.</p></div>' .
    ($count ? '<div id="results"><p class="count">' . $count . ' open position' . ($count === 1 ? '' : 's') . '</p><div class="grid">' . $cards . '</div></div>' : '<div class="state">Loading openings…</div>') .
    '</main>';
$html = str_replace('<main class="page" id="app" aria-live="polite"></main>', $body, $html);
echo inject_jobs($html, $jobs);
if (cache_is_stale()) refresh_cache_after_response();
