// ============================================================================
// FILE: app.js (v5.0 — VIDYA MANDIR HERITAGE + FUTURE MULTI-PAGE READY ENGINE)
// Handles: Hero Metrics, Principal Desk, Dispatch Notice Board (Arched Date Seals),
//          Scholarships Hub, Guru Stambh (Arch Portrait Niches), Gaurav Stambh
//          & Smart DOM-Aware Cloud Sync (Zero Wasted Firestore Reads on Split Pages)
// ============================================================================

let currentSchemeFilter = "all";
let currentFacultyWingFilter = "all";
let cachedNotices = (window.SCHOOL_MASTER_CONFIG && window.SCHOOL_MASTER_CONFIG.defaultNotices) || [];
let cachedApprovedAlumni = [];
let cachedApprovedFaculty = [];

function escapeHTML(str) {
  const div = document.createElement("div");
  div.textContent = str == null ? "" : String(str);
  return div.innerHTML;
}

function sanitizeImageSrc(url, fallback) {
  if (!url || typeof url !== "string") return fallback;
  const trimmed = url.trim();
  if (trimmed.startsWith("data:image/") || trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed;
  }
  return fallback;
}

// Bulletproof Date Parser for Arched Notice Seals (Never outputs NaN / Invalid Date)
function parseNoticeDateSeal(dateStr, fallbackIso) {
  const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const raw = String(dateStr || "").trim();

  // Pattern 1: "03 Dec 2026" or "3 December 2026"
  const textMatch = raw.match(/^(\d{1,2})\s+([A-Za-z]{3,})/);
  if (textMatch) {
    return {
      day: textMatch[1].padStart(2, "0"),
      mon: textMatch[2].slice(0, 3).toUpperCase()
    };
  }

  // Pattern 2: "DD/MM/YYYY" or "DD-MM-YYYY"
  const dmyMatch = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmyMatch) {
    const mIdx = parseInt(dmyMatch[2], 10) - 1;
    if (mIdx >= 0 && mIdx < 12) {
      return { day: dmyMatch[1].padStart(2, "0"), mon: MONTHS[mIdx] };
    }
  }

  // Pattern 3: ISO or Standard JS Date
  const parsed = new Date(raw || fallbackIso || "");
  if (!Number.isNaN(parsed.getTime())) {
    return {
      day: String(parsed.getDate()).padStart(2, "0"),
      mon: MONTHS[parsed.getMonth()]
    };
  }

  return { day: "•", mon: "INFO" };
}

