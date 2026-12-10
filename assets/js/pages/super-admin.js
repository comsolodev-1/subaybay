/* SUBAYBAY - Super Admin (DILG) pages. Every table and number comes from the API. */
(function () {
  "use strict";
  const { api, $, esc, date, dateTime, inputDT, toast, modal, closeButtons, fillSelect, unique,
          tableRenderer, delegate, pager, pill, statusPill, timingPill, fileLink, points, percent, SB } = Object.assign({}, window.SB, { SB: window.SB });

  const POSITIONS = ["Barangay Captain", "Barangay Kagawad", "Barangay Secretary", "Barangay Treasurer",
                     "SK Chairperson", "SK Kagawad", "SK Secretary", "SK Treasurer"];
  const freqLabel = (f) => f.charAt(0) + f.slice(1).toLowerCase();
  const termLabel = (t) => String(t).replace("-", "–");
  const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  const debounced = (fn, ms = 150) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const preview = (text, n = 90) => (text.length > n ? text.slice(0, n - 1) + "…" : text);

  /* ============================== DASHBOARD ============================== */
  SB.page("super-admin:dashboard", async () => {
    const d = await api("dashboard");
    const k = d.kpis;

    $("alert-pending-count").textContent = k.pendingReview;
    $("pending-alert-banner").hidden = k.pendingReview === 0;
    $("kpi-active-activities").textContent = k.activeActivities;
    $("kpi-pending-review").textContent = k.pendingReview;
    $("kpi-confirmed-year").textContent = k.confirmed;
    $("kpi-late-year").textContent = k.late;
    $("kpi-unsubmitted").textContent = k.unsubmitted;
    $("kpi-confirmed-label").textContent = `Confirmed in ${d.year}`;
    $("kpi-late-label").textContent = `Late in ${d.year}`;

    const values = [k.activeActivities, k.pendingReview, k.confirmed, k.late, k.unsubmitted];
    const top = Math.max(1, ...values);
    document.querySelectorAll(".kpi-bar-fill").forEach((bar, i) => { bar.style.width = `${Math.round((values[i] / top) * 100)}%`; });
    const tag = $("kpi-active-tag");
    tag.textContent = k.activeActivities ? "In progress" : "Idle cycle";
    tag.className = `kpi-tag ${k.activeActivities ? "pill-green" : "pill-gray"}`;

    $("badge-pending-count").textContent = `${k.pendingReview} pending municipal verification`;
    const onTime = d.pending.filter((s) => s.timing === "on_time").length;
    $("timing-summary-text").innerHTML = `• ${onTime} On time &nbsp; • ${d.pending.length - onTime} Late`;
    $("table-showing-text").textContent = `Showing all ${d.pending.length} pending municipal submissions`;

    tableRenderer("pending-submissions-tbody", (s) => `
      <td><strong>${esc(s.barangay)}</strong></td>
      <td>${esc(s.activity)}</td>
      <td class="muted-cell">${esc(s.period)}</td>
      <td class="muted-cell">${dateTime(s.submittedAt)}</td>
      <td>${timingPill(s.timing)}</td>
      <td style="text-align:right;"><a class="btn-navy" href="submissions.html" style="text-decoration:none;">Review</a></td>`,
      "No submissions are waiting for review.")(d.pending);

    const box = $("announcements-container");
    const emptyState = box.innerHTML;
    if (d.updates.length) {
      box.innerHTML = d.updates.map((u) => `
        <div class="update-feed-item" style="padding:12px 0;border-bottom:1px solid #E2E8F0;">
          <div class="update-feed-title" style="font-weight:600;color:#0F172A;">${esc(u.title)}</div>
          <div class="update-feed-meta" style="font-size:12px;color:#64748B;margin:2px 0 4px;">${date(u.publishedAt)}</div>
          <div class="update-feed-body" style="font-size:13px;color:#475569;">${esc(preview(u.body, 160))}</div>
        </div>`).join("");
    } else {
      box.innerHTML = emptyState;
    }
  });

  /* ============================== ACTIVITIES ============================= */
  SB.page("super-admin:activities", async () => {
    const barangays = await api("barangays");
    let activities = [];
    let visible = [];
    const form = $("activity-form");

    const render = tableRenderer("activities-tbody", (a) => `
      <td><div class="activity-title">${esc(a.title)}</div><div class="ann-preview-text">${esc(preview(a.description))}</div></td>
      <td class="muted-cell">${esc(freqLabel(a.frequency))}</td>
      <td class="muted-cell">${esc(a.period)}</td>
      <td class="muted-cell">${dateTime(a.deadline)}</td>
      <td class="muted-cell">${dateTime(a.cutoff)}</td>
      <td class="muted-cell">${a.assigned} assigned<br><small>${a.submitted} submitted</small></td>
      <td>${pill(a.ended ? "Closed" : "Open", a.ended ? "gray" : "green")}</td>
      <td style="text-align:right;white-space:nowrap;">
        <button type="button" class="btn-outline-sm" data-act="edit" data-id="${a.id}">Edit</button>
        <button type="button" class="btn-outline-sm" data-act="delete" data-id="${a.id}">Delete</button>
      </td>`, "No activities yet. Click “New Activity” to create one.");
    const pg = pager("activities-tbody", render, { noun: "activities" });

    function apply() {
      const q = $("activity-search-input").value.trim().toLowerCase();
      const st = $("activity-status-filter").value;
      visible = activities.filter((a) =>
        (st === "all" || (st === "closed") === a.ended) &&
        (!q || `${a.title} ${a.description} ${a.period}`.toLowerCase().includes(q)));
      pg.set(visible);
    }

    function kpis() {
      const assignedIds = new Set(activities.flatMap((a) => a.barangayIds));
      const assigned = activities.reduce((n, a) => n + a.assigned, 0);
      const submitted = activities.reduce((n, a) => n + a.submitted, 0);
      $("act-kpi-total").textContent = activities.length;
      $("act-kpi-closed").textContent = activities.filter((a) => a.ended).length;
      $("act-kpi-lgus-n").textContent = assignedIds.size;
      $("act-kpi-lgus-total").textContent = barangays.length;
      $("act-kpi-rate").textContent = assigned ? `${Math.round((100 * submitted) / assigned)}%` : "0%";
    }

    async function load() {
      activities = await api("activities");
      kpis();
      apply();
    }

    /* barangay checklist */
    const checklist = $("barangayChecklist");
    checklist.innerHTML = barangays.map((b) => `
      <label class="barangay-option"><input type="checkbox" name="target_barangays" value="${b.id}" checked /><span>${esc(b.name)}</span></label>`).join("");
    const boxes = () => [...checklist.querySelectorAll("input")];
    function updatePicker() {
      const chosen = boxes().filter((b) => b.checked);
      $("barangayCountBadge").textContent = `${chosen.length} / ${barangays.length} selected`;
      $("barangaySelectedSummary").textContent = chosen.length === barangays.length
        ? `Assigned to: All ${barangays.length} barangays`
        : chosen.length ? `Assigned to (${chosen.length}): ${chosen.map((b) => b.nextElementSibling.textContent).join(", ")}` : "Assigned to: None";
      if (chosen.length) $("barangayErrorMsg").hidden = true;
    }
    function setChosen(ids) {
      const set = new Set(ids);
      boxes().forEach((b) => { b.checked = set.has(Number(b.value)); });
      updatePicker();
    }
    checklist.addEventListener("change", updatePicker);
    $("selectAllBarangays").addEventListener("click", () => setChosen(barangays.map((b) => b.id)));
    $("clearAllBarangays").addEventListener("click", () => setChosen([]));

    function openForm(a) {
      form.reset();
      $("field-activity-id").value = a ? a.id : "";
      $("activity-modal-title").textContent = a ? "Edit Reporting Activity" : "New Reporting Activity";
      $("barangayErrorMsg").hidden = true;
      if (a) {
        $("field-activity-name").value = a.title;
        $("field-activity-desc").value = a.description;
        $("field-frequency").value = a.frequency;
        $("field-period").value = a.period;
        $("field-deadline").value = inputDT(a.deadline);
        $("field-cutoff").value = inputDT(a.cutoff);
        $("field-status").value = a.status;
        setChosen(a.barangayIds);
      } else {
        const now = new Date();
        const at = (days) => { const d = new Date(now); d.setDate(d.getDate() + days); d.setHours(17, 0, 0, 0); return SB.toLocalInput(d); };
        $("field-period").value = now.toLocaleString("en-US", { month: "long", year: "numeric" });
        $("field-deadline").value = at(7);
        $("field-cutoff").value = at(14);
        setChosen(barangays.map((b) => b.id));
      }
      modal("activity-modal", true);
    }

    $("btn-open-new-activity").addEventListener("click", () => openForm(null));
    closeButtons("activity-modal", "btn-close-activity-modal", "btn-cancel-activity-modal");
    $("btn-reset-activities").addEventListener("click", () => { $("activity-search-input").value = ""; $("activity-status-filter").value = "all"; apply(); });
    SB.onChange(["activity-search-input", "activity-status-filter"], debounced(apply, 100));

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const ids = boxes().filter((b) => b.checked).map((b) => Number(b.value));
      if (!ids.length) { $("barangayErrorMsg").hidden = false; return; }
      const id = $("field-activity-id").value;
      const body = {
        title: $("field-activity-name").value.trim(),
        description: $("field-activity-desc").value.trim(),
        frequency: $("field-frequency").value,
        period: $("field-period").value.trim(),
        deadline: $("field-deadline").value,
        cutoff: $("field-cutoff").value,
        status: $("field-status").value,
        barangayIds: ids
      };
      await api(id ? `activities/${id}` : "activities", id ? "PUT" : "POST", body);
      modal("activity-modal", false);
      toast(id ? "Activity saved." : "Activity created.", "success");
      load();
    });

    delegate("activities-tbody", "button[data-act]", async (btn) => {
      const a = activities.find((x) => x.id === Number(btn.dataset.id));
      if (!a) return;
      if (btn.dataset.act === "edit") return openForm(a);
      if (!confirm(`Delete “${a.title}” (${a.period}) and all ${a.submitted} submission(s) under it? This cannot be undone.`)) return;
      await api(`activities/${a.id}`, "DELETE");
      toast("Activity deleted.", "success");
      load();
    });

    await load();
  });

  /* ============================== SUBMISSIONS ============================ */
  SB.page("super-admin:submissions", async () => {
    const barangays = await api("barangays");
    fillSelect("sub-brgy-filter", barangays.map((b) => ({ value: b.name, label: `Barangay: ${b.name}` })), "Barangay: All");
    const filterStatus = { pending: "pending_dilg", confirmed: "confirmed", denied: "denied" };
    let rows = [];

    const render = tableRenderer("submissions-tbody", (s) => `
      <td><strong>${esc(s.barangay)}</strong></td>
      <td>${esc(s.activity)}</td>
      <td class="muted-cell">${esc(s.period)}</td>
      <td class="muted-cell">${dateTime(s.submittedAt)}<br>${timingPill(s.timing)}</td>
      <td>${fileLink(s)}</td>
      <td>${statusPill(s.status, s.status === "pending_dilg" ? "Pending" : s.status === "confirmed" ? "Confirmed" : "Denied")}</td>
      <td class="remarks-text">${esc(s.dilgRemarks || "—")}</td>
      <td>${s.status === "pending_dilg"
        ? `<button type="button" class="btn-navy btn-review-sub" data-id="${s.id}">Review</button>`
        : `<button type="button" class="btn-reviewed-disabled" disabled>Reviewed</button>`}</td>`,
      "No submissions to show.");
    const pg = pager("submissions-tbody", render, { noun: "submissions" });

    function apply() {
      const q = $("sub-search-input").value.trim().toLowerCase();
      const st = $("sub-status-filter").value;
      const b = $("sub-brgy-filter").value;
      pg.set(rows.filter((s) =>
        (st === "all" || s.status === filterStatus[st]) &&
        (b === "all" || s.barangay === b) &&
        (!q || `${s.barangay} ${s.activity} ${s.fileName}`.toLowerCase().includes(q))));
    }
    async function load() { rows = await api("submissions"); apply(); }

    SB.onChange(["sub-search-input", "sub-status-filter", "sub-brgy-filter"], debounced(apply, 100));
    $("btn-reset-submissions").addEventListener("click", () => {
      $("sub-search-input").value = ""; $("sub-status-filter").value = "all"; $("sub-brgy-filter").value = "all"; apply();
    });

    delegate("submissions-tbody", "button.btn-review-sub", (btn) => {
      const s = rows.find((x) => x.id === Number(btn.dataset.id));
      $("rev-submission-id").value = s.id;
      $("rev-brgy").textContent = s.barangay;
      $("rev-period").textContent = `${s.activity} — ${s.period}`;
      $("rev-submitted").textContent = `${dateTime(s.submittedAt)} (${s.timing === "late" ? "Late" : "On time"})`;
      $("rev-points").textContent = s.timing === "late" ? "0.5 pt (late)" : "1.0 pt";
      $("rev-file-name").textContent = s.fileName;
      $("rev-file-link").href = SB.fileHref(s.id, true);
      $("rev-remarks").value = "";
      modal("submission-review-modal", true);
    });
    closeButtons("submission-review-modal", "btn-close-review-modal", "btn-cancel-review-modal");
    $("submission-decision-form").addEventListener("submit", (e) => e.preventDefault());

    async function decide(decision) {
      const remarks = $("rev-remarks").value.trim();
      if (decision === "return" && !remarks) return toast("Please enter the reason for denying this report.", "error");
      await api(`submissions/${$("rev-submission-id").value}/review`, "PUT", { decision, remarks });
      modal("submission-review-modal", false);
      toast(decision === "approve" ? "Report confirmed." : "Report denied and returned to the barangay.", "success");
      load();
    }
    $("btn-confirm-submission").addEventListener("click", () => decide("approve"));
    $("btn-deny-submission").addEventListener("click", () => decide("return"));
    await load();
  });

  /* ================================ ROSTER =============================== */
  SB.page("super-admin:roster", async () => {
    const [officials, barangays] = await Promise.all([api("officials"), api("barangays")]);
    fillSelect("roster-brgy-filter", barangays.map((b) => ({ value: b.id, label: b.name })), "All barangays");
    fillSelect("roster-term-filter", unique(officials.map((o) => o.term)).sort().reverse().map((t) => ({ value: t, label: termLabel(t) })), "All terms");
    fillSelect("roster-pos-filter", POSITIONS, "All positions");
    fillSelect("roster-sort-filter", [{ value: "barangay", label: "Barangay A–Z" }, { value: "name", label: "Official Name A–Z" }, { value: "rank", label: "Kagawad Rank (1–7)" }]);

    const render = tableRenderer("roster-tbody", (o) => `
      <td><div class="official-cell"><span class="official-avatar">${esc(initials(o.name))}</span><span class="official-name">${esc(o.name)}</span></div></td>
      <td>${esc(o.barangay)}</td>
      <td>${esc(o.position)}</td>
      <td class="muted-cell">${esc(o.committee || "—")}</td>
      <td class="muted-cell">${o.rank ?? "—"}</td>
      <td class="muted-cell">${esc(termLabel(o.term))}</td>`, "No officials match these filters.");
    const pg = pager("roster-tbody", render, { noun: "officials" });
    const posOrder = (p) => POSITIONS.indexOf(p);

    function apply() {
      const b = $("roster-brgy-filter").value, t = $("roster-term-filter").value, p = $("roster-pos-filter").value;
      const sort = $("roster-sort-filter").value;
      const list = officials.filter((o) =>
        (b === "all" || o.barangayId === Number(b)) && (t === "all" || o.term === t) && (p === "all" || o.position === p));
      list.sort((x, y) => {
        if (sort === "name") return x.name.localeCompare(y.name);
        if (sort === "rank") {
          const kx = x.position === "Barangay Kagawad" ? 0 : 1, ky = y.position === "Barangay Kagawad" ? 0 : 1;
          return kx - ky || (x.rank ?? 99) - (y.rank ?? 99) || x.barangay.localeCompare(y.barangay);
        }
        return x.barangay.localeCompare(y.barangay) || y.term.localeCompare(x.term) || posOrder(x.position) - posOrder(y.position) || (x.rank ?? 0) - (y.rank ?? 0);
      });
      pg.set(list);
    }
    SB.onChange(["roster-brgy-filter", "roster-term-filter", "roster-pos-filter", "roster-sort-filter"], apply);
    apply();
  });

  /* =============================== RANKINGS ============================== */
  SB.page("super-admin:rankings", async () => {
    const activities = await api("activities");
    fillSelect("rank-activity-filter", unique(activities.map((a) => a.title)).sort(), "All activities");
    fillSelect("rank-type-filter", unique(activities.map((a) => a.frequency)).map((f) => ({ value: f, label: freqLabel(f) })), "All reporting types");
    fillSelect("rank-period-filter", unique(activities.map((a) => a.period)), "All reporting periods");

    const render = tableRenderer("rankings-tbody", (r) => `
      <td class="rank-num">${r.rank ?? "—"}</td>
      <td><strong>${esc(r.name)}</strong></td>
      <td class="stat-ontime" style="text-align:center;">${r.onTime}</td>
      <td class="stat-late" style="text-align:center;">${r.late}</td>
      <td class="stat-missing" style="text-align:center;">${r.missing}${r.denied ? `<br><small>+${r.denied} denied</small>` : ""}</td>
      <td class="points-earned" style="text-align:center;">${points(r.points)}</td>
      <td style="text-align:center;">${points(r.possible)}</td>
      <td style="text-align:center;"><span class="compliance-pct">${percent(r.compliance)}</span></td>`,
      "No ranking data yet.");
    const pg = pager("rankings-tbody", render, { size: 15, noun: "barangays" });

    async function load() {
      const q = new URLSearchParams();
      const t = $("rank-activity-filter").value, f = $("rank-type-filter").value, p = $("rank-period-filter").value;
      if (t !== "all") q.set("title", t);
      if (f !== "all") q.set("frequency", f);
      if (p !== "all") q.set("period", p);
      pg.set(await api(`rankings${q.toString() ? "?" + q : ""}`));
    }
    SB.onChange(["rank-activity-filter", "rank-type-filter", "rank-period-filter"], load);
    await load();
  });

  /* ================================ REPORTS ============================== */
  SB.page("super-admin:reports", async () => {
    const [activities, barangays] = await Promise.all([api("activities"), api("barangays")]);
    fillSelect("rep-freq-select", unique(activities.map((a) => a.frequency)).map((f) => ({ value: f, label: freqLabel(f) })), "All reporting types");
    fillSelect("rep-period-select", unique(activities.map((a) => a.period)), "All reporting periods");
    fillSelect("rep-brgy-select", barangays.map((b) => ({ value: b.id, label: b.name })), "All barangays");
    fillSelect("rep-activity-select", unique(activities.map((a) => a.title)).sort(), "All activities");

    const label = (id) => { const s = $(id); return s.selectedOptions[0].textContent; };

    async function generate() {
      const q = new URLSearchParams({ type: $("rep-type-select").value });
      [["rep-activity-select", "title"], ["rep-freq-select", "frequency"], ["rep-period-select", "period"], ["rep-brgy-select", "barangayId"]]
        .forEach(([id, key]) => { if ($(id).value !== "all") q.set(key, $(id).value); });
      const report = await api(`reports?${q}`);

      $("rep-output-title").textContent = report.title;
      $("rep-output-meta").textContent = [label("rep-freq-select"), label("rep-period-select"), label("rep-brgy-select"), label("rep-activity-select")].join(" · ")
        + ` · Generated ${new Date().toLocaleString("en-US", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" })}`;
      $("reports-thead").innerHTML = `<tr>${report.columns.map((c) => `<th${c.align ? ` style="text-align:${c.align};"` : ""}>${esc(c.label)}</th>`).join("")}</tr>`;
      tableRenderer("reports-tbody", (row) => report.columns.map((c) => {
        const v = row[c.key];
        const text = c.format === "datetime" ? (v ? dateTime(v) : "—") : (v ?? "—");
        return `<td class="${c.class || ""}"${c.align ? ` style="text-align:${c.align};"` : ""}>${esc(text)}</td>`;
      }).join(""), "No records match this report.")(report.rows);
    }

    $("btn-generate-report").addEventListener("click", generate);
    $("btn-print-report").addEventListener("click", () => window.print());
    $("btn-download-pdf").addEventListener("click", () => {
      toast("In the print window, choose “Save as PDF” as the destination.");
      window.print();
    });
    await generate();
  });

  /* ================================ UPDATES ============================== */
  SB.page("super-admin:updates", async () => {
    const barangays = await api("barangays");
    let updates = [];
    let current = null;               // update being edited
    $("all-brgy-count").textContent = barangays.length;

    $("brgy-recipient-list").innerHTML = barangays.map((b) =>
      `<label class="check-label"><input type="checkbox" class="brgy-rec-check" value="${b.id}"> ${esc(b.name)}</label>`).join("");
    const recBoxes = () => [...document.querySelectorAll(".brgy-rec-check")];

    const audience = (u) => {
      const parts = [];
      if (u.forBarangays) parts.push(u.targeted ? `${u.recipients.length} barangay${u.recipients.length === 1 ? "" : "s"}` : "All barangays");
      if (u.forPublic) parts.push("Public");
      return parts.join(" + ");
    };

    const render = tableRenderer("updates-tbody", (u) => `
      <td><div class="activity-title">${esc(u.title)}</div><div class="ann-preview-text">${esc(preview(u.body, 100))}</div>
          ${u.attachmentName ? `<div class="muted-hint">📎 ${esc(u.attachmentName)}</div>` : ""}</td>
      <td class="muted-cell">${esc(audience(u))}</td>
      <td>${pill(u.status === "published" ? "Published" : "Draft", u.status === "published" ? "green" : "gray")}</td>
      <td class="muted-cell">${u.publishedAt ? date(u.publishedAt) : "—"}</td>
      <td style="white-space:nowrap;">
        <button type="button" class="text-link-action text-link-navy" data-act="edit" data-id="${u.id}">Edit</button>
        <button type="button" class="text-link-action text-link-crimson" data-act="delete" data-id="${u.id}">Delete</button>
      </td>`, "No announcements yet. Click “New Announcement” to write one.");
    const pg = pager("updates-tbody", render, { noun: "announcements" });

    function apply() {
      const q = $("ann-search-input").value.trim().toLowerCase();
      const st = $("ann-status-filter").value;
      pg.set(updates.filter((u) => (st === "all" || u.status === st) && (!q || `${u.title} ${u.body}`.toLowerCase().includes(q))));
    }
    async function load() { updates = await api("updates"); apply(); }
    SB.onChange(["ann-search-input", "ann-status-filter"], debounced(apply, 100));

    function syncForm() {
      const forB = $("aud-barangay").checked;
      $("recipients-section").style.display = forB ? "" : "none";
      const specific = forB && $("scope-specific").checked;
      $("specific-brgy-box").hidden = !specific;
      $("specific-brgy-box").style.display = specific ? "block" : "none";
      const n = recBoxes().filter((b) => b.checked).length;
      $("selected-brgy-count").textContent = `${n} barangay${n === 1 ? "" : "s"} selected.`;
    }
    $("announcement-form").addEventListener("change", syncForm);
    $("brgy-recipient-search").addEventListener("input", (e) => {
      const q = e.target.value.trim().toLowerCase();
      recBoxes().forEach((b) => { b.closest("label").style.display = b.closest("label").textContent.toLowerCase().includes(q) ? "" : "none"; });
    });

    function fileLabel() {
      const chosen = $("ann-file-input").files[0];
      const wrap = $("ann-remove-wrap");
      $("ann-file-label").textContent = chosen ? chosen.name : (current?.attachmentName ? `Current: ${current.attachmentName}` : "No file chosen");
      if (wrap) wrap.style.display = current?.attachmentName && !chosen ? "block" : "none";
    }
    if (!$("ann-remove-wrap")) {
      $("ann-file-label").insertAdjacentHTML("afterend",
        `<label id="ann-remove-wrap" style="display:none;font-size:12px;color:#B91C1C;margin-top:6px;"><input type="checkbox" id="ann-remove-att"> Remove current attachment</label>`);
    }
    $("ann-file-input").addEventListener("change", fileLabel);

    function openForm(u) {
      current = u || null;
      $("announcement-form").reset();
      $("ann-id").value = u ? u.id : "";
      $("ann-modal-title").textContent = u ? "Edit Announcement" : "New Announcement";
      $("ann-title").value = u ? u.title : "";
      $("ann-message").value = u ? u.body : "";
      $("aud-barangay").checked = u ? u.forBarangays : true;
      $("aud-public").checked = u ? u.forPublic : false;
      const specific = u ? u.targeted : false;
      $("scope-specific").checked = specific;
      $("scope-all").checked = !specific;
      recBoxes().forEach((b) => { b.checked = !!u && u.recipients.includes(Number(b.value)); });
      $("brgy-recipient-search").value = "";
      recBoxes().forEach((b) => { b.closest("label").style.display = ""; });
      const remove = $("ann-remove-att"); if (remove) remove.checked = false;
      fileLabel();
      syncForm();
      modal("announcement-modal", true);
    }

    async function save(status) {
      const forB = $("aud-barangay").checked, forP = $("aud-public").checked;
      if (!forB && !forP) return toast("Choose at least one audience.", "error");
      const specific = forB && $("scope-specific").checked;
      const picked = recBoxes().filter((b) => b.checked).map((b) => b.value);
      if (specific && !picked.length) return toast("Select at least one barangay, or choose “All barangays”.", "error");
      const f = new FormData();
      f.append("title", $("ann-title").value.trim());
      f.append("body", $("ann-message").value.trim());
      f.append("forBarangays", forB ? "1" : "0");
      f.append("forPublic", forP ? "1" : "0");
      f.append("recipients", specific ? picked.join(",") : "");
      f.append("status", status);
      const file = $("ann-file-input").files[0];
      if (file) f.append("file", file);
      if ($("ann-remove-att")?.checked) f.append("removeAttachment", "1");
      const id = $("ann-id").value;
      const result = await api(id ? `updates/${id}` : "updates", id ? "PUT" : "POST", f);
      modal("announcement-modal", false);
      toast(result.message, "success");
      load();
    }

    $("btn-open-new-ann").addEventListener("click", () => openForm(null));
    closeButtons("announcement-modal", "btn-close-ann-modal", "btn-cancel-ann-modal");
    $("announcement-form").addEventListener("submit", (e) => {
      e.preventDefault();
      if (!$("announcement-form").reportValidity()) return;
      save("published");
    });
    $("btn-save-draft").addEventListener("click", (e) => {
      e.preventDefault();
      if (!$("announcement-form").reportValidity()) return;
      save("draft");
    });
    delegate("updates-tbody", "button[data-act]", async (btn) => {
      const u = updates.find((x) => x.id === Number(btn.dataset.id));
      if (btn.dataset.act === "edit") return openForm(u);
      if (!confirm(`Delete the announcement “${u.title}”?`)) return;
      await api(`updates/${u.id}`, "DELETE");
      toast("Announcement deleted.", "success");
      load();
    });
    await load();
  });

  /* ================================ ACCOUNT ============================== */
  SB.page("super-admin:account", async (me) => {
    // tabs
    document.querySelectorAll("#account-sub-tabs .underline-tab").forEach((tabBtn) => {
      tabBtn.addEventListener("click", () => {
        document.querySelectorAll("#account-sub-tabs .underline-tab").forEach((b) => b.classList.toggle("active", b === tabBtn));
        ["pane-barangay-accounts", "pane-my-profile"].forEach((id) => { $(id).style.display = id === tabBtn.dataset.pane ? "block" : "none"; });
      });
    });

    /* profile + password */
    $("sa-full-name").value = me.name;
    $("sa-email").value = me.email || "";
    $("sa-office").value = "DILG Municipal Office — Talisay, Camarines Norte";
    $("superadmin-profile-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      await api("profile", "PUT", { name: $("sa-full-name").value.trim(), email: $("sa-email").value.trim() });
      document.querySelector(".user-name").textContent = $("sa-full-name").value.trim();
      toast("Profile saved.", "success");
    });
    $("superadmin-password-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if ($("sa-new-pass").value !== $("sa-confirm-pass").value) return toast("The new passwords do not match.", "error");
      await api("password", "PUT", { currentPassword: $("sa-cur-pass").value, newPassword: $("sa-new-pass").value });
      e.target.reset();
      toast("Password updated.", "success");
    });

    /* barangay accounts */
    const barangays = await api("barangays");
    fillSelect("acc-brgy-filter", barangays.map((b) => b.name), "All barangays");
    let accounts = [];
    let selected = null;

    const render = tableRenderer("accounts-tbody", (a) => `
      <td><strong>${esc(a.barangay)}</strong></td>
      <td>${esc(a.roleLabel)}</td>
      <td class="muted-cell">${esc(a.username)}</td>
      <td>${pill(a.status === "active" ? "Active" : "Inactive", a.status === "active" ? "green" : "gray")}</td>
      <td style="white-space:nowrap;">
        <button type="button" class="btn-navy btn-view-acc" data-act="view" data-id="${a.id}">View</button>
        <button type="button" class="${a.status === "active" ? "btn-deactivate-soft" : "btn-activate-soft"}" data-act="toggle" data-id="${a.id}">${a.status === "active" ? "Deactivate" : "Activate"}</button>
      </td>`, "No accounts match these filters.");
    const pg = pager("accounts-tbody", render, { noun: "accounts" });

    function apply() {
      const q = $("acc-search-input").value.trim().toLowerCase();
      const b = $("acc-brgy-filter").value, r = $("acc-role-filter").value, s = $("acc-status-filter").value;
      const roleMap = { "Barangay Captain": "captain", "Barangay Secretary": "secretary" };
      pg.set(accounts.filter((a) =>
        (b === "all" || a.barangay === b) &&
        (r === "all" || a.role === (roleMap[r] || r)) &&
        (s === "all" || a.status === s.toLowerCase()) &&
        (!q || `${a.barangay} ${a.username} ${a.roleLabel}`.toLowerCase().includes(q))));
    }
    async function load() { accounts = await api("accounts"); apply(); }
    SB.onChange(["acc-search-input", "acc-brgy-filter", "acc-role-filter", "acc-status-filter"], debounced(apply, 100));

    function resultBox() {
      let box = $("acc-reset-result");
      if (!box) {
        $("account-reset-form").insertAdjacentHTML("afterend", `<div id="acc-reset-result" style="display:none;margin:12px 20px 18px;padding:12px 14px;border-radius:8px;background:#ECFDF5;border:1px solid #A7F3D0;font-size:13px;color:#065F46;"></div>`);
        box = $("acc-reset-result");
      }
      return box;
    }

    delegate("accounts-tbody", "button[data-act]", async (btn) => {
      const a = accounts.find((x) => x.id === Number(btn.dataset.id));
      if (btn.dataset.act === "view") {
        selected = a;
        $("acc-detail-id").value = a.id;
        $("acc-detail-brgy").textContent = a.barangay;
        $("acc-detail-role").textContent = a.roleLabel;
        $("acc-detail-user").textContent = a.username;
        $("acc-detail-status").textContent = a.status === "active" ? "Active" : "Inactive";
        $("acc-temp-password").value = "";
        resultBox().style.display = "none";
        return modal("account-view-modal", true);
      }
      const next = a.status === "active" ? "inactive" : "active";
      if (!confirm(`${next === "inactive" ? "Deactivate" : "Activate"} ${a.username}?`)) return;
      await api(`accounts/${a.id}/status`, "PUT", { status: next });
      toast(`${a.username} is now ${next}.`, "success");
      load();
    });
    closeButtons("account-view-modal", "btn-close-acc-modal", "btn-cancel-acc-modal");

    $("account-reset-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!selected || !confirm(`Reset the password for ${selected.username}? They will have to choose a new one at their next sign-in.`)) return;
      const result = await api(`accounts/${selected.id}/reset-password`, "POST", { newPassword: $("acc-temp-password").value.trim() });
      const box = resultBox();
      box.style.display = "block";
      box.innerHTML = `Temporary password for <strong>${esc(selected.username)}</strong>:<br>
        <code style="font-size:16px;font-weight:700;user-select:all;">${esc(result.temporaryPassword)}</code><br>
        <small>Write it down now and give it to the account holder. It will not be shown again.</small>`;
      $("acc-temp-password").value = "";
    });
    await load();
  });
})();
