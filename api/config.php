<?php
/**
 * SUBAYBAY configuration.
 *
 * The values below work out of the box on a default XAMPP install
 * (MySQL user "root", empty password, database "subaybay").
 *
 * FOR INFINITYFREE: replace the 'db' values with the ones shown in
 * Client Area -> MySQL Databases, and change 'env' to 'production'.
 * See README.md, section "Deploying to InfinityFree".
 *
 * Never publish this file with real credentials (e.g. on GitHub).
 */
return [

    // 'local'      : XAMPP / testing. Detailed errors are logged, and the
    //                forced "change your password on first login" step is skipped.
    // 'production' : live site. Forced password change is enforced and the
    //                session cookie is marked Secure when served over HTTPS.
    'env' => 'local',

    'db' => [
        'host'    => 'localhost',          // InfinityFree: e.g. sql123.infinityfree.com
        'port'    => 3306,
        'name'    => 'subaybay',           // InfinityFree: e.g. if0_12345678_subaybay
        'user'    => 'root',               // InfinityFree: e.g. if0_12345678
        'pass'    => '',                   // InfinityFree: your MySQL password
        'charset' => 'utf8mb4',
    ],

    // All dates are stored and displayed in this timezone (Philippines).
    'timezone' => 'Asia/Manila',

    // Largest report / attachment accepted, in bytes (5 MB).
    // Your host's PHP limits (upload_max_filesize, post_max_size) must be at least this big.
    'max_upload_bytes' => 5 * 1024 * 1024,

    // Sign-in protection: after this many wrong passwords for one
    // username + IP address, sign-in is blocked for the window below.
    'login_max_attempts'   => 5,
    'login_window_minutes' => 15,

    // A signed-in user is signed out after this many idle minutes.
    'session_idle_minutes' => 120,
    'session_name'         => 'SUBAYBAYSESSID',
];