// ============================================================================
// 1. VERIFIED JHARKHAND GOVT. SCHEMES DATA
// ============================================================================
const SCHEMES_DATA = [
  {
    cats: "pre-matric post-matric",
    badge: "ST / SC / OBC • DBT",
    domain: "ekalyan.cgg.gov.in",
    link: "https://ekalyan.cgg.gov.in/",
    title: "e-Kalyan Jharkhand Scholarship (Pre & Post-Matric)",
    desc: "Direct Benefit Transfer (DBT) financial scholarship for ST, SC, and OBC students studying in Government schools.",
    elig: "• Eligibility: ST/SC/OBC students (Class 9–12).<br>• Income Ceiling: Family annual income up to <strong>₹2,50,000</strong>.<br>• Docs: Income, Caste, Domicile certificate &amp; Aadhaar-seeded bank account.",
    btn: "Open Official e-Kalyan Portal"
  },
  {
    cats: "pre-matric post-matric girls",
    badge: "GRANT SCHEME • GIRLS",
    domain: "Class 8 to 12",
    link: null,
    title: "Savitribai Phule Kishori Samriddhi Yojana",
    desc: "Flagship Jharkhand Govt. scheme empowering girl students from Class 8 to 12 with phased financial grants.",
    elig: "• Installments: Class 8–9, Class 10–12 &amp; final grant at age 18–19 (verify current state norms at school office).<br>• Eligibility: Eligible daughters of non-income-tax-paying families.",
    btn: "Collect Form from School Office (Principal Verified)"
  },
  {
    cats: "post-matric",
    badge: "UP TO ₹15 LAKH • 4% INT",
    domain: "After 10th / 12th",
    link: "https://gscc.jharkhand.gov.in/",
    title: "Guruji Student Credit Card Scheme (GSCCS)",
    desc: "Collateral-free education loan for Class 10th (Diploma) and 12th pass students pursuing higher &amp; technical education.",
    elig: "• Key Benefit: Up to <strong>₹15,00,000</strong> collateral-free loan at <strong>4% simple interest</strong> (15-year repayment tenure).",
    btn: "Visit Official GSCC Portal"
  },
  {
    cats: "pre-matric post-matric",
    badge: "₹12,000 / YEAR • MERIT",
    domain: "JAC Exam Based",
    link: "https://jac.jharkhand.gov.in/",
    title: "Chief Minister Merit Scholarship Scheme (CMMSS)",
    desc: "Annual ₹12,000 merit scholarship from Class 9 to 12 for students qualifying the state-level JAC CMMSS exam.",
    elig: "• Eligibility: Selected Class 8 pass students; requires maintaining 60% marks and 75% attendance annually.",
    btn: "Visit Official JAC Website"
  },
  {
    cats: "pre-matric",
    badge: "CLASS 8 • WELFARE DEPT",
    domain: "Cycle / DBT",
    link: null,
    title: "Unnati Ka Pahiya — Free Cycle Distribution Scheme",
    desc: "Free bicycle / DBT grant for Class 8 students commuting from rural villages to ensure zero school dropouts.",
    elig: "• Eligibility: ST, SC, Minority, and OBC students enrolled in Class 8 in Government schools.",
    btn: "Verify Enrollment with Class 8 Class-Teacher"
  },
  {
    cats: "pre-matric post-matric",
    badge: "CLASS 1–12 • UNIVERSAL",
    domain: "JCERT & NSP",
    link: "https://scholarships.gov.in/",
    title: "Free Textbooks, Uniform DBT, Mid-Day Meal & NSP",
    desc: "Universal free JCERT textbooks, uniform DBT grant, PM-POSHAN meals (Class 1–8) &amp; National Scholarship Portal access.",
    elig: "• Eligibility: Universal coverage for all enrolled students; NSP Central Sector for top 20% Class 12th graduates.",
    btn: "Open National Scholarship Portal (NSP)"
  }
];

// ============================================================================
// 2. MASTER UI RENDERER (DOM-AWARE FOR SINGLE-PAGE & FUTURE MULTI-PAGE)
// ============================================================================
function renderMasterConfig() {
  const cfg = window.SCHOOL_MASTER_CONFIG;
  if (!cfg) return;

  const countEl = document.getElementById("metric-student-count");
  if (countEl) {
    const rawStrength = cfg.metrics && cfg.metrics.studentStrength ? String(cfg.metrics.studentStrength).trim() : "";
    countEl.textContent = rawStrength && rawStrength !== "0000" ? rawStrength : "1,800+";
  }

  const principalName = (cfg.principal && cfg.principal.nameEn) || "Smt. Anupa Pushpa Tirkey";
  const principalRole = (cfg.principal && cfg.principal.designationEn) || "Principal, S.S. +2 High School, Gola";
  const principalMsg =
    (cfg.principal && cfg.principal.messageEn) ||
    "Our school is not merely a building of bricks and mortar, but a sacred temple of knowledge, equality, and character building since 1940.";

  const matPrin = document.getElementById("matrix-principal-name");
  if (matPrin) matPrin.textContent = principalName;

  const pName = document.getElementById("principal-name-display");
  const pRole = document.getElementById("principal-role-display");
  const pMsg = document.getElementById("principal-message-display");
  if (pName) pName.textContent = principalName;
  if (pRole) pRole.textContent = principalRole;
  if (pMsg) pMsg.textContent = principalMsg;

  const shlokaEl = document.getElementById("hero-shloka-meaning");
  if (shlokaEl) {
    shlokaEl.textContent =
      (cfg.identity && cfg.identity.shlokaMeaningEn) ||
      "Verily, there is nothing in this world as purifying as true knowledge; Education is that which liberates.";
  }

  renderNoticesBoard();
  renderSchemesGrid();
  renderVerifiedAlumniWall();
  renderVerifiedFacultyWall();

  if (cfg.creatorCredit) {
    const cName = document.getElementById("creator-name-slot");
    const cBatch = document.getElementById("creator-batch-slot");
    if (cName) cName.textContent = cfg.creatorCredit.name || "Piyush Poddar";
    if (cBatch) {
      cBatch.textContent = `${cfg.creatorCredit.batchYear || "Batch 2025"} • ${cfg.creatorCredit.roleEn || "Portal Architect"}`;
    }
  }

  if (window.lucide) lucide.createIcons();
}

