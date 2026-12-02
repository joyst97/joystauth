// ==================== DYNAMIC THEME ENGINE ====================
const THEME_NAMES = {
    cyan: { label: "Neon Cyan", icon: "🌐", color: "#00f2fe" },
    purple: { label: "Obsidian Violet", icon: "🔮", color: "#a855f7" },
    blue: { label: "Midnight Blue", icon: "🌊", color: "#2563eb" },
    emerald: { label: "Matrix Green", icon: "⚡", color: "#10b981" },
    oled: { label: "Titanium OLED", icon: "🖤", color: "#ffffff" },
    crimson: { label: "Crimson Red", icon: "🩸", color: "#ff2a5f" }
};

function initDashboardTheme() {
    const saved = localStorage.getItem("dashboard_theme") || "cyan";
    applyThemeToDocument(saved);
}

function applyThemeToDocument(theme) {
    const validTheme = THEME_NAMES[theme] ? theme : "cyan";
    document.documentElement.setAttribute("data-theme", validTheme);
    if (document.body) document.body.setAttribute("data-theme", validTheme);
    
    const info = THEME_NAMES[validTheme];
    const labelEl = document.getElementById("current-theme-label");
    const iconEl = document.getElementById("current-theme-icon");
    if (labelEl) labelEl.textContent = info.label;
    if (iconEl) iconEl.textContent = info.icon;
}

function setDashboardTheme(theme) {
    if (!THEME_NAMES[theme]) theme = "cyan";
    localStorage.setItem("dashboard_theme", theme);
    applyThemeToDocument(theme);
    const menu = document.getElementById("theme-dropdown-menu");
    if (menu) menu.style.display = "none";
    showToast(`Visual theme switched to ${THEME_NAMES[theme].label}`, "success");
}

function toggleThemeDropdown(e) {
    if (e) e.stopPropagation();
    const menu = document.getElementById("theme-dropdown-menu");
    if (!menu) return;
    const isShown = menu.style.display === "block";
    closeAllDropdowns();
    menu.style.display = isShown ? "none" : "block";
}

// Auto-run theme initialization
initDashboardTheme();

// ==================== CORE PLATFORM UTILITIES & API CLIENT ====================

let activeApiRequests = 0;
function showGlobalProgress() {
    let bar = document.getElementById("global-page-progress-bar");
    if (!bar) {
        bar = document.createElement("div");
        bar.id = "global-page-progress-bar";
        bar.className = "global-page-progress-bar";
        document.body.appendChild(bar);
    }
    bar.style.transition = "width 0.25s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.2s ease";
    bar.style.width = "0%";
    bar.classList.add("active");
    setTimeout(() => { if (bar) bar.style.width = "75%"; }, 20);
}

function hideGlobalProgress() {
    const bar = document.getElementById("global-page-progress-bar");
    if (bar) {
        bar.style.width = "100%";
        setTimeout(() => {
            bar.classList.remove("active");
            setTimeout(() => { if (bar) bar.style.width = "0%"; }, 250);
        }, 200);
    }
}

function trackApiStart() {
    activeApiRequests++;
    if (activeApiRequests === 1) {
        showGlobalProgress();
    }
}

function trackApiEnd() {
    activeApiRequests = Math.max(0, activeApiRequests - 1);
    if (activeApiRequests === 0) {
        hideGlobalProgress();
    }
}

function getAuthToken() {
    return localStorage.getItem("auth_admin_token") || localStorage.getItem("token") || "";
}

async function apiFetch(url, options = {}) {
    const isBackground = options.background === true;
    if (!isBackground) trackApiStart();

    const token = getAuthToken();
    const headers = {
        "Content-Type": "application/json",
        ...(options.headers || {})
    };
    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }

    try {
        const res = await fetch(url, {
            ...options,
            headers
        });

        if (res.status === 401) {
            console.warn("Session expired or unauthorized. Redirecting to login...");
            localStorage.removeItem("auth_admin_token");
            localStorage.removeItem("token");
            window.location.href = "/login";
            return null;
        }

        let data = null;
        const text = await res.text().catch(() => "");
        if (text) {
            try {
                data = JSON.parse(text);
            } catch (e) {
                data = null;
            }
        }

        if (!res.ok) {
            let errorMsg = "An unexpected error occurred.";
            if (data) {
                if (typeof data === "string") {
                    errorMsg = data;
                } else if (Array.isArray(data.detail)) {
                    errorMsg = data.detail.map(d => (d.loc ? `${d.loc.slice(1).join('.')}: ` : "") + (d.msg || JSON.stringify(d))).join("; ");
                } else if (data.detail && typeof data.detail === "string") {
                    errorMsg = data.detail;
                } else if (data.message) {
                    errorMsg = data.message;
                } else if (data.msg) {
                    errorMsg = data.msg;
                } else if (data.error) {
                    errorMsg = data.error;
                }
            } else if (text && text.length < 250) {
                errorMsg = text;
            } else {
                errorMsg = `Server error (HTTP ${res.status}: ${res.statusText || 'Operation Failed'})`;
            }

            if (!options.silent && !options.suppressToast) {
                showToast(errorMsg, "error");
            }

            return {
                success: false,
                status: "error",
                detail: errorMsg,
                message: errorMsg,
                ...(data && typeof data === "object" ? data : {})
            };
        }

        return data !== null ? data : { success: true };
    } catch (err) {
        console.error(`API Fetch Error on ${url}:`, err);
        const errMsg = err.message ? `Network/Connection Error: ${err.message}` : "Network error. Please check your internet connection.";
        if (!options.silent && !options.suppressToast) {
            showToast(errMsg, "error");
        }
        return {
            success: false,
            status: "error",
            detail: errMsg,
            message: errMsg
        };
    } finally {
        if (!isBackground) trackApiEnd();
    }
}

function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(new RegExp('"', 'g'), "&quot;")
        .replace(new RegExp("'", 'g'), "&#039;");
}

function formatDate(dateStr) {
    if (!dateStr) return "N/A";
    try {
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return String(dateStr);
        return d.toLocaleString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit"
        });
    } catch (e) {
        return String(dateStr);
    }
}

function formatRelativeTime(dateStr) {
    if (!dateStr) return "Never";
    try {
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return String(dateStr);
        const diffMs = Date.now() - d.getTime();
        if (diffMs < 0) return "Just now";
        const diffSecs = Math.floor(diffMs / 1000);
        if (diffSecs < 60) return "Just now";
        const diffMins = Math.floor(diffSecs / 60);
        if (diffMins < 60) return `${diffMins}m ago`;
        const diffHours = Math.floor(diffMins / 60);
        if (diffHours < 24) return `${diffHours}h ago`;
        const diffDays = Math.floor(diffHours / 24);
        if (diffDays < 30) return `${diffDays}d ago`;
        return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    } catch (e) {
        return String(dateStr);
    }
}

let lastToastMessage = "";
let lastToastTime = 0;

function showToast(messageOrOpts, typeArg = "info") {
    let message = "";
    let type = typeArg;
    if (typeof messageOrOpts === "object" && messageOrOpts !== null) {
        if (Array.isArray(messageOrOpts.detail)) {
            message = messageOrOpts.detail.map(d => (d.loc ? `${d.loc.slice(1).join('.')}: ` : "") + (d.msg || JSON.stringify(d))).join("; ");
        } else {
            message = messageOrOpts.detail || messageOrOpts.message || messageOrOpts.msg || messageOrOpts.error || JSON.stringify(messageOrOpts);
        }
        type = messageOrOpts.type || (messageOrOpts.success === false ? "error" : (messageOrOpts.success === true ? "success" : typeArg || "info"));
    } else {
        message = String(messageOrOpts || "");
    }

    if (!message || message === "null" || message === "undefined" || message === "{}") {
        return;
    }

    const now = Date.now();
    if (message === lastToastMessage && (now - lastToastTime) < 800) {
        return;
    }
    lastToastMessage = message;
    lastToastTime = now;

    let container = document.getElementById("toast-container");
    if (!container) {
        container = document.createElement("div");
        container.id = "toast-container";
        container.className = "toast-container";
        document.body.appendChild(container);
    }
    const toast = document.createElement("div");
    if (type === "danger") type = "error";
    toast.className = `toast toast-${type}`;
    
    let icon = "⚡";
    if (type === "success") icon = "✅";
    if (type === "error") icon = "🚫";
    if (type === "warning") icon = "⚠️";
    if (type === "info") icon = "🛡️";

    toast.innerHTML = `<span style="font-size: 16px; flex-shrink: 0;">${icon}</span> <span style="word-break: break-word; line-height: 1.4;">${escapeHtml(message)}</span>`;
    container.appendChild(toast);

    const duration = (type === "error" || type === "warning") ? 5500 : 3500;
    setTimeout(() => {
        toast.style.transition = "opacity 0.3s ease, transform 0.3s ease";
        toast.style.opacity = "0";
        toast.style.transform = "translateX(100%)";
        setTimeout(() => toast.remove(), 300);
    }, duration);
}

function showConfirmDialog(optsOrTitle, messageArg, confirmBtnTextArg = "Confirm", isDangerArg = false) {
    let title = "Confirm Action";
    let message = "";
    let confirmBtnText = "Confirm";
    let isDanger = false;
    let icon = "";

    if (typeof optsOrTitle === "object" && optsOrTitle !== null) {
        title = optsOrTitle.title || "Confirm Action";
        message = optsOrTitle.message || optsOrTitle.msg || optsOrTitle.text || "";
        confirmBtnText = optsOrTitle.okText || optsOrTitle.confirmBtnText || optsOrTitle.confirmText || "Confirm";
        isDanger = optsOrTitle.isDanger !== undefined ? !!optsOrTitle.isDanger : (optsOrTitle.danger !== undefined ? !!optsOrTitle.danger : false);
        icon = optsOrTitle.icon || (isDanger ? "🗑️" : "⚡");
    } else {
        title = String(optsOrTitle || "Confirm Action");
        message = String(messageArg || "");
        confirmBtnText = String(confirmBtnTextArg || "Confirm");
        isDanger = !!isDangerArg;
        icon = isDanger ? "🗑️" : "⚡";
    }

    return new Promise((resolve) => {
        let overlay = document.getElementById("custom-confirm-modal");
        if (!overlay) {
            overlay = document.createElement("div");
            overlay.id = "custom-confirm-modal";
            overlay.className = "modal-overlay";
            document.body.appendChild(overlay);
        }
        overlay.innerHTML = `
            <div class="confirm-modal-box ${isDanger ? 'danger' : ''}">
                <div class="confirm-modal-top-bar"></div>
                <div class="confirm-modal-header">
                    <div class="confirm-icon-pill">${icon}</div>
                    <div class="confirm-header-text">
                        <h3>${escapeHtml(title)}</h3>
                        <p>${isDanger ? 'Irreversible Security Action' : 'Action Confirmation'}</p>
                    </div>
                </div>
                <div class="confirm-modal-body">
                    ${escapeHtml(message)}
                </div>
                <div class="confirm-modal-footer">
                    <button id="confirm-btn-cancel" class="btn-confirm-cancel">Cancel</button>
                    <button id="confirm-btn-ok" class="btn-confirm-action ${isDanger ? 'danger' : ''}">${escapeHtml(confirmBtnText)}</button>
                </div>
            </div>
        `;
        overlay.classList.add("active");

        const cancelBtn = document.getElementById("confirm-btn-cancel");
        const okBtn = document.getElementById("confirm-btn-ok");

        if (cancelBtn) {
            cancelBtn.onclick = () => {
                overlay.classList.remove("active");
                resolve(false);
            };
        }
        if (okBtn) {
            okBtn.onclick = () => {
                overlay.classList.remove("active");
                resolve(true);
            };
        }
    });
}

function showDiscordOutputModal(optionsOrTitle, jsonPayload) {
    let header = "JOYST CORPORATION";
    let title = "CREDENTIALS OUTPUT";
    let rawText = "";

    if (typeof optionsOrTitle === "object" && optionsOrTitle !== null) {
        header = optionsOrTitle.header || "JOYST CORPORATION";
        title = optionsOrTitle.title || "CREDENTIALS OUTPUT";
        rawText = optionsOrTitle.rawText || (optionsOrTitle.formattedHtml ? optionsOrTitle.formattedHtml.replace(/<[^>]*>/g, '') : "");
    } else {
        header = "JOYST CORPORATION";
        title = optionsOrTitle || "CREDENTIALS OUTPUT";
        rawText = typeof jsonPayload === "string" ? jsonPayload : JSON.stringify(jsonPayload, null, 2);
    }

    const staticModal = document.getElementById("modal-discord-output");
    if (staticModal) {
        const headerEl = document.getElementById("discord-output-modal-header");
        const titleEl = document.getElementById("discord-card-title");
        const bodyEl = document.getElementById("discord-card-body");
        const copyBtn = document.getElementById("btn-copy-discord-output");

        if (headerEl) headerEl.textContent = header;
        if (titleEl) titleEl.textContent = title;
        if (bodyEl) bodyEl.textContent = rawText;

        if (copyBtn) {
            copyBtn.onclick = async () => {
                try {
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        await navigator.clipboard.writeText(rawText);
                        showToast("Copied to clipboard!", "success");
                        return;
                    }
                } catch (e) {}
                try {
                    const ta = document.createElement("textarea");
                    ta.value = rawText;
                    ta.style.position = "fixed";
                    ta.style.opacity = "0";
                    document.body.appendChild(ta);
                    ta.focus();
                    ta.select();
                    document.execCommand("copy");
                    document.body.removeChild(ta);
                    showToast("Copied to clipboard!", "success");
                } catch (e) {
                    showToast("Please copy credentials manually from the box", "info");
                }
            };
        }

        // Auto copy to clipboard silently
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(rawText).catch(() => {});
            }
        } catch (e) {}

        openModal("modal-discord-output");
        return;
    }

    let overlay = document.getElementById("discord-output-modal");
    if (!overlay) {
        overlay = document.createElement("div");
        overlay.id = "discord-output-modal";
        overlay.className = "modal-overlay";
        document.body.appendChild(overlay);
    }

    overlay.innerHTML = `
        <div class="modal-box spotlight-card" style="max-width: 390px; width: 92%; border: 1px solid rgba(255, 42, 95, 0.4); padding: 0; overflow: hidden; background: linear-gradient(145deg, rgba(26, 7, 18, 0.96) 0%, rgba(10, 3, 8, 0.98) 100%); border-radius: 18px; box-shadow: 0 25px 70px rgba(0,0,0,0.95), 0 0 35px rgba(255, 42, 95, 0.25);">
            <div style="background: rgba(255, 255, 255, 0.04); padding: 12px 18px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(255,255,255,0.08);">
                <div style="display: flex; align-items: center; gap: 8px;">
                    <span style="font-size: 16px;">🛡️</span>
                    <div>
                        <strong style="color: #fff; font-size: 13px; letter-spacing: 0.3px;">${escapeHtml(header)}</strong>
                        <span style="display: block; font-size: 10px; color: var(--text-muted); font-weight: 700; text-transform: uppercase;">${escapeHtml(title)}</span>
                    </div>
                </div>
                <button class="modal-close" onclick="document.getElementById('discord-output-modal').classList.remove('active')" style="color: #94a3b8; font-size: 18px; width: 26px; height: 26px; border-radius: 50%; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12); display: flex; align-items: center; justify-content: center; cursor: pointer;">&times;</button>
            </div>
            <div style="padding: 14px 16px;">
                <div style="background: var(--bg-main); border: 1px solid rgba(255,255,255,0.1); border-radius: 10px; overflow: hidden; margin-bottom: 10px; box-shadow: inset 0 2px 8px rgba(0,0,0,0.8);">
                    <div style="background: #12060d; padding: 5px 10px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid rgba(255,255,255,0.06);">
                        <div style="display: flex; gap: 5px;">
                            <span style="width: 7px; height: 7px; border-radius: 50%; background: #ef4444; display: inline-block;"></span>
                            <span style="width: 7px; height: 7px; border-radius: 50%; background: #f59e0b; display: inline-block;"></span>
                            <span style="width: 7px; height: 7px; border-radius: 50%; background: #10b981; display: inline-block;"></span>
                        </div>
                        <span style="font-size: 9.5px; color: var(--text-muted); font-family: monospace;">output.md</span>
                    </div>
                    <pre class="mono" style="margin: 0; padding: 10px 12px; font-size: 11.5px; color: #38bdf8; line-height: 1.6; white-space: pre-wrap; word-break: break-word; font-family: 'JetBrains Mono', Consolas, monospace; max-height: 140px; overflow-y: auto;">${escapeHtml(rawText)}</pre>
                </div>
                <div style="background: rgba(16, 185, 129, 0.1); border: 1px solid rgba(16, 185, 129, 0.35); border-radius: 8px; padding: 6px 10px; margin-bottom: 12px; display: flex; align-items: center; gap: 8px;">
                    <span style="font-size: 14px; color: #10b981;">✅</span>
                    <span style="font-size: 11px; color: #10b981; font-weight: 700;">Copied to clipboard! (Ctrl + V to paste)</span>
                </div>
                <div style="display: flex; gap: 8px;">
                    <button class="btn btn-primary" id="discord-modal-copy-btn" style="flex: 1; padding: 8px 0; font-size: 12px; font-weight: 800; border-radius: 10px;">
                        📋 Copy Again
                    </button>
                    <button class="btn btn-secondary" onclick="document.getElementById('discord-output-modal').classList.remove('active')" style="padding: 8px 16px; font-size: 12px; font-weight: 700; border-radius: 10px;">
                        Close
                    </button>
                </div>
            </div>
        </div>
    `;

    const copyBtn = document.getElementById("discord-modal-copy-btn");
    if (copyBtn) {
        copyBtn.onclick = async () => {
            try {
                await navigator.clipboard.writeText(rawText);
                showToast("Copied to clipboard!", "success");
            } catch (e) {
                const ta = document.createElement("textarea");
                ta.value = rawText;
                document.body.appendChild(ta);
                ta.select();
                document.execCommand("copy");
                document.body.removeChild(ta);
                showToast("Copied to clipboard!", "success");
            }
        };
    }

    overlay.classList.add("active");
}

function getTableSkeletonHtml(colSpan, title = "Loading Application Records...") {
    return `
        <tr>
            <td colspan="${colSpan}" style="text-align: center; padding: 50px 20px;">
                <div style="display: inline-flex; flex-direction: column; align-items: center; gap: 14px;">
                    <div style="width: 38px; height: 38px; border: 3.5px solid rgba(244, 63, 94, 0.2); border-top-color: var(--brand-scarlet); border-radius: 50%; animation: spin 0.65s linear infinite;"></div>
                    <div style="display: flex; flex-direction: column; align-items: center; gap: 4px;">
                        <strong style="color: #fff; font-size: 14px; letter-spacing: 0.5px;">⚡ ${escapeHtml(title)}</strong>
                        <span style="color: var(--text-muted); font-size: 12px;">Fetching real-time records...</span>
                    </div>
                </div>
            </td>
        </tr>
    `;
}


// Joyst Corporation Developer Dashboard Controller
let currentAppId = null;
let appsList = [];
let customClientsList = window.customClientsList || [];
let devOwnerId = localStorage.getItem("dev_owner_id") || "Loading...";
let devUsername = localStorage.getItem("dev_username") || "Developer";

// Global Tab Data Cache (SWR Engine for 0.001s Instant Tab Transitions)
window.tabDataCache = {
    users: {},
    licenses: {},
    tiers: {},
    variables: {},
    files: {},
    blacklists: {},
    resellers: {},
    notifications: {},
    logs: {}
};

function initSidebarState() {
    const isCollapsed = localStorage.getItem("sidebar_collapsed") === "1";
    const sidebar = document.getElementById("dashboard-sidebar");
    if (sidebar && isCollapsed && window.innerWidth >= 960) {
        sidebar.classList.add("collapsed");
    }
}

function toggleSidebarCollapse() {
    const sidebar = document.getElementById("dashboard-sidebar");
    if (!sidebar) return;
    sidebar.classList.toggle("collapsed");
    const isCollapsed = sidebar.classList.contains("collapsed");
    localStorage.setItem("sidebar_collapsed", isCollapsed ? "1" : "0");
}

function toggleMobileSidebar() {
    const sidebar = document.getElementById("dashboard-sidebar");
    const overlay = document.getElementById("sidebar-mobile-overlay");
    if (!sidebar) return;
    
    sidebar.classList.toggle("mobile-open");
    if (overlay) {
        overlay.classList.toggle("active", sidebar.classList.contains("mobile-open"));
    }
}

let _dashboardInitialized = false;
async function initDashboard() {
    if (_dashboardInitialized) return;
    _dashboardInitialized = true;

    initSidebarState();
    setupNavigation();
    setupModals();
    setupChangePassword();

    // 1. Instant Cache-First Paint (0ms UI display)
    const cachedApps = localStorage.getItem("cached_apps_list");
    if (cachedApps) {
        try {
            appsList = JSON.parse(cachedApps);
            renderAppsDropdowns();
        } catch (e) {}
    }
    const cachedStats = localStorage.getItem("cached_global_stats");
    if (cachedStats) {
        try {
            renderGlobalStats(JSON.parse(cachedStats));
        } catch (e) {}
    }

    // 2. Fetch profile, applications, and global stats concurrently in one parallel batch
    try {
        await Promise.all([
            loadUserProfile(),
            loadApps(),
            loadGlobalStats()
        ]);
    } catch (err) {
        console.error("Error during dashboard init:", err);
    }

    // 3. Load active tab only if not overview (overview stats already fetched above)
    const activeNav = document.querySelector(".nav-item.active");
    const activeTab = activeNav ? activeNav.getAttribute("data-tab") : "overview";
    if (activeTab && activeTab !== "overview") {
        loadTabContent(activeTab);
    } else {
        updateBannerCredentials();
    }
}

async function loadUserProfile() {
    const data = await apiFetch("/api/v1/auth/me");
    if (data && data.success) {
        devOwnerId = data.owner_id;
        devUsername = data.username;
        localStorage.setItem("dev_owner_id", devOwnerId);
        localStorage.setItem("dev_username", devUsername);

        const nameEl = document.getElementById("dev-display-name");
        const ownerEl = document.getElementById("dev-owner-id-label");
        const avatarEl = document.getElementById("dev-avatar");
        const planBadge = document.getElementById("header-plan-badge");

        if (nameEl) nameEl.textContent = devUsername;
        if (data.is_custom_client || data.role === "custom_client") {
            if (ownerEl) ownerEl.innerHTML = `<span class="badge-dot" style="background: #a855f7;"></span> Brand Partner Portal`;
            
            // 1. Hide Custom Clients tab for custom clients
            const ccTab = document.getElementById("sidebar-tab-custom-clients") || document.querySelector('[data-tab="custom-clients"]');
            if (ccTab) {
                ccTab.style.setProperty("display", "none", "important");
            }

            // 2. Reseller tab & Webhooks stay accessible for their assigned apps!
            const resTab = document.querySelector('[data-tab="resellers"]');
            if (resTab) resTab.style.removeProperty("display");
            const webTab = document.querySelector('[data-tab="webhooks"]');
            if (webTab) webTab.style.removeProperty("display");

            // 3. Hide Create Application buttons in Directory
            document.querySelectorAll('[onclick="openModal(\'modal-create-app\')"]').forEach(b => b.style.setProperty("display", "none", "important"));

            // 4. Hide Master Developer Email & Danger Zone in Profile Page
            const emailRow = document.getElementById("profile-page-email")?.closest(".form-group") || document.getElementById("profile-page-email");
            if (emailRow) emailRow.style.setProperty("display", "none", "important");
            const dangerZone = document.querySelector(".danger-zone") || document.querySelector('[onclick="openModal(\'modal-delete-account\')"]')?.closest("div") || document.querySelector("#page-profile .danger-zone");
            if (dangerZone) dangerZone.style.setProperty("display", "none", "important");
            const dangerCard = document.querySelector("#page-profile .stat-card:last-child");
            if (dangerCard && dangerCard.textContent.includes("Delete Account")) {
                dangerCard.style.setProperty("display", "none", "important");
            }
        } else {
            if (ownerEl) ownerEl.innerHTML = `<span class="badge-dot" style="background: #10b981;"></span> Server Online`;
            const ccTab = document.getElementById("sidebar-tab-custom-clients") || document.querySelector('[data-tab="custom-clients"]');
            if (ccTab) ccTab.style.removeProperty("display");
        }

        const activeAvatarUrl = data.avatar_url || "";
        renderAvatarElement(avatarEl, devUsername, activeAvatarUrl);

        // Update Profile Page Fields if present
        const pAvatar = document.getElementById("profile-page-avatar-preview");
        const pUser = document.getElementById("profile-page-username");
        const pPlan = document.getElementById("profile-page-plan");
        const pEmail = document.getElementById("profile-page-email");
        const pOwner = document.getElementById("profile-owner-id-display");
        const pJoined = document.getElementById("profile-joined-date");
        const pAvatarInput = document.getElementById("profile-avatar-url-input");

        if (pAvatar) renderAvatarElement(pAvatar, devUsername, activeAvatarUrl, true);
        if (pUser) pUser.textContent = devUsername;
        if (pPlan) pPlan.textContent = `${data.plan || 'Free'} Plan`;
        if (pEmail) pEmail.textContent = data.email || "No email linked";
        if (pOwner) pOwner.value = data.owner_id || "";
        if (pJoined && data.created_at) pJoined.textContent = `Joined ${data.created_at.substring(0, 10)}`;
        if (pAvatarInput && activeAvatarUrl) pAvatarInput.value = activeAvatarUrl;
        const activePlan = data.plan || 'Free';
        
        const btnCl = document.getElementById("btn-subtab-changelog");
        if (btnCl) {
            if (data.is_master_admin === true) {
                btnCl.style.display = "inline-flex";
            } else {
                btnCl.style.display = "none";
            }
        }

        window.currentUserPlan = activePlan;
        try { localStorage.setItem("user_plan", activePlan); } catch (e) {}
        window.isCustomClientRole = Boolean(data.is_custom_client || data.role === "custom_client");
        if (planBadge) planBadge.textContent = `${activePlan} Plan`;

        // Highlight active plan card
        document.querySelectorAll(".plan-card").forEach(c => c.classList.remove("active-plan"));
        const isPaid = activePlan === "Paid" || activePlan === "Developer" || activePlan === "Pro" || activePlan === "Enterprise" || window.isCustomClientRole;
        if (isPaid) {
            document.getElementById("plan-card-paid")?.classList.add("active-plan");
        } else {
            document.getElementById("plan-card-free")?.classList.add("active-plan");
        }

        // Re-evaluate active tab content once user plan is resolved
        const curNav = document.querySelector(".nav-item.active");
        if (curNav) {
            const curTab = curNav.getAttribute("data-tab");
            if (curTab === "custom-clients" || curTab === "resellers" || curTab === "webhooks") {
                loadTabContent(curTab);
            }
        }

        // Dynamic Plan Buttons
        const freeBtnContainer = document.getElementById("plan-btn-container-free");
        const paidBtnContainer = document.getElementById("plan-btn-container-paid");

        const activeBadgeHtml = `<span class="badge badge-success" style="width: 100%; justify-content: center; padding: 9px; font-size: 13px; font-weight: 800;"><span class="badge-dot"></span> Current Active Plan</span>`;
        const upgradeBtnHtml = `<button class="btn btn-primary btn-sm" style="width: 100%;" onclick="openModal('modal-purchase-plan')">Purchase Key / Upgrade</button>`;
        const includedBadgeHtml = `<span class="badge badge-purple" style="width: 100%; justify-content: center; padding: 8px; font-size: 12px;">Included in Paid tier</span>`;

        if (freeBtnContainer) freeBtnContainer.innerHTML = !isPaid ? activeBadgeHtml : includedBadgeHtml;
        if (paidBtnContainer) paidBtnContainer.innerHTML = isPaid ? activeBadgeHtml : upgradeBtnHtml;

        // Dynamic Sidebar Feature Badges & Locks
        const resellerNav = document.querySelector('.nav-item[data-tab="resellers"]');
        const webhookNav = document.querySelector('.nav-item[data-tab="webhooks"]');

        if (resellerNav) {
            const oldBadge = resellerNav.querySelector(".plan-lock-badge");
            if (oldBadge) oldBadge.remove();
            if (!isPaid) {
                const b = document.createElement("span");
                b.className = "badge badge-purple plan-lock-badge";
                b.style.cssText = "font-size: 9px; padding: 2px 6px; margin-left: auto;";
                b.textContent = "PAID";
                resellerNav.appendChild(b);
            }
        }

        if (webhookNav) {
            const oldBadge = webhookNav.querySelector(".plan-lock-badge");
            if (oldBadge) oldBadge.remove();
            if (!isPaid) {
                const b = document.createElement("span");
                b.className = "badge badge-purple plan-lock-badge";
                b.style.cssText = "font-size: 9px; padding: 2px 6px; margin-left: auto;";
                b.textContent = "PAID";
                webhookNav.appendChild(b);
            }
        }

    }
}

