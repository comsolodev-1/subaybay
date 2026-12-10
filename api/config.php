
<?php
/**
 * SUBAYBAY configuration — EthioDeploy
 *
 * Database credentials are provided automatically
 * through the DATABASE_URL environment variable.
 */

$databaseUrl = getenv('DATABASE_URL');

if (!$databaseUrl) {
    throw new RuntimeException('DATABASE_URL environment variable is missing.');
}

$db = parse_url($databaseUrl);

if (
    $db === false ||
    empty($db['host']) ||
    empty($db['user']) ||
    empty($db['path'])
) {
    throw new RuntimeException('Invalid DATABASE_URL configuration.');
}

return [

    // Live deployment
    'env' => 'production',

    // EthioDeploy managed MySQL
    'db' => [
        'host'    => $db['host'],
        'port'    => $db['port'] ?? 3306,
        'name'    => rawurldecode(ltrim($db['path'], '/')),
        'user'    => rawurldecode($db['user']),
        'pass'    => rawurldecode($db['pass'] ?? ''),
        'charset' => 'utf8mb4',
    ],

    // Philippine timezone
    'timezone' => 'Asia/Manila',

    // Maximum report upload: 5 MB
    'max_upload_bytes' => 5 * 1024 * 1024,

    // Login protection
    'login_max_attempts'   => 5,
    'login_window_minutes' => 15,

    // Session configuration
    'session_idle_minutes' => 120,
    'session_name'         => 'SUBAYBAYSESSID',
];