// ============================================================================
// 2A. OFFICIAL NOTICE BOARD (ARCHED DATE SEAL + DISPATCH ROWS)
// ============================================================================
function renderNoticesBoard() {
  const noticesContainer = document.getElementById("notices-container");
  if (!noticesContainer) return;

  if (!cachedNotices || cachedNotices.length === 0) {
    noticesContainer.innerHTML = `
      <div class="p-6 text-center text-xs t-muted">
        No active notices right now. Check back soon for official school updates.
      </div>
    `;
    return;
  }

  noticesContainer.innerHTML = cachedNotices
    .slice(0, 10)
    .map((notice, idx) => {
      const title = notice.titleEn || notice.titleHi || "Official School Notice";
      const desc = notice.descEn || notice.descHi || "";
      const tag = notice.tagEn || notice.tagHi || "OFFICIAL NOTICE";
      const isUrgent = Boolean(notice.isNew) || /urgent|alert|important|exam/i.test(tag);
      const hasMedia = Boolean(notice.attachmentUrl || notice.pdfUrl || notice.imageDataUrl);
      const seal = parseNoticeDateSeal(notice.date, notice.createdAt);

      return `
        <article data-board-notice-idx="${idx}" tabindex="0" role="button"
          class="vm-notice ${isUrgent ? "vm-notice--urgent" : ""} cursor-pointer group focus:outline-none">
          <div class="vm-notice__seal" aria-label="Notice Date ${escapeHTML(notice.date || "")}">
            <span class="vm-notice__day">${escapeHTML(seal.day)}</span>
            <span class="vm-notice__mon">${escapeHTML(seal.mon)}</span>
          </div>

          <div class="min-w-0 space-y-1.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="vm-chip ${isUrgent ? "vm-chip--urgent" : ""}">${escapeHTML(tag)}</span>
              ${notice.isNew ? `<span class="vm-chip">NEW</span>` : ""}
              <span class="text-[11px] t-muted ml-auto">${escapeHTML(notice.targetAudience || "All School")}</span>
            </div>

            <h4 class="font-semibold text-[0.98rem] leading-snug t-heading line-clamp-2">
              ${escapeHTML(title)}
            </h4>

            ${desc ? `<p class="text-xs t-body line-clamp-2 leading-relaxed">${escapeHTML(desc)}</p>` : ""}

            <div class="pt-0.5 flex items-center justify-between gap-2 text-xs">
              <span class="t-muted text-[11px]">${escapeHTML(notice.date || "")}</span>
              <span class="t-gold underline underline-offset-4 decoration-[#B8893A] font-semibold">
                ${hasMedia ? "Open Attachment ↗" : "Read Dispatch →"}
              </span>
            </div>
          </div>
        </article>
      `;
    })
    .join("");

  const openNoticeAt = (idx) => {
    const item = cachedNotices[idx];
    if (item && window.LegacyPortalBridge && typeof window.LegacyPortalBridge.openNoticeViewer === "function") {
      window.LegacyPortalBridge.openNoticeViewer(item);
    }
  };

  noticesContainer.querySelectorAll("[data-board-notice-idx]").forEach((row) => {
    const idx = Number(row.getAttribute("data-board-notice-idx"));
    row.addEventListener("click", () => openNoticeAt(idx));
    row.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openNoticeAt(idx);
      }
    });
  });
}