function setupNavigation() {
    const navItems = document.querySelectorAll(".nav-item[data-tab]");
    navItems.forEach(item => {
        item.addEventListener("click", () => {
            const targetTab = item.getAttribute("data-tab");
            switchTab(targetTab);
        });
    });

    const logoutBtn = document.getElementById("btn-logout");
    if (logoutBtn) {
        logoutBtn.addEventListener("click", () => {
            localStorage.removeItem("dev_avatar"); localStorage.clear();
            window.location.href = "/login";
        });
    }

    const appSelect = document.getElementById("header-app-select");
    if (appSelect) {
        appSelect.addEventListener("change", (e) => {
            currentAppId = e.target.value ? parseInt(e.target.value) : null;
            if (currentAppId) {
                localStorage.setItem("selected_app_id", currentAppId);
            } else {
                localStorage.removeItem("selected_app_id");
            }
            updateBannerCredentials();
            loadActiveTab();
            updateSdkSnippets();
        });
    }
}

function switchTab(tabId) {
    if (window.innerWidth < 960) {
        const sidebar = document.getElementById("dashboard-sidebar");
        const overlay = document.getElementById("sidebar-mobile-overlay");
        if (sidebar) sidebar.classList.remove("mobile-open");
        if (overlay) overlay.classList.remove("active");
    }
    if (window.innerWidth < 960) {
        closeMobileSidebar();
    }
    document.querySelectorAll(".nav-item").forEach(el => el.classList.remove("active"));
    document.querySelectorAll(".page-container").forEach(el => el.classList.remove("active"));

    const activeNav = document.querySelector(`.nav-item[data-tab="${tabId}"]`);
    const activePage = document.getElementById(`page-${tabId}`);

    if (activeNav) activeNav.classList.add("active");
    if (activePage) activePage.classList.add("active");

    
    const titleMap = {
        overview: "Dashboard Overview",
        apps: "Applications Directory",
        licenses: "License Keys Vault",
        users: "Users & HWID Management",
        tiers: "Subscription Tiers & Ranks",
        blacklists: "Blacklists & Security Blocks",
        resellers: "Reseller Sub-Accounts",
        "custom-clients": "Custom Brand Partners & Clients",
        webhooks: "Discord Bot & Event Logs",
        notifications: "Client In-App Notices",
        logs: "Real-Time Activity Stream",
        sdk: "SDK Studio & Integration",
        settings: "Settings & Application Hub"
    };
    const pageTitleEl = document.getElementById("header-active-page-title");
    if (pageTitleEl && titleMap[tabId]) {
        pageTitleEl.textContent = titleMap[tabId];
    }

    loadTabContent(tabId);
}

function loadActiveTab() {
    const activeNav = document.querySelector(".nav-item.active");
    if (activeNav) {
        const tabId = activeNav.getAttribute("data-tab");
        loadTabContent(tabId);
    }
}

function checkIsPaidPlan() {
    const raw = (window.currentUserPlan || localStorage.getItem("user_plan") || "").toString().trim().toLowerCase();
    if (!raw) return true; // Default permissive so backend validates
    if (window.isCustomClientRole === true) return true;
    return !["free", "trial"].includes(raw);
}

function loadTabContent(tabId) {
    const isPaid = checkIsPaidPlan();
    const isCustomClientUser = Boolean(window.isCustomClientRole);

    // Manage Resellers Locked vs Unlocked visibility
    const resLocked = document.getElementById("resellers-locked-paywall");
    const resUnlocked = document.getElementById("resellers-unlocked-content");
    if (resLocked && resUnlocked) {
        if (isPaid || isCustomClientUser) {
            resLocked.style.display = "none";
            resUnlocked.style.display = "block";
        } else {
            resLocked.style.display = "flex";
            resUnlocked.style.display = "none";
        }
    }

    // Manage Webhooks Locked vs Unlocked visibility
    const hookLocked = document.getElementById("webhooks-locked-paywall");
    const hookUnlocked = document.getElementById("webhooks-unlocked-content");
    if (hookLocked && hookUnlocked) {
        if (isPaid || isCustomClientUser) {
            hookLocked.style.display = "none";
            hookUnlocked.style.display = "block";
        } else {
            hookLocked.style.display = "flex";
            hookUnlocked.style.display = "none";
        }
    }

    // Manage Custom Clients Locked vs Unlocked visibility
    const ccLocked = document.getElementById("custom-clients-locked-paywall");
    const ccUnlocked = document.getElementById("custom-clients-unlocked-content");
    if (ccLocked && ccUnlocked) {
        if (isPaid && !isCustomClientUser) {
            ccLocked.style.display = "none";
            ccUnlocked.style.display = "block";
        } else {
            ccLocked.style.display = "flex";
            ccUnlocked.style.display = "none";
        }
    }

    if (tabId === "overview") {
        loadGlobalStats();
        updateBannerCredentials();
    } else if (tabId === "licenses") {
        loadLicenses();
    } else if (tabId === "users") {
        loadUsers();
    } else if (tabId === "tiers") {
        loadTiers();
    } else if (tabId === "variables") {
        loadVariables();
    } else if (tabId === "files") {
        loadFiles();
    } else if (tabId === "blacklists") {
        loadBlacklists();
    } else if (tabId === "resellers") {
        if (isPaid || isCustomClientUser) loadResellers();
    } else if (tabId === "webhooks") {
        // Unlocked for paid users
    } else if (tabId === "notifications") {
        loadNotifications();
    } else if (tabId === "apps") {
        renderAppsPage();
    } else if (tabId === "settings") {
        renderActiveAppSettings();
    } else if (tabId === "logs") {
        loadAuditLogs();
    } else if (tabId === "sdk") {
        updateSdkSnippets();
    } else if (tabId === "custom-clients") {
        if (!isCustomClientUser) {
            loadCustomClients();
        }
    }
}


// ==================== TOP APPLICATION COMBOBOX ENGINE ====================
function toggleTopAppDropdown(forceState) {
    const menu = document.getElementById("top-app-dropdown-menu");
    const btn = document.getElementById("top-app-selector-btn");
    if (!menu || !btn) return;

    const isActive = (typeof forceState === "boolean") ? forceState : !menu.classList.contains("active");
    if (isActive) {
        renderTopAppDropdownList();
        menu.classList.add("active");
        btn.classList.add("open");
        const searchInput = document.getElementById("top-app-search-input");
        if (searchInput) {
            searchInput.value = "";
            setTimeout(() => searchInput.focus(), 50);
        }
    } else {
        menu.classList.remove("active");
        btn.classList.remove("open");
    }
}

function filterTopAppDropdown(query) {
    renderTopAppDropdownList(query);
}

function renderTopAppDropdownList(query = "") {
    const listEl = document.getElementById("top-app-dropdown-list");
    const countBadge = document.getElementById("top-app-count-badge");
    if (!listEl) return;

    if (countBadge) countBadge.textContent = `${appsList.length} App${appsList.length === 1 ? '' : 's'}`;

    if (appsList.length === 0) {
        listEl.innerHTML = `<div style="text-align: center; color: var(--text-muted); padding: 18px 10px; font-size: 12.5px;">No applications created yet.</div>`;
        return;
    }

    const q = query.toLowerCase().trim();
    const filtered = appsList.filter(a => !q || a.name.toLowerCase().includes(q) || (a.version && a.version.toLowerCase().includes(q)));

    if (filtered.length === 0) {
        listEl.innerHTML = `<div style="text-align: center; color: var(--text-muted); padding: 18px 10px; font-size: 12.5px;">No matching apps found.</div>`;
        return;
    }

    listEl.innerHTML = filtered.map(app => {
        const isCurrent = (app.id === currentAppId);
        return `
            <div class="top-app-item ${isCurrent ? 'active' : ''}" onclick="switchGlobalApp(${app.id})">
                <div class="top-app-item-main">
                    <div class="top-app-item-icon">${isCurrent ? '⚡' : '📱'}</div>
                    <div class="top-app-item-title">${escapeHtml(app.name)}</div>
                </div>
                <span class="top-app-item-ver">v${escapeHtml(app.version || '1.0')}</span>
            </div>
        `;
    }).join("");
}

function renderTopAppDropdown() {
    const nameEl = document.getElementById("top-app-current-name");
    const verEl = document.getElementById("top-app-current-ver");

    if (appsList.length === 0) {
        if (nameEl) nameEl.textContent = "No Apps Created";
        if (verEl) verEl.textContent = "v1.0";
        return;
    }

    const currentApp = appsList.find(a => a.id === currentAppId) || appsList[0];
    if (nameEl) nameEl.textContent = currentApp.name;
    if (verEl) verEl.textContent = `v${currentApp.version || '1.0'}`;
}

// Global click-outside listener to close top app dropdown
document.addEventListener("click", (e) => {
    const container = document.getElementById("top-app-selector-container");
    if (container && !container.contains(e.target)) {
        toggleTopAppDropdown(false);
    }
});

// ==================== INSTANT GLOBAL APPLICATION SWITCHER ====================
async function switchGlobalApp(appId, forceReload = true) {
    if (!appId) return;
    currentAppId = parseInt(appId);
    localStorage.setItem("selected_app_id", currentAppId);

    // Invalidate tab caches for fresh reload
    if (window.tabDataCache) {
        delete window.tabDataCache.users[currentAppId];
        delete window.tabDataCache.licenses[currentAppId];
    }

    showGlobalProgress();

    // 1. Update Top Combobox
    renderTopAppDropdown();
    toggleTopAppDropdown(false);

    // 2. Sync all traditional select elements
    const selects = [
        document.getElementById("overview-app-select"),
        document.getElementById("header-app-select"),
        document.getElementById("settings-app-select")
    ].filter(Boolean);
    selects.forEach(s => { s.value = currentAppId; });

    // 3. Update Overview Banner
    updateBannerCredentials();

    // 4. Reload the current active tab with fresh data
    const activeNav = document.querySelector(".nav-item.active");
    const currentTab = activeNav ? activeNav.getAttribute("data-tab") : "overview";

    try {
        if (currentTab === "users") {
            const tbody = document.getElementById("users-table-body");
            if (tbody) tbody.innerHTML = getTableSkeletonHtml(7, "Loading User & HWID Records...");
            await loadUsers();
        } else if (currentTab === "licenses") {
            const tbody = document.getElementById("licenses-table-body");
            if (tbody) tbody.innerHTML = getTableSkeletonHtml(6, "Loading License Keys...");
            await loadLicenses();
        } else if (currentTab === "overview") {
            await loadGlobalStats();
        } else {
            loadTabContent(currentTab);
        }
    } catch (err) {
        console.error("Tab reload error:", err);
    } finally {
        hideGlobalProgress();
    }

    const appObj = appsList.find(a => a.id === currentAppId);
    if (appObj) {
        showToast(`Switched active application to ${appObj.name}`, "info");
    }
}


function renderAppsDropdowns() {
    const selects = [document.getElementById("overview-app-select"), document.getElementById("header-app-select")].filter(Boolean);

    selects.forEach(select => {
        select.innerHTML = "";
        if (appsList.length === 0) {
            select.innerHTML = `<option value="">No Apps Created</option>`;
        } else {
            appsList.forEach(app => {
                const opt = document.createElement("option");
                opt.value = app.id;
                opt.textContent = `${app.name} (v${app.version})`;
                select.appendChild(opt);
            });
        }
    });

    if (appsList.length === 0) {
        currentAppId = null;
        renderTopAppDropdown();
        updateBannerCredentials();
        return;
    }

    const savedAppId = parseInt(localStorage.getItem("selected_app_id"));
    if (savedAppId && appsList.some(a => a.id === savedAppId)) {
        currentAppId = savedAppId;
    } else {
        currentAppId = appsList[0].id;
        localStorage.setItem("selected_app_id", currentAppId);
    }

    renderTopAppDropdown();

    selects.forEach(select => {
        select.value = currentAppId;
        select.onchange = (e) => {
            const selectedVal = e.target.value ? parseInt(e.target.value) : null;
            if (selectedVal) {
                switchGlobalApp(selectedVal);
            }
        };
    });

    updateBannerCredentials();
}

// 1. Applications Loading
async function loadApps() {
    try {
        const data = await apiFetch("/api/v1/admin/apps");
        if (data && data.success) {
            appsList = data.apps || [];
            try {
                localStorage.setItem("cached_apps_list", JSON.stringify(appsList));
            } catch(e) {}
        }
    } catch (err) {
        console.error("loadApps error:", err);
    }
    renderAppsDropdowns();
}

function updateBannerCredentials() {
    const app = appsList.find(a => a.id === currentAppId);
    const select = document.getElementById("overview-app-select") || document.getElementById("header-app-select");
    const nameEl = document.getElementById("banner-app-name");
    const secretEl = document.getElementById("banner-app-secret");
    const verEl = document.getElementById("banner-app-version");

    if (select && currentAppId) {
        select.value = currentAppId;
    }

    if (!app) {
        if (nameEl) nameEl.textContent = "No App Selected";
        if (secretEl) secretEl.textContent = "Create an app to get Token";
        if (verEl) verEl.textContent = "v1.0";
        return;
    }

    if (nameEl) nameEl.textContent = app.name;
    if (secretEl) secretEl.textContent = app.secret;
    if (verEl) verEl.textContent = `v${app.version}`;

    const ownerIdEl = document.getElementById("banner-dev-owner-id");
    if (ownerIdEl) {
        ownerIdEl.textContent = devOwnerId || "Loading...";
    }

    const webhookInput = document.getElementById("discord-webhook-url-input");
    if (webhookInput && app.webhook_url) {
        webhookInput.value = app.webhook_url;
    }

    // Update Overview Emergency Status Badge & Prominent Maintenance Alert Banner
    const isMaint = app.status === "maintenance" || app.status === "paused";
    const maintBanner = document.getElementById("overview-maintenance-alert-banner");
    const statusBadge = document.getElementById("overview-app-status-badge");
    const toggleBtn = document.getElementById("btn-quick-toggle-maintenance");
    const emergencyDeck = document.getElementById("overview-emergency-deck");

    // Big Top Banner only displays when Maintenance is actually Active
    if (maintBanner) {
        maintBanner.style.display = isMaint ? "flex" : "none";
    }

    if (statusBadge) {
        if (isMaint) {
            statusBadge.className = "badge badge-danger";
            statusBadge.style.fontSize = "13px";
            statusBadge.style.padding = "4px 10px";
            statusBadge.innerHTML = `<span class="badge-dot"></span> 🚨 MAINTENANCE ACTIVE`;
        } else {
            statusBadge.className = "badge badge-success";
            statusBadge.style.fontSize = "12px";
            statusBadge.innerHTML = `<span class="badge-dot"></span> ONLINE`;
        }
    }

    if (emergencyDeck) {
        if (isMaint) {
            emergencyDeck.style.background = "linear-gradient(135deg, rgba(239, 68, 68, 0.25), rgba(15, 3, 6, 0.95))";
            emergencyDeck.style.borderColor = "#ef4444";
            emergencyDeck.style.boxShadow = "0 0 35px rgba(239, 68, 68, 0.45)";
        } else {
            emergencyDeck.style.background = "linear-gradient(135deg, rgba(225, 29, 72, 0.12), rgba(0, 0, 0, 0.4))";
            emergencyDeck.style.borderColor = "var(--border-glow)";
            emergencyDeck.style.boxShadow = "none";
        }
    }

    if (toggleBtn) {
        if (isMaint) {
            toggleBtn.className = "btn btn-success btn-sm";
            toggleBtn.style.background = "#10b981";
            toggleBtn.style.borderColor = "#059669";
            toggleBtn.style.color = "#000";
            toggleBtn.style.fontWeight = "900";
            toggleBtn.style.padding = "8px 18px";
            toggleBtn.style.boxShadow = "0 0 25px rgba(16, 185, 129, 0.6)";
            toggleBtn.innerHTML = `<span>▶️ Disable Maintenance / Resume Online</span>`;
        } else {
            toggleBtn.className = "btn btn-danger btn-sm";
            toggleBtn.style.background = "";
            toggleBtn.style.borderColor = "";
            toggleBtn.style.color = "";
            toggleBtn.style.fontWeight = "800";
            toggleBtn.style.padding = "";
            toggleBtn.style.boxShadow = "var(--shadow-glow)";
            toggleBtn.innerHTML = `<span>⏸️ Activate Maintenance Mode</span>`;
        }
    }
}

async function quickToggleMaintenance() {
    if (!currentAppId) {
        showToast("Please select an application first", "warning");
        return;
    }

    const app = appsList.find(a => a.id === currentAppId);
    const isCurrentlyMaint = app && (app.status === "maintenance" || app.status === "paused");
    const actionWord = isCurrentlyMaint ? "RESUME ONLINE" : "ACTIVATE EMERGENCY MAINTENANCE (Force-Block all running EXEs)";

    if (!await showConfirmDialog({ title: isCurrentlyMaint ? 'Resume Application' : 'Emergency Maintenance', message: `Are you sure you want to ${actionWord} for '${app?.name}'?`, icon: isCurrentlyMaint ? '🟢' : '🚨', okText: isCurrentlyMaint ? 'Resume' : 'Activate', isDanger: !isCurrentlyMaint })) return;

    showToast("Updating application mode...", "info");

    const res = await apiFetch(`/api/v1/admin/apps/${currentAppId}/toggle-maintenance`, {
        method: "POST"
    });

    if (res && res.success) {
        showToast(res.message, isCurrentlyMaint ? "success" : "error");
        await loadApps();
        updateBannerCredentials();
        renderAppsPage();
    } else {
        showToast(res?.detail || "Failed to toggle maintenance mode", "error");
    }
}

// 2. Global Overview & Stats
function renderGlobalStats(data) {
    if (!data || !data.success || !data.stats) return;
    const stats = data.stats;
    const elUsers = document.getElementById("stat-total-users");
    const elKeys = document.getElementById("stat-active-keys");
    const elLogins = document.getElementById("stat-logins-today");
    const elFailed = document.getElementById("stat-failed-attempts");
    if (elUsers) elUsers.textContent = stats.total_users;
    if (elKeys) elKeys.textContent = stats.unused_licenses;
    if (elLogins) elLogins.textContent = stats.logins_today;
    if (elFailed) elFailed.textContent = stats.failed_logins_today;

    const container = document.getElementById("overview-recent-activity");
    if (container && data.recent_activity) {
        if (data.recent_activity.length === 0) {
            container.innerHTML = `<div style="padding: 30px; color: var(--text-dim); text-align: center;">No activity recorded yet for your workspace.</div>`;
            return;
        }

        container.innerHTML = data.recent_activity.map(item => `
            <div style="display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; border-bottom: 1px solid var(--border-subtle);">
                <div style="display: flex; align-items: center; gap: 12px;">
                    <span class="badge badge-${item.status === 'SUCCESS' ? 'success' : (item.status === 'DANGER' ? 'danger' : 'warning')}">
                        <span class="badge-dot"></span> ${item.action}
                    </span>
                    <div>
                        <strong style="font-size: 13px; color: #fff;">${item.username || 'Anonymous'}</strong>
                        <div style="font-size: 11px; color: var(--text-muted);">IP: ${item.ip || 'N/A'} • App: ${item.app_name}</div>
                    </div>
                </div>
                <span style="font-size: 12px; color: var(--text-muted);">${item.time}</span>
            </div>
        `).join("");
    }
}

async function loadGlobalStats() {
    const data = await apiFetch("/api/v1/admin/stats");
    if (!data || !data.success) return;
    try { localStorage.setItem("cached_global_stats", JSON.stringify(data)); } catch (e) {}
    renderGlobalStats(data);
}

// 3. Licenses Management
function renderLicensesData(licenses) {
    const tbody = document.getElementById("licenses-table-body");
    if (!tbody) return;
    if (!licenses || licenses.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 40px;">No license keys found. Click "+ Generate Keys" to create license keys.</td></tr>`;
        return;
    }
    tbody.innerHTML = licenses.map(lic => {
        let statusBadge = `<span class="badge badge-success"><span class="badge-dot"></span> Unused</span>`;
        if (lic.status === "used") statusBadge = `<span class="badge badge-purple"><span class="badge-dot"></span> Used</span>`;
        if (lic.status === "paused") statusBadge = `<span class="badge badge-warning"><span class="badge-dot"></span> Paused</span>`;
        if (lic.status === "revoked") statusBadge = `<span class="badge badge-danger"><span class="badge-dot"></span> Revoked</span>`;

        let hwidLockCell = `<span class="badge badge-secondary" style="font-size: 10px;">Locks on First Login</span>`;
        if (lic.status === "used" || lic.used_by || lic.user_id) {
            const isLocked = lic.hwid_lock_override !== false;
            hwidLockCell = `
                <div style="display: flex; flex-direction: column; gap: 4px; align-items: flex-start;">
                    <button class="btn btn-secondary btn-sm" onclick="toggleLicenseHwidLock(${lic.id})" title="${isLocked ? 'Click to Unlock (Allow Multi-PC)' : 'Click to Lock strictly to 1 PC'}" style="font-size: 11px; padding: 3px 8px; ${isLocked ? 'color: var(--brand-sky); border-color: rgba(255, 77, 121, 0.4);' : 'color: #10b981; border-color: rgba(16, 185, 129, 0.4);'}">
                        ${isLocked ? '🔒 Locked' : '🔓 Multi-PC (Unlocked)'}
                    </button>
                    ${lic.hwid ? `<button class="btn btn-secondary btn-sm" onclick="resetLicenseHwid(${lic.id}, '${lic.key}')" title="Reset HWID" style="font-size: 10px; padding: 2px 6px;">🔄 Reset HWID</button>` : '<span style="font-size: 10px; color: var(--text-muted);">No HWID bound</span>'}
                </div>
            `;
        }

        const lastLoginDisplay = lic.last_login ? formatRelativeTime(lic.last_login) : (lic.used_at ? formatRelativeTime(lic.used_at) : 'Never');

        return `
            <tr>
                <td>
                    <div style="display: flex; align-items: center; gap: 8px;">
                        <span class="mono" style="font-weight: 700; color: #fff;">${lic.key}</span>
                        <button class="btn btn-secondary btn-sm" onclick="copyToClipboard('${lic.key}')" title="Copy Key">📋</button>
                    </div>
                </td>
                <td><span class="badge badge-cyan">${lic.level} (Rank ${lic.level_rank})</span></td>
                <td>${lic.duration_days === -1 || lic.duration_days > 90000 ? '<strong style="color: #10b981;">Lifetime</strong>' : `${lic.duration_days} Days`}</td>
                <td>${statusBadge}</td>
                <td>
                    ${lic.used_by ? `
                        <div>
                            <strong style="color: #fff; font-size: 13.5px;">${lic.used_by}</strong>
                            <div style="font-size: 11px; color: #38bdf8; margin-top: 2px;">
                                <span style="color: var(--text-muted);">Last Login:</span> <span style="color: #e2e8f0; font-weight: 600;">${lastLoginDisplay}</span>
                            </div>
                        </div>
                    ` : '<span style="color: var(--text-muted);">-</span>'}
                </td>
                <td>${hwidLockCell}</td>
                <td>
                    <div style="display: flex; gap: 6px;">
                        <button class="btn btn-secondary btn-sm" onclick="toggleLicensePause(${lic.id})" title="${lic.status === 'paused' ? 'Unpause' : 'Pause'}">
                            ${lic.status === 'paused' ? '▶️ Unpause' : '⏸️ Pause'}
                        </button>
                        <button class="btn btn-danger btn-sm" onclick="deleteLicense(${lic.id})" title="Delete">🗑️</button>
                    </div>
                </td>
            </tr>
        `;
    }).join("");
}

async function loadLicenses() {
    const tbody = document.getElementById("licenses-table-body");
    if (!tbody) return;

    if (!currentAppId) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 40px;">No application selected. Create an application first.</td></tr>`;
        return;
    }

    // Instant Cache Render (0ms transition)
    const cached = window.tabDataCache.licenses[currentAppId];
    if (cached && cached.length > 0) {
        renderLicensesData(cached);
    } else if (!tbody.children.length || tbody.innerHTML.includes("No license keys found")) {
        tbody.innerHTML = getTableSkeletonHtml(7, "Loading License Keys...");
    }

    const search = document.getElementById("license-search-input")?.value || "";
    const filter = document.getElementById("license-status-filter")?.value || "";
    
    let url = `/api/v1/admin/licenses?app_id=${currentAppId}`;
    if (search) url += `&search=${encodeURIComponent(search)}`;
    if (filter) url += `&status=${encodeURIComponent(filter)}`;

    const data = await apiFetch(url);
    if (data && data.licenses) {
        window.tabDataCache.licenses[currentAppId] = data.licenses;
        renderLicensesData(data.licenses);
    } else {
        renderLicensesData([]);
    }
}

