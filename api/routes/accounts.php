<?php
/** Super admin: manage the barangay captain / secretary accounts. */

function route_accounts($method, array $p)
{
    $admin = require_login(['super-admin']);

    // GET accounts
    if ($method === 'GET' && count($p) === 0) {
        $rows = q_all("SELECT u.id, u.username, u.full_name, u.role, u.status, u.last_login_at,
                              u.barangay_id, b.name AS barangay
                       FROM users u JOIN barangays b ON b.id = u.barangay_id
                       WHERE u.role IN ('captain', 'secretary')
                       ORDER BY b.name, u.role");
        json_out(array_map(function ($r) {
            return [
                'id'          => (int)$r['id'],
                'username'    => $r['username'],
                'name'        => $r['full_name'],
                'role'        => $r['role'],
                'roleLabel'   => $r['role'] === 'captain' ? 'Barangay Captain' : 'Barangay Secretary',
                'status'      => $r['status'],
                'barangayId'  => (int)$r['barangay_id'],
                'barangay'    => $r['barangay'],
                'lastLoginAt' => $r['last_login_at'],
            ];
        }, $rows));
    }

    if (count($p) === 2) {
        $id     = route_id($p[0]);
        $target = q_one("SELECT id, role FROM users WHERE id = ? AND role IN ('captain', 'secretary')", [$id]);
        if (!$target) {
            fail(404, 'Account not found.');
        }

        // PUT accounts/:id/status   { status: active | inactive }
        if ($p[1] === 'status' && $method === 'PUT') {
            $status = field_str(read_body(), 'status', 10);
            if (!in_array($status, ['active', 'inactive'], true)) {
                fail(400, 'Status must be active or inactive.');
            }
            q('UPDATE users SET status = ? WHERE id = ?', [$status, $id]);
            json_out(['status' => $status]);
        }

        // POST accounts/:id/reset-password   { newPassword?: string }
        if ($p[1] === 'reset-password' && $method === 'POST') {
            $given = field_str(read_body(), 'newPassword', 72, 'Temporary password');
            if ($given !== '') {
                if ($problem = password_problem($given)) {
                    fail(400, $problem);
                }
                $temp = $given;
            } else {
                // No look-alike characters (0/O, 1/l/I) so it is easy to read out loud.
                $alphabet = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
                $temp = '';
                for ($i = 0; $i < 10; $i++) {
                    $temp .= $alphabet[random_int(0, strlen($alphabet) - 1)];
                }
                $temp .= random_int(10, 99);   // guarantees at least one digit
            }
            q('UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?',
                [password_hash($temp, PASSWORD_DEFAULT), $id]);
            q('DELETE FROM login_attempts WHERE username = (SELECT username FROM users WHERE id = ?)', [$id]);
            json_out(['temporaryPassword' => $temp,
                      'message' => 'Password reset. Give this temporary password to the account holder.']);
        }
    }
}