// ============================================================================
// 2B. JHARKHAND SCHOLARSHIPS GRID (PLAQUE CARDS)
// ============================================================================
function renderSchemesGrid() {
  const grid = document.getElementById("schemes-grid");
  if (!grid) return;

  grid.innerHTML = SCHEMES_DATA.map((s) => {
    const isHidden = !(currentSchemeFilter === "all" || s.cats.includes(currentSchemeFilter));
    return `
      <article data-scheme-cat="${s.cats}"
        class="scheme-card vm-plaque sacred-card p-6 flex flex-col justify-between space-y-4 ${isHidden ? "hidden" : ""}">
        <div class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="vm-chip">${s.badge}</span>
            <span class="text-xs t-muted">${s.domain}</span>
          </div>
          <h3 class="text-lg font-semibold t-heading leading-snug">${s.title}</h3>
          <p class="text-sm t-body leading-relaxed">${s.desc}</p>
          <div class="p-3.5 rounded-[4px] sacred-inner-box space-y-1 text-xs t-heading leading-relaxed">
            ${s.elig}
          </div>
        </div>
        ${
          s.link
            ? `<a href="${s.link}" target="_blank" rel="noopener noreferrer"
                 class="pt-2 inline-flex items-center justify-between gap-2 text-sm font-semibold t-gold underline underline-offset-4 decoration-[#B8893A]">
                 <span>${s.btn}</span>
                 <i data-lucide="external-link" class="w-4 h-4 shrink-0"></i>
               </a>`
            : `<div class="pt-2 text-xs font-semibold t-saffron border-t leg-border">
                 ${s.btn}
               </div>`
        }
      </article>
    `;
  }).join("");
}

// ============================================================================
// 2C. GAURAV STAMBH (VERIFIED ALUMNI PLAQUES + BRASS BATCH SEAL)
// ============================================================================
function renderVerifiedAlumniWall() {
  const grid = document.getElementById("verified-alumni-grid");
  if (!grid) return;

  if (!cachedApprovedAlumni || cachedApprovedAlumni.length === 0) {
    grid.innerHTML = `
      <div class="col-span-full vm-plaque--plain p-6 text-center space-y-2">
        <p class="text-base font-semibold t-gold">Awaiting First Verified Alumni Profile</p>
        <p class="text-sm t-body">
          Register using the form above. Once verified by the school administration, your achievement card will appear live here.
        </p>
      </div>
    `;
    return;
  }

  grid.innerHTML = cachedApprovedAlumni
    .map(
      (alum) => `
      <article class="vm-plaque sacred-card p-6 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <span class="vm-chip">
            BATCH ${escapeHTML(alum.batchYear)} ${alum.stream ? "• " + escapeHTML(alum.stream) : ""}
          </span>
          <span class="text-[11px] t-gold flex items-center gap-1 font-semibold">
            <i data-lucide="badge-check" class="w-4 h-4"></i> Verified
          </span>
        </div>
        <h4 class="text-lg font-semibold t-heading">${escapeHTML(alum.fullName)}</h4>
        <p class="text-sm t-body leading-relaxed">
          ${escapeHTML(alum.achievement || "Distinguished Alumnus — S.S. +2 High School, Gola")}
        </p>
      </article>
    `
    )
    .join("");
}

