/* Builds the sidebar for the signed-in staff portals.
   The user card starts empty and is filled by core.js from the server (api: me). */
document.addEventListener("DOMContentLoaded", () => {
  const layoutHost = document.getElementById("app-shell");
  if (!layoutHost) return;

  const role = document.body.dataset.role;   // "super-admin" | "captain" | "secretary"
  const activeTab = document.body.dataset.tab;

  const menus = {
    "super-admin": [
      { key: "dashboard", label: "Dashboard", href: "dashboard.html" },
      { key: "activities", label: "Activities", href: "activities.html" },
      { key: "submissions", label: "Submissions", href: "submissions.html" },
      { key: "roster", label: "Barangay Roster", href: "roster.html" },
      { key: "rankings", label: "Rankings", href: "rankings.html" },
      { key: "reports", label: "Reports", href: "reports.html" },
      { key: "updates", label: "Updates", href: "updates.html" },
      { key: "account", label: "Account", href: "account.html" }
    ],
    "captain": [
      { key: "dashboard", label: "Dashboard", href: "dashboard.html" },
      { key: "requirements", label: "Requirements", href: "requirements.html" },
      { key: "approvals", label: "Report Approvals", href: "approvals.html" },
      { key: "tracking", label: "Report Tracking", href: "tracking.html" },
      { key: "roster", label: "Barangay Roster", href: "roster.html" },
      { key: "compliance", label: "Compliance", href: "compliance.html" },
      { key: "updates", label: "Updates", href: "updates.html" },
      { key: "account", label: "Account", href: "account.html" }
    ],
    "secretary": [
      { key: "dashboard", label: "Dashboard", href: "dashboard.html" },
      { key: "requirements", label: "Requirements", href: "requirements.html" },
      { key: "history", label: "Submission History", href: "history.html" },
      { key: "roster", label: "Barangay Roster", href: "roster.html" },
      { key: "compliance", label: "Compliance", href: "compliance.html" },
      { key: "updates", label: "Updates", href: "updates.html" },
      { key: "account", label: "Account", href: "account.html" }
    ]
  };

  const navItems = menus[role] || [];
  const sidebar = document.createElement("aside");
  sidebar.className = "sidebar";
  sidebar.innerHTML = `
    <div class="sidebar-brand">
      <img src="../assets/img/dilg-logo.png" alt="DILG Seal" class="brand-logo" />
      <div class="brand-title">SUBAYBAY</div>
      <div class="brand-sub">DILG MUNICIPAL OFFICE - TALISAY, CN</div>
      <div class="brand-desc">Barangay Report Monitoring</div>
    </div>
    <nav class="sidebar-nav">
      ${navItems.map(item => `
        <a href="${item.href}" class="sidebar-link ${item.key === activeTab ? "active" : ""}">${item.label}</a>
      `).join("")}
    </nav>
    <div class="sidebar-footer">
      <div class="user-card">
        <div class="user-avatar">👤</div>
        <div class="user-meta">
          <div class="user-name">Loading…</div>
          <div class="user-email"></div>
          <div class="user-role"></div>
        </div>
      </div>
      <a href="../index.html" class="btn-signout">↪ Sign Out</a>
    </div>
  `;
  layoutHost.prepend(sidebar);
});
