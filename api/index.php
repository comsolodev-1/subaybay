<?php
/**
 * SUBAYBAY API front controller.
 *
 * Every request looks like:   api/index.php?r=<route>[&other=params]
 * e.g.  api/index.php?r=submissions/12/review
 *
 * (A query-string route is used on purpose: it needs no URL rewriting, so it
 *  behaves the same on XAMPP and on free hosts such as InfinityFree.)
 */

require __DIR__ . '/lib/bootstrap.php';
require __DIR__ . '/lib/scoring.php';
require __DIR__ . '/lib/files.php';
require __DIR__ . '/lib/format.php';

enforce_csrf_header();

$route = trim((string)(isset($_GET['r']) ? $_GET['r'] : ''), '/');
$parts = $route === '' ? [] : explode('/', $route);
$root  = isset($parts[0]) ? $parts[0] : '';
$GLOBALS['SUBAYBAY_ROUTE_ROOT'] = $root;

// route root => [file in routes/, handler function]
$routes = [
    'login'        => ['auth',         'route_login'],
    'logout'       => ['auth',         'route_logout'],
    'me'           => ['auth',         'route_me'],
    'password'     => ['auth',         'route_password'],
    'profile'      => ['auth',         'route_profile'],
    'accounts'     => ['accounts',     'route_accounts'],
    'barangays'    => ['public',       'route_barangays'],
    'public'       => ['public',       'route_public'],
    'activities'   => ['activities',   'route_activities'],
    'requirements' => ['requirements', 'route_requirements'],
    'submissions'  => ['submissions',  'route_submissions'],
    'updates'      => ['updates',      'route_updates'],
    'officials'    => ['officials',    'route_officials'],
    'rankings'     => ['rankings',     'route_rankings'],
    'compliance'   => ['compliance',   'route_compliance'],
    'dashboard'    => ['dashboard',    'route_dashboard'],
    'reports'      => ['reports',      'route_reports'],
];

if (!isset($routes[$root])) {
    fail(404, 'Not found.');
}

require __DIR__ . '/routes/' . $routes[$root][0] . '.php';
$routes[$root][1](request_method(), array_slice($parts, 1));

// A handler that does not exit means the method / path combination does not exist.
fail(404, 'Not found.');