// ============================================================================
// 3. GURU STAMBH (VERIFIED FACULTY WALL — ARCHED PORTRAIT NICHES)
// ============================================================================
function renderVerifiedFacultyWall() {
  const grid = document.getElementById("verified-faculty-grid");
  if (!grid) return;

  const filtered =
    currentFacultyWingFilter === "all"
      ? cachedApprovedFaculty
      : cachedApprovedFaculty.filter((f) => f.wing === currentFacultyWingFilter);

  const principalCard =
    currentFacultyWingFilter === "all" || currentFacultyWingFilter === "11-12"
      ? `
      <article class="vm-plaque sacred-card p-6 space-y-5 flex flex-col justify-between">
        <div class="space-y-4">
          <div class="flex items-center justify-between gap-2">
            <span class="vm-chip vm-chip--urgent">HEAD OF INSTITUTION</span>
            <span class="text-[11px] t-gold flex items-center gap-1 font-semibold">
              <i data-lucide="shield-check" class="w-4 h-4"></i> Leadership
            </span>
          </div>
          <div class="flex items-center gap-4">
            <div class="vm-niche vm-niche--portrait" aria-label="Principal Portrait">
              <span class="text-xl font-semibold tracking-wide" style="font-family:var(--vm-font-display);color:var(--vm-brass-300)">APT</span>
            </div>
            <div class="space-y-1 min-w-0">
              <h3 class="text-lg font-semibold t-heading leading-snug">Smt. Anupa Pushpa Tirkey</h3>
              <p class="text-xs uppercase tracking-widest t-gold">Principal</p>
              <p class="text-xs t-muted">S.S. +2 High School, Gola</p>
            </div>
          </div>
        </div>
        <div class="p-4 rounded-[4px] sacred-inner-box space-y-1">
          <span class="text-[10px] uppercase tracking-widest t-gold block">Message for Students</span>
          <p class="text-sm italic t-heading leading-relaxed">
            "Our school is not merely a building of bricks and mortar, but a sacred temple of knowledge, equality, and discipline."
          </p>
        </div>
      </article>
    `
      : "";

  const wingLabelMap = {
    "1-5": "CLASS 1–5 (PRIMARY)",
    "6-8": "CLASS 6–8 (UPPER PRIMARY)",
    "9-10": "CLASS 9–10 (SECONDARY)",
    "11-12": "CLASS 11–12 (+2 INTER)"
  };

  const teacherCards = filtered
    .map((f) => {
      const baseWing = wingLabelMap[f.wing] || `CLASS ${escapeHTML(f.wing || "1–12")}`;
      const badgeText =
        f.wing === "11-12" && f.stream ? `${baseWing} • ${escapeHTML(f.stream.split(" ")[0])}` : baseWing;
      const initials = String(f.fullName || "F")
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0] || "")
        .join("")
        .toUpperCase();
      const safePhoto = sanitizeImageSrc(f.photoDataUrl, "");

      return `
      <article class="vm-plaque sacred-card p-6 space-y-5 flex flex-col justify-between">
        <div class="space-y-4">
          <div class="flex items-center justify-between gap-2">
            <span class="vm-chip">${badgeText}</span>
            <span class="text-[11px] t-gold flex items-center gap-1 font-semibold">
              <i data-lucide="badge-check" class="w-4 h-4"></i> Verified
            </span>
          </div>

          <div class="flex items-center gap-4">
            <div class="vm-niche vm-niche--portrait">
              ${
                safePhoto
                  ? `<img src="${escapeHTML(safePhoto)}" alt="${escapeHTML(f.fullName)}" loading="lazy" decoding="async"
                       onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'${escapeHTML(initials)}',style:'font-family:var(--vm-font-display);font-size:1.25rem;color:var(--vm-brass-300)'}))" />`
                  : `<span style="font-family:var(--vm-font-display);font-size:1.25rem;color:var(--vm-brass-300)">${escapeHTML(initials)}</span>`
              }
            </div>
            <div class="space-y-0.5 min-w-0">
              <h3 class="text-lg font-semibold t-heading truncate">${escapeHTML(f.fullName)}</h3>
              <p class="text-xs uppercase tracking-wider t-gold">${escapeHTML(f.designation || "Faculty Member")}</p>
              <p class="text-xs t-muted truncate">${escapeHTML(f.qualification || "S.S. +2 High School, Gola")}</p>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2.5 p-3 rounded-[4px] sacred-inner-box text-xs">
            <div>
              <span class="text-[10px] uppercase tracking-wider t-muted block">Subject</span>
              <strong class="t-heading">${escapeHTML(f.subject || "General")}</strong>
            </div>
            <div>
              <span class="text-[10px] uppercase tracking-wider t-muted block">Experience</span>
              <strong class="t-heading">${escapeHTML(f.experience || "Dedicated Service")}</strong>
            </div>
          </div>
        </div>

        ${
          f.thoughtForStudents
            ? `<div class="p-4 rounded-[4px] sacred-inner-box space-y-1">
                 <span class="text-[10px] uppercase tracking-widest t-gold block">Message for Students</span>
                 <p class="text-sm italic t-heading leading-relaxed">
                   "${escapeHTML(f.thoughtForStudents)}"
                 </p>
               </div>`
            : ""
        }
      </article>
    `;
    })
    .join("");

  grid.innerHTML = principalCard + teacherCards;
  if (window.lucide) lucide.createIcons();
}

// ============================================================================
// 4. SMART DOM-AWARE CLOUD SYNC (SAVES FIRESTORE READS ON MULTI-PAGE SPLIT)
// ============================================================================
async function syncWithBackend() {
  if (!window.BackendService) return;

  const needsNotices = Boolean(document.getElementById("notices-container"));
  const needsAlumni = Boolean(document.getElementById("verified-alumni-grid"));
  const needsFaculty = Boolean(document.getElementById("verified-faculty-grid"));

  const tasks = [];

  if (needsNotices && typeof window.BackendService.fetchNotices === "function") {
    tasks.push(
      window.BackendService.fetchNotices().then((res) => {
        if (Array.isArray(res)) cachedNotices = res;
      })
    );
  }

  if (needsAlumni && typeof window.BackendService.fetchApprovedAlumni === "function") {
    tasks.push(
      window.BackendService.fetchApprovedAlumni().then((res) => {
        if (Array.isArray(res)) cachedApprovedAlumni = res;
      })
    );
  }

  if (needsFaculty && typeof window.BackendService.fetchApprovedFaculty === "function") {
    tasks.push(
      window.BackendService.fetchApprovedFaculty().then((res) => {
        if (Array.isArray(res)) cachedApprovedFaculty = res;
      })
    );
  }

  if (tasks.length > 0) {
    await Promise.allSettled(tasks);
  }
  renderMasterConfig();
}

window.syncSchoolPortalData = syncWithBackend;

window.handleAlumniSubmit = async function (e) {
  e.preventDefault();
  const statusBox = document.getElementById("alumni-form-status");
  const form = e.target;
  const payload = {
    fullName: form.fullName.value,
    batchYear: form.batchYear.value,
    stream: form.stream.value,
    achievement: form.achievement.value,
    contact: form.contact.value
  };

  try {
    const res = await window.BackendService.submitAlumniRegistration(payload);
    statusBox.className = "p-3.5 rounded-[4px] border border-emerald-600/50 bg-emerald-600/10 text-emerald-800 dark:text-emerald-300 text-xs font-semibold block";
    statusBox.textContent = "✓ " + res.message;
    form.reset();
  } catch (err) {
    statusBox.className = "p-3.5 rounded-[4px] border border-red-600/50 bg-red-600/10 text-red-800 dark:text-red-300 text-xs font-semibold block";
    statusBox.textContent = "Error: " + err.message;
  }
};

// Safe View Switcher (Single-Page Today, Zero Blank-Page Risk on Future Split Pages)
window.switchView = function (viewName) {
  const targetEl = document.getElementById(`view-${viewName}`);
  if (!targetEl) return;

  ["home", "guru-stambh", "gaurav-stambh"].forEach((v) => {
    const el = document.getElementById(`view-${v}`);
    if (el) el.classList.toggle("hidden", v !== viewName);
  });
  window.scrollTo({ top: 0, behavior: "smooth" });
};

window.filterSchemes = function (category) {
  currentSchemeFilter = category;
  renderSchemesGrid();

  document.querySelectorAll(".scheme-filter-btn").forEach((btn) => {
    const isActive = btn.getAttribute("data-scheme-filter") === category;
    btn.classList.toggle("bg-amber-500", isActive);
    btn.classList.toggle("is-active", isActive);
  });
  if (window.lucide) lucide.createIcons();
};

window.filterFacultyByWing = function (wing) {
  currentFacultyWingFilter = wing;
  document.querySelectorAll(".faculty-filter-btn").forEach((btn) => {
    const isActive = btn.getAttribute("data-faculty-filter") === wing;
    btn.classList.toggle("bg-amber-500", isActive);
    btn.classList.toggle("is-active", isActive);
  });
  renderVerifiedFacultyWall();
};

// Stealth Keyboard Shortcut: Ctrl + Shift + A opens Executive Secret Admin Panel
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey && e.shiftKey && (e.key === "A" || e.key === "a")) {
    e.preventDefault();
    if (typeof window.openSecretAdminModal === "function") {
      window.openSecretAdminModal();
    }
  }
});

// ============================================================================
// 5. BOOTSTRAP
// ============================================================================
document.addEventListener("DOMContentLoaded", () => {
  renderMasterConfig();
  if (window.BackendService) syncWithBackend();
});

window.addEventListener("backend-ready", syncWithBackend);
