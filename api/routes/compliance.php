<?php
/** Captain + secretary: how my barangay's score was calculated.  GET compliance?title=&frequency=&period= */

require_once __DIR__ . '/rankings.php';

function route_compliance($method, array $p)
{
    $user = require_login(['captain', 'secretary']);
    if ($method !== 'GET' || count($p) !== 0) {
        return;
    }
    $filters = score_filters_from_query();
    $filters['barangayId'] = (int)$user['barangay_id'];
    $now = now_sql();

    $rows = []; $earned = 0.0; $possible = 0.0;
    foreach (assignment_rows($filters) as $r) {
        $s = score_row($r, $now);
        $earned   += $s['points'];
        $possible += $s['possible'];
        $rows[] = [
            'activityId'  => (int)$r['activity_id'],
            'activity'    => $r['title'],
            'period'      => $r['period_label'],
            'frequency'   => $r['frequency'],
            'deadline'    => $r['deadline_at'],
            'submittedAt' => $r['submitted_at'],
            'result'      => $s['result'],
            'resultLabel' => RESULT_LABELS[$s['result']],
            'earned'      => $s['points'],
            'possible'    => $s['possible'],
        ];
    }
    json_out([
        'rate'     => $possible > 0 ? round(100 * $earned / $possible, 1) : null,
        'earned'   => $earned,
        'possible' => $possible,
        'rows'     => $rows,
    ]);
}