async function generateKeysSubmit() {
    if (!currentAppId) {
        showToast("Please create or select an application first", "warning");
        return;
    }

    const count = parseInt(document.getElementById("gen-count").value) || 1;
    const duration = parseInt(document.getElementById("gen-duration").value) || 30;
    const level = document.getElementById("gen-level").value || "default";
    const mask = document.getElementById("gen-mask").value || "JOYST-XXXX-XXXX-XXXX";
    const notes = document.getElementById("gen-notes").value || "";
    const hwidLock = document.getElementById("gen-hwid-lock") ? document.getElementById("gen-hwid-lock").checked : true;

    const payload = {
        app_id: currentAppId,
        count: count,
        duration_days: duration,
        level: level,
        level_rank: 1,
        mask: mask,
        notes: notes,
        hwid_lock: hwidLock
    };

    const genBtn = document.querySelector("#modal-generate-keys .btn-primary") || document.querySelector("[onclick='generateKeysSubmit()']");
    const origGenText = genBtn ? genBtn.innerHTML : "Generate Keys";
    if (genBtn) { genBtn.disabled = true; genBtn.innerHTML = "⏳ Generating Keys..."; }

    showToast(`⏳ Generating ${count} cryptographically secure license key(s)...`, "info");

    try {
        const res = await apiFetch("/api/v1/admin/licenses", {
            method: "POST",
            body: JSON.stringify(payload)
        });

        if (res && res.success) {
            showToast(res.message, "success");
            closeModal("modal-generate-keys");
            loadLicenses();
            loadGlobalStats();

            if (res.keys && res.keys.length > 0) {
                const appName = appsList.find(a => a.id === currentAppId)?.name || "Joyst Auth";
                const nowStr = new Date().toLocaleString();
                const durStr = duration > 90000 ? "Lifetime" : `${duration} Days`;

                if (res.keys.length === 1) {
                    const key = res.keys[0];
                    const rawDiscordText = `**JOYST CORPORATION**\n` +
                        `**${appName.toUpperCase()} LICENSE KEY**\n\n` +
                        `• **Key:** \`${key}\`\n` +
                        `• **Duration:** \`${durStr}\`\n` +
                        `• **Rank Tier:** \`${level}\`\n` +
                        `• **HWID Lock:** \`${hwidLock ? 'Enforced' : 'Disabled (Multi-PC)'}\`\n` +
                        `• **Created At:** \`${nowStr}\`\n\n` +
                        `*Thank you for choosing JOYST CORPORATION!*`;

                    const formattedHtml = `• <strong>Key:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px; color: var(--brand-sky); font-weight:800;">${escapeHtml(key)}</code><br>` +
                        `• <strong>Duration:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px; color:#10b981;">${durStr}</code><br>` +
                        `• <strong>Rank Tier:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px; color:#38bdf8;">${escapeHtml(level)}</code><br>` +
                        `• <strong>HWID Lock:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px; color:${hwidLock ? '#ff4d79' : '#10b981'};">${hwidLock ? '🔒 Enforced' : '🔓 Multi-PC (No Lock)'}</code><br>` +
                        `• <strong>Created At:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px;">${nowStr}</code>`;

                    showDiscordOutputModal({
                        header: `JOYST CORPORATION`,
                        title: `${appName.toUpperCase()} LICENSE KEY`,
                        rawText: rawDiscordText,
                        formattedHtml: formattedHtml
                    });
                } else {
                    const rawDiscordText = `**JOYST CORPORATION**\n` +
                        `**${appName.toUpperCase()} LICENSE KEYS (${res.keys.length})**\n\n` +
                        res.keys.map(k => `• \`${k}\``).join("\n") +
                        `\n\n• **Duration:** \`${durStr}\`\n• **Rank Tier:** \`${level}\`\n• **HWID Lock:** \`${hwidLock ? 'Enforced' : 'Disabled (Multi-PC)'}\`\n• **Created At:** \`${nowStr}\``;

                    const formattedHtml = `• <strong>Keys Generated:</strong> <span class="badge badge-success">${res.keys.length} Keys</span><br>` +
                        `• <strong>Duration:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px; color:#10b981;">${durStr}</code><br>` +
                        `• <strong>Rank Tier:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px; color:#38bdf8;">${escapeHtml(level)}</code><br>` +
                        `• <strong>HWID Lock:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px; color:${hwidLock ? '#ff4d79' : '#10b981'};">${hwidLock ? '🔒 Enforced' : '🔓 Multi-PC (No Lock)'}</code><br>` +
                        `<div style="max-height: 160px; overflow-y: auto; background: #111; padding: 10px; border-radius: 6px; margin-top: 8px; font-family: monospace; font-size: 12px; color: #fff;">` +
                        res.keys.map(k => escapeHtml(k)).join("<br>") +
                        `</div>`;

                    showDiscordOutputModal({
                        header: `JOYST CORPORATION`,
                        title: `${appName.toUpperCase()} LICENSE KEYS`,
                        rawText: rawDiscordText,
                        formattedHtml: formattedHtml
                    });
                }
            }
        } else {
            showToast(res?.detail || "Failed to generate keys", "error");
        }
    } finally {
        if (genBtn) { genBtn.disabled = false; genBtn.innerHTML = origGenText; }
    }
}

async function bulkDeleteLicenses(type) {
    if (!currentAppId) return;
    if (!await showConfirmDialog({ title: 'Delete License Keys', message: `Are you sure you want to delete all ${type} license keys?`, icon: '🗑️', okText: 'Delete Keys', isDanger: true })) return;
    const res = await apiFetch(`/api/v1/admin/licenses/bulk-delete?app_id=${currentAppId}&delete_type=${type}`, { method: "POST" });
    if (res && res.success) {
        showToast(res.message, "success");
        loadLicenses();
        loadGlobalStats();
    }
}

async function exportLicensesTxt() {
    if (!currentAppId) return;
    const data = await apiFetch(`/api/v1/admin/licenses?app_id=${currentAppId}`);
    if (!data || !data.licenses || data.licenses.length === 0) {
        showToast("No licenses available to export", "warning");
        return;
    }

    const textContent = data.licenses.map(l => l.key).join("\n");
    const blob = new Blob([textContent], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `licenses_app_${currentAppId}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Exported licenses to text file!", "success");
}

async function deleteLicense(licenseId) {
    if (!await showConfirmDialog({ title: 'Delete License Key', message: 'Are you sure you want to permanently delete this license key?', icon: '🗑️', okText: 'Delete Key', isDanger: true })) return;
    const res = await apiFetch(`/api/v1/admin/licenses/${licenseId}`, { method: "DELETE" });
    if (res && res.success) {
        showToast(res.message, "success");
        loadLicenses();
        loadGlobalStats();
    }
}

async function toggleLicensePause(licenseId) {
    const res = await apiFetch(`/api/v1/admin/licenses/${licenseId}/toggle-pause`, { method: "POST" });
    if (res && res.success) {
        showToast(res.message, "success");
        loadLicenses();
    }
}

// 4. Users & Strict HWID Management
let rawUsersList = [];

async function loadUsers() {
    const tbody = document.getElementById("users-table-body");
    if (!tbody) return;

    if (!currentAppId) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 40px;">No application selected.</td></tr>`;
        return;
    }

    // Instant Cache Render (0ms transition)
    const cached = window.tabDataCache.users[currentAppId];
    if (cached && cached.length > 0) {
        rawUsersList = cached;
        filterUsersTable();
    } else if (!tbody.children.length || tbody.innerHTML.includes("No users")) {
        tbody.innerHTML = getTableSkeletonHtml(7, "Loading User & HWID Records...");
    }

    const search = document.getElementById("user-search-input")?.value || "";
    let url = `/api/v1/admin/users?app_id=${currentAppId}`;
    if (search) url += `&search=${encodeURIComponent(search)}`;

    const data = await apiFetch(url);
    if (!data || !data.users) return;

    rawUsersList = data.users || [];
    window.tabDataCache.users[currentAppId] = rawUsersList;
    filterUsersTable();
}

function filterUsersTable() {
    const tbody = document.getElementById("users-table-body");
    if (!tbody) return;

    const q = (document.getElementById("user-search-input")?.value || "").toLowerCase().trim();
    const filter = document.getElementById("user-status-filter")?.value || "all";

    let filtered = rawUsersList.filter(u => {
        // Text search
        const matchText = !q || u.username.toLowerCase().includes(q) || 
                          (u.hwid && u.hwid.toLowerCase().includes(q)) || 
                          (u.last_ip && u.last_ip.toLowerCase().includes(q)) ||
                          (u.registered_ip && u.registered_ip.toLowerCase().includes(q));
        if (!matchText) return false;

        // Status filter
        if (filter === "active") return !u.is_expired && !u.is_banned;
        if (filter === "expired") return u.is_expired;
        if (filter === "banned") return u.is_banned;
        if (filter === "hwid_locked") return !!u.hwid;
        if (filter === "hwid_unlocked") return !u.hwid;
        return true;
    });

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 40px;">No users matching filter.</td></tr>`;
        updateBatchActionBar();
        return;
    }

    tbody.innerHTML = filtered.map(u => {
        const isMultiPc = u.hwid_lock_override === false;
        let hwidBadge = `<span class="badge badge-success"><span class="badge-dot"></span> 🔒 Locked</span>`;
        if (isMultiPc) {
            hwidBadge = `<span class="badge badge-purple" title="Multi-PC Login Allowed (HWID Lock Disabled)"><span class="badge-dot"></span> 🔓 Multi-PC</span>`;
        } else if (!u.hwid) {
            hwidBadge = `<span class="badge badge-warning" title="HWID Empty / Reset"><span class="badge-dot"></span> ⏳ Unbound</span>`;
        }

        let banBadge = u.is_banned 
            ? `<span class="badge badge-danger"><span class="badge-dot"></span> Banned</span>` 
            : (u.is_expired ? `<span class="badge badge-warning"><span class="badge-dot"></span> Expired</span>` : `<span class="badge badge-success"><span class="badge-dot"></span> Active</span>`);

        const lastLoginFormatted = u.last_login ? formatRelativeTime(u.last_login) : 'Never';

        return `
            <tr>
                <td style="text-align: center;">
                    <input type="checkbox" class="user-row-chk" value="${u.id}" onchange="onUserCheckboxChange()" style="width: 16px; height: 16px; accent-color: var(--brand-scarlet); cursor: pointer;">
                </td>
                <td>
                    <strong style="color: #fff; font-size: 14px;">${u.username}</strong>
                    <div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">IP: <span style="color: #38bdf8;">${u.last_ip || u.registered_ip || 'N/A'}</span></div>
                    <div style="font-size: 11px; color: #a78bfa; margin-top: 1px;"><span style="color: var(--text-muted);">Last Login:</span> <span style="color: #e2e8f0; font-weight: 600;">${lastLoginFormatted}</span></div>
                </td>
                <td>
                    <div style="display: flex; flex-direction: column; gap: 4px; align-items: flex-start;">
                        ${hwidBadge}
                        <span class="mono" style="font-size: 10.5px; color: var(--text-muted); max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${u.hwid || (isMultiPc ? 'Multi-PC Enabled' : 'Will bind on login')}">
                            ${u.hwid || (isMultiPc ? 'Multi-PC Enabled' : 'Will bind on login')}
                        </span>
                        <button class="btn btn-secondary btn-sm" style="font-size: 10.5px; padding: 2px 7px; margin-top: 2px; ${isMultiPc ? 'color: var(--brand-sky);' : 'color: #10b981;'}" onclick="toggleUserHwidLock(${u.id}, '${u.username}')" title="Toggle HWID Lock for this specific user">
                            ${isMultiPc ? '🔒 Force HWID Lock' : '🔓 Allow Multi-PC'}
                        </button>
                    </div>
                </td>
                <td><span class="badge badge-purple">${u.subscription} (Lv.${u.level || 1})</span></td>
                <td><span style="${u.is_expired ? 'color: var(--brand-sky); font-weight: 800;' : 'color: #fff; font-weight: 600;'}">${u.time_left}</span></td>
                <td>${banBadge}</td>
                <td>
                    <div style="display: flex; gap: 6px; flex-wrap: wrap;">
                        <button class="btn btn-secondary btn-sm" onclick="resetUserHwid(${u.id}, '${u.username}')" title="Reset HWID">🔄 Reset HWID</button>
                        <button class="btn btn-secondary btn-sm" onclick="openExtendModal(${u.id}, '${u.username}')" title="Add Time">⏳ Extend</button>
                        <button class="btn ${u.is_banned ? 'btn-success' : 'btn-danger'} btn-sm" onclick="toggleUserBan(${u.id}, '${u.username}', ${u.is_banned})">${u.is_banned ? '🔓 Unban' : '🚫 Ban'}</button>
                        <button class="btn btn-danger btn-sm" onclick="deleteUser(${u.id})" title="Delete">🗑️</button>
                    </div>
                </td>
            </tr>
        `;
    }).join("");

    updateBatchActionBar();
}

function toggleSelectAllUsers(selectAllChk) {
    const rowCheckboxes = document.querySelectorAll(".user-row-chk");
    rowCheckboxes.forEach(chk => chk.checked = selectAllChk.checked);
    updateBatchActionBar();
}

function onUserCheckboxChange() {
    const rowCheckboxes = Array.from(document.querySelectorAll(".user-row-chk"));
    const allChecked = rowCheckboxes.length > 0 && rowCheckboxes.every(chk => chk.checked);
    const selectAll = document.getElementById("users-select-all-chk");
    if (selectAll) selectAll.checked = allChecked;
    updateBatchActionBar();
}

function getSelectedUserIds() {
    return Array.from(document.querySelectorAll(".user-row-chk:checked")).map(chk => parseInt(chk.value));
}

function updateBatchActionBar() {
    const selected = getSelectedUserIds();
    const bar = document.getElementById("users-batch-actions-bar");
    const countEl = document.getElementById("users-selected-count");
    if (!bar || !countEl) return;

    countEl.textContent = selected.length;
    if (selected.length > 0) {
        bar.style.display = "flex";
    } else {
        bar.style.display = "none";
    }
}

async function bulkResetAllHwidSubmit() {
    if (!currentAppId) return;
    if (!await showConfirmDialog({ title: 'Reset All HWIDs', message: 'Are you sure you want to RESET HWID lock for ALL users in this application?', icon: '🔄', okText: 'Reset All', isDanger: true })) return;

    const res = await apiFetch("/api/v1/admin/users/reset-all-hwid", {
        method: "POST",
        body: JSON.stringify({ app_id: currentAppId })
    });
    if (res && res.success) {
        showToast(res.message, "success");
        loadUsers();
    } else {
        showToast(res?.detail || "Failed to reset HWIDs", "error");
    }
}

async function bulkPurgeExpiredUsersSubmit() {
    if (!currentAppId) return;
    if (!await showConfirmDialog({ title: 'Purge Expired Users', message: 'Are you sure you want to permanently DELETE ALL EXPIRED user accounts?', icon: '🗑️', okText: 'Purge Expired', isDanger: true })) return;

    const res = await apiFetch("/api/v1/admin/users/purge-expired", {
        method: "POST",
        body: JSON.stringify({ app_id: currentAppId })
    });
    if (res && res.success) {
        showToast(res.message, "success");
        loadUsers();
        loadGlobalStats();
    } else {
        showToast(res?.detail || "Failed to purge expired users", "error");
    }
}

function toggleUsersBulkDeleteDropdown(e) {
    e.stopPropagation();
    const dd = document.getElementById("users-bulk-delete-dropdown");
    if (!dd) return;
    const isShown = dd.style.display === "block";
    closeAllDropdowns();
    dd.style.display = isShown ? "none" : "block";
}

function closeAllDropdowns() {
    document.querySelectorAll(".dropdown-menu-cyber").forEach(dd => {
        dd.style.display = "none";
    });
    const themeMenu = document.getElementById("theme-dropdown-menu");
    if (themeMenu) themeMenu.style.display = "none";
}

window.addEventListener("click", () => {
    closeAllDropdowns();
});

async function bulkDeleteAllUsersInApp() {
    if (!currentAppId) return;
    if (!await showConfirmDialog({ title: 'Delete All Users', message: 'DANGER: Are you sure you want to permanently delete ALL users in this application? This action cannot be undone!', icon: '🚨', okText: 'Delete All Users', isDanger: true })) return;

    if (rawUsersList.length === 0) {
        showToast("No users found to delete", "info");
        return;
    }

    const allIds = rawUsersList.map(u => u.id);
    const res = await apiFetch("/api/v1/admin/users/bulk-delete", {
        method: "POST",
        body: JSON.stringify({ user_ids: allIds })
    });

    if (res && res.success) {
        showToast(res.message, "success");
        loadUsers();
        loadGlobalStats();
    } else {
        showToast(res?.detail || "Failed to delete users", "error");
    }
}

function openBulkExtendUsersModal() {
    const selected = getSelectedUserIds();
    const scopeSelect = document.getElementById("bulk-extend-scope");
    if (scopeSelect) {
        if (selected.length > 0) {
            scopeSelect.value = "selected";
        } else {
            scopeSelect.value = "all";
        }
    }
    openModal("modal-bulk-extend-users");
}

async function submitBulkExtendUsers() {
    if (!currentAppId) return;
    const days = parseInt(document.getElementById("bulk-extend-days-input").value) || 7;
    const scope = document.getElementById("bulk-extend-scope").value;
    const selected = getSelectedUserIds();

    const payload = {
        app_id: currentAppId,
        days: days,
        user_ids: scope === "selected" ? selected : null
    };

    const res = await apiFetch("/api/v1/admin/users/bulk-extend", {
        method: "POST",
        body: JSON.stringify(payload)
    });

    if (res && res.success) {
        showToast(res.message, "success");
        closeModal("modal-bulk-extend-users");
        loadUsers();
    } else {
        showToast(res?.detail || "Failed to extend subscriptions", "error");
    }
}

async function batchDeleteSelected() {
    const selected = getSelectedUserIds();
    if (selected.length === 0) return;
    if (!await showConfirmDialog({ title: 'Delete Selected Users', message: `Are you sure you want to delete ${selected.length} selected user(s)?`, icon: '🗑️', okText: 'Delete', isDanger: true })) return;

    const res = await apiFetch("/api/v1/admin/users/bulk-delete", {
        method: "POST",
        body: JSON.stringify({ user_ids: selected })
    });

    if (res && res.success) {
        showToast(res.message, "success");
        loadUsers();
        loadGlobalStats();
    } else {
        showToast(res?.detail || "Failed to delete selected users", "error");
    }
}

async function batchBanSelected() {
    const selected = getSelectedUserIds();
    if (selected.length === 0) return;
    const reason = prompt(`Enter reason for banning ${selected.length} user(s):`, "Violation of terms");
    if (reason === null) return;

    const res = await apiFetch("/api/v1/admin/users/bulk-ban", {
        method: "POST",
        body: JSON.stringify({ user_ids: selected, reason: reason })
    });

    if (res && res.success) {
        showToast(res.message, "success");
        loadUsers();
    } else {
        showToast(res?.detail || "Failed to ban selected users", "error");
    }
}

async function batchResetHwidSelected() {
    const selected = getSelectedUserIds();
    if (selected.length === 0) return;
    if (!await showConfirmDialog({ title: 'Reset HWIDs', message: `Reset HWID for ${selected.length} selected user(s)?`, icon: '🔄', okText: 'Reset HWID', isDanger: false })) return;

    for (const uid of selected) {
        await apiFetch(`/api/v1/admin/users/${uid}/reset-hwid`, { method: "POST" });
    }
    showToast(`HWID reset for ${selected.length} user(s)!`, "success");
    loadUsers();
}

function exportUsersTxt() {
    if (rawUsersList.length === 0) {
        showToast("No users to export", "warning");
        return;
    }
    const lines = ["Username,Subscription,Level,ExpiresAt,HWID,LastIP,Status"];
    rawUsersList.forEach(u => {
        lines.push(`${u.username},${u.subscription},${u.level},${u.expires_at || 'Lifetime'},${u.hwid || 'None'},${u.last_ip || 'N/A'},${u.is_banned ? 'Banned' : (u.is_expired ? 'Expired' : 'Active')}`);
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `users_export_app_${currentAppId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Exported users to CSV!", "success");
}

async function submitManualUser() {
    if (!currentAppId) {
        showToast("Please create or select an app first", "warning");
        return;
    }
    const username = document.getElementById("manual-user-name").value.trim();
    const password = document.getElementById("manual-user-pass").value;
    const days = parseInt(document.getElementById("manual-user-days").value) || 30;
    const tier = document.getElementById("manual-user-tier").value.trim() || "default";
    const hwid = document.getElementById("manual-user-hwid").value.trim();
    const hwidLock = document.getElementById("manual-user-hwid-lock") ? document.getElementById("manual-user-hwid-lock").checked : true;

    if (!username || !password) {
        showToast("Username and Password are required", "warning");
        return;
    }

    const createBtn = document.querySelector("#modal-create-user-manual .btn-primary") || document.querySelector("[onclick='submitManualUser()']");
    const origBtnText = createBtn ? createBtn.innerHTML : "Create User";
    if (createBtn) { createBtn.disabled = true; createBtn.innerHTML = "⏳ Generating User..."; }

    showToast(`⏳ Generating user account '${username}'...`, "info");

    try {
        const res = await apiFetch("/api/v1/admin/users/manual-create", {
            method: "POST",
            body: JSON.stringify({
                app_id: currentAppId,
                username: username,
                password: password,
                duration_days: days,
                subscription_tier: tier,
                level: 1,
                hwid: hwid || null,
                hwid_lock: hwidLock
            })
        });

        if (res && res.success) {
            closeModal("modal-create-user-manual");
            document.getElementById("manual-user-name").value = "";
            document.getElementById("manual-user-pass").value = "";
            showToast(`✅ User '${username}' created successfully!`, "success");
            loadUsers();
            loadGlobalStats();

            // Open Discord-Style Shareable Embed Modal with Auto Copy
            const appName = appsList.find(a => a.id === currentAppId)?.name || "Joyst Auth";
            const nowStr = new Date().toLocaleString();
            const expDate = new Date();
            expDate.setDate(expDate.getDate() + days);
            const expStr = days > 90000 ? "Lifetime (Never Expires)" : expDate.toISOString().split("T")[0];

            const isSameKey = (username === password) || (res && res.is_same_key);
            if (isSameKey) {
                const rawDiscordText = `**JOYST CORPORATION**\n` +
                    `**${appName.toUpperCase()} LICENSE KEY**\n\n` +
                    `• **Key:** \`${username}\`\n` +
                    `• **Duration:** \`${days > 90000 ? 'Lifetime' : days + ' Days'}\`\n` +
                    `• **Expiry Date:** \`${expStr}\`\n` +
                    `• **Rank Tier:** \`${tier}\`\n` +
                    `• **HWID Lock:** \`${hwidLock ? 'Enforced' : 'Disabled (Multi-PC)'}\`\n\n` +
                    `*Thank you for choosing JOYST CORPORATION!*`;

                const formattedHtml = `• <strong>Key:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px; color: var(--brand-sky); font-weight:800;">${escapeHtml(username)}</code><br>` +
                    `• <strong>Duration:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px; color:#10b981;">${days > 90000 ? 'Lifetime' : days + ' Days'}</code><br>` +
                    `• <strong>Expiry Date:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px;">${expStr}</code><br>` +
                    `• <strong>Rank Tier:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px; color:#38bdf8;">${escapeHtml(tier)}</code><br>` +
                    `• <strong>HWID Lock:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px; color:${hwidLock ? '#ff4d79' : '#10b981'};">${hwidLock ? '🔒 Enforced' : '🔓 Multi-PC (No Lock)'}</code>`;

                showDiscordOutputModal({
                    header: `JOYST CORPORATION`,
                    title: `${appName.toUpperCase()} LICENSE KEY`,
                    rawText: rawDiscordText,
                    formattedHtml: formattedHtml
                });
                return;
            }

            const rawDiscordText = `**JOYST CORPORATION**\n` +
                `**${appName.toUpperCase()} REGISTRATION INFO**\n\n` +
                `• **Username:** \`${username}\`\n` +
                `• **Password:** \`${password}\`\n` +
                `• **Duration:** \`${days} Days\`\n` +
                `• **Expiry Date:** \`${expStr}\`\n` +
                `• **HWID Lock:** \`${hwidLock ? 'Enforced' : 'Disabled (Multi-PC)'}\`\n` +
                `• **Created At:** \`${nowStr}\`\n\n` +
                `*Thank you for choosing JOYST CORPORATION!*`;

            const formattedHtml = `• <strong>Username:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px; color:#fff;">${escapeHtml(username)}</code><br>` +
                `• <strong>Password:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px; color:#38bdf8;">${escapeHtml(password)}</code><br>` +
                `• <strong>Duration:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px; color:#10b981;">${days} Days</code><br>` +
                `• <strong>Expiry Date:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px;">${expStr}</code><br>` +
                `• <strong>HWID Lock:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px; color:${hwidLock ? '#ff4d79' : '#10b981'};">${hwidLock ? '🔒 Enforced' : '🔓 Multi-PC (No Lock)'}</code><br>` +
                `• <strong>Created At:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px;">${nowStr}</code>`;

            showDiscordOutputModal({
                header: `JOYST CORPORATION`,
                title: `${appName.toUpperCase()} USER CREDENTIALS`,
                rawText: rawDiscordText,
                formattedHtml: formattedHtml
            });
        } else {
            showToast(res?.detail || "Failed to create user", "error");
            await loadUsers();
        }
    } finally {
        if (createBtn) { createBtn.disabled = false; createBtn.innerHTML = origBtnText; }
    }
}

async function resetUserHwid(userId, username) {
    if (!await showConfirmDialog({ title: 'Reset HWID', message: `Reset HWID lock for '${username}'? Account will lock to the next machine upon login.`, icon: '🔄', okText: 'Reset HWID', isDanger: false })) return;
    const res = await apiFetch(`/api/v1/admin/users/${userId}/reset-hwid`, { method: "POST" });
    if (res && res.success) {
        showToast(res.message, "success");
        loadUsers();
    }
}

async function toggleUserHwidLock(userId, username) {
    const res = await apiFetch(`/api/v1/admin/users/${userId}/toggle-hwid-lock`, { method: "POST" });
    if (res && res.success) {
        showToast(res.message, "success");
        loadUsers();
    }
}

