<?php
require __DIR__ . '/jobs-lib.php';
header('Content-Type: application/xml; charset=utf-8');
header('Cache-Control: no-cache, must-revalidate');

$jobs = get_jobs();
echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
echo '  <url><loc>' . h(SITE_BASE . '/') . '</loc><changefreq>daily</changefreq><priority>1.0</priority></url>' . "\n";
foreach ($jobs as $j) {
    echo '  <url><loc>' . h(job_url($j['id'])) . '</loc><lastmod>' . h($j['posted']) . '</lastmod><changefreq>daily</changefreq><priority>0.8</priority></url>' . "\n";
}
echo '  <url><loc>' . h(SITE_BASE . '/privacy-policy.html') . '</loc><changefreq>yearly</changefreq><priority>0.3</priority></url>' . "\n";
echo '</urlset>' . "\n";
