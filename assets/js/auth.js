/* Sign-in for the login page and the public viewer's sign-in popup.
   Talks to the PHP API; works from any folder (XAMPP sub-folder or a site root). */
const SubaybayAuth = (() => {
  const BASE = document.currentScript.src.replace(/assets\/js\/auth\.js.*$/, '');
  const API = BASE + 'api/index.php';

  async function login(username, password) {
    try {
      const response = await fetch(`${API}?r=login`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'SubayBay' },
        body: JSON.stringify({ username: (username || '').trim(), password })
      });
      let data = {};
      try { data = await response.json(); } catch { /* not JSON */ }
      if (!response.ok) {
        return { ok: false, message: data.message || 'Sign-in failed. Please try again.' };
      }
      return { ok: true, user: { ...data, home: `${BASE}${data.role}/dashboard.html` } };
    } catch {
      return { ok: false, message: 'Cannot reach the server. Check that Apache and MySQL are running.' };
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const modalForm = document.getElementById('signinModalForm');
    if (!modalForm) return;
    modalForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      const status = document.getElementById('signinModalStatus');
      status.textContent = 'Signing in…';
      status.dataset.state = '';
      const result = await login(document.getElementById('modalUsername').value, document.getElementById('modalPassword').value);
      if (result.ok) {
        window.location.href = result.user.home;
        return;
      }
      status.textContent = result.message;
      status.dataset.state = 'error';
    }, true);
  });

  return { login };
})();