async function resetLicenseHwid(licenseId, keyName) {
    if (!await showConfirmDialog({ title: 'Reset HWID for Key', message: `Reset HWID lock for license '${keyName}'? Next machine login will bind new HWID.`, icon: '🔄', okText: 'Reset HWID', isDanger: false })) return;
    const res = await apiFetch(`/api/v1/admin/licenses/${licenseId}/reset-hwid`, { method: "POST" });
    if (res && res.success) {
        showToast(res.message, "success");
        loadLicenses();
    }
}

async function toggleLicenseHwidLock(licenseId) {
    const res = await apiFetch(`/api/v1/admin/licenses/${licenseId}/toggle-hwid-lock`, { method: "POST" });
    if (res && res.success) {
        showToast(res.message, "success");
        loadLicenses();
    }
}

async function toggleUserBan(userId, username, isCurrentlyBanned) {
    if (!isCurrentlyBanned) {
        const reason = prompt(`Enter reason for banning '${username}':`, "Violation of terms");
        if (reason === null) return;
        const res = await apiFetch(`/api/v1/admin/users/${userId}/toggle-ban`, {
            method: "POST",
            body: JSON.stringify({ reason: reason })
        });
        if (res && res.success) {
            showToast(res.message, "success");
            loadUsers();
        }
    } else {
        const res = await apiFetch(`/api/v1/admin/users/${userId}/toggle-ban`, {
            method: "POST",
            body: JSON.stringify({ reason: "" })
        });
        if (res && res.success) {
            showToast(res.message, "success");
            loadUsers();
        }
    }
}

let extendTargetUserId = null;
function openExtendModal(userId, username) {
    extendTargetUserId = userId;
    document.getElementById("extend-username-label").textContent = username;
    openModal("modal-extend-user");
}

async function submitExtendUser() {
    if (!extendTargetUserId) return;
    const days = parseInt(document.getElementById("extend-days-input").value) || 30;
    const res = await apiFetch(`/api/v1/admin/users/${extendTargetUserId}/extend`, {
        method: "POST",
        body: JSON.stringify({ days: days })
    });
    if (res && res.success) {
        showToast(res.message, "success");
        closeModal("modal-extend-user");
        loadUsers();
    }
}

async function deleteUser(userId) {
    if (!await showConfirmDialog({ title: 'Delete User Account', message: 'Are you sure you want to permanently delete this user account?', icon: '🗑️', okText: 'Delete User', isDanger: true })) return;
    const res = await apiFetch(`/api/v1/admin/users/${userId}`, { method: "DELETE" });
    if (res && res.success) {
        showToast(res.message, "success");
        loadUsers();
        loadGlobalStats();
    }
}

// 5. Subscriptions & Tiers
function renderTiersData(tiers) {
    const tbody = document.getElementById("tiers-table-body");
    if (!tbody) return;
    if (!tiers || tiers.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--text-muted); padding: 30px;">No subscription tiers found. Click "+ Create Tier" to create ranks.</td></tr>`;
        return;
    }
    tbody.innerHTML = tiers.map(t => `
        <tr>
            <td><strong style="color: #fff;">${escapeHtml(t.name)}</strong></td>
            <td><span class="badge badge-cyan">Level ${t.level_rank}</span></td>
            <td><span style="color: var(--text-secondary);">${escapeHtml(t.description || 'Standard Tier')}</span></td>
            <td>
                <button class="btn btn-danger btn-sm" onclick="deleteTier(${t.id})">🗑️ Delete</button>
            </td>
        </tr>
    `).join("");
}

async function loadTiers() {
    const tbody = document.getElementById("tiers-table-body");
    if (!tbody) return;
    if (!currentAppId) {
        tbody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--text-muted); padding: 30px;">No application selected.</td></tr>`;
        return;
    }

    const cached = window.tabDataCache.tiers[currentAppId];
    if (cached && cached.length > 0) {
        renderTiersData(cached);
    } else if (!tbody.children.length || tbody.innerHTML.includes("No subscription tiers")) {
        tbody.innerHTML = getTableSkeletonHtml(4, "Loading Subscription Tiers...");
    }

    const data = await apiFetch(`/api/v1/admin/tiers?app_id=${currentAppId}`);
    if (data && data.tiers) {
        window.tabDataCache.tiers[currentAppId] = data.tiers;
        renderTiersData(data.tiers);
    } else if (!cached) {
        renderTiersData([]);
    }
}

async function createTierSubmit() {
    if (!currentAppId) return;
    const name = document.getElementById("tier-name").value.trim();
    const rank = parseInt(document.getElementById("tier-level").value) || 1;
    const desc = document.getElementById("tier-desc").value.trim();

    if (!name) return;
    const res = await apiFetch("/api/v1/admin/tiers", {
        method: "POST",
        body: JSON.stringify({ app_id: currentAppId, name: name, level_rank: rank, description: desc })
    });
    if (res && res.success) {
        showToast(res.message, "success");
        closeModal("modal-create-tier");
        loadTiers();
    }
}

async function deleteTier(tierId) {
    const res = await apiFetch(`/api/v1/admin/tiers/${tierId}`, { method: "DELETE" });
    if (res && res.success) {
        showToast(res.message, "success");
        loadTiers();
    }
}

// 6. Cloud Variables
function renderVariablesData(variables) {
    const tbody = document.getElementById("variables-table-body");
    if (!tbody) return;
    if (!variables || variables.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--text-muted); padding: 40px;">No cloud variables defined yet.</td></tr>`;
        return;
    }

    tbody.innerHTML = variables.map(v => `
        <tr>
            <td><strong class="mono" style="color: var(--brand-sky);">${escapeHtml(v.name)}</strong></td>
            <td><span class="mono" style="color: #fff; max-width: 300px; display: inline-block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(v.value)}</span></td>
            <td><span class="badge badge-success"><span class="badge-dot"></span> Encrypted</span></td>
            <td>
                <button class="btn btn-danger btn-sm" onclick="deleteVariable(${v.id})">🗑️ Delete</button>
            </td>
        </tr>
    `).join("");
}

async function loadVariables() {
    const tbody = document.getElementById("variables-table-body");
    if (!tbody) return;

    if (!currentAppId) {
        tbody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--text-muted); padding: 40px;">No application selected.</td></tr>`;
        return;
    }

    const cached = window.tabDataCache.variables[currentAppId];
    if (cached && cached.length > 0) {
        renderVariablesData(cached);
    } else if (!tbody.children.length || tbody.innerHTML.includes("No cloud variables")) {
        tbody.innerHTML = getTableSkeletonHtml(4, "Loading Cloud Variables...");
    }

    const data = await apiFetch(`/api/v1/admin/variables?app_id=${currentAppId}`);
    if (data && data.variables) {
        window.tabDataCache.variables[currentAppId] = data.variables;
        renderVariablesData(data.variables);
    } else if (!cached) {
        renderVariablesData([]);
    }
}

async function createVariableSubmit() {
    if (!currentAppId) return;
    const name = document.getElementById("var-name").value.trim();
    const val = document.getElementById("var-value").value.trim();

    if (!name || !val) {
        showToast("Variable name and value are required", "warning");
        return;
    }

    const res = await apiFetch("/api/v1/admin/variables", {
        method: "POST",
        body: JSON.stringify({ app_id: currentAppId, name: name, value: val, is_encrypted: true })
    });

    if (res && res.success) {
        showToast(res.message, "success");
        closeModal("modal-create-variable");
        loadVariables();
    }
}

async function deleteVariable(varId) {
    const res = await apiFetch(`/api/v1/admin/variables/${varId}`, { method: "DELETE" });
    if (res && res.success) {
        showToast(res.message, "success");
        loadVariables();
    }
}

// 7. Files & CDN Loader
function renderFilesData(files) {
    const tbody = document.getElementById("files-table-body");
    if (!tbody) return;
    if (!files || files.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 30px;">No files uploaded. Click "+ Add File" to distribute binaries.</td></tr>`;
        return;
    }
    tbody.innerHTML = files.map(f => `
        <tr>
            <td><strong class="mono" style="color: var(--brand-sky);">${escapeHtml(f.file_id)}</strong></td>
            <td><strong style="color: #fff;">${escapeHtml(f.file_name)}</strong></td>
            <td><a href="${escapeHtml(f.file_url)}" target="_blank" style="color: var(--brand-indigo); font-size: 12px; word-break: break-all;">${escapeHtml(f.file_url)}</a></td>
            <td><span class="badge badge-success"><span class="badge-dot"></span> Protected</span></td>
            <td>
                <button class="btn btn-danger btn-sm" onclick="deleteFile(${f.id})">🗑️ Delete</button>
            </td>
        </tr>
    `).join("");
}

async function loadFiles() {
    const tbody = document.getElementById("files-table-body");
    if (!tbody) return;
    if (!currentAppId) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 30px;">No application selected.</td></tr>`;
        return;
    }

    const cached = window.tabDataCache.files[currentAppId];
    if (cached && cached.length > 0) {
        renderFilesData(cached);
    } else if (!tbody.children.length || tbody.innerHTML.includes("No files uploaded")) {
        tbody.innerHTML = getTableSkeletonHtml(5, "Loading Application Files...");
    }

    const data = await apiFetch(`/api/v1/admin/files?app_id=${currentAppId}`);
    if (data && data.files) {
        window.tabDataCache.files[currentAppId] = data.files;
        renderFilesData(data.files);
    } else if (!cached) {
        renderFilesData([]);
    }
}

async function createFileSubmit() {
    if (!currentAppId) return;
    const fileId = document.getElementById("file-id-input").value.trim();
    const fileName = document.getElementById("file-name-input").value.trim();
    const fileUrl = document.getElementById("file-url-input").value.trim();

    if (!fileId || !fileName || !fileUrl) {
        showToast("All fields are required", "warning");
        return;
    }

    const res = await apiFetch("/api/v1/admin/files", {
        method: "POST",
        body: JSON.stringify({ app_id: currentAppId, file_id: fileId, file_name: fileName, file_url: fileUrl })
    });
    if (res && res.success) {
        showToast(res.message, "success");
        closeModal("modal-create-file");
        loadFiles();
    }
}

async function deleteFile(fileId) {
    const res = await apiFetch(`/api/v1/admin/files/${fileId}`, { method: "DELETE" });
    if (res && res.success) {
        showToast(res.message, "success");
        loadFiles();
    }
}

// 8. Blacklists
function renderBlacklistsData(blacklists) {
    const tbody = document.getElementById("blacklists-table-body");
    if (!tbody) return;
    if (!blacklists || blacklists.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 30px;">No active blacklists.</td></tr>`;
        return;
    }
    tbody.innerHTML = blacklists.map(b => `
        <tr>
            <td><span class="badge badge-danger">${escapeHtml(b.type.toUpperCase())}</span></td>
            <td><strong class="mono" style="color: #fff;">${escapeHtml(b.data)}</strong></td>
            <td><span>${escapeHtml(b.reason)}</span></td>
            <td><span style="font-size: 12px; color: var(--text-muted);">${escapeHtml(b.created_at.substring(0, 10))}</span></td>
            <td>
                <button class="btn btn-danger btn-sm" onclick="deleteBlacklist(${b.id})">🗑️ Remove</button>
            </td>
        </tr>
    `).join("");
}

async function loadBlacklists() {
    const tbody = document.getElementById("blacklists-table-body");
    if (!tbody) return;
    if (!currentAppId) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 30px;">No application selected.</td></tr>`;
        return;
    }

    const cached = window.tabDataCache.blacklists[currentAppId];
    if (cached && cached.length > 0) {
        renderBlacklistsData(cached);
    } else if (!tbody.children.length || tbody.innerHTML.includes("No active blacklists")) {
        tbody.innerHTML = getTableSkeletonHtml(5, "Loading Blacklist Records...");
    }

    const data = await apiFetch(`/api/v1/admin/blacklists?app_id=${currentAppId}`);
    if (data && data.blacklists) {
        window.tabDataCache.blacklists[currentAppId] = data.blacklists;
        renderBlacklistsData(data.blacklists);
    } else if (!cached) {
        renderBlacklistsData([]);
    }
}

async function createBlacklistSubmit() {
    if (!currentAppId) return;
    const type = document.getElementById("bl-type").value;
    const data = document.getElementById("bl-data").value.trim();
    const reason = document.getElementById("bl-reason").value.trim();

    if (!data) return;
    const res = await apiFetch("/api/v1/admin/blacklists", {
        method: "POST",
        body: JSON.stringify({ app_id: currentAppId, type: type, data: data, reason: reason })
    });
    if (res && res.success) {
        showToast(res.message, "success");
        closeModal("modal-create-blacklist");
        loadBlacklists();
    }
}

async function deleteBlacklist(blId) {
    const res = await apiFetch(`/api/v1/admin/blacklists/${blId}`, { method: "DELETE" });
    if (res && res.success) {
        showToast(res.message, "success");
        loadBlacklists();
    }
}

// 9. Resellers
function toggleAllResellerApps(allCheckbox) {
    const individualCheckboxes = document.querySelectorAll(".reseller-indiv-app-chk");
    individualCheckboxes.forEach(chk => {
        chk.checked = false;
        chk.disabled = allCheckbox.checked;
    });
}

function onIndividualResellerAppChange() {
    const allChk = document.getElementById("reseller-app-all");
    const individualCheckboxes = Array.from(document.querySelectorAll(".reseller-indiv-app-chk"));
    const anyChecked = individualCheckboxes.some(chk => chk.checked);
    if (anyChecked) {
        allChk.checked = false;
    }
}

function renderResellersData(resellers) {
    const tbody = document.getElementById("resellers-table-body");
    if (!tbody) return;
    if (!resellers || resellers.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 30px;">No reseller accounts created yet. Click "+ Add Reseller" to create one.</td></tr>`;
        return;
    }
    tbody.innerHTML = resellers.map(r => {
        const appDisplay = (r.allowed_apps === 'all' || !r.allowed_apps) 
            ? '<span class="badge badge-cyan" style="font-size: 11px;">🌐 All Apps</span>'
            : r.allowed_apps.split(',').map(id => {
                const matched = appsList.find(a => String(a.id) === id.trim() || a.name === id.trim());
                return `<span class="badge badge-secondary" style="font-size: 11px; margin: 1px;">📱 ${escapeHtml(matched ? matched.name : '#' + id)}</span>`;
            }).join(' ');

        return `
        <tr>
            <td>
                <div style="display: flex; align-items: center; gap: 10px;">
                    <div style="width: 32px; height: 32px; border-radius: 8px; background: linear-gradient(135deg, var(--brand-scarlet), var(--brand-ruby)); display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 800; color: #fff;">
                        ${r.username.charAt(0).toUpperCase()}
                    </div>
                    <div>
                        <strong style="color: #fff; font-size: 14px;">${escapeHtml(r.username)}</strong>
                        <div style="font-size: 11px; color: var(--text-muted);">Reseller Account</div>
                    </div>
                </div>
            </td>
            <td>
                <span class="badge badge-success" style="font-size: 12.5px; font-weight: 800; cursor: pointer;" onclick="openManageResellerCreditsModal(${r.id}, '${escapeHtml(r.username)}', ${r.balance})" title="Click to adjust credits">
                    🪙 ${r.balance} Credits ✏️
                </span>
            </td>
            <td>
                <span style="color: #10b981; font-weight: 700;">${r.unused_keys || 0} Unused</span> / 
                <span style="color: var(--text-muted);">${r.total_keys || 0} Total</span>
            </td>
            <td>
                <div style="display: flex; flex-wrap: wrap; gap: 3px; max-width: 250px;">
                    ${appDisplay}
                </div>
            </td>
            <td>
                <div style="display: flex; gap: 5px; align-items: center; justify-content: flex-end; flex-wrap: wrap;">
                    <button class="btn btn-secondary btn-sm" style="padding: 4px 8px; font-size: 11px; font-weight: 700;" onclick="openManageResellerAppsModal(${r.id}, '${escapeHtml(r.username)}', '${escapeHtml(r.allowed_apps || '')}')" title="Add / Remove Authorized Apps">📱 Apps</button>
                    ${window.isCustomClientRole ? '' : `<button class="btn btn-primary btn-sm" style="padding: 4px 8px; font-size: 11px; font-weight: 700; background: linear-gradient(135deg, #a855f7, #6366f1); border-color: #a855f7;" onclick="convertResellerToCustomClient(${r.id}, '${escapeHtml(r.username)}')" title="Convert to Custom Client with full dashboard access">👑 Upgrade to Client</button>`}
                    <button class="btn btn-secondary btn-sm" onclick="openManageResellerCreditsModal(${r.id}, '${escapeHtml(r.username)}', ${r.balance})" title="Add/Deduct Credits">🪙 Credits</button>
                    <button class="btn btn-secondary btn-sm" onclick="openViewResellerKeysModal(${r.id}, '${escapeHtml(r.username)}')" title="Inspect Generated Keys">🔍 Keys</button>
                    <button class="btn btn-secondary btn-sm" onclick="openResetResellerPassModal(${r.id}, '${escapeHtml(r.username)}')" title="Reset Password">🔑 Pass</button>
                    <button class="btn btn-danger btn-sm" onclick="deleteReseller(${r.id})" title="Delete Reseller">🗑️</button>
                </div>
            </td>
        </tr>
        `;
    }).join("");
}

async function loadResellers() {
    const tbody = document.getElementById("resellers-table-body");
    if (!tbody) return;

    // Populate multi-app checkboxes in modal
    const indContainer = document.getElementById("reseller-individual-apps");
    if (indContainer) {
        indContainer.innerHTML = "";
        appsList.forEach(a => {
            const lbl = document.createElement("label");
            lbl.style.cssText = "display: flex; align-items: center; gap: 8px; cursor: pointer; margin: 0; font-size: 13px;";
            lbl.innerHTML = `
                <input type="checkbox" class="reseller-indiv-app-chk" value="${a.name}" onchange="onIndividualResellerAppChange()" disabled style="width: 15px; height: 15px; accent-color: var(--brand-rose);">
                <span style="color: #fff; font-weight: 700;">📱 ${a.name} (v${a.version})</span>
            `;
            indContainer.appendChild(lbl);
        });
    }

    const cached = window.tabDataCache.resellers;
    if (cached && cached.length > 0) {
        renderResellersData(cached);
    } else if (!tbody.children.length || tbody.innerHTML.includes("No reseller accounts")) {
        tbody.innerHTML = getTableSkeletonHtml(5, "Loading Reseller Accounts...");
    }

    const data = await apiFetch("/api/v1/admin/resellers");
    if (data && data.resellers) {
        resellersList = data.resellers;
        window.tabDataCache.resellers = resellersList;
        renderResellersData(data.resellers);
    } else if (!cached) {
        renderResellersData([]);
    }
}

function openManageResellerCreditsModal(id, username, currentBalance) {
    document.getElementById("credits-reseller-id").value = id;
    document.getElementById("credits-reseller-username").textContent = username;
    document.getElementById("credits-reseller-current").textContent = currentBalance;
    document.getElementById("credits-amount").value = 50;
    openModal("modal-manage-reseller-credits");
}

async function submitResellerCreditAdjustment() {
    const id = document.getElementById("credits-reseller-id").value;
    const op = document.getElementById("credits-operation").value;
    const amt = parseInt(document.getElementById("credits-amount").value) || 0;

    if (!id || amt <= 0) {
        showToast("Please enter a valid credit amount", "warning");
        return;
    }

    const res = await apiFetch(`/api/v1/admin/resellers/${id}/credits`, {
        method: "PATCH",
        body: JSON.stringify({ amount: amt, operation: op })
    });

    if (res && res.success) {
        showToast(res.message, "success");
        closeModal("modal-manage-reseller-credits");
        loadResellers();
    } else {
        showToast(res?.detail || "Failed to adjust credits", "error");
    }
}

async function openViewResellerKeysModal(id, username) {
    document.getElementById("audit-reseller-username").textContent = username;
    const tbody = document.getElementById("reseller-keys-audit-tbody");
    tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 20px;">Loading keys audit...</td></tr>`;
    openModal("modal-view-reseller-keys");

    const data = await apiFetch(`/api/v1/admin/resellers/${id}/licenses`);
    if (!data || !data.licenses || data.licenses.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 20px;">No keys generated by this reseller yet.</td></tr>`;
        return;
    }

    tbody.innerHTML = data.licenses.map(k => `
        <tr>
            <td><span class="mono" style="color: var(--brand-sky); font-weight: 700;">${k.key}</span></td>
            <td>${k.duration_days === -1 ? 'Lifetime' : k.duration_days + 'd'}</td>
            <td><span class="badge badge-${k.status === 'unused' ? 'success' : 'secondary'}">${k.status.toUpperCase()}</span></td>
            <td><span style="color: ${k.used_by !== '-' ? '#38bdf8' : 'var(--text-muted)'}; font-weight: 600;">${k.used_by}</span></td>
            <td style="color: var(--text-muted); font-size: 11px;">${k.created_at.substring(0, 10)}</td>
        </tr>
    `).join("");
}

function openResetResellerPassModal(id, username) {
    document.getElementById("reset-reseller-id-input").value = id;
    document.getElementById("reset-reseller-user-label").textContent = username;
    document.getElementById("reset-reseller-new-pass").value = "";
    openModal("modal-reset-reseller-pass");
}

async function submitResellerPassReset() {
    const id = document.getElementById("reset-reseller-id-input").value;
    const newPass = document.getElementById("reset-reseller-new-pass").value;

    if (!id || newPass.length < 4) {
        showToast("Password must be at least 4 characters", "warning");
        return;
    }

    const res = await apiFetch(`/api/v1/admin/resellers/${id}/password`, {
        method: "PATCH",
        body: JSON.stringify({ new_password: newPass })
    });

    if (res && res.success) {
        showToast(res.message, "success");
        closeModal("modal-reset-reseller-pass");
    } else {
        showToast(res?.detail || "Failed to update password", "error");
    }
}

async function createResellerSubmit() {
    const user = document.getElementById("reseller-user").value.trim();
    const pass = document.getElementById("reseller-pass").value;
    const bal = parseInt(document.getElementById("reseller-balance").value) || 50;

    const allChk = document.getElementById("reseller-app-all");
    let allowedAppString = "all";

    if (!allChk || !allChk.checked) {
        const checkedApps = Array.from(document.querySelectorAll(".reseller-indiv-app-chk:checked")).map(chk => chk.value);
        if (checkedApps.length === 0) {
            showToast("Please select at least one application or choose 'All Applications'", "warning");
            return;
        }
        allowedAppString = checkedApps.join(",");
    }

    if (!user || !pass) {
        showToast("Username and password are required", "warning");
        return;
    }

    const res = await apiFetch("/api/v1/admin/resellers", {
        method: "POST",
        body: JSON.stringify({
            username: user,
            password: pass,
            balance: bal,
            allowed_apps: allowedAppString
        })
    });

    if (res && res.success) {
        showToast(res.message, "success");
        closeModal("modal-create-reseller");
        loadResellers();

        const nowStr = new Date().toLocaleString();
        const rawDiscordText = `**JOYST CORPORATION**\n` +
            `**RESELLER ACCOUNT INFO**\n\n` +
            `• **Username:** \`${user}\`\n` +
            `• **Password:** \`${pass}\`\n` +
            `• **Role:** \`Official Reseller\`\n` +
            `• **Credit Balance:** \`${bal} Credits\`\n` +
            `• **Created At:** \`${nowStr}\`\n\n` +
            `*Thank you for choosing JOYST CORPORATION!*`;

        const formattedHtml = `• <strong>Username:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px; color:#fff;">${escapeHtml(user)}</code><br>` +
            `• <strong>Password:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px; color:#38bdf8;">${escapeHtml(pass)}</code><br>` +
            `• <strong>Role:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px;">Official Reseller</code><br>` +
            `• <strong>Credit Balance:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px; color:#10b981;">${bal} Credits</code><br>` +
            `• <strong>Created At:</strong> <code style="background:#1e1f22; padding:2px 6px; border-radius:4px;">${nowStr}</code>`;

        showDiscordOutputModal({
            header: `JOYST CORPORATION`,
            title: `JOYST CORPORATION RESELLER INFO`,
            rawText: rawDiscordText,
            formattedHtml: formattedHtml
        });
    } else {
        showToast(res?.detail || "Failed to create reseller", "error");
    }
}

async function deleteReseller(resellerId) {
    const res = await apiFetch(`/api/v1/admin/resellers/${resellerId}`, { method: "DELETE" });
    if (res && res.success) {
        showToast(res.message, "success");
        loadResellers();
    }
}

// 10. Webhook Dispatcher & Bot Invite
function copyBotInviteLink() {
    const inviteUrl = "https://discord.com/api/oauth2/authorize?client_id=123456789012345678&permissions=8&scope=bot%20applications.commands";
    navigator.clipboard.writeText(inviteUrl);
    showToast("📋 Discord Bot invite link copied to clipboard!", "success");
}

async function saveDiscordWebhookUrl() {
    if (!currentAppId) {
        showToast("Please select an application first", "warning");
        return;
    }
    const url = document.getElementById("discord-webhook-url-input")?.value.trim() || "";
    const res = await apiFetch(`/api/v1/admin/apps/${currentAppId}`, {
        method: "PUT",
        body: JSON.stringify({ webhook_url: url })
    });
    if (res && res.success) {
        showToast("✅ Discord Webhook URL saved! All logs will now broadcast to your channel.", "success");
        loadApps();
    }
}

async function sendTestWebhook() {
    if (!currentAppId) return;
    const url = document.getElementById("discord-webhook-url-input")?.value.trim() || "";
    if (url) {
        await apiFetch(`/api/v1/admin/apps/${currentAppId}`, {
            method: "PUT",
            body: JSON.stringify({ webhook_url: url })
        });
    }

    const msg = "🧪 Test log from Joyst Corporation Auth! Discord channel connection is working 100%.";
    const res = await apiFetch("/api/v1/admin/webhooks/test", {
        method: "POST",
        body: JSON.stringify({ app_id: currentAppId, custom_message: msg })
    });
    if (res && res.success) {
        showToast("✅ Test Webhook dispatched! Check your Discord channel.", "success");
    } else {
        showToast(res?.detail || "Webhook failed. Make sure a valid Discord Webhook URL is entered.", "error");
    }
}

// 11. Plan Redeem Key
async function redeemPlanKeySubmit() {
    const keyInput = document.getElementById("redeem-plan-key-input");
    const key = keyInput ? keyInput.value.trim() : "";
    if (!key) {
        showToast("Please enter an Upgrade License Key", "warning");
        return;
    }
    const res = await apiFetch("/api/v1/admin/plan/redeem", {
        method: "POST",
        body: JSON.stringify({ key_code: key })
    });
    if (res && res.success) {
        showToast(res.message, "success");
        if (keyInput) keyInput.value = "";
        await loadUserProfile();
    } else {
        showToast(res?.detail || "Invalid Upgrade Key. Please check the key and try again.", "error");
    }
}

