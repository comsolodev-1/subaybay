<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

function fail(int $code, string $message): void
{
    http_response_code($code);
    echo json_encode(['error' => $message]);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    fail(405, 'POST only.');
}

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '') {
    $originHost = parse_url($origin, PHP_URL_HOST);
    $thisHost = preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? '');
    if (!$originHost || strcasecmp($originHost, $thisHost) !== 0) {
        fail(403, 'Not allowed.');
    }
}

$config = require __DIR__ . '/chat_config.php';
$apiKey = trim((string)($config['gemini_api_key'] ?? ''));
$model = (string)($config['model'] ?? 'gemini-3.1-flash-lite');
if ($apiKey === '' || strpos($apiKey, 'PASTE_YOUR') === 0 || !preg_match('/^[A-Za-z0-9._-]+$/', $model)) {
    fail(500, 'Chatbot is not configured.');
}

// Simple per-IP limit: 10 messages a minute, 150 a day (skipped if the host has no writable temp folder).
$ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$limitFile = rtrim(sys_get_temp_dir(), '/\\') . '/subaybay_chat_' . md5($ip) . '.json';
$now = time();
$hits = [];
if (is_file($limitFile)) {
    $saved = json_decode((string)@file_get_contents($limitFile), true);
    $hits = is_array($saved) ? array_values(array_filter($saved, function ($time) use ($now) {
        return is_int($time) && $now - $time < 86400;
    })) : [];
}
$lastMinute = count(array_filter($hits, function ($time) use ($now) { return $now - $time < 60; }));
if ($lastMinute >= 10 || count($hits) >= 150) {
    fail(429, '429 Too Many Requests');
}
$hits[] = $now;
@file_put_contents($limitFile, json_encode($hits), LOCK_EX);

$body = json_decode((string)file_get_contents('php://input'), true);
$incoming = is_array($body) ? ($body['contents'] ?? null) : null;
if (!is_array($incoming) || count($incoming) < 1 || count($incoming) > 40) {
    fail(400, 'Bad request.');
}

$contents = [];
$totalLength = 0;
foreach ($incoming as $turn) {
    $role = is_array($turn) ? ($turn['role'] ?? '') : '';
    $text = is_array($turn) ? ($turn['parts'][0]['text'] ?? null) : null;
    if (!in_array($role, ['user', 'model'], true) || !is_string($text)) {
        fail(400, 'Bad request.');
    }
    $totalLength += strlen($text);
    $contents[] = ['role' => $role, 'parts' => [['text' => $text]]];
}
if (end($contents)['role'] !== 'user') {
    fail(400, 'Bad request.');
}
if ($totalLength > 12000) {
    fail(400, 'Message too long.');
}

$payload = json_encode([
    'systemInstruction' => ['parts' => [['text' => (string)require __DIR__ . '/chat_knowledge.php']]],
    'contents' => $contents,
    'generationConfig' => ['maxOutputTokens' => 400, 'temperature' => 0.5],
]);
$url = 'https://generativelanguage.googleapis.com/v1beta/models/' . $model . ':generateContent';
$headers = ['Content-Type: application/json', 'x-goog-api-key: ' . $apiKey];

if (function_exists('curl_init')) {
    $curl = curl_init($url);
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $payload,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 25,
    ]);
    $response = curl_exec($curl);
    $status = (int)curl_getinfo($curl, CURLINFO_HTTP_CODE);
    curl_close($curl);
} else {
    $context = stream_context_create(['http' => [
        'method' => 'POST', 'header' => implode("\r\n", $headers), 'content' => $payload, 'timeout' => 25, 'ignore_errors' => true,
    ]]);
    $response = @file_get_contents($url, false, $context);
    $status = 0;
    if (isset($http_response_header[0]) && preg_match('/\s(\d{3})\s/', $http_response_header[0], $match)) {
        $status = (int)$match[1];
    }
}

if ($response === false || $status === 0) {
    fail(502, 'Could not reach the AI service. Your host may block outgoing requests.');
}

$data = json_decode($response, true);
if ($status !== 200 || !is_array($data)) {
    $message = $status === 429 ? '429 Too Many Requests' : (is_array($data) ? ($data['error']['message'] ?? 'AI service error.') : 'AI service error.');
    fail($status >= 400 ? $status : 502, $message);
}

echo json_encode(['candidates' => $data['candidates'] ?? []]);
