<?php
/** Super admin: reporting activities (create / list / edit / delete). */

const FREQUENCIES = ['MONTHLY', 'QUARTERLY', 'SEMI-ANNUAL', 'ANNUAL'];

function activity_json(array $r, array $barangayIds)
{
    return [
        'id'          => (int)$r['id'],
        'title'       => $r['title'],
        'description' => $r['description'],
        'frequency'   => $r['frequency'],
        'period'      => $r['period_label'],
        'deadline'    => $r['deadline_at'],
        'cutoff'      => $r['cutoff_at'],
        'status'      => $r['status'],
        'ended'       => $r['status'] === 'closed' || $r['cutoff_at'] < now_sql(),
        'assigned'    => (int)$r['assigned'],
        'submitted'   => (int)$r['submitted'],
        'confirmed'   => (int)$r['confirmed'],
        'barangayIds' => $barangayIds,
    ];
}

function route_activities($method, array $p)
{
    $user = require_login(['super-admin']);

    if ($method === 'GET' && count($p) === 0) {
        $rows = q_all("SELECT a.*,
                (SELECT COUNT(*) FROM activity_barangays ab WHERE ab.activity_id = a.id) AS assigned,
                (SELECT COUNT(*) FROM submissions s WHERE s.activity_id = a.id) AS submitted,
                (SELECT COUNT(*) FROM submissions s WHERE s.activity_id = a.id AND s.status = 'confirmed') AS confirmed
            FROM activities a ORDER BY a.deadline_at DESC, a.id DESC");
        $map = [];
        foreach (q_all('SELECT activity_id, barangay_id FROM activity_barangays ORDER BY barangay_id') as $r) {
            $map[(int)$r['activity_id']][] = (int)$r['barangay_id'];
        }
        json_out(array_map(function ($r) use ($map) {
            return activity_json($r, isset($map[(int)$r['id']]) ? $map[(int)$r['id']] : []);
        }, $rows));
    }

    if ($method === 'POST' && count($p) === 0) {
        $data = validate_activity(read_body());
        $pdo  = db();
        $pdo->beginTransaction();
        q('INSERT INTO activities (title, description, frequency, period_label, deadline_at, cutoff_at, status, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [$data['title'], $data['description'], $data['frequency'], $data['period'],
             $data['deadline'], $data['cutoff'], $data['status'], $user['id']]);
        $id = (int)$pdo->lastInsertId();
        foreach ($data['barangayIds'] as $bid) {
            q('INSERT INTO activity_barangays (activity_id, barangay_id) VALUES (?, ?)', [$id, $bid]);
        }
        $pdo->commit();
        json_out(['id' => $id, 'message' => 'Activity created.'], 201);
    }

    if (count($p) === 1) {
        $id = route_id($p[0]);
        if (!q_one('SELECT id FROM activities WHERE id = ?', [$id])) {
            fail(404, 'Activity not found.');
        }

        if ($method === 'PUT') {
            $data = validate_activity(read_body());
            $pdo  = db();
            $pdo->beginTransaction();

            $current = array_map('intval', array_column(
                q_all('SELECT barangay_id FROM activity_barangays WHERE activity_id = ?', [$id]), 'barangay_id'));
            $remove = array_values(array_diff($current, $data['barangayIds']));
            if ($remove) {
                $blocked = q_all('SELECT b.name FROM submissions s JOIN barangays b ON b.id = s.barangay_id
                                  WHERE s.activity_id = ? AND s.barangay_id IN (' . placeholders(count($remove)) . ')',
                    array_merge([$id], $remove));
                if ($blocked) {
                    $pdo->rollBack();
                    fail(409, 'Cannot unassign barangays that already submitted: ' . implode(', ', array_column($blocked, 'name')) . '.');
                }
                q('DELETE FROM activity_barangays WHERE activity_id = ? AND barangay_id IN (' . placeholders(count($remove)) . ')',
                    array_merge([$id], $remove));
            }
            foreach (array_diff($data['barangayIds'], $current) as $bid) {
                q('INSERT INTO activity_barangays (activity_id, barangay_id) VALUES (?, ?)', [$id, $bid]);
            }
            q('UPDATE activities SET title = ?, description = ?, frequency = ?, period_label = ?,
                      deadline_at = ?, cutoff_at = ?, status = ? WHERE id = ?',
                [$data['title'], $data['description'], $data['frequency'], $data['period'],
                 $data['deadline'], $data['cutoff'], $data['status'], $id]);
            $pdo->commit();
            json_out(['message' => 'Activity saved.']);
        }

        if ($method === 'DELETE') {
            $files = q_all('SELECT file_path FROM submissions WHERE activity_id = ?', [$id]);
            q('DELETE FROM activities WHERE id = ?', [$id]);   // submissions + events cascade
            foreach ($files as $f) {
                delete_stored_file($f['file_path']);
            }
            json_out(['message' => 'Activity and its submissions were deleted.']);
        }
    }
}

function validate_activity(array $b)
{
    $title    = field_required($b, 'title', 150, 'Activity title');
    $desc     = field_required($b, 'description', 5000, 'Description');
    $freq     = field_str($b, 'frequency', 20);
    $period   = field_required($b, 'period', 60, 'Reporting period');
    $deadline = parse_datetime(isset($b['deadline']) ? $b['deadline'] : '');
    $cutoff   = parse_datetime(isset($b['cutoff']) ? $b['cutoff'] : '');
    $status   = field_str($b, 'status', 10);
    if ($status === '') {
        $status = 'open';
    }

    if (!in_array($freq, FREQUENCIES, true)) {
        fail(400, 'Choose a valid frequency.');
    }
    if (!$deadline) {
        fail(400, 'Please enter a valid on-time deadline.');
    }
    if (!$cutoff) {
        fail(400, 'Please enter a valid hard cut-off.');
    }
    if ($cutoff < $deadline) {
        fail(400, 'The hard cut-off cannot be earlier than the on-time deadline.');
    }
    if (!in_array($status, ['open', 'closed'], true)) {
        fail(400, 'Status must be open or closed.');
    }

    $ids = isset($b['barangayIds']) && is_array($b['barangayIds']) ? array_values(array_unique(array_map('intval', $b['barangayIds']))) : [];
    if (!$ids) {
        fail(400, 'Select at least one barangay.');
    }
    $found = (int)q_val('SELECT COUNT(*) FROM barangays WHERE id IN (' . placeholders(count($ids)) . ')', $ids);
    if ($found !== count($ids)) {
        fail(400, 'One of the selected barangays does not exist.');
    }

    return ['title' => $title, 'description' => $desc, 'frequency' => $freq, 'period' => $period,
            'deadline' => $deadline, 'cutoff' => $cutoff, 'status' => $status, 'barangayIds' => $ids];
}