async function generatePlanKeysSubmit() {
    const targetPlan = document.getElementById("gen-plan-target")?.value || "Developer";
    const count = parseInt(document.getElementById("gen-plan-count")?.value) || 1;

    const res = await apiFetch("/api/v1/admin/plan/generate-keys", {
        method: "POST",
        body: JSON.stringify({ target_plan: targetPlan, count: count })
    });

    if (res && res.success) {
        showToast(res.message, "success");
        closeModal("modal-generate-plan-keys");
        if (res.keys && res.keys.length > 0) {
            document.getElementById("generated-keys-output").value = res.keys.join("\n");
            openModal("modal-view-generated");
        }
    } else {
        showToast(res?.detail || "Failed to generate upgrade keys", "error");
    }
}

// ==================== 12. IN-APP CLIENT NOTIFICATIONS (KEYAUTH STYLE) ====================
let rawNotificationsList = [];

function renderOverviewBroadcasts(notifs) {
    const container = document.getElementById("overview-broadcasts-list-container");
    if (!container) return;

    const activeList = (notifs || []).filter(n => n.app_id === currentAppId && n.is_active);
    if (activeList.length === 0) {
        container.innerHTML = `<div style="text-align: center; color: var(--text-muted); padding: 18px; font-size: 13px;">No active warnings. Click "<strong>➕ Send Warning</strong>" to send a notice to running users.</div>`;
        return;
    }

    container.innerHTML = activeList.map(n => {
        let badgeType = "badge-info";
        let icon = "ℹ️";
        if (n.type === "warning") { badgeType = "badge-warning"; icon = "⚠️"; }
        else if (n.type === "danger") { badgeType = "badge-danger"; icon = "🚨"; }
        else if (n.type === "success") { badgeType = "badge-success"; icon = "🟢"; }

        return `
            <div style="background: rgba(0,0,0,0.45); border: 1px solid rgba(245, 158, 11, 0.35); border-radius: 12px; padding: 14px 18px; margin-bottom: 10px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;">
                <div style="display: flex; align-items: center; gap: 14px; flex: 1; min-width: 250px;">
                    <span class="badge ${badgeType}" style="padding: 6px 12px; font-weight: 800;">
                        <span class="badge-dot"></span> ${icon} ${n.type.toUpperCase()}
                    </span>
                    <div>
                        <strong style="color: #fff; font-size: 14px; display: block;">${escapeHtml(n.title)}</strong>
                        <span style="color: #cbd5e1; font-size: 12.5px; line-height: 1.4; word-break: break-word; display: block; margin-top: 2px;">${escapeHtml(n.message)}</span>
                    </div>
                </div>
                <div style="display: flex; align-items: center; gap: 8px;">
                    <span class="badge badge-${n.show_on_login ? 'success' : 'purple'}" style="font-size: 11px;">
                        ${n.show_on_login ? 'Popup on Login' : 'Silent Push'}
                    </span>
                    <button class="btn btn-secondary btn-sm" onclick="editNotification(${n.id})" title="Modify Notice">
                        ✏️ Modify
                    </button>
                    <button class="btn btn-secondary btn-sm" onclick="toggleNotificationStatus(${n.id})" title="Pause Notice">
                        ⏸️ Pause
                    </button>
                    <button class="btn btn-danger btn-sm" onclick="deleteNotification(${n.id})" title="Delete Notice">
                        🗑️
                    </button>
                </div>
            </div>
        `;
    }).join("");
}

async function editNotification(notifId) {
    const notif = rawNotificationsList.find(n => n.id === notifId);
    if (!notif) return;

    document.getElementById("edit-notif-id").value = notif.id;
    document.getElementById("edit-notif-title-input").value = notif.title;
    document.getElementById("edit-notif-type-select").value = notif.type || "warning";
    document.getElementById("edit-notif-message-input").value = notif.message;
    document.getElementById("edit-notif-show-login").checked = !!notif.show_on_login;

    openModal("modal-edit-notif");
}

async function submitEditNotification() {
    const notifId = document.getElementById("edit-notif-id").value;
    const title = document.getElementById("edit-notif-title-input").value.trim();
    const type = document.getElementById("edit-notif-type-select").value;
    const message = document.getElementById("edit-notif-message-input").value.trim();
    const showOnLogin = document.getElementById("edit-notif-show-login").checked;

    if (!title || !message) {
        showToast("Title and message content are required", "warning");
        return;
    }

    const res = await apiFetch(`/api/v1/admin/notifications/${notifId}`, {
        method: "PUT",
        body: JSON.stringify({
            title: title,
            type: type,
            message: message,
            show_on_login: showOnLogin
        })
    });

    if (res && res.success) {
        showToast(res.message, "success");
        closeModal("modal-edit-notif");
        loadNotifications();
    } else {
        showToast(res?.detail || "Failed to update notice", "error");
    }
}

