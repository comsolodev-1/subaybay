/* =====================================================================
   SUBAYBAY core (all staff portals)
   - talks to the PHP API   (window.SB.api)
   - session guard, sidebar user card, clock, sign-out
   - small UI helpers: tables, pager, modals, toasts, selects, dates
   Nothing in here stores data in the browser: everything comes from MySQL.
   ===================================================================== */
(function () {
  "use strict";

  // Works in any folder (http://localhost/subaybay/, a domain root, a sub-domain...).
  const BASE = document.currentScript.src.replace(/assets\/js\/core\.js.*$/, "");
  const API = BASE + "api/index.php";
  const role = document.body.dataset.role;
  const tab = document.body.dataset.tab;
  const $ = (id) => document.getElementById(id);

  const esc = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  /* ------------------------------ API ------------------------------ */

  async function api(route, method = "GET", body, opts = {}) {
    const [path, query] = route.split("?");
    const url = `${API}?r=${path}${query ? "&" + query : ""}`;
    const headers = { "X-Requested-With": "SubayBay" };
    let payload;
    if (body instanceof FormData) {
      payload = body;
    } else if (body !== undefined && body !== null) {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }
    let verb = method;
    if (method === "PUT" || method === "DELETE") {
      headers["X-HTTP-Method-Override"] = method; // some free hosts block PUT/DELETE
      verb = "POST";
    }

    let res;
    try {
      res = await fetch(url, { method: verb, headers, body: payload, credentials: "same-origin" });
    } catch (error) {
      if (!opts.silent) toast("Cannot reach the server. Check your connection and try again.", "error");
      error.handled = true;
      throw error;
    }
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch { data = { message: "The server sent an unexpected response." }; }

    if (res.status === 401) {
      location.replace(BASE + "index.html");
      throw new Error("Signed out");
    }
    if (res.status === 403 && data.code === "password_change_required") {
      forcePasswordChange();
      throw new Error(data.message);
    }
    if (!res.ok) {
      if (!opts.silent) toast(data.message || "Request failed.", "error");
      const error = new Error(data.message || "Request failed.");
      error.status = res.status;
      error.handled = true;          // the user has already been told (toast); do not log it again
      throw error;
    }
    return data;
  }

  const fileHref = (submissionId, inline) =>
    `${API}?r=submissions/${submissionId}/file${inline ? "&inline=1" : ""}`;
  const updateFileHref = (updateId, isPublic) =>
    `${API}?r=${isPublic ? "public/" : ""}updates/${updateId}/file&inline=1`;

  /* ------------------------------ dates ----------------------------- */

  // The server sends "2026-11-30 17:00:00" in Philippine time; show it exactly as stored.
  const parse = (s) => (s ? new Date(String(s).replace(" ", "T")) : null);
  const date = (s) => (s ? parse(s).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "2-digit" }) : "—");
  const dateTime = (s) => (s
    ? parse(s).toLocaleString("en-US", { year: "numeric", month: "short", day: "2-digit", hour: "numeric", minute: "2-digit" })
    : "—");
  const inputDT = (s) => (s ? String(s).slice(0, 16).replace(" ", "T") : "");
  const toLocalInput = (d) => {
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  const points = (n) => Number(n).toFixed(1);
  const percent = (n) => (n === null || n === undefined ? "—" : `${Number(n).toFixed(n % 1 ? 1 : 0)}%`);

  /* --------------------------- tiny UI helpers ---------------------- */

  function toast(message, type = "info") {
    let host = $("sb-toasts");
    if (!host) {
      host = document.createElement("div");
      host.id = "sb-toasts";
      host.style.cssText = "position:fixed;top:16px;right:16px;z-index:100000;display:flex;flex-direction:column;gap:8px;max-width:360px;";
      document.body.appendChild(host);
    }
    const bg = type === "error" ? "#B91C1C" : type === "success" ? "#15803D" : "#1E293B";
    const item = document.createElement("div");
    item.setAttribute("role", type === "error" ? "alert" : "status");
    item.style.cssText = `background:${bg};color:#fff;padding:11px 14px;border-radius:8px;font-size:13px;line-height:1.4;box-shadow:0 6px 18px rgba(15,23,42,.25);`;
    item.textContent = message;
    host.appendChild(item);
    setTimeout(() => item.remove(), type === "error" ? 7000 : 4000);
  }

  const openModals = [];
  function modal(id, visible) {
    const el = $(id);
    if (!el) return;
    el.hidden = !visible;
    el.classList.toggle("open", visible);
    el.style.display = visible ? "flex" : "none";
    const at = openModals.indexOf(id);
    if (visible && at === -1) openModals.push(id);
    if (!visible && at !== -1) openModals.splice(at, 1);
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && openModals.length) modal(openModals[openModals.length - 1], false);
  });
  /** Wire several buttons to close one modal. */
  function closeButtons(modalId, ...buttonIds) {
    buttonIds.forEach((b) => $(b)?.addEventListener("click", () => modal(modalId, false)));
  }

  /** Replace a <select>'s options. items = strings or {value,label}. */
  function fillSelect(id, items, allLabel) {
    const select = $(id);
    if (!select) return;
    const previous = select.value;
    const options = [];
    if (allLabel) options.push(`<option value="all">${esc(allLabel)}</option>`);
    items.forEach((item) => {
      const v = typeof item === "object" ? item.value : item;
      const l = typeof item === "object" ? item.label : item;
      options.push(`<option value="${esc(v)}">${esc(l)}</option>`);
    });
    select.innerHTML = options.join("");
    if ([...select.options].some((o) => o.value === previous)) select.value = previous;
  }

  const unique = (list) => [...new Set(list.filter((x) => x !== null && x !== undefined && x !== ""))];

  /** Returns render(rows) that draws <tr>s (rowFn returns the <td>…</td> string). */
  function tableRenderer(tbodyId, rowFn, emptyMessage = "No records found.") {
    const tbody = $(tbodyId);
    const cols = tbody.closest("table")?.querySelectorAll("thead th").length || 1;
    return (rows) => {
      tbody.innerHTML = rows.length
        ? rows.map((r) => `<tr>${rowFn(r)}</tr>`).join("")
        : `<tr><td colspan="${cols}" style="text-align:center;color:#64748B;padding:28px 12px;">${esc(emptyMessage)}</td></tr>`;
    };
  }

  /** Click delegation: handler(element, event) for clicks on `selector` inside the container. */
  function delegate(containerId, selector, handler) {
    const box = $(containerId);
    if (!box) return;
    box.addEventListener("click", (e) => {
      const hit = e.target.closest(selector);
      if (hit && box.contains(hit)) handler(hit, e);
    });
  }

  /* ------------------------------- pager ---------------------------- */

  const PAGER_CLASSES = {
    "super-admin": { nav: "page-btn", num: "page-btn" },
    captain: { nav: "cap-page-btn", num: "cap-page-num" },
    secretary: { nav: "sec-page-btn", num: "sec-page-btn" }
  };

  /**
   * Client-side paging for a list that the API already returned.
   * anchorId = the <tbody> (or card list) whose section holds the footer.
   * render(pageItems) draws one page.  Call .set(items) whenever filters change.
   */
  function pager(anchorId, render, { size = 10, noun = "results" } = {}) {
    const anchor = $(anchorId);
    const section = anchor.closest("section") || anchor.parentElement.parentElement;
    const info = section.querySelector('[id$="showing-text"], [id$="count-info"]');
    const controls = section.querySelector('[class*="pagination-controls"], [class$="-pagination"], [id$="-pagination"]');
    const cls = PAGER_CLASSES[role] || PAGER_CLASSES["super-admin"];
    let items = [];
    let page = 1;

    function draw() {
      const total = items.length;
      const pages = Math.max(1, Math.ceil(total / size));
      page = Math.min(Math.max(1, page), pages);
      const from = total ? (page - 1) * size + 1 : 0;
      const to = Math.min(total, page * size);
      render(items.slice((page - 1) * size, page * size));
      if (info) info.textContent = total ? `Showing ${from}–${to} of ${total} ${noun}` : `No ${noun} found`;
      if (!controls) return;
      if (total <= size) {
        controls.innerHTML = total
          ? `<button type="button" class="${cls.nav}" disabled>Previous</button><button type="button" class="${cls.num} active" disabled>1</button><button type="button" class="${cls.nav}" disabled>Next</button>`
          : "";
        return;
      }
      const start = Math.max(1, Math.min(page - 2, pages - 4));
      const numbers = [];
      for (let n = start; n <= Math.min(pages, start + 4); n++) {
        numbers.push(`<button type="button" class="${cls.num} ${n === page ? "active" : ""}" data-page="${n}">${n}</button>`);
      }
      controls.innerHTML =
        `<button type="button" class="${cls.nav}" data-page="${page - 1}" ${page === 1 ? "disabled" : ""}>Previous</button>` +
        numbers.join("") +
        `<button type="button" class="${cls.nav}" data-page="${page + 1}" ${page === pages ? "disabled" : ""}>Next</button>`;
    }

    controls?.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-page]");
      if (!b || b.disabled) return;
      page = Number(b.dataset.page);
      draw();
    });

    return {
      set(list) { items = list; page = 1; draw(); },
      refresh() { draw(); }
    };
  }

  /* ------------------------------ badges ---------------------------- */

  const STATUS_TONE = {
    pending_captain: "amber", returned: "amber", pending_dilg: "gray", confirmed: "green", denied: "red",
    pending: "amber", revision: "amber", captain: "amber", submitted: "gray", overdue: "red"
  };
  const pill = (label, tone) => `<span class="pill pill-${tone}">${esc(label)}</span>`;
  const statusPill = (key, label) => pill(label, STATUS_TONE[key] || "gray");
  const timingPill = (timing) => timing
    ? `<span class="timing-sub-pill timing-sub-${timing === "late" ? "late" : "ontime"}">${timing === "late" ? "Late" : "On time"}</span>`
    : "";
  const fileLink = (sub) => (sub.fileName
    ? `<a class="file-link-chip" href="${fileHref(sub.id ?? sub.submissionId, true)}" target="_blank" rel="noopener">${esc(sub.fileName)}</a>`
    : "—");

  /* -------------------- forced password change (production) --------- */

  let passwordPromptOpen = false;
  function forcePasswordChange() {
    if (passwordPromptOpen) return;
    passwordPromptOpen = true;
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;inset:0;background:rgba(15,23,42,.75);z-index:100001;display:flex;align-items:center;justify-content:center;padding:16px;";
    box.innerHTML = `
      <form id="sb-force-pw" style="background:#fff;border-radius:12px;padding:26px;width:100%;max-width:400px;font-family:inherit;">
        <h3 style="margin:0 0 6px;font-size:18px;color:#0F172A;">Choose a new password</h3>
        <p style="margin:0 0 16px;font-size:13px;color:#475569;line-height:1.5;">You are using a temporary password. Set your own password to continue.
          Use at least 8 characters with a letter and a number.</p>
        <label style="font-size:12px;font-weight:600;color:#334155;">Temporary (current) password</label>
        <input id="sb-pw-cur" type="password" required autocomplete="current-password" style="width:100%;box-sizing:border-box;margin:4px 0 12px;padding:9px 10px;border:1px solid #CBD5E1;border-radius:6px;">
        <label style="font-size:12px;font-weight:600;color:#334155;">New password</label>
        <input id="sb-pw-new" type="password" required minlength="8" autocomplete="new-password" style="width:100%;box-sizing:border-box;margin:4px 0 12px;padding:9px 10px;border:1px solid #CBD5E1;border-radius:6px;">
        <label style="font-size:12px;font-weight:600;color:#334155;">Confirm new password</label>
        <input id="sb-pw-confirm" type="password" required minlength="8" autocomplete="new-password" style="width:100%;box-sizing:border-box;margin:4px 0 16px;padding:9px 10px;border:1px solid #CBD5E1;border-radius:6px;">
        <div style="display:flex;gap:10px;justify-content:flex-end;">
          <button type="button" id="sb-pw-out" class="btn-outline">Sign out</button>
          <button type="submit" class="btn-crimson">Save password</button>
        </div>
      </form>`;
    document.body.appendChild(box);
    $("sb-pw-cur").focus();
    $("sb-pw-out").addEventListener("click", signOut);
    $("sb-force-pw").addEventListener("submit", async (e) => {
      e.preventDefault();
      if ($("sb-pw-new").value !== $("sb-pw-confirm").value) return toast("The new passwords do not match.", "error");
      try {
        await api("password", "PUT", { currentPassword: $("sb-pw-cur").value, newPassword: $("sb-pw-new").value });
        toast("Password changed.", "success");
        location.reload();
      } catch { /* api() already showed the reason */ }
    });
  }

  async function signOut(event) {
    event?.preventDefault();
    try { await api("logout", "POST", undefined, { silent: true }); } catch { /* ignore */ }
    location.replace(BASE + "index.html");
  }

  /** Captains and secretaries had no password form before; they need one now that passwords live in the database. */
  function addPasswordCard(afterId) {
    const anchor = $(afterId);
    const host = anchor.closest("section") || anchor;
    host.insertAdjacentHTML("afterend", `
      <section class="${role === "captain" ? "cap-card" : "sec-card"}" id="sb-password-card" style="margin-top:20px;padding:22px;">
        <h3 style="margin:0 0 4px;font-size:16px;">Change Password</h3>
        <p style="margin:0 0 14px;font-size:13px;color:#64748B;">Use at least 8 characters with a letter and a number.</p>
        <form id="sb-password-form" style="display:grid;gap:12px;max-width:380px;">
          <input type="password" id="sb-cur" placeholder="Current password" required autocomplete="current-password" style="padding:9px 10px;border:1px solid #CBD5E1;border-radius:6px;">
          <input type="password" id="sb-new" placeholder="New password" required minlength="8" autocomplete="new-password" style="padding:9px 10px;border:1px solid #CBD5E1;border-radius:6px;">
          <input type="password" id="sb-confirm" placeholder="Confirm new password" required minlength="8" autocomplete="new-password" style="padding:9px 10px;border:1px solid #CBD5E1;border-radius:6px;">
          <button type="submit" class="${role === "captain" ? "cap-btn-crimson" : "btn-crimson"}" style="justify-self:start;">Update Password</button>
        </form>
      </section>`);
    $("sb-password-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if ($("sb-new").value !== $("sb-confirm").value) return toast("The new passwords do not match.", "error");
      await api("password", "PUT", { currentPassword: $("sb-cur").value, newPassword: $("sb-new").value });
      e.target.reset();
      toast("Password updated.", "success");
    });
  }

  /* ------------------------------ boot ------------------------------ */

  const SB = {
    BASE, API, api, $, esc, role, tab, me: null, pages: {},
    date, dateTime, inputDT, toLocalInput, points, percent, parse,
    toast, modal, closeButtons, fillSelect, unique, tableRenderer, delegate, pager,
    pill, statusPill, timingPill, fileLink, fileHref, updateFileHref,
    addPasswordCard,
    page(key, fn) { SB.pages[key] = fn; },
    /** Wait for a page's filter controls to change. */
    onChange(ids, fn) {
      ids.forEach((id) => {
        const el = $(id);
        el?.addEventListener(el.tagName === "INPUT" ? "input" : "change", fn);
      });
    }
  };
  window.SB = SB;

  // Errors that api() already reported to the user should not also spam the console.
  window.addEventListener("unhandledrejection", (event) => {
    if (event.reason && event.reason.handled) event.preventDefault();
  });

  function tickClock() {
    const text = new Date().toLocaleString("en-US", {
      timeZone: "Asia/Manila", weekday: "long", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit"
    });
    document.querySelectorAll(".live-date").forEach((el) => { el.textContent = text; });
  }

  document.addEventListener("click", (e) => {
    if (e.target.closest(".btn-signout")) signOut(e);
  });

  document.addEventListener("DOMContentLoaded", async () => {
    tickClock();
    setInterval(tickClock, 30000);

    let me;
    try { me = await api("me"); } catch { return; }
    SB.me = me;

    if (me.role !== role) {                      // wrong portal for this account
      location.replace(`${BASE}${me.role}/dashboard.html`);
      return;
    }
    const card = {
      ".user-name": me.name,
      ".user-email": me.username,
      ".user-role": me.role === "super-admin" ? "DILG Municipal Head" : `Brgy. ${me.barangay}`
    };
    Object.entries(card).forEach(([sel, text]) => { const el = document.querySelector(sel); if (el) el.textContent = text; });
    document.querySelectorAll('[data-bind="barangay"]').forEach((el) => { el.textContent = me.barangay || ""; });

    if (me.mustChangePassword) { forcePasswordChange(); return; }

    const init = SB.pages[`${role}:${tab}`];
    let state = "1";
    if (init) {
      try { await init(me); } catch (error) { console.error(error); state = "error"; }
    }
    document.body.dataset.ready = state;      // "1" once the page has loaded its data
  });
})();