function renderNotificationsData(notifications) {
    const tbody = document.getElementById("notifications-table-body");
    renderOverviewBroadcasts(notifications || []);
    if (!tbody) return;

    if (!notifications || notifications.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" style="text-align: center; color: var(--text-muted); padding: 40px;">
                    No warnings or notices created for this app. Click "<strong>➕ Send Warning</strong>" to send a notice!
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = notifications.map(n => {
        let badgeType = "badge-info";
        let icon = "ℹ️";
        if (n.type === "success") { badgeType = "badge-success"; icon = "🟢"; }
        else if (n.type === "warning") { badgeType = "badge-warning"; icon = "⚠️"; }
        else if (n.type === "danger") { badgeType = "badge-danger"; icon = "🚨"; }

        return `
            <tr>
                <td>
                    <span class="badge ${badgeType}">
                        <span class="badge-dot"></span> ${icon} ${n.type.toUpperCase()}
                    </span>
                </td>
                <td><strong style="color: #fff;">${escapeHtml(n.title)}</strong></td>
                <td style="max-width: 350px; font-size: 12.5px; color: var(--text-secondary); word-break: break-word;">
                    ${escapeHtml(n.message)}
                </td>
                <td>
                    <span class="badge badge-${n.show_on_login ? 'success' : 'purple'}">
                        ${n.show_on_login ? '✅ YES (Popup)' : 'NO (Quiet)'}
                    </span>
                </td>
                <td>
                    <span class="badge badge-${n.is_active ? 'success' : 'danger'}">
                        <span class="badge-dot"></span> ${n.is_active ? 'ACTIVE' : 'DISABLED'}
                    </span>
                </td>
                <td>
                    <div style="display: flex; gap: 6px;">
                        <button class="btn btn-secondary btn-sm" onclick="editNotification(${n.id})" title="Modify Notice">
                            ✏️ Edit
                        </button>
                        <button class="btn btn-secondary btn-sm" onclick="toggleNotificationStatus(${n.id})" title="Toggle Active/Disabled">
                            ${n.is_active ? '⏸️ Disable' : '▶️ Enable'}
                        </button>
                        <button class="btn btn-danger btn-sm" onclick="deleteNotification(${n.id})" title="Delete Notice">
                            🗑️
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join("");
}

async function loadNotifications() {
    const tbody = document.getElementById("notifications-table-body");

    if (!currentAppId) {
        if (tbody) tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 40px;">No application selected. Select or create an app first.</td></tr>`;
        renderOverviewBroadcasts([]);
        return;
    }

    const cached = window.tabDataCache.notifications[currentAppId];
    if (cached && cached.length > 0) {
        rawNotificationsList = cached;
        renderNotificationsData(cached);
    } else if (tbody && (!tbody.children.length || tbody.innerHTML.includes("No warnings"))) {
        tbody.innerHTML = getTableSkeletonHtml(6, "Loading Application Notices...");
    }

    const data = await apiFetch(`/api/v1/admin/notifications?app_id=${currentAppId}`);
    if (data && data.notifications) {
        rawNotificationsList = data.notifications || [];
        window.tabDataCache.notifications[currentAppId] = rawNotificationsList;
        renderNotificationsData(rawNotificationsList);
    } else if (!cached) {
        rawNotificationsList = [];
        renderNotificationsData([]);
    }
}

async function createNotificationSubmit() {
    if (!currentAppId) {
        showToast("Please select an application first", "warning");
        return;
    }

    const title = document.getElementById("notif-title-input").value.trim();
    const type = document.getElementById("notif-type-select").value;
    const message = document.getElementById("notif-message-input").value.trim();
    const showOnLogin = document.getElementById("notif-show-login-check").checked;

    if (!title || !message) {
        showToast("Notification title and message are required", "warning");
        return;
    }

    const notifBtn = document.querySelector("#modal-create-notif .btn-primary") || document.querySelector("[onclick='createNotificationSubmit()']");
    const origNotifText = notifBtn ? notifBtn.innerHTML : "⚠️ Send Warning";
    if (notifBtn) { notifBtn.disabled = true; notifBtn.innerHTML = "⏳ Sending Warning..."; }

    showToast("⏳ Sending warning to users...", "info");

    let res = null;
    try {
        res = await apiFetch("/api/v1/admin/notifications", {
            method: "POST",
            body: JSON.stringify({
                app_id: currentAppId,
                title: title,
                type: type,
                message: message,
                show_on_login: showOnLogin
            })
        });
        closeModal("modal-create-notif");
    } finally {
        if (notifBtn) { notifBtn.disabled = false; notifBtn.innerHTML = origNotifText; }
    }

    if (res && res.success) {
        showToast(res.message, "success");
        document.getElementById("notif-title-input").value = "";
        document.getElementById("notif-message-input").value = "";
        loadNotifications();
    } else {
        showToast(res?.detail || "Failed to create notification", "error");
    }
}

async function toggleNotificationStatus(notifId) {
    const res = await apiFetch(`/api/v1/admin/notifications/${notifId}/toggle`, { method: "PATCH" });
    if (res && res.success) {
        showToast(res.message, "success");
        loadNotifications();
    }
}

async function deleteNotification(notifId) {
    if (!await showConfirmDialog({ title: 'Delete Notification', message: 'Are you sure you want to delete this in-app notification?', icon: '🗑️', okText: 'Delete', isDanger: true })) return;
    const res = await apiFetch(`/api/v1/admin/notifications/${notifId}`, { method: "DELETE" });
    if (res && res.success) {
        showToast(res.message, "success");
        loadNotifications();
    }
}

// ==================== 13. KEYAUTH-GRADE APPLICATION SETTINGS & SECURITY ====================
function renderAppsPage() {
    renderAllAppsList();
}

let currentSettingsSubTab = "account";

function switchSettingsSubTab(subtabId) {
    currentSettingsSubTab = subtabId;
    document.querySelectorAll(".settings-subtab-btn").forEach(btn => {
        btn.className = "btn btn-secondary btn-sm settings-subtab-btn";
    });
    const activeBtn = document.getElementById(`btn-subtab-${subtabId}`);
    if (activeBtn) activeBtn.className = "btn btn-primary btn-sm settings-subtab-btn";

    document.querySelectorAll(".settings-subtab-content").forEach(sec => {
        sec.style.display = "none";
    });
    const activeSec = document.getElementById(`settings-section-${subtabId}`);
    if (activeSec) activeSec.style.display = "block";

    if (subtabId !== "account") {
        renderActiveAppSettings();
    }
}

function renderActiveAppSettings() {
    const msgContainer = document.getElementById("settings-messages-container");
    const secContainer = document.getElementById("settings-security-container");
    const stateContainer = document.getElementById("settings-appstate-container");

    const app = appsList.find(a => a.id === currentAppId);

    if (!app) {
        const noAppHtml = `
            <div class="stat-card spotlight-card" style="padding: 30px; text-align: center; color: var(--text-muted);">
                <h3>No Application Selected</h3>
                <p style="margin-top: 6px;">Select an application from the top dropdown or click "➕ New App" to begin.</p>
            </div>
        `;
        if (msgContainer) msgContainer.innerHTML = noAppHtml;
        if (secContainer) secContainer.innerHTML = noAppHtml;
        if (stateContainer) stateContainer.innerHTML = noAppHtml;
        return;
    }

    const appSelectorHtml = `
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 14px; margin-bottom: 20px; background: rgba(0,0,0,0.3); padding: 16px 20px; border-radius: 12px; border: 1px solid var(--border-glass);">
            <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
                <span style="font-size: 13px; font-weight: 700; color: var(--text-secondary);">Application:</span>
                <select class="form-control" style="width: auto; min-width: 230px; font-weight: 800; background: rgba(14, 5, 10, 0.9); border-color: var(--brand-rose);" onchange="switchAppFromSettingsDropdown(this.value)">
                    ${appsList.map(a => `<option value="${a.id}" ${a.id === app.id ? 'selected' : ''}>${escapeHtml(a.name)} (v${a.version})</option>`).join('')}
                </select>
                <span class="badge badge-${app.status === 'enabled' ? 'success' : 'danger'}">
                    <span class="badge-dot"></span> ${app.status.toUpperCase()}
                </span>
            </div>
            <div style="display: flex; gap: 8px;">
                <button class="btn btn-primary btn-sm" onclick="saveAllAppSettings(${app.id})">💾 Save Settings</button>
                <button class="btn btn-secondary btn-sm" onclick="regenerateSecret(${app.id})">🔄 Reset Secret</button>
            </div>
        </div>
    `;

    // 1. Render Sub-Tab: 18 Custom Messages
    if (msgContainer) {
        msgContainer.innerHTML = `
            ${appSelectorHtml}
            <div class="stat-card spotlight-card" style="padding: 24px; border: 1px solid var(--border-glow);">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px; flex-wrap: wrap; gap: 10px;">
                    <div>
                        <h3 style="font-size: 17px; font-weight: 800; color: #fff; margin: 0; display: flex; align-items: center; gap: 8px;">
                            <span>💬 Master Custom Response Messages (18 Scenarios)</span>
                        </h3>
                        <p style="font-size: 12px; color: var(--text-secondary); margin-top: 4px; margin-bottom: 0;">
                            Configure exact custom strings returned to your clients and loaders:
                        </p>
                    </div>
                    <span class="badge badge-success">18 Configurable Responses</span>
                </div>

                <!-- Group 1: Login & Authentication -->
                <div style="margin-bottom: 22px;">
                    <div style="font-size: 12.5px; font-weight: 800; color: #38bdf8; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 12px; border-bottom: 1px solid var(--border-glass); padding-bottom: 6px;">
                        🟢 1. Login & Authentication
                    </div>
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 14px;">
                        <div class="form-group">
                            <label>Login Success</label>
                            <input type="text" id="setting-login-success-msg" class="form-control" value="${escapeHtml(app.login_success_message || 'Welcome back! Logged in successfully.')}">
                        </div>
                        <div class="form-group">
                            <label>Incorrect Password</label>
                            <input type="text" id="setting-login-failed-msg" class="form-control" value="${escapeHtml(app.login_failed_message || 'Invalid username or password.')}">
                        </div>
                        <div class="form-group">
                            <label>Username Not Found</label>
                            <input type="text" id="setting-user-not-found-msg" class="form-control" value="${escapeHtml(app.user_not_found_message || 'Username does not exist.')}">
                        </div>
                        <div class="form-group">
                            <label>Subscription Expired</label>
                            <input type="text" id="setting-expired-sub-msg" class="form-control" value="${escapeHtml(app.expired_sub_message || 'Your subscription has expired! Please renew.')}">
                        </div>
                    </div>
                </div>

                <!-- Group 2: Security & Anti-Cheat -->
                <div style="margin-bottom: 22px;">
                    <div style="font-size: 12.5px; font-weight: 800; color: var(--brand-scarlet); text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 12px; border-bottom: 1px solid var(--border-glass); padding-bottom: 6px;">
                        🛡️ 2. Security & Anti-Cheat Enforcement
                    </div>
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 14px;">
                        <div class="form-group">
                            <label>HWID Mismatch Lock</label>
                            <input type="text" id="setting-hwid-mismatch-msg" class="form-control" value="${escapeHtml(app.hwid_mismatch_message || 'HWID Mismatch! Your account is locked to another computer.')}">
                        </div>
                        <div class="form-group">
                            <label>Banned Account Notice</label>
                            <input type="text" id="setting-banned-user-msg" class="form-control" value="${escapeHtml(app.banned_user_message || 'Account is banned!')}">
                        </div>
                        <div class="form-group">
                            <label>Brute-Force Auto-Ban (5+ Attempts)</label>
                            <input type="text" id="setting-brute-force-ban-msg" class="form-control" value="${escapeHtml(app.brute_force_ban_message || 'Too many invalid attempts! Your PC hardware and IP are permanently banned.')}">
                        </div>
                        <div class="form-group">
                            <label>Blacklisted IP / HWID</label>
                            <input type="text" id="setting-blacklist-msg" class="form-control" value="${escapeHtml(app.blacklist_message || 'Access Denied! Your IP or Machine HWID has been blacklisted.')}">
                        </div>
                        <div class="form-group">
                            <label>VPN / Proxy Block</label>
                            <input type="text" id="setting-vpn-blocked-msg" class="form-control" value="${escapeHtml(app.vpn_blocked_message || 'VPN or Proxy connections are strictly prohibited.')}">
                        </div>
                        <div class="form-group">
                            <label>Binary Integrity Hash Mismatch</label>
                            <input type="text" id="setting-hash-mismatch-msg" class="form-control" value="${escapeHtml(app.hash_mismatch_message || 'Executable integrity verification failed! Modified or cracked binary detected.')}">
                        </div>
                    </div>
                </div>

                <!-- Group 3: License Keys & User Registration -->
                <div style="margin-bottom: 22px;">
                    <div style="font-size: 12.5px; font-weight: 800; color: #a855f7; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 12px; border-bottom: 1px solid var(--border-glass); padding-bottom: 6px;">
                        🔑 3. License Keys & Registration
                    </div>
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 14px;">
                        <div class="form-group">
                            <label>Registration Success</label>
                            <input type="text" id="setting-register-success-msg" class="form-control" value="${escapeHtml(app.register_success_message || 'Account created successfully! You are now logged in.')}">
                        </div>
                        <div class="form-group">
                            <label>License Login Success</label>
                            <input type="text" id="setting-license-login-success-msg" class="form-control" value="${escapeHtml(app.license_login_success_message || 'License authenticated successfully!')}">
                        </div>
                        <div class="form-group">
                            <label>Invalid License Key</label>
                            <input type="text" id="setting-invalid-license-msg" class="form-control" value="${escapeHtml(app.invalid_license_message || 'Invalid license key.')}">
                        </div>
                        <div class="form-group">
                            <label>Already Used Key</label>
                            <input type="text" id="setting-used-license-msg" class="form-control" value="${escapeHtml(app.used_license_message || 'This license key is already used.')}">
                        </div>
                        <div class="form-group">
                            <label>Paused License Key</label>
                            <input type="text" id="setting-paused-license-msg" class="form-control" value="${escapeHtml(app.paused_license_message || 'This license key is paused by administrator.')}">
                        </div>
                        <div class="form-group">
                            <label>Revoked License Key</label>
                            <input type="text" id="setting-revoked-license-msg" class="form-control" value="${escapeHtml(app.revoked_license_message || 'This license key has been revoked.')}">
                        </div>
                    </div>
                </div>

                <!-- Group 4: System & Maintenance -->
                <div style="margin-bottom: 22px;">
                    <div style="font-size: 12.5px; font-weight: 800; color: #f59e0b; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 12px; border-bottom: 1px solid var(--border-glass); padding-bottom: 6px;">
                        ⏸️ 4. Maintenance & Version Control
                    </div>
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 14px;">
                        <div class="form-group">
                            <label>Maintenance Mode Message</label>
                            <input type="text" id="setting-maintenance-msg" class="form-control" value="${escapeHtml(app.maintenance_message || 'Application is under maintenance. Please check back soon.')}">
                        </div>
                        <div class="form-group">
                            <label>Version Update Required Notice</label>
                            <input type="text" id="setting-version-mismatch-msg" class="form-control" value="${escapeHtml(app.version_mismatch_message || 'Update required! Please download the latest version.')}">
                        </div>
                    </div>
                </div>

                <div style="display: flex; justify-content: flex-end; margin-top: 14px;">
                    <button class="btn btn-primary" style="padding: 10px 28px; font-size: 14px;" onclick="saveAllAppSettings(${app.id})">💾 Save All 18 Custom Messages</button>
                </div>
            </div>
        `;
    }

    // 2. Render Sub-Tab: Security & HWID
    if (secContainer) {
        secContainer.innerHTML = `
            ${appSelectorHtml}
            <div class="stat-card spotlight-card" style="padding: 24px; border: 1px solid var(--border-glow); margin-bottom: 24px;">
                <h3 style="font-size: 17px; font-weight: 800; color: var(--brand-sky); margin-bottom: 16px; display: flex; align-items: center; gap: 8px;">
                    <span>🔒 Hardware Binding & Anti-Share Protection</span>
                </h3>

                <div style="display: flex; flex-direction: column; gap: 16px; margin-bottom: 24px;">
                    <label style="display: flex; align-items: center; justify-content: space-between; cursor: pointer; background: rgba(0,0,0,0.3); padding: 14px 18px; border-radius: 10px; border: 1px solid var(--border-glass);">
                        <div>
                            <strong style="color: #fff; font-size: 13.5px;">Force Strict Motherboard HWID Lock</strong>
                            <div style="color: var(--text-muted); font-size: 12px; margin-top: 2px;">Blocks accounts from running on different computer hardware</div>
                        </div>
                        <input type="checkbox" id="setting-hwid-lock" ${app.hwid_lock_enabled ? 'checked' : ''} style="width: 22px; height: 22px; accent-color: var(--brand-scarlet); cursor: pointer;">
                    </label>

                    <label style="display: flex; align-items: center; justify-content: space-between; cursor: pointer; background: rgba(0,0,0,0.3); padding: 14px 18px; border-radius: 10px; border: 1px solid var(--border-glass);">
                        <div>
                            <strong style="color: #fff; font-size: 13.5px;">Allow User Self HWID Reset</strong>
                            <div style="color: var(--text-muted); font-size: 12px; margin-top: 2px;">Permit users to reset HWID once or require admin reset</div>
                        </div>
                        <input type="checkbox" id="setting-user-hwid-reset" ${app.allow_user_hwid_reset ? 'checked' : ''} style="width: 22px; height: 22px; accent-color: var(--brand-scarlet); cursor: pointer;">
                    </label>

                    <label style="display: flex; align-items: center; justify-content: space-between; cursor: pointer; background: rgba(0,0,0,0.3); padding: 14px 18px; border-radius: 10px; border: 1px solid var(--border-glass);">
                        <div>
                            <strong style="color: #fff; font-size: 13.5px;">VPN & Proxy Blocker</strong>
                            <div style="color: var(--text-muted); font-size: 12px; margin-top: 2px;">Block connections originating from VPNs, datacenter proxies & Tor</div>
                        </div>
                        <input type="checkbox" id="setting-vpn-block" ${app.vpn_block_enabled ? 'checked' : ''} style="width: 22px; height: 22px; accent-color: var(--brand-scarlet); cursor: pointer;">
                    </label>
                </div>

                <h4 style="font-size: 15px; font-weight: 800; color: #8b5cf6; margin-bottom: 12px;">
                    📦 Version Enforcement & Binary Integrity Hash
                </h4>

                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px; margin-bottom: 20px;">
                    <div class="form-group">
                        <label>Target Application Version</label>
                        <input type="text" id="setting-version" class="form-control mono" value="${escapeHtml(app.version || '1.0')}">
                    </div>

                    <div class="form-group">
                        <label>Auto-Update Direct Download Link</label>
                        <input type="url" id="setting-download-url" class="form-control mono" value="${escapeHtml(app.download_link || '')}" placeholder="https://mysite.com/update.exe">
                    </div>

                    <div class="form-group" style="grid-column: 1 / -1;">
                        <label style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
                            <span>Binary Integrity Hash (MD5 / SHA256)</span>
                            <span style="font-size: 11px; color: var(--text-muted);">Blocks cracked modified executables</span>
                        </label>
                        <div style="display: flex; gap: 10px; align-items: center;">
                            <input type="text" id="setting-app-hash" class="form-control mono" value="${escapeHtml(app.app_hash || '')}" placeholder="e.g. 7f8a9b4c...">
                            <label style="display: flex; align-items: center; gap: 8px; font-size: 12px; white-space: nowrap; color: #fff; cursor: pointer;">
                                <input type="checkbox" id="setting-hash-check-toggle" ${app.hash_check_enabled ? 'checked' : ''} style="width: 17px; height: 17px; accent-color: var(--brand-scarlet);">
                                Enable Hash Check
                            </label>
                        </div>
                    </div>
                </div>

                <div style="display: flex; justify-content: flex-end;">
                    <button class="btn btn-primary" style="padding: 10px 28px; font-size: 14px;" onclick="saveAllAppSettings(${app.id})">💾 Save Security Policies</button>
                </div>
            </div>
        `;
    }

    // 3. Render Sub-Tab: App State & Killswitch
    if (stateContainer) {
        stateContainer.innerHTML = `
            ${appSelectorHtml}
            <div class="stat-card spotlight-card" style="padding: 24px; border: 1px solid var(--border-glow);">
                <h3 style="font-size: 17px; font-weight: 800; color: #38bdf8; margin-bottom: 16px; display: flex; align-items: center; gap: 8px;">
                    <span>⚡ Application State, Killswitch & Tokens</span>
                </h3>

                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px; margin-bottom: 24px;">
                    <div class="form-group">
                        <label>Application Master Switch</label>
                        <select id="setting-app-status" class="form-control" style="font-weight: 800;">
                            <option value="enabled" ${app.status === 'enabled' ? 'selected' : ''}>🟢 Enabled (Normal Operations)</option>
                            <option value="paused" ${app.status === 'paused' || app.status === 'maintenance' ? 'selected' : ''}>⏸️ Maintenance / Paused</option>
                            <option value="disabled" ${app.status === 'disabled' ? 'selected' : ''}>🚫 Disabled (Emergency Lock)</option>
                        </select>
                    </div>

                    <div class="form-group">
                        <label>Application Operational Status</label>
                        <select id="setting-custom-status" class="form-control" style="font-weight: 800;">
                            <option value="ONLINE" ${app.custom_status === 'ONLINE' || app.custom_status === 'UNDETECTED' ? 'selected' : ''}>🟢 Operational & Online</option>
                            <option value="UPDATING" ${app.custom_status === 'UPDATING' ? 'selected' : ''}>🟡 Maintenance / Update in Progress</option>
                            <option value="MAINTENANCE" ${app.custom_status === 'MAINTENANCE' ? 'selected' : ''}>🔴 Emergency Maintenance</option>
                            <option value="OFFLINE" ${app.custom_status === 'OFFLINE' ? 'selected' : ''}>⛔ Offline</option>
                        </select>
                    </div>

                    <div class="form-group">
                        <label>Session Timeout (Minutes)</label>
                        <input type="number" id="setting-session-timeout" class="form-control" value="${app.session_timeout_minutes || 60}" min="5" max="1440">
                    </div>
                </div>

                <div class="form-group" style="margin-bottom: 24px;">
                    <label>Master App Secret Token</label>
                    <div style="display: flex; gap: 10px;">
                        <input type="text" value="${app.secret}" id="token-setting-${app.id}" class="form-control mono" readonly style="color: #38bdf8; font-weight: 700;">
                        <button class="btn btn-secondary" onclick="copyToClipboard('${app.secret}')">📋 Copy</button>
                        <button class="btn btn-danger" onclick="regenerateSecret(${app.id})">🔄 Reset Secret</button>
                    </div>
                </div>

                <div style="display: flex; justify-content: flex-end;">
                    <button class="btn btn-primary" style="padding: 10px 28px; font-size: 14px;" onclick="saveAllAppSettings(${app.id})">💾 Save App State</button>
                </div>
            </div>
        `;
    }
}

let appsDirectoryViewMode = localStorage.getItem("apps_view_mode") || "table";

function setAppsViewMode(mode) {
    appsDirectoryViewMode = mode;
    localStorage.setItem("apps_view_mode", mode);
    
    const btnTable = document.getElementById("btn-apps-view-table");
    const btnCards = document.getElementById("btn-apps-view-cards");
    const tableWrap = document.getElementById("apps-table-view-container");
    const gridWrap = document.getElementById("apps-grid-container");

    if (mode === "table") {
        if (btnTable) { btnTable.className = "btn btn-primary btn-sm"; }
        if (btnCards) { btnCards.className = "btn btn-secondary btn-sm"; }
        if (tableWrap) {
            tableWrap.style.display = "block";
            tableWrap.classList.remove("hidden");
        }
        if (gridWrap) {
            gridWrap.style.display = "none";
            gridWrap.classList.add("hidden");
        }
    } else {
        if (btnTable) { btnTable.className = "btn btn-secondary btn-sm"; }
        if (btnCards) { btnCards.className = "btn btn-primary btn-sm"; }
        if (tableWrap) {
            tableWrap.style.display = "none";
            tableWrap.classList.add("hidden");
        }
        if (gridWrap) {
            gridWrap.style.display = "grid";
            gridWrap.classList.remove("hidden");
        }
    }
    renderAllAppsList();
}

function filterAppsDirectory() {
    renderAllAppsList();
}

function renderAllAppsList() {
    const tableBody = document.getElementById("apps-table-body");
    const gridContainer = document.getElementById("apps-grid-container");
    const totalBadge = document.getElementById("apps-total-count-badge");
    const searchInput = document.getElementById("apps-search-input");
    const query = searchInput ? searchInput.value.toLowerCase().trim() : "";

    let filtered = appsList;
    if (query) {
        filtered = appsList.filter(a => 
            a.name.toLowerCase().includes(query) || 
            (a.version && a.version.toLowerCase().includes(query)) ||
            (a.status && a.status.toLowerCase().includes(query)) ||
            (a.custom_status && a.custom_status.toLowerCase().includes(query)) ||
            String(a.id).includes(query)
        );
    }

    if (totalBadge) {
        totalBadge.textContent = `${filtered.length} Application${filtered.length === 1 ? '' : 's'}`;
    }

    // Apply view mode display states
    setAppsViewModeStateOnly(appsDirectoryViewMode);

    if (filtered.length === 0) {
        if (tableBody) {
            tableBody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 36px;">No applications found matching '${escapeHtml(query)}'.</td></tr>`;
        }
        if (gridContainer) {
            gridContainer.innerHTML = `<div style="grid-column: 1/-1; text-align: center; color: var(--text-muted); padding: 36px;">No applications found matching '${escapeHtml(query)}'.</div>`;
        }
        return;
    }

    // 1. Render Compact Table View
    if (tableBody) {
        tableBody.innerHTML = filtered.map(app => {
            const isOnline = (app.status === 'enabled');
            const customStat = app.custom_status || (isOnline ? 'UNDETECTED' : 'OFFLINE');
            return `
                <tr>
                    <td>
                        <div style="display: flex; align-items: center; gap: 10px;">
                            <div style="width: 34px; height: 34px; border-radius: 8px; background: var(--gradient-primary); display: flex; align-items: center; justify-content: center; font-size: 16px; flex-shrink: 0; box-shadow: 0 0 10px rgba(225, 29, 72, 0.4);">📱</div>
                            <div>
                                <div style="display: flex; align-items: center; gap: 6px;">
                                    <strong style="color: #fff; font-size: 14.5px; font-weight: 800;">${escapeHtml(app.name)}</strong>
                                    <span class="badge badge-cyan" style="font-size: 10.5px; padding: 2px 7px;">v${escapeHtml(app.version || '1.0')}</span>
                                </div>
                                <span style="font-size: 11px; color: var(--text-muted); font-weight: 600;">App ID: #${app.id}</span>
                            </div>
                        </div>
                    </td>
                    <td>
                        <div style="display: flex; align-items: center; gap: 6px; max-width: 330px;">
                            <div style="background: rgba(0,0,0,0.55); border: 1px solid var(--border-subtle); border-radius: 7px; padding: 5px 10px; font-family: 'JetBrains Mono', monospace; font-size: 12px; color: var(--brand-sky); font-weight: 700; flex-grow: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                                <span id="app-token-span-${app.id}">••••••••••••••••••••••••••••••••</span>
                            </div>
                            <button class="btn btn-secondary btn-sm" style="padding: 4px 8px; font-size: 11px;" onclick="toggleDirectoryToken(${app.id}, '${app.secret}')" title="Reveal / Hide Token">👁️</button>
                            <button class="btn btn-secondary btn-sm" style="padding: 4px 8px; font-size: 11px;" onclick="copyToClipboard('${app.secret}')" title="Copy Token">📋</button>
                        </div>
                    </td>
                    <td>
                        <div style="display: flex; flex-wrap: wrap; gap: 5px; align-items: center;">
                            <span class="badge badge-${isOnline ? 'success' : 'danger'}" style="font-size: 11px; font-weight: 800;">
                                <span class="badge-dot"></span> ${escapeHtml(customStat)}
                            </span>
                            <span class="badge badge-${app.hwid_lock_enabled ? 'cyan' : 'secondary'}" style="font-size: 10px;">
                                ${app.hwid_lock_enabled ? '🔒 HWID' : '🔓 NO HWID'}
                            </span>
                        </div>
                    </td>
                    <td>
                        <div style="font-size: 12px; color: var(--text-secondary); font-weight: 600;">
                            <div>👥 <strong style="color: #fff;">${app.stats?.total_users || 0}</strong> Users</div>
                            <div>🔑 <strong style="color: #fff;">${app.stats?.total_licenses || 0}</strong> Keys</div>
                        </div>
                    </td>
                    <td style="text-align: right;">
                        <div style="display: flex; gap: 5px; justify-content: flex-end; flex-wrap: wrap;">
                            <button class="btn btn-secondary btn-sm" style="padding: 4px 8px; font-size: 11.5px; font-weight: 700;" onclick="goToAppKeys(${app.id})" title="View Keys">🔑 Keys</button>
                            <button class="btn btn-secondary btn-sm" style="padding: 4px 8px; font-size: 11.5px; font-weight: 700;" onclick="openQuickEditApp(${app.id})" title="Edit Version / Status">✏️ Edit</button>
                            <button class="btn btn-primary btn-sm" style="padding: 4px 8px; font-size: 11.5px; font-weight: 700;" onclick="goToAppSettings(${app.id})" title="App Settings">⚙️ Config</button>
                            <button class="btn btn-danger btn-sm" style="padding: 4px 7px; font-size: 11px;" onclick="deleteApp(${app.id})" title="Delete Application">🗑️</button>
                        </div>
                    </td>
                </tr>
            `;
        }).join("");
    }

    // 2. Render Sleek Cards View
    if (gridContainer) {
        gridContainer.innerHTML = filtered.map(app => {
            const isOnline = (app.status === 'enabled');
            return `
                <div class="stat-card spotlight-card" style="padding: 18px; border: 1px solid var(--border-glass); background: rgba(14, 5, 10, 0.75);">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px;">
                        <div>
                            <h4 style="font-size: 15px; font-weight: 900; color: #fff; margin: 0 0 4px 0;">📱 ${escapeHtml(app.name)}</h4>
                            <div style="display: flex; gap: 5px; align-items: center;">
                                <span class="badge badge-cyan" style="font-size: 10px;">v${escapeHtml(app.version || '1.0')}</span>
                                <span class="badge badge-${isOnline ? 'success' : 'danger'}" style="font-size: 10px;">${app.custom_status || 'ACTIVE'}</span>
                            </div>
                        </div>
                        <div style="display: flex; gap: 4px;">
                            <button class="btn btn-secondary btn-sm" style="padding: 3px 6px; font-size: 11px;" onclick="openQuickEditApp(${app.id})" title="Edit Version">✏️</button>
                            <button class="btn btn-danger btn-sm" style="padding: 3px 6px; font-size: 11px;" onclick="deleteApp(${app.id})" title="Delete">🗑️</button>
                        </div>
                    </div>

                    <div style="background: rgba(0,0,0,0.5); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 7px 10px; display: flex; justify-content: space-between; align-items: center; font-family: monospace; font-size: 11.5px; margin-bottom: 12px;">
                        <span id="app-card-token-${app.id}" style="color: var(--brand-sky); font-weight: 700;">••••••••••••••••</span>
                        <div style="display: flex; gap: 4px;">
                            <button class="btn btn-secondary btn-sm" style="padding: 2px 6px; font-size: 10px;" onclick="toggleDirectoryCardToken(${app.id}, '${app.secret}')">👁️</button>
                            <button class="btn btn-secondary btn-sm" style="padding: 2px 6px; font-size: 10px;" onclick="copyToClipboard('${app.secret}')">📋</button>
                        </div>
                    </div>

                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; font-size: 11.5px; color: var(--text-secondary); background: rgba(255,255,255,0.03); padding: 6px 10px; border-radius: 6px;">
                        <span>👥 <strong style="color: #fff;">${app.stats?.total_users || 0}</strong> Users</span>
                        <span>🔑 <strong style="color: #fff;">${app.stats?.total_licenses || 0}</strong> Keys</span>
                    </div>

                    <div style="display: flex; gap: 6px;">
                        <button class="btn btn-secondary btn-sm" style="flex: 1; padding: 5px; font-size: 11px; justify-content: center;" onclick="goToAppKeys(${app.id})">🔑 Keys</button>
                        <button class="btn btn-primary btn-sm" style="flex: 1; padding: 5px; font-size: 11px; justify-content: center;" onclick="goToAppSettings(${app.id})">⚙️ Settings</button>
                    </div>
                </div>
            `;
        }).join("");
    }
}

function setAppsViewModeStateOnly(mode) {
    const btnTable = document.getElementById("btn-apps-view-table");
    const btnCards = document.getElementById("btn-apps-view-cards");
    const tableWrap = document.getElementById("apps-table-view-container");
    const gridWrap = document.getElementById("apps-grid-container");

    if (mode === "table") {
        if (btnTable) { btnTable.className = "btn btn-primary btn-sm"; }
        if (btnCards) { btnCards.className = "btn btn-secondary btn-sm"; }
        if (tableWrap) {
            tableWrap.style.display = "block";
            tableWrap.classList.remove("hidden");
        }
        if (gridWrap) {
            gridWrap.style.display = "none";
            gridWrap.classList.add("hidden");
        }
    } else {
        if (btnTable) { btnTable.className = "btn btn-secondary btn-sm"; }
        if (btnCards) { btnCards.className = "btn btn-primary btn-sm"; }
        if (tableWrap) {
            tableWrap.style.display = "none";
            tableWrap.classList.add("hidden");
        }
        if (gridWrap) {
            gridWrap.style.display = "grid";
            gridWrap.classList.remove("hidden");
        }
    }
}

function toggleDirectoryToken(appId, secret) {
    const el = document.getElementById(`app-token-span-${appId}`);
    if (!el) return;
    if (el.textContent.includes("•")) {
        el.textContent = secret;
    } else {
        el.textContent = "••••••••••••••••••••••••••••••••";
    }
}

function toggleDirectoryCardToken(appId, secret) {
    const el = document.getElementById(`app-card-token-${appId}`);
    if (!el) return;
    if (el.textContent.includes("•")) {
        el.textContent = secret;
    } else {
        el.textContent = "••••••••••••••••";
    }
}

function copyAllAppsTokens() {
    if (!appsList || appsList.length === 0) {
        showToast("No applications available to copy", "warning");
        return;
    }
    const lines = appsList.map(a => `• ${a.name} (v${a.version || '1.0'}): ${a.secret}`).join("\n");
    const fullText = `**JOYST CORPORATION | ALL APPLICATION TOKENS**\n\n${lines}\n\n*Generated from joystauth.cc*`;
    navigator.clipboard.writeText(fullText);
    showToast("📋 All application tokens copied to clipboard!", "success");
}

function goToAppSettings(appId) {
    currentAppId = appId;
    localStorage.setItem("selected_app_id", appId);
    updateBannerCredentials();
    switchTab('settings');
    switchSettingsSubTab('messages');
    showToast(`Configuring settings for ${appsList.find(a => a.id === appId)?.name}`, "info");
}

function goToAppKeys(appId) {
    currentAppId = appId;
    localStorage.setItem("selected_app_id", appId);
    updateBannerCredentials();
    switchTab('licenses');
    showToast(`Viewing license keys for ${appsList.find(a => a.id === appId)?.name}`, "info");
}

function switchAppFromSettingsDropdown(appId) {
    if (!appId) return;
    currentAppId = parseInt(appId);
    localStorage.setItem("selected_app_id", currentAppId);
    updateBannerCredentials();
    renderActiveAppSettings();
    showToast(`Switched settings view to ${appsList.find(a => a.id === currentAppId)?.name}`, "info");
}

function selectAppFromCard(appId) {
    currentAppId = appId;
    localStorage.setItem("selected_app_id", appId);
    updateBannerCredentials();
    switchTab('settings');
    showToast(`Switched active application to ${appsList.find(a => a.id === appId)?.name}`, "info");
}

async function saveAllAppSettings(appId) {
    const hwidLock = document.getElementById("setting-hwid-lock")?.checked;
    const userHwidReset = document.getElementById("setting-user-hwid-reset")?.checked;
    const vpnBlock = document.getElementById("setting-vpn-block")?.checked;
    const appStatus = document.getElementById("setting-app-status")?.value;
    const customStatus = document.getElementById("setting-custom-status")?.value;
    const sessionTimeout = parseInt(document.getElementById("setting-session-timeout")?.value || "60");

    // All 18 Custom Response Messages
    const loginSuccessMsg = document.getElementById("setting-login-success-msg")?.value.trim();
    const loginFailedMsg = document.getElementById("setting-login-failed-msg")?.value.trim();
    const userNotFoundMsg = document.getElementById("setting-user-not-found-msg")?.value.trim();
    const expiredSubMsg = document.getElementById("setting-expired-sub-msg")?.value.trim();
    const hwidMismatchMsg = document.getElementById("setting-hwid-mismatch-msg")?.value.trim();
    const bannedUserMsg = document.getElementById("setting-banned-user-msg")?.value.trim();
    const bruteForceBanMsg = document.getElementById("setting-brute-force-ban-msg")?.value.trim();
    const blacklistMsg = document.getElementById("setting-blacklist-msg")?.value.trim();
    const vpnBlockedMsg = document.getElementById("setting-vpn-blocked-msg")?.value.trim();
    const hashMismatchMsg = document.getElementById("setting-hash-mismatch-msg")?.value.trim();
    const registerSuccessMsg = document.getElementById("setting-register-success-msg")?.value.trim();
    const licenseLoginSuccessMsg = document.getElementById("setting-license-login-success-msg")?.value.trim();
    const invalidLicenseMsg = document.getElementById("setting-invalid-license-msg")?.value.trim();
    const usedLicenseMsg = document.getElementById("setting-used-license-msg")?.value.trim();
    const pausedLicenseMsg = document.getElementById("setting-paused-license-msg")?.value.trim();
    const revokedLicenseMsg = document.getElementById("setting-revoked-license-msg")?.value.trim();
    const maintenanceMsg = document.getElementById("setting-maintenance-msg")?.value.trim();
    const versionMismatchMsg = document.getElementById("setting-version-mismatch-msg")?.value.trim();

    const version = document.getElementById("setting-version")?.value.trim();
    const downloadUrl = document.getElementById("setting-download-url")?.value.trim();
    const appHash = document.getElementById("setting-app-hash")?.value.trim();
    const hashCheckToggle = document.getElementById("setting-hash-check-toggle")?.checked;

    showToast("Saving application settings...", "info");

    const res = await apiFetch(`/api/v1/admin/apps/${appId}`, {
        method: "PUT",
        body: JSON.stringify({
            hwid_lock_enabled: hwidLock,
            allow_user_hwid_reset: userHwidReset,
            vpn_block_enabled: vpnBlock,
            status: appStatus,
            custom_status: customStatus,
            session_timeout_minutes: sessionTimeout,
            login_success_message: loginSuccessMsg,
            login_failed_message: loginFailedMsg,
            user_not_found_message: userNotFoundMsg,
            expired_sub_message: expiredSubMsg,
            hwid_mismatch_message: hwidMismatchMsg,
            banned_user_message: bannedUserMsg,
            brute_force_ban_message: bruteForceBanMsg,
            blacklist_message: blacklistMsg,
            vpn_blocked_message: vpnBlockedMsg,
            hash_mismatch_message: hashMismatchMsg,
            register_success_message: registerSuccessMsg,
            license_login_success_message: licenseLoginSuccessMsg,
            invalid_license_message: invalidLicenseMsg,
            used_license_message: usedLicenseMsg,
            paused_license_message: pausedLicenseMsg,
            revoked_license_message: revokedLicenseMsg,
            maintenance_message: maintenanceMsg,
            version_mismatch_message: versionMismatchMsg,
            version: version,
            download_link: downloadUrl,
            app_hash: appHash,
            hash_check_enabled: hashCheckToggle
        })
    });

    if (res && res.success) {
        showToast("✅ Application settings and login notifications saved successfully!", "success");
        await loadApps();
        renderAppsPage();
    } else {
        showToast(res?.detail || "Failed to save settings", "error");
    }
}

async function createAppSubmit() {
    const name = document.getElementById("new-app-name").value.trim();
    const version = document.getElementById("new-app-version").value.trim() || "1.0";
    const hwidLock = document.getElementById("new-app-hwid-lock").checked;
    const webhook = document.getElementById("new-app-webhook").value.trim();

    if (!name) {
        showToast("Application name is required", "warning");
        return;
    }

    const appBtn = document.querySelector("#modal-create-app .btn-primary") || document.querySelector("[onclick='createAppSubmit()']");
    const origAppText = appBtn ? appBtn.innerHTML : "Create App";
    if (appBtn) { appBtn.disabled = true; appBtn.innerHTML = "⏳ Creating Enclave..."; }

    showToast(`⏳ Creating secure application '${name}'...`, "info");

    let res = null;
    try {
        res = await apiFetch("/api/v1/admin/apps", {
            method: "POST",
            body: JSON.stringify({
                name: name,
                version: version,
                hwid_lock_enabled: hwidLock,
                webhook_url: webhook
            })
        });
        closeModal("modal-create-app");
    } finally {
        if (appBtn) { appBtn.disabled = false; appBtn.innerHTML = origAppText; }
    }

    if (res && res.success) {
        showToast(res.message, "success");
        await loadApps();
        renderAppsPage();
        loadGlobalStats();
    } else {
        showToast(res?.detail || "Failed to create app", "error");
        await loadApps();
    }
}

async function regenerateSecret(appId) {
    if (!await showConfirmDialog({ title: 'Reset App Secret', message: 'Regenerating the App Secret will disconnect all existing SDK clients until updated with the new token. Proceed?', icon: '⚠️', okText: 'Reset Secret', isDanger: true })) return;
    const res = await apiFetch(`/api/v1/admin/apps/${appId}/regenerate-secret`, { method: "POST" });
    if (res && res.success) {
        showToast(res.message, "success");
        await loadApps();
        renderAppsPage();
    }
}

async function deleteApp(appId) {
    if (!appId) return;
    const target = (typeof appsList !== 'undefined' && appsList) ? appsList.find(a => String(a.id) === String(appId)) : null;
    const appName = target ? target.name : `App #${appId}`;

    const confirmed = await showConfirmDialog({
        title: 'Delete Application',
        message: `DANGER: Are you sure you want to permanently delete '${escapeHtml(appName)}'?\n\nAll associated client users, license keys, cloud variables, files, and logs will be permanently deleted! This action is irreversible.`,
        icon: '🚨',
        okText: 'Delete Application',
        isDanger: true
    });
    if (!confirmed) return;

    try {
        showToast(`Deleting application '${appName}'...`, "info");
        const res = await apiFetch(`/api/v1/admin/apps/${appId}`, { method: "DELETE" });
        if (res && res.success) {
            showToast(res.message || `Application '${appName}' deleted successfully!`, "success");

            // Clean up cache for deleted app
            if (window.tabDataCache) {
                delete window.tabDataCache.users[appId];
                delete window.tabDataCache.licenses[appId];
                delete window.tabDataCache.tiers[appId];
                delete window.tabDataCache.variables[appId];
                delete window.tabDataCache.files[appId];
                delete window.tabDataCache.blacklists[appId];
                delete window.tabDataCache.notifications[appId];
                delete window.tabDataCache.logs[appId];
            }

            // Reset currentAppId if this was the active app
            if (String(currentAppId) === String(appId)) {
                currentAppId = null;
                localStorage.removeItem("selected_app_id");
            }

            await loadApps();
            renderAppsPage();
            loadGlobalStats();
            updateBannerCredentials();
        } else {
            showToast((res && (res.detail || res.message)) || `Failed to delete application '${appName}'`, "error");
        }
    } catch (e) {
        console.error("deleteApp error:", e);
        showToast(`Error deleting application '${appName}'`, "error");
    }
}

// 13. Live Audit & IP Logs
function renderAuditLogsData(logs) {
    const tbody = document.getElementById("logs-table-body");
    if (!tbody) return;
    if (!logs || logs.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 40px;">No audit events recorded yet.</td></tr>`;
        return;
    }

    tbody.innerHTML = logs.map(log => {
        let badgeClass = "success";
        if (log.status === "WARNING") badgeClass = "warning";
        if (log.status === "DANGER" || log.status === "ERROR") badgeClass = "danger";

        return `
            <tr>
                <td><span style="font-size: 12px; color: var(--text-muted);">${log.timestamp.replace('T', ' ').substring(0, 19)}</span></td>
                <td><span class="badge badge-${badgeClass}"><span class="badge-dot"></span> ${log.action}</span></td>
                <td><strong style="color: #fff;">${log.username || '-'}</strong></td>
                <td><span class="mono" style="color: var(--brand-sky);">${log.ip_address || 'Unknown'}</span></td>
                <td><span class="mono" style="font-size: 11px; color: var(--text-muted);">${log.hwid ? log.hwid.substring(0, 12) + '...' : '-'}</span></td>
                <td><span style="font-size: 12px; color: var(--text-primary);">${log.details || '-'}</span></td>
            </tr>
        `;
    }).join("");
}

async function loadAuditLogs() {
    const tbody = document.getElementById("logs-table-body");
    if (!tbody) return;

    if (!currentAppId) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 40px;">No application selected.</td></tr>`;
        return;
    }

    const cached = window.tabDataCache.logs[currentAppId];
    if (cached && cached.length > 0) {
        renderAuditLogsData(cached);
    } else if (!tbody.children.length || tbody.innerHTML.includes("No audit events")) {
        tbody.innerHTML = getTableSkeletonHtml(6, "Loading Audit Logs...");
    }

    const search = document.getElementById("logs-search-input")?.value || "";
    let url = `/api/v1/admin/logs?app_id=${currentAppId}`;
    if (search) url += `&search=${encodeURIComponent(search)}`;

    const data = await apiFetch(url);
    if (data && data.logs) {
        window.tabDataCache.logs[currentAppId] = data.logs;
        renderAuditLogsData(data.logs);
    } else if (!cached) {
        renderAuditLogsData([]);
    }
}

async function clearAuditLogs() {
    if (!currentAppId) return;
    if (!await showConfirmDialog({ title: 'Clear Audit Logs', message: 'Are you sure you want to clear all audit logs for this application?', icon: '🗑️', okText: 'Clear Logs', isDanger: true })) return;
    const res = await apiFetch(`/api/v1/admin/logs/clear?app_id=${currentAppId}`, { method: "DELETE" });
    if (res && res.success) {
        showToast(res.message, "success");
        loadAuditLogs();
    }
}

// 14. SDK Code Snippet Generator
function updateSdkSnippets() {
    const currentApp = appsList.find(a => a.id === currentAppId) || { name: "YourAppName", owner_id: devOwnerId, secret: "your_secret_key", version: "1.0" };
    const appName = currentApp.name;
    const appToken = currentApp.secret;
    const version = currentApp.version || "1.0";
    const apiUrl = window.location.origin;

    const pythonCode = `# ================== JOYST CORPORATION PYTHON SDK ==================
from joystauth import JoystAuth

# 1. Initialize with App Name and Master App Token
app = JoystAuth("${appName}", "${appToken}", version="${version}")

# 2. Authenticate (Choose ONE method):
# --- Method A: Login with Username & Password ---
if app.login("testuser", "password123"):
    print(f"✅ {app.response.message}")
    print(f"User: {app.user_data.username} | Rank: {app.user_data.subscription} | Expires: {app.user_data.expiry}")
    
    # Optional: Fetch encrypted server variable (Offsets / Secrets)
    # secret_value = app.var("MY_SECRET_VAR")
else:
    print(f"❌ {app.response.message}")

# --- Method B: Direct License Key Login ---
# if app.license("JOYST-XXXX-XXXX"):
#     print(f"✅ License Valid! Logged in as: {app.user_data.username}")

# --- Method C: Register New User with Key ---
# if app.register("newUser", "newPass", "JOYST-XXXX-XXXX"):
#     print(f"✅ Registered: {app.response.message}")
`;

    const csharpCode = `// ================== JOYST CORPORATION C# .NET SDK ==================
using System;
using System.Threading.Tasks;
using JoystAuth;

class Program
{
    static async Task Main(string[] args)
    {
        // 1. Initialize Joyst Auth (App Name + Master App Token)
        var auth = new api("${appName}", "${appToken}", "${version}");
        await auth.init();

        // 2. Authenticate (Choose ONE method):
        // --- Method A: Login with Username & Password ---
        if (await auth.login("testuser", "password123"))
        {
            Console.WriteLine("✅ " + auth.response.message);
            Console.WriteLine("User: " + auth.user_data.username + " | Rank: " + auth.user_data.subscription + " | Expires: " + auth.user_data.expiry);

            // Optional: Fetch secure server variable
            // string secretKey = await auth.var("MY_SECRET_VAR");
        }
        else
        {
            Console.WriteLine("❌ " + auth.response.message);
        }

        // --- Method B: Direct License Key Login ---
        // if (await auth.license("JOYST-XXXX-XXXX")) {
        //     Console.WriteLine("✅ Logged in via Key! Rank: " + auth.user_data.subscription);
        // }

        // --- Method C: Register New Account ---
        // if (await auth.register("newUser", "newPass", "JOYST-XXXX-XXXX")) {
        //     Console.WriteLine("✅ Registered successfully!");
        // }
    }
}`;

    const cppCode = `// ================== JOYST CORPORATION C++ SDK ==================
#include "JoystAuth.hpp"
#include <iostream>

int main() {
    // 1. Initialize Header-Only SDK (App Name + Master App Token)
    JoystAuth::api auth("${appName}", "${appToken}", "${version}");

    if (!auth.init()) {
        std::cout << "Init failed: " << auth.response.message << "\\n";
        return 1;
    }

    // 2. Authenticate (Choose ONE method):
    // --- Method A: Username & Password Login ---
    if (auth.login("testuser", "password123")) {
        std::cout << "✅ " << auth.response.message << "\\n";
        std::cout << "User: " << auth.user_data.username << " | Rank: " << auth.user_data.subscription << "\\n";

        // Optional: Fetch remote secret variable
        // std::string secret = auth.var("MY_SECRET_VAR");
    } else {
        std::cout << "❌ " << auth.response.message << "\\n";
    }

    // --- Method B: Direct License Key Login ---
    // if (auth.license("JOYST-XXXX-XXXX")) {
    //     std::cout << "✅ Valid Key! Rank: " << auth.user_data.subscription << "\\n";
    // }

    // --- Method C: Register New User ---
    // if (auth.register_user("newUser", "newPass", "JOYST-XXXX-XXXX")) {
    //     std::cout << "✅ Account created successfully!\\n";
    // }

    return 0;
}`;

    const javaCode = `// ================== JOYST CORPORATION JAVA SDK ==================
import com.joyst.api;

public class Main {
    public static void main(String[] args) {
        api auth = new api("${appName}", "${appToken}");
        auth.init();

        // 1. Login with Username & Password
        if (auth.login("testuser", "password123")) {
            System.out.println("✅ " + auth.response.message);
            System.out.println("User: " + auth.userData.username + " | Rank: " + auth.userData.subscription);
        } else {
            System.out.println("❌ " + auth.response.message);
        }

        // Direct Key Login:
        // if (auth.license("JOYST-XXXX-XXXX")) { ... }
    }
}`;

    const rustCode = `// ================== JOYST CORPORATION RUST SDK ==================
use joyst_auth::api;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut auth = api::new("${appName}", "${appToken}", "1.0", "${apiUrl}");
    auth.init().await?;

    if auth.login("testuser", "password123").await? {
        println!("✅ {}", auth.response.message);
        println!("User: {} | Rank: {}", auth.user_data.username, auth.user_data.subscription);
    } else {
        println!("❌ {}", auth.response.message);
    }
    Ok(())
}`;

    const nodejsCode = `// ================== JOYST CORPORATION NODE.JS SDK ==================
const JoystAuth = require('./joystauth');

async function main() {
    const auth = new JoystAuth("${appName}", "${appToken}");

    const ok = await auth.init();
    if (!ok) {
        console.error("Init failed:", auth.response.message);
        return;
    }

    // Login with Username & Password
    const loggedIn = await auth.login("testuser", "password123");
    if (loggedIn) {
        console.log("✅ " + auth.response.message);
        console.log("User: " + auth.userData.username + " | Rank: " + auth.userData.subscription);
    } else {
        console.log("❌ " + auth.response.message);
    }

    // Direct Key Login:
    // const keyOk = await auth.license("JOYST-XXXX-XXXX");
}

main();`;

    const goCode = `// ================== JOYST CORPORATION GOLANG SDK ==================
package main

import (
    "fmt"
    "./joystauth"
)

func main() {
    // 1. Initialize JoystAuth (App Name + Master App Token)
    auth := joystauth.New("${appName}", "${appToken}", "${version}")

    // 2. Authenticate (Choose ONE method):
    // --- Method A: Login with Username & Password ---
    if auth.Login("testuser", "password123") {
        fmt.Println("✅ " + auth.Response.Message)
        fmt.Printf("User: %s | Rank: %s\n", auth.UserData.Username, auth.UserData.Subscription)
    } else {
        fmt.Println("❌ " + auth.Response.Message)
    }

    // --- Method B: Direct License Key Login ---
    // if auth.License("JOYST-XXXX-XXXX") {
    //     fmt.Println("✅ Valid Key! Logged in as: " + auth.UserData.Username)
    // }
}`;

    const codeBlocks = {
        cpp: cppCode,
        python: pythonCode,
        csharp: csharpCode,
        nodejs: nodejsCode,
        java: javaCode,
        rust: rustCode,
        go: goCode
    };

    window.currentSnippets = codeBlocks;
    const activeTab = document.querySelector(".code-tab-btn.active")?.getAttribute("data-lang") || "cpp";
    setSnippetLang(activeTab);
}

const sdkLangMeta = {
    cpp: {
        icon: "⚡",
        title: "C++ Windows Native SDK",
        badge: "Header-Only (Release)",
        desc: "File: <code class='mono' style='color:#38bdf8;'>JoystAuth.hpp</code> (Drop directly into Visual Studio project)",
        downloadUrl: "/static/sdks/cpp/JoystAuth.hpp",
        downloadName: "JoystAuth.hpp"
    },
    python: {
        icon: "🐍",
        title: "Python 3 Standalone SDK",
        badge: "1-File Script",
        desc: "File: <code class='mono' style='color:#38bdf8;'>joystauth.py</code> (Place in Python project folder)",
        downloadUrl: "/static/sdks/python/joystauth.py",
        downloadName: "joystauth.py"
    },
    csharp: {
        icon: "🔷",
        title: "C# .NET / Unity / WPF SDK",
        badge: ".NET 8 / C#",
        desc: "File: <code class='mono' style='color:#38bdf8;'>JoystAuth.cs</code> (Add to Solution Explorer)",
        downloadUrl: "/static/sdks/csharp/JoystAuth.cs",
        downloadName: "JoystAuth.cs"
    },
    nodejs: {
        icon: "🟢",
        title: "Node.js / Electron / Web SDK",
        badge: "Zero-NPM Deps",
        desc: "File: <code class='mono' style='color:#38bdf8;'>joystauth.js</code> (Pure vanilla Node.js crypto)",
        downloadUrl: "/static/sdks/nodejs/joystauth.js",
        downloadName: "joystauth.js"
    },
    java: {
        icon: "☕",
        title: "Java Standalone SDK",
        badge: "Java 8+",
        desc: "File: <code class='mono' style='color:#38bdf8;'>JoystAuth.java</code> (Place in src folder)",
        downloadUrl: "/static/sdks/java/JoystAuth.java",
        downloadName: "JoystAuth.java"
    },
    rust: {
        icon: "🦀",
        title: "Rust Async SDK",
        badge: "Tokio Async",
        desc: "File: <code class='mono' style='color:#38bdf8;'>src/main.rs</code> (Include in Cargo workspace)",
        downloadUrl: "/static/sdks/rust/src/main.rs",
        downloadName: "main.rs"
    },
    go: {
        icon: "🐹",
        title: "Golang Standalone SDK",
        badge: "Go 1.18+",
        desc: "File: <code class='mono' style='color:#38bdf8;'>joystauth.go</code> (Drop in package folder)",
        downloadUrl: "/static/sdks/go/joystauth.go",
        downloadName: "joystauth.go"
    }
};

function setSnippetLang(lang) {
    document.querySelectorAll(".code-tab-btn").forEach(btn => {
        btn.classList.toggle("active", btn.getAttribute("data-lang") === lang);
    });

    const block = document.getElementById("sdk-code-display");
    if (block && window.currentSnippets) {
        block.textContent = window.currentSnippets[lang] || "";
    }

    const meta = sdkLangMeta[lang];
    if (meta) {
        const iconEl = document.getElementById("sdk-lang-icon");
        const titleEl = document.getElementById("sdk-lang-title");
        const badgeEl = document.getElementById("sdk-lang-badge");
        const descEl = document.getElementById("sdk-lang-desc");
        const btnEl = document.getElementById("sdk-dynamic-download-btn");

        if (iconEl) iconEl.textContent = meta.icon;
        if (titleEl) titleEl.textContent = meta.title;
        if (badgeEl) badgeEl.textContent = meta.badge;
        if (descEl) descEl.innerHTML = meta.desc;
        if (btnEl) {
            btnEl.href = meta.downloadUrl;
            btnEl.download = meta.downloadName;
            btnEl.textContent = `⬇️ Download ${meta.downloadName}`;
        }
    }
}

function copyCurrentSdkSnippet() {
    const block = document.getElementById("sdk-code-display");
    if (block && block.textContent) {
        navigator.clipboard.writeText(block.textContent);
        showToast("📋 SDK implementation code copied to clipboard!", "success");
    }
}

// 15. Change Password
function setupChangePassword() {
    const form = document.getElementById("form-change-password");
    if (!form) return;

    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const curPass = document.getElementById("current-password").value;
        const newPass = document.getElementById("new-password").value;

        const res = await apiFetch("/api/v1/auth/change-password", {
            method: "POST",
            body: JSON.stringify({ current_password: curPass, new_password: newPass })
        });

        if (res && res.success) {
            showToast(res.message, "success");
            form.reset();
        } else {
            showToast(res?.detail || "Failed to change password", "error");
        }
    });
}

function setupModals() {
    // Universal Click Delegator for all modal close / cancel triggers across entire document
    document.addEventListener("click", (e) => {
        const closeBtn = e.target.closest(".modal-close, [data-close-modal], .btn-modal-close");
        if (closeBtn) {
            e.preventDefault();
            e.stopPropagation();
            const parentModal = closeBtn.closest(".modal-overlay");
            if (parentModal) {
                closeModal(parentModal.id || parentModal);
            } else {
                closeModal();
            }
            return;
        }

        // Also catch Cancel buttons inside modal footer
        if (e.target.tagName === "BUTTON" && (e.target.textContent.trim() === "Cancel" || e.target.innerText.trim() === "Cancel")) {
            const parentModal = e.target.closest(".modal-overlay");
            if (parentModal) {
                e.preventDefault();
                e.stopPropagation();
                closeModal(parentModal.id || parentModal);
                return;
            }
        }

        // Backdrop click listener
        if (e.target.classList && e.target.classList.contains("modal-overlay")) {
            closeModal(e.target.id || e.target);
        }
    }, true);

    // Universal ESC Key listener
    window.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            closeModal();
        }
    });
}

function openModal(id) {
    if (!id) return;
    const modal = (typeof id === "string") ? document.getElementById(id) : id;
    if (modal) {
        document.querySelectorAll(".modal-overlay").forEach(m => {
            if (m !== modal) {
                m.classList.remove("active");
                m.style.removeProperty("display");
            }
        });
        modal.classList.add("active");
        modal.style.display = "flex";
    }
}

function closeModal(id) {
    if (id) {
        const modal = (typeof id === "string") ? document.getElementById(id) : id;
        if (modal) {
            modal.classList.remove("active");
            modal.style.removeProperty("display");
        }
    } else {
        document.querySelectorAll(".modal-overlay").forEach(m => {
            m.classList.remove("active");
            m.style.removeProperty("display");
        });
    }
}

function copyToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
        showToast("Copied to clipboard!", "info");
    });
}

function toggleSecretVisibility(inputId) {
    const input = document.getElementById(inputId);
    if (input) {
        input.type = input.type === "password" ? "text" : "password";
    }
}



// ==================== COLLAPSIBLE MINI-SIDEBAR & MOBILE SWIPE DRAWER ====================
function initSidebarState() {
    localStorage.removeItem("sidebar_collapsed");
    const sidebar = document.getElementById("dashboard-sidebar");
    if (sidebar) {
        sidebar.classList.remove("collapsed");
    }

    // Touch Swipe Gestures for Mobile
    let touchStartX = 0;
    let touchStartY = 0;

    document.addEventListener("touchstart", (e) => {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
    }, { passive: true });

    document.addEventListener("touchend", (e) => {
        if (window.innerWidth >= 960) return;
        const touchEndX = e.changedTouches[0].clientX;
        const touchEndY = e.changedTouches[0].clientY;
        const diffX = touchEndX - touchStartX;
        const diffY = touchEndY - touchStartY;

        // Horizontal swipe detected (diffX > 60 and diffY < 50)
        if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 60) {
            if (diffX > 0 && touchStartX < 50) {
                // Swipe right from left edge -> Open Drawer
                openMobileSidebar();
            } else if (diffX < 0) {
                // Swipe left -> Close Drawer
                closeMobileSidebar();
            }
        }
    }, { passive: true });
}

function toggleSidebarCollapse() {
    const sidebar = document.getElementById("dashboard-sidebar");
    if (!sidebar) return;
    sidebar.classList.toggle("collapsed");
    const isCollapsed = sidebar.classList.contains("collapsed");
    localStorage.setItem("sidebar_collapsed", isCollapsed ? "1" : "0");
}

function toggleMobileSidebar() {
    const sidebar = document.getElementById("dashboard-sidebar");
    const backdrop = document.getElementById("sidebar-backdrop");
    if (!sidebar) return;
    const isOpen = sidebar.classList.toggle("mobile-open");
    if (backdrop) backdrop.classList.toggle("active", isOpen);
}

function openMobileSidebar() {
    const sidebar = document.getElementById("dashboard-sidebar");
    const backdrop = document.getElementById("sidebar-backdrop");
    if (sidebar) sidebar.classList.add("mobile-open");
    if (backdrop) backdrop.classList.add("active");
}

function closeMobileSidebar() {
    const sidebar = document.getElementById("dashboard-sidebar");
    const backdrop = document.getElementById("sidebar-backdrop");
    if (sidebar) sidebar.classList.remove("mobile-open");
    if (backdrop) backdrop.classList.remove("active");
}

// Global Window Function Bindings (Guarantees zero onclick missing errors)
const allGlobalFunctions = {
    switchTab,
    toggleSidebarCollapse,
    toggleMobileSidebar,
    openMobileSidebar,
    closeMobileSidebar,
    loadActiveTab,
    openModal,
    closeModal,
    quickToggleMaintenance,
    saveAllAppSettings,
    createAppSubmit,
    deleteApp,
    regenerateSecret,
    copyToClipboard,
    copyCurrentSdkSnippet,
    copyAppToken: typeof copyAppToken !== "undefined" ? copyAppToken : (t) => copyToClipboard(t || document.getElementById("banner-app-secret")?.textContent || ""),
    redeemPlanKeySubmit: typeof redeemPlanKeySubmit !== "undefined" ? redeemPlanKeySubmit : () => {},
    loadGlobalStats,
    loadLicenses: typeof loadLicenses !== "undefined" ? loadLicenses : () => {},
    loadUsers: typeof loadUsers !== "undefined" ? loadUsers : () => {},
    loadTiers: typeof loadTiers !== "undefined" ? loadTiers : () => {},
    loadBlacklists: typeof loadBlacklists !== "undefined" ? loadBlacklists : () => {},
    loadResellers: typeof loadResellers !== "undefined" ? loadResellers : () => {},
    loadNotifications: typeof loadNotifications !== "undefined" ? loadNotifications : () => {},
    loadAuditLogs: typeof loadAuditLogs !== "undefined" ? loadAuditLogs : () => {},
    clearAuditLogs: typeof clearAuditLogs !== "undefined" ? clearAuditLogs : () => {},
    renderAppsPage,
    renderActiveAppSettings,
    switchSettingsSubTab,
    switchAppFromSettingsDropdown,
    goToAppSettings,
    goToAppKeys,
    selectAppFromCard: typeof selectAppFromCard !== "undefined" ? selectAppFromCard : () => {},
    setSnippetLang: typeof setSnippetLang !== "undefined" ? setSnippetLang : () => {},
    showToast,
    toggleSecretVisibility,
    escapeHtml,
    showConfirmDialog,
    showDiscordOutputModal,
    submitManualUser,
    generateKeysSubmit,
    createNotificationSubmit,
    editNotification: typeof editNotification !== "undefined" ? editNotification : () => {},
    submitEditNotification: typeof submitEditNotification !== "undefined" ? submitEditNotification : () => {},
    renderOverviewBroadcasts: typeof renderOverviewBroadcasts !== "undefined" ? renderOverviewBroadcasts : () => {},
    toggleNotificationStatus: typeof toggleNotificationStatus !== "undefined" ? toggleNotificationStatus : () => {},
    deleteNotification: typeof deleteNotification !== "undefined" ? deleteNotification : () => {},
    deleteLicense: typeof deleteLicense !== "undefined" ? deleteLicense : () => {},
    toggleLicensePause: typeof toggleLicensePause !== "undefined" ? toggleLicensePause : () => {},
    bulkDeleteLicenses: typeof bulkDeleteLicenses !== "undefined" ? bulkDeleteLicenses : () => {},
    exportLicensesTxt: typeof exportLicensesTxt !== "undefined" ? exportLicensesTxt : () => {},
    exportUsersTxt: typeof exportUsersTxt !== "undefined" ? exportUsersTxt : () => {},
    resetUserHwid: typeof resetUserHwid !== "undefined" ? resetUserHwid : () => {},
    deleteUser: typeof deleteUser !== "undefined" ? deleteUser : () => {},
    toggleUserBan: typeof toggleUserBan !== "undefined" ? toggleUserBan : () => {},
    bulkResetAllHwidSubmit: typeof bulkResetAllHwidSubmit !== "undefined" ? bulkResetAllHwidSubmit : () => {},
    bulkPurgeExpiredUsersSubmit: typeof bulkPurgeExpiredUsersSubmit !== "undefined" ? bulkPurgeExpiredUsersSubmit : () => {},
    bulkDeleteAllUsersInApp: typeof bulkDeleteAllUsersInApp !== "undefined" ? bulkDeleteAllUsersInApp : () => {},
    toggleUsersBulkDeleteDropdown: typeof toggleUsersBulkDeleteDropdown !== "undefined" ? toggleUsersBulkDeleteDropdown : () => {},
    createTierSubmit: typeof createTierSubmit !== "undefined" ? createTierSubmit : () => {},
    deleteTier: typeof deleteTier !== "undefined" ? deleteTier : () => {},
    createVariableSubmit: typeof createVariableSubmit !== "undefined" ? createVariableSubmit : () => {},
    deleteVariable: typeof deleteVariable !== "undefined" ? deleteVariable : () => {},
    createFileSubmit: typeof createFileSubmit !== "undefined" ? createFileSubmit : () => {},
    deleteFile: typeof deleteFile !== "undefined" ? deleteFile : () => {},
    createBlacklistSubmit: typeof createBlacklistSubmit !== "undefined" ? createBlacklistSubmit : () => {},
    deleteBlacklist: typeof deleteBlacklist !== "undefined" ? deleteBlacklist : () => {},
    createResellerSubmit: typeof createResellerSubmit !== "undefined" ? createResellerSubmit : () => {},
    deleteReseller: typeof deleteReseller !== "undefined" ? deleteReseller : () => {},
    saveDiscordWebhookUrl: typeof saveDiscordWebhookUrl !== "undefined" ? saveDiscordWebhookUrl : () => {},
    sendTestWebhook: typeof sendTestWebhook !== "undefined" ? sendTestWebhook : () => {},
    openBulkExtendUsersModal: typeof openBulkExtendUsersModal !== "undefined" ? openBulkExtendUsersModal : () => {},
    submitBulkExtendUsers: typeof submitBulkExtendUsers !== "undefined" ? submitBulkExtendUsers : () => {},
    submitExtendUser: typeof submitExtendUser !== "undefined" ? submitExtendUser : () => {},
    openExtendModal: typeof openExtendModal !== "undefined" ? openExtendModal : () => {},
    batchBanSelected: typeof batchBanSelected !== "undefined" ? batchBanSelected : () => {},
    batchDeleteSelected: typeof batchDeleteSelected !== "undefined" ? batchDeleteSelected : () => {},
    batchExtendSelected: typeof batchExtendSelected !== "undefined" ? batchExtendSelected : () => {},
    batchResetHwidSelected: typeof batchResetHwidSelected !== "undefined" ? batchResetHwidSelected : () => {}
};

Object.entries(allGlobalFunctions).forEach(([name, fn]) => {
    window[name] = fn;
});


// Delete Account Handler
async function submitDeleteAccount() {
    const confirmInput = document.getElementById("delete-account-confirm-input");
    const confirmText = confirmInput ? confirmInput.value.trim() : "";
    if (!confirmText) {
        showToast("Please type DELETE to confirm.", "error");
        return;
    }

    try {
        const token = localStorage.getItem("auth_admin_token");
        const res = await fetch("/api/v1/auth/delete-account", {
            method: "DELETE",
            headers: {
                "Authorization": `Bearer ${token}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ confirm_text: confirmText })
        });

        const data = await res.json();
        if (res.ok && data.success) {
            showToast("Account deleted successfully. Goodbye!", "success");
            localStorage.removeItem("dev_avatar"); localStorage.clear();
            sessionStorage.clear();
            setTimeout(() => {
                window.location.replace("/login");
            }, 1200);
        } else {
            showToast(data.detail || "Failed to delete account.", "error");
        }
    } catch (err) {
        showToast("Error: " + err.message, "error");
    }
}


function openQuickEditApp(appId) {
    const app = appsList.find(a => a.id === appId);
    if (!app) return;

    document.getElementById("quick-edit-app-id").value = app.id;
    document.getElementById("quick-edit-app-name").value = app.name || "";
    document.getElementById("quick-edit-app-version").value = app.version || "1.0";
    document.getElementById("quick-edit-app-status").value = app.status || "enabled";
    document.getElementById("quick-edit-app-download").value = app.download_link || "";
    document.getElementById("quick-edit-app-hwid").checked = !!app.hwid_lock_enabled;

    openModal("modal-edit-app-quick");
}

async function submitQuickEditApp() {
    const appId = parseInt(document.getElementById("quick-edit-app-id").value);
    if (!appId) return;

    const name = document.getElementById("quick-edit-app-name").value.trim();
    const version = document.getElementById("quick-edit-app-version").value.trim() || "1.0";
    const status = document.getElementById("quick-edit-app-status").value;
    const download = document.getElementById("quick-edit-app-download").value.trim();
    const hwid = document.getElementById("quick-edit-app-hwid").checked;

    if (!name) {
        showToast("Application name cannot be empty", "warning");
        return;
    }

    showToast("Saving application updates...", "info");

    const res = await apiFetch(`/api/v1/admin/apps/${appId}`, {
        method: "PUT",
        body: JSON.stringify({
            name: name,
            version: version,
            status: status,
            download_link: download,
            hwid_lock_enabled: hwid
        })
    });

    if (res && res.success) {
        showToast(`App '${name}' updated to v${version} successfully!`, "success");
        closeModal("modal-edit-app-quick");
        await loadApps();
        updateBannerCredentials();
        renderAllAppsList();
    } else {
        showToast(res?.detail || "Failed to update application", "error");
    }
}


function renderAvatarElement(el, username, avatarUrl, isLarge = false) {
    if (!el) return;
    el.style.borderRadius = "50%";
    el.style.overflow = "hidden";
    if (avatarUrl && (avatarUrl.startsWith("http://") || avatarUrl.startsWith("https://"))) {
        el.innerHTML = `<img src="${avatarUrl}" alt="Avatar" style="width: 100%; height: 100%; border-radius: 50%; object-fit: cover; box-shadow: 0 0 15px rgba(255, 42, 95, 0.45);">`;
        el.style.background = "transparent";
    } else {
        const initial = (username || "D").charAt(0).toUpperCase();
        el.innerHTML = initial;
        el.style.background = "linear-gradient(135deg, var(--brand-scarlet), var(--brand-ruby))";
        el.style.color = "#ffffff";
        el.style.display = "flex";
        el.style.alignItems = "center";
        el.style.justifyContent = "center";
        el.style.fontWeight = "900";
    }
}

async function submitUpdateAvatar() {
    const input = document.getElementById("profile-avatar-url-input");
    const url = input ? input.value.trim() : "";
    if (url && !url.startsWith("http")) {
        showToast("Please enter a valid URL starting with https://", "warning");
        return;
    }

    const res = await apiFetch("/api/v1/auth/avatar", {
        method: "POST",
        body: JSON.stringify({ avatar_url: url })
    });

    if (res && res.success) {
        showToast("Profile avatar updated successfully!", "success");
        loadUserProfile();
    } else {
        showToast((res && res.detail) || "Failed to update avatar.", "error");
    }
}

async function resetDefaultAvatar() {
    const res = await apiFetch("/api/v1/auth/avatar", {
        method: "POST",
        body: JSON.stringify({ avatar_url: "" })
    });

    if (res && res.success) {
        const input = document.getElementById("profile-avatar-url-input");
        if (input) input.value = "";
        showToast("Reset to default initial avatar!", "success");
        loadUserProfile();
    }
}

async function submitProfileChangePassword() {
    const cur = document.getElementById("profile-current-pass").value;
    const nxt = document.getElementById("profile-new-pass").value;
    if (!cur || !nxt) {
        showToast("Please fill in both current and new password.", "warning");
        return;
    }
    if (nxt.length < 6) {
        showToast("New password must be at least 6 characters.", "warning");
        return;
    }

    const res = await apiFetch("/api/v1/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ current_password: cur, new_password: nxt })
    });

    if (res && res.success) {
        showToast("Password updated successfully!", "success");
        document.getElementById("profile-current-pass").value = "";
        document.getElementById("profile-new-pass").value = "";
    } else {
        showToast((res && res.detail) || "Failed to update password.", "error");
    }
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initDashboard);
} else {
    initDashboard();
}

window.initDashboard = initDashboard;


// ==================== 16. CUSTOM CLIENTS / SUB-DEVELOPERS SYSTEM ====================
window.customClientsList = customClientsList;

async function loadCustomClients() {
    const tableBody = document.getElementById("custom-clients-table-body");
    const countBadge = document.getElementById("custom-clients-count-badge");
    const ccLocked = document.getElementById("custom-clients-locked-paywall");
    const ccUnlocked = document.getElementById("custom-clients-unlocked-content");

    if (!tableBody) return;

    // Show initial loading spinner if table is empty
    if (!customClientsList || customClientsList.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="5" style="text-align: center; padding: 40px 20px;">
                    <div style="display: inline-flex; flex-direction: column; align-items: center; gap: 12px;">
                        <div style="width: 32px; height: 32px; border: 3px solid rgba(168, 85, 247, 0.2); border-top-color: #a855f7; border-radius: 50%; animation: spin 0.65s linear infinite;"></div>
                        <span style="color: #a855f7; font-size: 13px; font-weight: 700; letter-spacing: 0.5px;">Loading Custom Brand Clients...</span>
                    </div>
                </td>
            </tr>
        `;
    }

    try {
        const data = await apiFetch("/api/v1/admin/custom-clients");
        if (data && (data.success || Array.isArray(data.clients) || Array.isArray(data))) {
            const list = Array.isArray(data) ? data : (data.clients || data.custom_clients || []);
            customClientsList = list;
            window.customClientsList = list;
            if (window.tabDataCache) window.tabDataCache.custom_clients = list;
            if (countBadge) {
                countBadge.textContent = `${list.length} Brand Client${list.length === 1 ? '' : 's'}`;
            }
            if (ccLocked) ccLocked.style.display = "none";
            if (ccUnlocked) ccUnlocked.style.display = "block";
            renderCustomClientsTable();
        } else if (data && data.detail && (data.detail.includes("PAID") || data.detail.includes("exclusive") || data.detail.includes("upgrade"))) {
            if (ccLocked) ccLocked.style.display = "flex";
            if (ccUnlocked) ccUnlocked.style.display = "none";
            if (countBadge) countBadge.textContent = "Locked (Paid Plan)";
        } else {
            customClientsList = [];
            window.customClientsList = [];
            if (countBadge) countBadge.textContent = "0 Brand Clients";
            if (ccLocked) ccLocked.style.display = "none";
            if (ccUnlocked) ccUnlocked.style.display = "block";
            renderCustomClientsTable();
        }
    } catch (e) {
        console.error("loadCustomClients error:", e);
        customClientsList = [];
        window.customClientsList = [];
        if (countBadge) countBadge.textContent = "0 Brand Clients";
        tableBody.innerHTML = `
            <tr>
                <td colspan="5" style="text-align: center; padding: 40px 20px;">
                    <div style="display: flex; flex-direction: column; align-items: center; gap: 10px;">
                        <span style="font-size: 32px;">⚠️</span>
                        <strong style="color: #ef4444; font-size: 15px;">Connection Error Loading Clients</strong>
                        <button type="button" class="btn btn-secondary btn-sm" onclick="loadCustomClients()" style="margin-top: 6px; padding: 6px 16px; font-weight: 700;">🔄 Click to Retry</button>
                    </div>
                </td>
            </tr>
        `;
    }
}

function filterCustomClientsTable() {
    renderCustomClientsTable();
}

function renderCustomClientsTable() {
    const tableBody = document.getElementById("custom-clients-table-body");
    const countBadge = document.getElementById("custom-clients-count-badge");
    if (!tableBody) return;

    const searchInput = document.getElementById("custom-clients-search");
    const query = (searchInput ? searchInput.value : "").toLowerCase().trim();
    let list = Array.isArray(customClientsList) ? customClientsList : (Array.isArray(window.customClientsList) ? window.customClientsList : []);

    if (countBadge && (!query || query === "")) {
        countBadge.textContent = `${list.length} Brand Client${list.length === 1 ? '' : 's'}`;
    }

    if (query) {
        list = list.filter(c => {
            const u = String(c.username || "").toLowerCase();
            const n = String(c.notes || "").toLowerCase();
            const a = String(c.allowed_apps || "").toLowerCase();
            const names = Array.isArray(c.assigned_app_names) ? c.assigned_app_names.map(x => String(x).toLowerCase()).join(" ") : String(c.assigned_app_names || "").toLowerCase();
            return u.includes(query) || n.includes(query) || a.includes(query) || names.includes(query);
        });
    }

    if (!list || list.length === 0) {
        if (query) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="5" style="text-align: center; padding: 50px 20px;">
                        <div style="display: flex; flex-direction: column; align-items: center; gap: 10px;">
                            <span style="font-size: 32px;">🔍</span>
                            <strong style="color: #fff; font-size: 15px;">No client matching search: "${escapeHtml(query)}"</strong>
                            <span style="color: var(--text-muted); font-size: 13px;">
                                <button type="button" onclick="const si=document.getElementById('custom-clients-search'); if(si) si.value=''; renderCustomClientsTable();" class="btn btn-secondary btn-sm" style="margin-top: 6px; padding: 6px 14px; font-weight: 700;">Clear Search Filter</button>
                            </span>
                        </div>
                    </td>
                </tr>
            `;
        } else {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="5" style="text-align: center; padding: 50px 20px;">
                        <div style="display: flex; flex-direction: column; align-items: center; gap: 12px;">
                            <span style="font-size: 38px;">👥</span>
                            <strong style="color: #fff; font-size: 16px;">No Custom Brand Clients Added Yet</strong>
                            <span style="color: var(--text-secondary); font-size: 13px; max-width: 500px; line-height: 1.5;">
                                Delegate full app management (Keys, Users, HWID, Maintenance) to your partner clients without allowing them to create new apps.
                            </span>
                            <button type="button" class="btn btn-primary btn-sm" onclick="openCreateCustomClientModal()" style="margin-top: 8px; font-weight: 800; padding: 9px 20px;">
                                ➕ Create Your First Custom Client
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }
        return;
    }

    tableBody.innerHTML = list.map(c => {
        let appBadges = '<span style="color: var(--text-muted); font-size: 12px;">No apps assigned</span>';
        if (Array.isArray(c.assigned_app_names) && c.assigned_app_names.length > 0) {
            appBadges = c.assigned_app_names.map(name => `<span class="badge badge-cyan" style="font-size: 11px; margin: 2px;">📱 ${escapeHtml(String(name))}</span>`).join(" ");
        } else if (c.allowed_apps) {
            appBadges = String(c.allowed_apps).split(",").map(a => `<span class="badge badge-cyan" style="font-size: 11px; margin: 2px;">📱 ${escapeHtml(a.trim())}</span>`).join(" ");
        }

        let dateStr = "Active";
        if (c.created_at) {
            try {
                const d = new Date(c.created_at);
                if (!isNaN(d.getTime())) {
                    dateStr = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
                }
            } catch(e) {}
        }

        const initial = (String(c.username || 'C')).charAt(0).toUpperCase();
        const clientId = escapeHtml(String(c.id));

        return `
            <tr>
                <td>
                    <div style="display: flex; align-items: center; gap: 10px;">
                        <div style="width: 34px; height: 34px; border-radius: 9px; background: linear-gradient(135deg, #a855f7, #6366f1); display: flex; align-items: center; justify-content: center; font-size: 15px; font-weight: 800; color: #fff; box-shadow: 0 0 15px rgba(168, 85, 247, 0.4);">
                            ${initial}
                        </div>
                        <div>
                            <strong style="color: #fff; font-size: 14.5px;">${escapeHtml(c.username)}</strong>
                            <div style="font-size: 11px; color: #a855f7; font-weight: 700;">👑 Brand Partner Client</div>
                        </div>
                    </div>
                </td>
                <td>
                    <div style="display: flex; flex-wrap: wrap; gap: 4px; max-width: 350px;">
                        ${appBadges}
                    </div>
                </td>
                <td style="font-size: 12.5px; color: var(--text-secondary);">${escapeHtml(c.notes || '-')}</td>
                <td style="font-size: 12px; color: var(--text-muted);">${dateStr}</td>
                <td style="text-align: right;">
                    <div style="display: flex; gap: 6px; justify-content: flex-end; flex-wrap: wrap;">
                        <button type="button" class="btn btn-secondary btn-sm" style="padding: 5px 10px; font-size: 11.5px; font-weight: 700;" onclick="openEditCustomClientModal('${clientId}')" title="Add/Remove Apps or Edit Password">📱 Apps & Pass</button>
                        <button type="button" class="btn btn-secondary btn-sm" style="padding: 5px 10px; font-size: 11.5px; font-weight: 700;" onclick="convertCustomClientToReseller('${clientId}')" title="Convert to Reseller">🔄 Convert to Reseller</button>
                        <button type="button" class="btn btn-danger btn-sm" style="padding: 5px 10px; font-size: 11.5px;" onclick="deleteCustomClient('${clientId}')">🗑️</button>
                    </div>
                </td>
            </tr>
        `;
    }).join("");
}

function renderAppCheckboxRow(app, checkboxClass, isChecked, accentColor = "#a855f7") {
    const appName = app.name || "";
    const version = app.version || "1.0";
    const searchText = `${appName} v${version}`.toLowerCase();
    return `
        <label data-app-name="${escapeHtml(searchText)}" style="display: flex; align-items: center; gap: 10px; cursor: pointer; color: #fff; font-size: 13px;">
            <input type="checkbox" class="${checkboxClass}" value="${app.id}" ${isChecked ? 'checked' : ''} style="width: 16px; height: 16px; accent-color: ${accentColor};">
            <span>📱 <strong>${escapeHtml(appName)}</strong> (v${escapeHtml(String(version))})</span>
        </label>
    `;
}

function filterAppsCheckboxContainer(searchInputId, containerId) {
    const input = document.getElementById(searchInputId);
    const container = document.getElementById(containerId);
    if (!container) return;

    const query = (input?.value || "").trim().toLowerCase();
    const items = container.querySelectorAll("label[data-app-name]");
    if (items.length === 0) return;

    let visibleCount = 0;
    items.forEach(item => {
        const nameAttr = item.getAttribute("data-app-name") || item.textContent.toLowerCase();
        const matches = !query || nameAttr.includes(query);
        item.style.display = matches ? "flex" : "none";
        if (matches) visibleCount++;
    });

    let emptyEl = container.querySelector(".apps-search-empty");
    if (visibleCount === 0) {
        if (!emptyEl) {
            emptyEl = document.createElement("div");
            emptyEl.className = "apps-search-empty";
            emptyEl.style.cssText = "color: var(--text-muted); font-size: 12px; padding: 6px 2px;";
            emptyEl.textContent = "No matching applications found.";
            container.appendChild(emptyEl);
        }
        emptyEl.style.display = "block";
    } else if (emptyEl) {
        emptyEl.style.display = "none";
    }
}

async function openCreateCustomClientModal() {
    if (!appsList || appsList.length === 0) {
        if (typeof loadApps === 'function') {
            await loadApps();
        }
    }
    const availableApps = (typeof appsList !== 'undefined' && appsList && appsList.length > 0) ? appsList : (window.appsList || []);
    const activeAppId = typeof currentAppId !== 'undefined' ? currentAppId : (window.currentAppId || null);

    const searchIn = document.getElementById("cc-create-apps-search");
    if (searchIn) searchIn.value = "";

    const container = document.getElementById("cc-create-apps-container");
    if (container) {
        if (!availableApps || availableApps.length === 0) {
            container.innerHTML = `<span style="color: var(--text-muted); font-size: 12px;">No applications available in workspace. Create an app first.</span>`;
        } else {
            container.innerHTML = availableApps.map((a, idx) =>
                renderAppCheckboxRow(a, "cc-create-app-cb", idx === 0 || String(a.id) === String(activeAppId), "#a855f7")
            ).join("");
        }
    }
    const userIn = document.getElementById("cc-create-username");
    const passIn = document.getElementById("cc-create-password");
    const notesIn = document.getElementById("cc-create-notes");
    if (userIn) userIn.value = "";
    if (passIn) passIn.value = "";
    if (notesIn) notesIn.value = "";
    openModal("modal-create-custom-client");
}

async function submitCreateCustomClient() {
    const username = (document.getElementById("cc-create-username")?.value || "").trim();
    const password = (document.getElementById("cc-create-password")?.value || "").trim();
    const notes = (document.getElementById("cc-create-notes")?.value || "").trim();

    const availableApps = (typeof appsList !== 'undefined' && appsList && appsList.length > 0) ? appsList : (window.appsList || []);
    const activeAppId = typeof currentAppId !== 'undefined' ? currentAppId : (window.currentAppId || null);

    let checkedBoxes = Array.from(document.querySelectorAll(".cc-create-app-cb:checked"));
    let allowedAppIds = "";

    if (checkedBoxes.length === 0 && availableApps && availableApps.length > 0) {
        const defaultAppId = activeAppId || availableApps[0].id;
        allowedAppIds = String(defaultAppId);
    } else {
        allowedAppIds = checkedBoxes.map(cb => cb.value).join(",");
    }

    if (!username) {
        showToast("Please enter a client username", "warning");
        return;
    }
    if (!password || password.length < 6) {
        showToast("Password must be at least 6 characters", "warning");
        return;
    }
    if (!allowedAppIds) {
        showToast("Please select at least one application to assign", "warning");
        return;
    }

    // Capture app names BEFORE closing modal
    const appNames = (checkedBoxes.length > 0)
        ? checkedBoxes.map(cb => {
            const appId = cb.value;
            const a = availableApps.find(x => String(x.id) === String(appId));
            return a ? a.name : ('App #' + appId);
        }).join(", ")
        : (availableApps.find(x => String(x.id) === String(allowedAppIds))?.name || 'All Applications');

    try {
        const res = await apiFetch("/api/v1/admin/custom-clients", {
            method: "POST",
            body: JSON.stringify({
                username: username,
                password: password,
                allowed_apps: allowedAppIds,
                notes: notes
            })
        });

        if (res && res.success) {
            showToast(res.message || "Custom client created!", "success");
            closeModal("modal-create-custom-client");

            const searchInput = document.getElementById("custom-clients-search");
            if (searchInput) searchInput.value = "";

            const nowStr = new Date().toLocaleString();
            const rawDiscordText = `**JOYST CORPORATION AUTH**\n` +
                `👑 **CUSTOM BRAND PARTNER CLIENT CREATED**\n\n` +
                `• **Client Username:** \`${username}\`\n` +
                `• **Login Password:** \`${password}\`\n` +
                `• **Assigned Application(s):** \`${appNames || 'Custom Panel'}\`\n` +
                `• **Access Level:** \`Full Paid Tier (Keys, Users, HWID, Maintenance)\`\n` +
                `• **Created At:** \`${nowStr}\`\n\n` +
                `🔗 **Panel Login URL:** https://joystauth.cc/login\n` +
                `🤖 **Discord Bot Link:** \`/link email_or_username:${username}\``;

            showDiscordOutputModal({
                header: "JOYST CORPORATION",
                title: "CUSTOM CLIENT ACCOUNT CREATED",
                rawText: rawDiscordText
            });

            // Reload table in background safely
            try {
                if (typeof loadCustomClients === 'function') {
                    await loadCustomClients();
                }
            } catch (loadErr) {
                console.warn("Background loadCustomClients error:", loadErr);
            }
        } else {
            showToast(res?.detail || res?.message || "Failed to create client", "error");
        }
    } catch (e) {
        console.error("submitCreateCustomClient error:", e);
        showToast("Error creating client", "error");
    }
}

async function openEditCustomClientModal(clientId) {
    if (!appsList || appsList.length === 0) {
        if (typeof loadApps === 'function') {
            await loadApps();
        }
    }
    const clientList = (typeof customClientsList !== 'undefined' && customClientsList && customClientsList.length > 0)
        ? customClientsList
        : (window.customClientsList || []);

    const client = clientList.find(c => String(c.id) === String(clientId));
    if (!client) {
        showToast("Client not found", "warning");
        return;
    }

    const idInput = document.getElementById("cc-edit-client-id");
    const userTitle = document.getElementById("cc-edit-username-title");
    const passInput = document.getElementById("cc-edit-password");
    const notesInput = document.getElementById("cc-edit-notes");

    if (idInput) idInput.value = client.id;
    if (userTitle) userTitle.textContent = client.username || "";
    if (passInput) passInput.value = "";
    if (notesInput) notesInput.value = client.notes || "";

    const assignedIds = (client.allowed_apps || "").split(",").map(x => x.trim());
    const searchIn = document.getElementById("cc-edit-apps-search");
    if (searchIn) searchIn.value = "";

    const container = document.getElementById("cc-edit-apps-container");
    const availableApps = (typeof appsList !== 'undefined' && appsList && appsList.length > 0) ? appsList : (window.appsList || []);

    if (container) {
        if (!availableApps || availableApps.length === 0) {
            container.innerHTML = `<span style="color: var(--text-muted); font-size: 12px;">No applications found in workspace.</span>`;
        } else {
            container.innerHTML = availableApps.map(a => {
                const isChecked = assignedIds.includes(String(a.id)) || assignedIds.includes(a.name) || assignedIds.includes("all");
                return renderAppCheckboxRow(a, "cc-edit-app-cb", isChecked, "#a855f7");
            }).join("");
        }
    }
    openModal("modal-edit-custom-client");
}

async function submitEditCustomClient() {
    const clientId = document.getElementById("cc-edit-client-id")?.value;
    const password = (document.getElementById("cc-edit-password")?.value || "").trim();
    const notes = (document.getElementById("cc-edit-notes")?.value || "").trim();

    const checkedBoxes = Array.from(document.querySelectorAll(".cc-edit-app-cb:checked"));
    const allowedAppIds = checkedBoxes.map(cb => cb.value).join(",");

    if (!clientId) return;
    if (!allowedAppIds) {
        showToast("Please assign at least one application", "warning");
        return;
    }

    const payload = {
        allowed_apps: allowedAppIds,
        notes: notes
    };
    if (password && password.length >= 6) {
        payload.password = password;
    }

    try {
        const res = await apiFetch(`/api/v1/admin/custom-clients/${clientId}`, {
            method: "PUT",
            body: JSON.stringify(payload)
        });

        if (res && res.success) {
            showToast("Custom client updated successfully!", "success");
            closeModal("modal-edit-custom-client");
            if (typeof loadCustomClients === 'function') await loadCustomClients();
        } else {
            showToast(res?.detail || "Failed to update client", "error");
        }
    } catch (e) {
        showToast("Error updating client", "error");
    }
}

async function deleteCustomClient(clientId, username) {
    const clientList = (typeof customClientsList !== 'undefined' && customClientsList && customClientsList.length > 0)
        ? customClientsList
        : (window.customClientsList || []);
    const target = clientList.find(x => String(x.id) === String(clientId));
    const name = username || (target ? target.username : ("Client #" + clientId));

    if (!confirm(`Are you sure you want to delete custom client '${name}'?`)) return;

    try {
        const res = await apiFetch(`/api/v1/admin/custom-clients/${clientId}`, {
            method: "DELETE"
        });
        if (res && res.success) {
            showToast(`Custom client '${name}' deleted.`, "success");
            if (typeof loadCustomClients === 'function') await loadCustomClients();
        } else {
            showToast(res?.detail || "Failed to delete client", "error");
        }
    } catch (e) {
        showToast("Error deleting client", "error");
    }
}


// ==================== RESELLER & CUSTOM CLIENT CONVERSION & APP MANAGEMENT ====================

function openManageResellerAppsModal(resellerId, username, allowedApps) {
    document.getElementById("reseller-apps-id").value = resellerId;
    document.getElementById("reseller-apps-title").textContent = username;

    const assignedIds = (allowedApps || "").split(",").map(x => x.trim());
    const isAll = (allowedApps === "all" || !allowedApps);
    const searchIn = document.getElementById("reseller-apps-search");
    if (searchIn) searchIn.value = "";
    const container = document.getElementById("reseller-apps-checkbox-container");

    if (container) {
        if (!appsList || appsList.length === 0) {
            container.innerHTML = `<span style="color: var(--text-muted); font-size: 12px;">No applications found in workspace.</span>`;
        } else {
            container.innerHTML = `
                <label style="display: flex; align-items: center; gap: 10px; cursor: pointer; color: #38bdf8; font-size: 13px; font-weight: 700; border-bottom: 1px solid var(--border-subtle); padding-bottom: 8px; margin-bottom: 4px;">
                    <input type="checkbox" id="reseller-app-cb-all" value="all" ${isAll ? 'checked' : ''} onchange="toggleAllResellerAppsCb(this)" style="width: 16px; height: 16px; accent-color: #38bdf8;">
                    <span>🌟 All Applications (Full Access)</span>
                </label>
            ` + appsList.map(a => {
                const isChecked = isAll || assignedIds.includes(String(a.id)) || assignedIds.includes(a.name);
                return renderAppCheckboxRow(a, "reseller-app-cb-single", isChecked, "var(--brand-scarlet)");
            }).join("");
        }
    }
    openModal("modal-manage-reseller-apps");
}

function toggleAllResellerAppsCb(masterCb) {
    document.querySelectorAll(".reseller-app-cb-single").forEach(cb => {
        cb.checked = masterCb.checked;
    });
}

async function submitSaveResellerApps() {
    const resellerId = document.getElementById("reseller-apps-id")?.value;
    if (!resellerId) return;

    const isAllChecked = document.getElementById("reseller-app-cb-all")?.checked;
    let allowedVal = "all";

    if (!isAllChecked) {
        const checkedSingles = Array.from(document.querySelectorAll(".reseller-app-cb-single:checked"));
        if (checkedSingles.length === 0) {
            showToast("Please select at least one application", "warning");
            return;
        }
        allowedVal = checkedSingles.map(cb => cb.value).join(",");
    }

    try {
        const res = await apiFetch(`/api/v1/admin/resellers/${resellerId}/apps`, {
            method: "PATCH",
            body: JSON.stringify({ allowed_apps: allowedVal })
        });
        if (res && res.success) {
            showToast("Assigned applications updated successfully!", "success");
            closeModal("modal-manage-reseller-apps");
            loadResellers();
        } else {
            showToast(res?.detail || "Failed to update apps", "error");
        }
    } catch (e) {
        showToast("Error updating reseller apps", "error");
    }
}

async function convertResellerToCustomClient(resellerId, username) {
    if (!confirm(`👑 Convert Reseller '${username}' to Custom Client?\n\nThey will be able to log in with their EXACT SAME username & password and get full panel controls (Maintenance Mode, Keys, Users, Settings) for their assigned applications without re-setup.`)) {
        return;
    }

    try {
        const res = await apiFetch(`/api/v1/admin/resellers/${resellerId}/convert-to-client`, {
            method: "POST"
        });
        if (res && res.success) {
            showToast(res.message || `Reseller '${username}' converted to Custom Client!`, "success");
            loadResellers();
            if (typeof loadCustomClients === 'function') loadCustomClients();
        } else {
            showToast(res?.detail || res?.message || "Conversion failed", "error");
        }
    } catch (e) {
        showToast("Error converting reseller", "error");
    }
}

async function convertCustomClientToReseller(clientId, username) {
    const target = customClientsList ? customClientsList.find(x => x.id === clientId) : null;
    const name = username || (target ? target.username : "client");
    if (!confirm(`🔄 Convert Custom Client '${name}' back to Reseller?\n\nThey will log in with their same credentials to the Reseller Portal with Key credits.`)) {
        return;
    }

    try {
        const res = await apiFetch(`/api/v1/admin/custom-clients/${clientId}/convert-to-reseller`, {
            method: "POST"
        });
        if (res && res.success) {
            showToast(res.message || `Custom Client '${name}' converted to Reseller!`, "success");
            loadCustomClients();
            if (typeof loadResellers === 'function') loadResellers();
        } else {
            showToast(res?.detail || res?.message || "Conversion failed", "error");
        }
    } catch (e) {
        showToast("Error converting client", "error");
    }
}


// Global Window Function Bindings for Custom Clients & Modals
window.filterAppsCheckboxContainer = typeof filterAppsCheckboxContainer !== 'undefined' ? filterAppsCheckboxContainer : () => {};
window.openCreateCustomClientModal = typeof openCreateCustomClientModal !== 'undefined' ? openCreateCustomClientModal : () => {};
window.submitCreateCustomClient = typeof submitCreateCustomClient !== 'undefined' ? submitCreateCustomClient : () => {};
window.openEditCustomClientModal = typeof openEditCustomClientModal !== 'undefined' ? openEditCustomClientModal : () => {};
window.submitEditCustomClient = typeof submitEditCustomClient !== 'undefined' ? submitEditCustomClient : () => {};
window.deleteCustomClient = typeof deleteCustomClient !== 'undefined' ? deleteCustomClient : () => {};
window.loadCustomClients = typeof loadCustomClients !== 'undefined' ? loadCustomClients : () => {};
window.renderCustomClientsTable = typeof renderCustomClientsTable !== 'undefined' ? renderCustomClientsTable : () => {};
window.convertResellerToCustomClient = typeof convertResellerToCustomClient !== 'undefined' ? convertResellerToCustomClient : () => {};
window.convertCustomClientToReseller = typeof convertCustomClientToReseller !== 'undefined' ? convertCustomClientToReseller : () => {};
window.openManageResellerAppsModal = typeof openManageResellerAppsModal !== 'undefined' ? openManageResellerAppsModal : () => {};
window.submitSaveResellerApps = typeof submitSaveResellerApps !== 'undefined' ? submitSaveResellerApps : () => {};
window.batchExtendSelected = typeof openBulkExtendUsersModal !== 'undefined' ? openBulkExtendUsersModal : () => {};
window.toggleUserHwidLock = typeof toggleUserHwidLock !== 'undefined' ? toggleUserHwidLock : () => {};
window.resetLicenseHwid = typeof resetLicenseHwid !== 'undefined' ? resetLicenseHwid : () => {};
window.toggleLicenseHwidLock = typeof toggleLicenseHwidLock !== 'undefined' ? toggleLicenseHwidLock : () => {};
window.openModal = typeof openModal !== 'undefined' ? openModal : (id) => { const m = document.getElementById(id); if (m) m.classList.add('active'); };
window.closeModal = typeof closeModal !== 'undefined' ? closeModal : (id) => { if (!id) { document.querySelectorAll('.modal-overlay.active').forEach(m => m.classList.remove('active')); } else { const m = document.getElementById(id); if (m) m.classList.remove('active'); } };
window.setDashboardTheme = typeof setDashboardTheme !== 'undefined' ? setDashboardTheme : () => {};
window.toggleThemeDropdown = typeof toggleThemeDropdown !== 'undefined' ? toggleThemeDropdown : () => {};
window.deleteApp = typeof deleteApp !== 'undefined' ? deleteApp : () => {};

