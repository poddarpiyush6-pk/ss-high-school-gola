// ============================================================================
// FILE: legacy-portal-core.js (v6.0 — MULTI-PAGE HERITAGE + SANDHYA AARTI DEFAULT)
// Upgrades in v6.0:
//  1. Default Theme: Sandhya Aarti (Night Mode) with crisp Day Mode toggle
//  2. True Multi-Page Architecture (MPA) Navigation + Active-Page Auto-Detection
//  3. MPA-Smart switchView / Gallery / Question Bank Redirects (Zero Legacy Breaks)
//  4. 5-Minute sessionStorage Notice Cache (Protects Firestore Spark Read Quota)
//  5. Compact Mobile Top Chrome (~75px Screen Reclaimed on 360px Phones)
// ============================================================================

import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  collection,
  getDocs,
  orderBy,
  query
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const THEME_STORAGE_KEY = "gola_school_theme_v2";
const NOTICE_CACHE_KEY = "gola_notices_cache_v1";
const NOTICE_CACHE_TTL_MS = 5 * 60 * 1000;

const PAGE_ROUTES = {
  home: "index.html",
  "guru-stambh": "guru-stambh.html",
  "gaurav-stambh": "gaurav-stambh.html",
  gallery: "gallery.html",
  papers: "question-bank.html"
};

let fbApp = null;
let fbAuth = null;
let fbDb = null;
let currentUser = null;
let currentUserProfile = null;
let liveNoticesList = [];
let fontScaleStep = 0;
let signupTeacherPhotoDataUrl = "";

function getCurrentPageKey() {
  const fromBody = document.body && document.body.dataset ? document.body.dataset.page : "";
  if (fromBody) return fromBody;
  const path = (window.location.pathname || "").toLowerCase();
  if (path.includes("guru-stambh")) return "guru-stambh";
  if (path.includes("gaurav-stambh")) return "gaurav-stambh";
  if (path.includes("gallery")) return "gallery";
  if (path.includes("question-bank")) return "papers";
  return "home";
}

function escapeSafe(str) {
  const d = document.createElement("div");
  d.textContent = str == null ? "" : String(str);
  return d.innerHTML;
}

function getDrivePreviewUrl(url) {
  if (!url || typeof url !== "string") return null;
  const m =
    url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/) ||
    url.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]{10,})/) ||
    url.match(/docs\.google\.com\/[a-z]+\/d\/([a-zA-Z0-9_-]{10,})/);
  return m && m[1] ? `https://drive.google.com/file/d/${m[1]}/preview` : null;
}

function getYouTubeEmbedUrl(url) {
  if (!url || typeof url !== "string") return null;
  const m = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/);
  return m && m[1] ? `https://www.youtube.com/embed/${m[1]}` : null;
}

function compressAvatarFile(file) {
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onload = (ev) => {
      const im = new Image();
      im.onload = () => {
        const MAX_W = 480;
        let w = im.width;
        let h = im.height;
        if (w > MAX_W) {
          h = Math.round((h * MAX_W) / w);
          w = MAX_W;
        }
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(im, 0, 0, w, h);
        resolve(c.toDataURL("image/jpeg", 0.78));
      };
      im.onerror = () => resolve("");
      im.src = ev.target.result;
    };
    r.onerror = () => resolve("");
    r.readAsDataURL(file);
  });
}

function isPublicPortalUser() {
  return Boolean(
    currentUser &&
      currentUserProfile &&
      ["student", "teacher", "pending_teacher"].includes(currentUserProfile.role)
  );
}

async function fetchFreshUserProfile(uid) {
  if (!fbDb || !uid) return null;
  try {
    const snap = await getDoc(doc(fbDb, "users", uid));
    if (snap.exists()) {
      currentUserProfile = snap.data();
      return currentUserProfile;
    }
    currentUserProfile = null;
    return null;
  } catch (e) {
    currentUserProfile = null;
    return null;
  }
}

// ============================================================================
// 1. FIREBASE SINGLETON & AUTH STATE LISTENER
// ============================================================================
function initFirebaseSafe() {
  if (fbApp && fbAuth && fbDb) return true;
  const cfg = window.SCHOOL_MASTER_CONFIG;
  const fbConfig = cfg ? cfg.firebaseConfig || cfg.firebase : null;
  if (!fbConfig || !fbConfig.apiKey || fbConfig.apiKey === "PASTE_YOUR_API_KEY") return false;

  try {
    fbApp = getApps().length ? getApp() : initializeApp(fbConfig);
    fbAuth = getAuth(fbApp);
    fbDb = getFirestore(fbApp);

    onAuthStateChanged(fbAuth, async (user) => {
      currentUser = user;
      currentUserProfile = null;
      if (user) {
        await fetchFreshUserProfile(user.uid);
      }
      updateAuthHeaderButton();

      const authModal = document.getElementById("legacy-auth-modal");
      const profView = document.getElementById("auth-view-profile");
      if (authModal && !authModal.classList.contains("hidden") && profView && !profView.classList.contains("hidden")) {
        if (isPublicPortalUser()) renderProfileSheet();
        else switchAuthView("welcome");
      }

      window.dispatchEvent(
        new CustomEvent("portal-user-changed", {
          detail: { user: currentUser, profile: currentUserProfile, isPortalUser: isPublicPortalUser() }
        })
      );
    });
    return true;
  } catch (e) {
    console.warn("Legacy Portal Firebase init notice:", e);
    return false;
  }
}

// ============================================================================
// 2. SANDHYA AARTI (DEFAULT) / DAWN COURTYARD THEME ENGINE
// ============================================================================
function applyEyeFriendlyTheme(mode) {
  const safeMode = mode === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", safeMode);
  document.documentElement.classList.toggle("dark", safeMode === "dark");
  try {
    localStorage.setItem(THEME_STORAGE_KEY, safeMode);
  } catch (e) {}

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute("content", safeMode === "dark" ? "#060F22" : "#071F44");

  updateThemeToggleUI(safeMode);
}

function toggleEyeFriendlyTheme() {
  const current = document.documentElement.getAttribute("data-theme") || "dark";
  applyEyeFriendlyTheme(current === "dark" ? "light" : "dark");
}

function updateThemeToggleUI(mode) {
  const isDark = mode === "dark";
  const topIcon = document.getElementById("legacy-theme-icon");
  const topLbl = document.getElementById("legacy-theme-lbl");
  const drawerLbl = document.getElementById("legacy-drawer-theme-lbl");

  if (topIcon) topIcon.textContent = isDark ? "☀" : "☾";
  if (topLbl) topLbl.textContent = isDark ? "Day" : "Night";
  if (drawerLbl) drawerLbl.textContent = isDark ? "Switch to Day Mode" : "Switch to Night Mode";
}

function injectStructuralMotionStyles() {
  if (document.getElementById("legacy-portal-styles")) return;
  const style = document.createElement("style");
  style.id = "legacy-portal-styles";
  style.textContent = `
    .legacy-marquee-viewport { overflow: hidden; white-space: nowrap; position: relative; }
    .legacy-marquee-track {
      display: inline-flex;
      align-items: center;
      white-space: nowrap;
      will-change: transform;
      animation: legMarqueeScroll 34s linear infinite;
    }
    .legacy-marquee-viewport:hover .legacy-marquee-track,
    .legacy-marquee-viewport:active .legacy-marquee-track { animation-play-state: paused; }
    @keyframes legMarqueeScroll {
      0% { transform: translate3d(0, 0, 0); }
      100% { transform: translate3d(-50%, 0, 0); }
    }

    .auth-sheet-animate { animation: legSheetIn 0.2s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
    @keyframes legSheetIn {
      from { opacity: 0; transform: translateY(12px); }
      to { opacity: 1; transform: translateY(0); }
    }

    .mobile-drawer-panel { animation: legDrawerIn 0.22s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
    @keyframes legDrawerIn {
      from { transform: translateX(-100%); }
      to { transform: translateX(0); }
    }

    .no-scrollbar::-webkit-scrollbar { display: none; }
    .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
  `;
  document.head.appendChild(style);
}

// ============================================================================
// 3. COMPACT 4-TIER VIDYA MANDIR HEADER + STICKY NAV + MARQUEE + DRAWER
// ============================================================================
const NAV_ITEMS = [
  { key: "home", label: "Home" },
  { key: "guru-stambh", label: "Guru Stambh (Faculty)" },
  { key: "gaurav-stambh", label: "Gaurav Stambh (Alumni)" },
  { key: "gallery", label: "Gallery" },
  { key: "papers", label: "Question Bank" },
  { key: "academics", label: "Academics & Syllabus" },
  { key: "schemes", label: "Scholarships" },
  { key: "student-corner", label: "Student Corner" }
];

function mountLegacyHeader() {
  if (document.getElementById("legacy-masthead")) return;
  const activePage = getCurrentPageKey();

  const header = document.createElement("header");
  header.id = "legacy-masthead";
  header.className = "w-full relative z-50";

  header.innerHTML = `
    <div class="vm-util leg-tier-1 w-full">
      <div class="max-w-7xl mx-auto px-3 sm:px-6 min-h-[32px] flex items-center justify-between gap-2 text-[10.5px] sm:text-[12px]">
        <div class="flex items-center gap-2 sm:gap-3 truncate">
          <span class="tracking-wider uppercase font-semibold leg-text-primary">GOVERNMENT OF JHARKHAND</span>
          <span class="hidden sm:inline opacity-40">|</span>
          <span class="hidden sm:inline tracking-wider uppercase leg-text-muted">DEPARTMENT OF SCHOOL EDUCATION &amp; LITERACY</span>
        </div>

        <div class="flex items-center gap-1.5 py-1 shrink-0">
          <button id="legacy-theme-toggle" type="button" title="Toggle Day / Night Mode" aria-label="Toggle Day or Night Mode"
            class="px-2 py-0.5 sm:py-1 rounded-[4px] border flex items-center gap-1 text-[11px] cursor-pointer">
            <span id="legacy-theme-icon" aria-hidden="true">☀</span>
            <span id="legacy-theme-lbl" class="hidden sm:inline">Day</span>
          </button>

          <button id="legacy-top-login-icon" type="button" title="Portal Login" aria-label="Portal Login"
            class="hidden md:flex px-2 py-1 rounded-[4px] border items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9"/>
            </svg>
            <span id="legacy-top-user-lbl">Portal Login</span>
          </button>

          <button id="legacy-search-btn" type="button" title="Quick Search (Ctrl + K)" aria-label="Search Portal"
            class="px-2 py-0.5 sm:py-1 rounded-[4px] border flex items-center justify-center cursor-pointer">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 1010.5 18a7.5 7.5 0 006.15-3.35z"/>
            </svg>
          </button>

          <button id="legacy-font-dec" type="button" title="Decrease Text Size" aria-label="Decrease Text Size"
            class="px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-[4px] border text-[10.5px] cursor-pointer">A-</button>

          <button id="legacy-font-inc" type="button" title="Increase Text Size" aria-label="Increase Text Size"
            class="px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-[4px] border text-[10.5px] cursor-pointer">A+</button>
        </div>
      </div>
    </div>

    <div class="masthead leg-tier-2 w-full">
      <div class="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-4 flex items-center justify-between gap-2.5 sm:gap-4">
        <a href="index.html" class="flex items-center gap-3 shrink-0 md:w-1/4" aria-label="S.S. +2 High School, Gola Home">
          <div class="vm-niche vm-niche--emblem">
            <img src="header-emblem.webp" alt="S.S. +2 High School, Gola Emblem"
              onerror="this.style.display='none';this.nextElementSibling.style.display='block';" />
            <svg style="display:none;color:#0B3066" class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 3L2 9l10 6 10-6-10-6z"/>
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 12v5c0 1.66 2.69 3 6 3s6-1.34 6-3v-5"/>
            </svg>
          </div>
          <div class="hidden md:block leading-tight">
            <div class="text-[11px] uppercase tracking-wider leg-text-muted">State Subsidized</div>
            <div class="text-sm font-semibold leg-text-primary">Department of<br/>School Education</div>
          </div>
        </a>

        <div class="text-left md:text-center flex-1 min-w-0">
          <div class="vm-estd">ESTD. 1940 • UDISE 20240701206</div>
          <h1 class="mt-0.5 sm:mt-1.5 tracking-tight truncate">S.S. +2 High School, Gola</h1>
          <div class="text-[11px] sm:text-sm leg-text-body leading-snug truncate">
            Gola, Ramgarh (829110) • JAC Class 1 to 12 (Sci, Arts &amp; Com)
          </div>
        </div>

        <div class="hidden md:flex items-center justify-end gap-3 w-1/4 shrink-0">
          <div class="text-right leading-tight">
            <div class="text-xs font-semibold t-gold">JAC Ranchi Affiliated</div>
            <div class="text-[11px] leg-text-muted">Jharkhand Academic Council</div>
            <div class="text-[10px] uppercase tracking-wider leg-text-muted mt-0.5">Excellence Since 1940</div>
          </div>
          <div class="vm-seal" aria-label="JAC Ranchi Affiliated Since 1940">
            <span>JAC<br/>1940</span>
          </div>
        </div>
      </div>
    </div>

    <div class="vm-arch-line" aria-hidden="true"></div>
  `;

  const desktopNavButtons = NAV_ITEMS.map(
    (item) => `
      <button type="button" data-leg-nav="${item.key}"
        class="leg-nav-item vm-nav__link shrink-0 cursor-pointer ${
          item.key === activePage ? "leg-nav-active is-active" : ""
        }">
        ${item.label}
      </button>
    `
  ).join("");

  const activeNavObj = NAV_ITEMS.find((i) => i.key === activePage) || NAV_ITEMS[0];

  const stickyNav = document.createElement("nav");
  stickyNav.id = "legacy-sticky-nav";
  stickyNav.setAttribute("aria-label", "Main Navigation");
  stickyNav.className = "vm-nav w-full";
  stickyNav.innerHTML = `
    <div class="max-w-7xl mx-auto px-3 sm:px-6">
      <div class="flex md:hidden items-center justify-between h-[48px] gap-2">
        <button id="legacy-mobile-menu-btn" type="button" aria-label="Open Navigation Menu"
          class="flex items-center gap-2 px-3 py-1 text-xs font-semibold cursor-pointer">
          <svg class="w-4 h-4" style="color:var(--vm-brass-300)" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"/>
          </svg>
          <span>Menu</span>
          <span class="opacity-40">|</span>
          <span id="legacy-mobile-active-lbl" style="color:var(--vm-brass-300)" class="truncate max-w-[125px]">${escapeSafe(activeNavObj.label.split(" (")[0])}</span>
        </button>

        <button id="legacy-mobile-auth-btn" type="button"
          class="vm-btn--brass px-3.5 py-1 text-xs cursor-pointer shrink-0">
          Sign In
        </button>
      </div>

      <div class="hidden md:flex items-center justify-center gap-0.5 overflow-x-auto no-scrollbar">
        ${desktopNavButtons}
        <button type="button" id="legacy-nav-auth-btn"
          class="vm-btn--brass shrink-0 ml-3 my-1.5 px-4 py-1.5 text-xs cursor-pointer">
          Sign In / Register
        </button>
      </div>
    </div>
  `;

  const marqueeBar = document.createElement("div");
  marqueeBar.id = "legacy-marquee-bar";
  marqueeBar.className = "vm-news w-full";
  marqueeBar.innerHTML = `
    <div class="max-w-7xl mx-auto px-3 sm:px-6 h-9 sm:h-10 flex items-center">
      <div class="vm-news__label shrink-0 mr-2.5 sm:mr-3">
        <span class="vm-news__dot" aria-hidden="true"></span>
        <span>LATEST</span>
      </div>

      <div class="legacy-marquee-viewport flex-1 min-w-0">
        <div id="legacy-marquee-track" class="legacy-marquee-track vm-news__track">
          <span class="px-6">Loading official announcements from S.S. +2 High School, Gola...</span>
        </div>
      </div>
    </div>
  `;

  document.body.prepend(header);
  header.after(stickyNav);
  stickyNav.after(marqueeBar);

  window.addEventListener(
    "scroll",
    () => {
      stickyNav.classList.toggle("is-stuck", window.scrollY > 90);
    },
    { passive: true }
  );

  mountMobileDrawer(activePage);

  stickyNav.querySelectorAll(".leg-nav-item").forEach((btn) => {
    btn.addEventListener("click", () => handleNavSelection(btn.getAttribute("data-leg-nav")));
  });

  document.getElementById("legacy-theme-toggle").addEventListener("click", toggleEyeFriendlyTheme);
  document.getElementById("legacy-mobile-menu-btn").addEventListener("click", openMobileDrawer);
  document.getElementById("legacy-search-btn").addEventListener("click", openPortalSearchModal);

  document.getElementById("legacy-font-inc").addEventListener("click", () => {
    fontScaleStep = Math.min(2, fontScaleStep + 1);
    document.documentElement.style.fontSize = `${16 + fontScaleStep}px`;
  });
  document.getElementById("legacy-font-dec").addEventListener("click", () => {
    fontScaleStep = Math.max(-1, fontScaleStep - 1);
    document.documentElement.style.fontSize = `${16 + fontScaleStep}px`;
  });

  const openAuth = async () => {
    if (currentUser && !currentUserProfile) {
      await fetchFreshUserProfile(currentUser.uid);
    }
    openCurvedAuthModal(isPublicPortalUser() ? "profile" : "welcome");
  };
  document.getElementById("legacy-top-login-icon").addEventListener("click", openAuth);
  document.getElementById("legacy-nav-auth-btn").addEventListener("click", openAuth);
  document.getElementById("legacy-mobile-auth-btn").addEventListener("click", openAuth);
}

function mountMobileDrawer(activePage) {
  if (document.getElementById("legacy-mobile-drawer")) return;

  const drawer = document.createElement("div");
  drawer.id = "legacy-mobile-drawer";
  drawer.className = "fixed inset-0 z-[9994] vm-drawer__scrim hidden";

  const drawerLinks = NAV_ITEMS.map(
    (item) => `
      <button type="button" data-drawer-nav="${item.key}"
        class="leg-drawer-item vm-drawer__link w-full text-left px-4 py-3 flex items-center justify-between cursor-pointer ${
          item.key === activePage ? "is-active" : ""
        }">
        <span>${item.label}</span>
        <span class="text-sm opacity-60" aria-hidden="true">›</span>
      </button>
    `
  ).join("");

  drawer.innerHTML = `
    <div class="mobile-drawer-panel vm-drawer h-full shadow-2xl flex flex-col justify-between overflow-y-auto">
      <div>
        <div class="vm-drawer__head px-5 py-4 flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div class="vm-niche vm-niche--emblem" style="width:40px;height:48px">
              <img src="favicon-192.png" alt="School Emblem" onerror="this.style.display='none'" />
            </div>
            <div class="min-w-0">
              <div class="text-[10px] uppercase tracking-widest" style="color:var(--vm-brass-300)">Official Portal • Est. 1940</div>
              <div class="text-base font-semibold leading-tight truncate">S.S. +2 High School</div>
              <div class="text-[11px] italic mt-0.5" style="color:var(--vm-brass-300)">Sa Vidya Ya Vimuktaye</div>
            </div>
          </div>
          <button id="legacy-drawer-close" type="button" aria-label="Close Menu"
            class="w-9 h-9 rounded-[10px] border border-white/25 hover:bg-white/10 text-white flex items-center justify-center font-semibold shrink-0 cursor-pointer">
            ✕
          </button>
        </div>
        <div class="vm-arch-line" aria-hidden="true"></div>

        <div class="px-3 py-2">
          ${drawerLinks}

          <a href="mailto:poddarpiyush6@gmail.com?subject=S.S.%20%2B2%20High%20School%20Gola%20Portal%20Inquiry"
            class="mt-3 w-full text-left px-4 py-3 rounded-[4px] flex items-center justify-between text-sm border leg-border bg-[var(--vm-recess)] t-gold transition-colors">
            <span class="min-w-0">
              <span class="block font-semibold leading-tight">Contact Developer</span>
              <span class="block text-[11px] font-mono opacity-80 truncate">poddarpiyush6@gmail.com</span>
            </span>
            <span class="text-xs opacity-70 shrink-0">↗</span>
          </a>
        </div>
      </div>

      <div class="p-4 border-t leg-border bg-[var(--vm-recess)] space-y-2.5">
        <button id="legacy-drawer-theme-btn" type="button"
          class="w-full min-h-[42px] py-2 rounded-[10px] border leg-border bg-[var(--vm-surface)] leg-text-primary text-xs font-semibold cursor-pointer">
          <span id="legacy-drawer-theme-lbl">Switch to Day Mode</span>
        </button>
        <button id="legacy-drawer-auth-btn" type="button"
          class="w-full min-h-[44px] py-2.5 vm-btn--brass text-xs uppercase tracking-wider cursor-pointer">
          Portal Sign In / Register
        </button>
        <div class="text-center text-[11px] leg-text-muted">
          UDISE: 20240701206 • JAC Ranchi Affiliated
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(drawer);

  document.getElementById("legacy-drawer-close").addEventListener("click", closeMobileDrawer);
  drawer.addEventListener("click", (e) => {
    if (e.target === drawer) closeMobileDrawer();
  });
  drawer.querySelectorAll(".leg-drawer-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      closeMobileDrawer();
      handleNavSelection(btn.getAttribute("data-drawer-nav"));
    });
  });

  document.getElementById("legacy-drawer-theme-btn").addEventListener("click", toggleEyeFriendlyTheme);
  document.getElementById("legacy-drawer-auth-btn").addEventListener("click", () => {
    closeMobileDrawer();
    openCurvedAuthModal(isPublicPortalUser() ? "profile" : "welcome");
  });
}

function openMobileDrawer() {
  const drawer = document.getElementById("legacy-mobile-drawer");
  if (drawer) drawer.classList.remove("hidden");
}

function closeMobileDrawer() {
  const drawer = document.getElementById("legacy-mobile-drawer");
  if (drawer) drawer.classList.add("hidden");
}

// ============================================================================
// 4. MPA-SMART ROUTING (SEAMLESS MULTI-PAGE + LEGACY FALLBACK)
// ============================================================================
function navigateToPage(targetKey, hash = "") {
  const current = getCurrentPageKey();
  const route = PAGE_ROUTES[targetKey];
  if (!route) return false;

  if (current !== targetKey) {
    window.location.href = route + hash;
    return true;
  }

  if (hash) {
    const el = document.querySelector(hash);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  } else {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  return true;
}

function installMPASmartWrappers() {
  const currentPage = getCurrentPageKey();

  // Wrap window.switchView so any legacy onclick="switchView('guru-stambh')" works across all pages!
  if (!window.__legMPASwitchInstalled) {
    const origSwitch = typeof window.switchView === "function" ? window.switchView : null;
    window.switchView = function (viewName) {
      if (PAGE_ROUTES[viewName]) {
        const localEl = document.getElementById(`view-${viewName}`);
        if (currentPage === viewName && localEl) {
          localEl.classList.remove("hidden");
          window.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
        if (currentPage !== viewName) {
          navigateToPage(viewName);
          return;
        }
      }
      if (origSwitch) origSwitch(viewName);
    };
    window.__legMPASwitchInstalled = true;
  }

  // If on non-gallery page, route openCampusGalleryPage() to standalone gallery.html
  if (typeof window.openCampusGalleryPage === "function" && !window.openCampusGalleryPage.__legMPAWrapped) {
    const origGallery = window.openCampusGalleryPage;
    const wrappedGallery = function (...args) {
      if (getCurrentPageKey() !== "gallery") {
        window.location.href = PAGE_ROUTES.gallery;
        return;
      }
      const res = origGallery.apply(this, args);
      const gal = document.getElementById("view-gallery");
      if (gal) gal.classList.remove("hidden");
      return res;
    };
    wrappedGallery.__legMPAWrapped = true;
    window.openCampusGalleryPage = wrappedGallery;
  }

  // If on non-papers page, route openQuestionBankPage() to standalone question-bank.html
  if (typeof window.openQuestionBankPage === "function" && !window.openQuestionBankPage.__legMPAWrapped) {
    const origPapers = window.openQuestionBankPage;
    const wrappedPapers = function (...args) {
      if (getCurrentPageKey() !== "papers") {
        window.location.href = PAGE_ROUTES.papers;
        return;
      }
      const res = origPapers.apply(this, args);
      const pv = document.getElementById("view-papers");
      if (pv) pv.classList.remove("hidden");
      return res;
    };
    wrappedPapers.__legMPAWrapped = true;
    window.openQuestionBankPage = wrappedPapers;
  }
}

function handleNavSelection(target) {
  if (target === "academics") {
    openInfoModal("academics");
    return;
  }
  if (target === "student-corner") {
    openInfoModal("student-corner");
    return;
  }
  if (target === "schemes") {
    navigateToPage("home", "#schemes-section");
    return;
  }
  if (PAGE_ROUTES[target]) {
    navigateToPage(target);
  }
}

function setActiveNavTab(activeKey) {
  const found = NAV_ITEMS.find((i) => i.key === activeKey);
  const mobileLbl = document.getElementById("legacy-mobile-active-lbl");
  if (mobileLbl && found) mobileLbl.textContent = found.label.split(" (")[0];

  document.querySelectorAll(".leg-nav-item").forEach((btn) => {
    const isAct = btn.getAttribute("data-leg-nav") === activeKey;
    btn.classList.toggle("leg-nav-active", isAct);
    btn.classList.toggle("is-active", isAct);
  });

  document.querySelectorAll(".leg-drawer-item").forEach((btn) => {
    const isAct = btn.getAttribute("data-drawer-nav") === activeKey;
    btn.classList.toggle("is-active", isAct);
  });
}

function updateAuthHeaderButton() {
  const navBtn = document.getElementById("legacy-nav-auth-btn");
  const mobBtn = document.getElementById("legacy-mobile-auth-btn");
  const drwBtn = document.getElementById("legacy-drawer-auth-btn");
  const topLbl = document.getElementById("legacy-top-user-lbl");

  if (isPublicPortalUser()) {
    const name = (currentUserProfile.fullName || "User").split(" ")[0];
    if (navBtn) navBtn.textContent = `Account (${name})`;
    if (mobBtn) mobBtn.textContent = name;
    if (drwBtn) drwBtn.textContent = `Open Account (${name})`;
    if (topLbl) topLbl.textContent = name;
  } else {
    if (navBtn) navBtn.textContent = "Sign In / Register";
    if (mobBtn) mobBtn.textContent = "Sign In";
    if (drwBtn) drwBtn.textContent = "Portal Sign In / Register";
    if (topLbl) topLbl.textContent = "Portal Login";
  }
}

// ============================================================================
// 5. LIVE NEWS MARQUEE + 5-MINUTE SESSION CACHE (QUOTA SHIELD)
// ============================================================================
function readCachedNotices() {
  try {
    const raw = sessionStorage.getItem(NOTICE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.data) && Date.now() - parsed.ts < NOTICE_CACHE_TTL_MS) {
      return parsed.data;
    }
  } catch (e) {}
  return null;
}

function writeCachedNotices(notices) {
  try {
    // Strip heavy base64 images from marquee session cache to stay well under storage quota
    const lean = notices.slice(0, 12).map((n) => ({
      id: n.id || "",
      date: n.date || "",
      tagEn: n.tagEn || "",
      tagHi: n.tagHi || "",
      titleEn: n.titleEn || "",
      titleHi: n.titleHi || "",
      descEn: n.descEn || "",
      descHi: n.descHi || "",
      attachmentUrl: n.attachmentUrl || "",
      pdfUrl: n.pdfUrl || "",
      videoUrl: n.videoUrl || "",
      authorName: n.authorName || "",
      isNew: Boolean(n.isNew)
    }));
    sessionStorage.setItem(NOTICE_CACHE_KEY, JSON.stringify({ ts: Date.now(), data: lean }));
  } catch (e) {}
}

function renderLegacyMarquee(notices) {
  const track = document.getElementById("legacy-marquee-track");
  if (!track || !Array.isArray(notices) || notices.length === 0) return;

  liveNoticesList = notices;
  const buildItemsHTML = () =>
    notices
      .map((n, idx) => {
        const title = escapeSafe(n.titleEn || n.titleHi || "Official School Announcement");
        const date = n.date ? `<span class="t-gold font-semibold ml-1.5">[${escapeSafe(n.date)}]</span>` : "";
        const badge = n.isNew ? `<span class="vm-chip vm-chip--urgent mr-2">NEW</span>` : "";
        return `<button type="button" data-marquee-idx="${idx}" class="legacy-marquee-item inline-flex items-center cursor-pointer mx-3 focus:outline-none">${badge}<span>${title}</span>${date}</button><span class="vm-news__sep" aria-hidden="true"></span>`;
      })
      .join("");

  const singlePass = buildItemsHTML();
  track.innerHTML = singlePass + singlePass;

  const approxChars = notices.reduce((acc, n) => acc + String(n.titleEn || n.titleHi || "").length, 0);
  const durationSec = Math.max(22, Math.min(60, Math.round(approxChars * 0.28)));
  track.style.animationDuration = `${durationSec}s`;

  track.querySelectorAll(".legacy-marquee-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = liveNoticesList[Number(btn.getAttribute("data-marquee-idx"))];
      if (item) openNoticeViewerModal(item);
    });
  });
}

async function syncMarqueeNotices(forceFresh = false) {
  if (!forceFresh) {
    const cached = readCachedNotices();
    if (cached && cached.length > 0) {
      renderLegacyMarquee(cached);
      return;
    }
  }

  const cfg = window.SCHOOL_MASTER_CONFIG;
  if (cfg && Array.isArray(cfg.defaultNotices) && liveNoticesList.length === 0) {
    renderLegacyMarquee(cfg.defaultNotices);
  }

  if (window.BackendService && typeof window.BackendService.fetchNotices === "function") {
    try {
      const live = await window.BackendService.fetchNotices();
      if (Array.isArray(live) && live.length > 0) {
        writeCachedNotices(live);
        renderLegacyMarquee(live);
        return;
      }
    } catch (e) {}
  }

  if (fbDb) {
    try {
      const q = query(collection(fbDb, "notices"), orderBy("createdAt", "desc"));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        writeCachedNotices(list);
        renderLegacyMarquee(list);
      }
    } catch (e) {}
  }
}

// ============================================================================
// 6. ADAPTIVE NOTICE, INFO & QUICK SEARCH (CTRL+K) MODAL
// ============================================================================
function closeAdaptiveModal() {
  const modal = document.getElementById("legacy-info-modal");
  if (!modal || modal.classList.contains("hidden")) return;
  modal.classList.add("hidden");
  modal.classList.remove("flex");
  const body = document.getElementById("lim-body");
  if (body) body.innerHTML = "";
}

function ensureAdaptiveModal() {
  let modal = document.getElementById("legacy-info-modal");
  if (modal) return modal;

  modal = document.createElement("div");
  modal.id = "legacy-info-modal";
  modal.className = "fixed inset-0 z-[9998] hidden items-center justify-center p-3 sm:p-5 overflow-y-auto";
  modal.innerHTML = `
    <div class="w-full max-w-2xl vm-plaque--plain shadow-2xl overflow-hidden my-auto max-h-[90vh] flex flex-col auth-sheet-animate">
      <div class="px-5 py-4 vm-notice-board__head flex items-center justify-between gap-3">
        <div class="min-w-0">
          <span id="lim-badge" class="inline-block text-[10px] uppercase tracking-widest mb-1" style="color:var(--vm-brass-300)">
            OFFICIAL NOTICE
          </span>
          <h3 id="lim-title" class="text-base sm:text-lg font-semibold truncate" style="color:var(--vm-on-navy)"></h3>
        </div>
        <button id="lim-close" type="button" aria-label="Close"
          class="shrink-0 px-3 py-1.5 rounded-[10px] border border-white/25 hover:bg-white/10 text-white text-xs font-semibold cursor-pointer">
          ✕ Close
        </button>
      </div>
      <div id="lim-body" class="p-5 overflow-y-auto space-y-4 text-sm leg-text-body leading-relaxed bg-[var(--vm-surface)]"></div>
    </div>
  `;
  document.body.appendChild(modal);

  document.getElementById("lim-close").addEventListener("click", closeAdaptiveModal);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeAdaptiveModal();
  });
  return modal;
}

function openNoticeViewerModal(notice) {
  const modal = ensureAdaptiveModal();
  const title = notice.titleEn || notice.titleHi || "Official Notice";
  const desc = notice.descEn || notice.descHi || "";
  const tag = notice.tagEn || notice.tagHi || "OFFICIAL ANNOUNCEMENT";
  const authorLine = notice.authorName ? ` • By ${notice.authorName}` : "";

  document.getElementById("lim-badge").textContent = `${tag}${notice.date ? " • " + notice.date : ""}${authorLine}`;
  document.getElementById("lim-title").textContent = title;

  const driveEmbed = getDrivePreviewUrl(notice.attachmentUrl || notice.pdfUrl || "");
  const ytEmbed = getYouTubeEmbedUrl(notice.attachmentUrl || notice.videoUrl || "");
  const imgSrc = notice.imageDataUrl || "";

  let mediaHTML = "";
  if (imgSrc) {
    mediaHTML += `
      <div class="vm-frame">
        <img src="${escapeSafe(imgSrc)}" alt="Notice Attachment" class="w-full max-h-[380px] object-contain mx-auto" />
      </div>
    `;
  }
  if (driveEmbed) {
    mediaHTML += `
      <div class="space-y-2">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold t-gold">Attached PDF Document</span>
          <a href="${escapeSafe(notice.attachmentUrl || notice.pdfUrl)}" target="_blank" rel="noopener noreferrer"
            class="px-3.5 py-1.5 rounded-[10px] vm-btn--brass text-xs">
            Open in Drive / Download ↗
          </a>
        </div>
        <iframe src="${escapeSafe(driveEmbed)}" class="w-full h-[380px] rounded-[4px] border leg-border bg-white" allow="autoplay"></iframe>
      </div>
    `;
  } else if (ytEmbed) {
    mediaHTML += `
      <div class="aspect-video w-full rounded-[4px] overflow-hidden border leg-border bg-black">
        <iframe src="${escapeSafe(ytEmbed)}" class="w-full h-full" allowfullscreen></iframe>
      </div>
    `;
  } else if (notice.attachmentUrl) {
    mediaHTML += `
      <a href="${escapeSafe(notice.attachmentUrl)}" target="_blank" rel="noopener noreferrer"
        class="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] vm-btn--brass text-xs">
        Open Attached Link ↗
      </a>
    `;
  }

  document.getElementById("lim-body").innerHTML = `
    <div class="p-4 rounded-[4px] bg-[var(--vm-recess)] border leg-border leg-text-primary whitespace-pre-line">
      ${escapeSafe(desc)}
    </div>
    ${mediaHTML}
    <div class="pt-3 border-t leg-border flex items-center justify-between text-xs leg-text-muted">
      <span>S.S. +2 High School, Gola • UDISE: 20240701206</span>
      <button type="button" id="lim-jump-notices" class="t-gold font-semibold underline underline-offset-4 cursor-pointer">
        View Notice Board →
      </button>
    </div>
  `;

  document.getElementById("lim-jump-notices").addEventListener("click", () => {
    closeAdaptiveModal();
    navigateToPage("home", "#notices-section");
  });

  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

function openInfoModal(type) {
  const modal = ensureAdaptiveModal();
  const badge = document.getElementById("lim-badge");
  const title = document.getElementById("lim-title");
  const body = document.getElementById("lim-body");

  if (type === "academics") {
    badge.textContent = "JAC RANCHI • CLASS 1 TO 12";
    title.textContent = "Academics & Official Syllabus Hub";
    body.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
        <div class="p-4 rounded-[4px] bg-[var(--vm-recess)] border leg-border space-y-1">
          <div class="font-semibold t-gold">Primary &amp; Upper Primary (Class 1–8)</div>
          <p class="text-xs leg-text-body">JCERT Jharkhand curriculum, FLN literacy, ICT introduction, and continuous assessment.</p>
        </div>
        <div class="p-4 rounded-[4px] bg-[var(--vm-recess)] border leg-border space-y-1">
          <div class="font-semibold t-gold">Secondary Matric (Class 9–10)</div>
          <p class="text-xs leg-text-body">JAC Ranchi Matriculation syllabus, Science practicals, Vocational IT lab, and board model sets.</p>
        </div>
        <div class="p-4 rounded-[4px] bg-[var(--vm-recess)] border leg-border space-y-1 sm:col-span-2">
          <div class="font-semibold t-gold">+2 Intermediate (Class 11–12)</div>
          <p class="text-xs leg-text-body"><strong>Science (PCM / PCB)</strong>, <strong>Arts</strong>, and <strong>Commerce</strong> streams under JAC Ranchi with dedicated Physics, Chemistry &amp; Biology laboratories.</p>
        </div>
      </div>
      <div class="flex flex-wrap gap-2.5 pt-2">
        <a href="https://jac.jharkhand.gov.in/" target="_blank" rel="noopener noreferrer"
          class="px-4 py-2 rounded-[10px] bg-[var(--vm-navy-700)] text-[var(--vm-on-navy)] text-xs font-semibold">JAC Official Portal ↗</a>
        <a href="https://ncert.nic.in/textbook.php" target="_blank" rel="noopener noreferrer"
          class="px-4 py-2 rounded-[10px] vm-btn--brass text-xs">Download NCERT Books ↗</a>
      </div>
    `;
  } else {
    badge.textContent = "STUDENT SERVICES • GOLA";
    title.textContent = "Student Corner & Quick Access";
    body.innerHTML = `
      <div class="space-y-3 text-xs">
        <div class="p-4 rounded-[4px] bg-[var(--vm-recess)] border leg-border space-y-1.5">
          <div class="text-sm font-semibold leg-text-primary">Student &amp; Teacher Command Portal</div>
          <p class="leg-text-body">Sign in to view class-targeted notices, practice question papers, JAC syllabus links, and message verified faculty directly.</p>
          <button type="button" id="lim-open-portal-auth"
            class="mt-2 px-4 py-2 rounded-[10px] vm-btn--brass text-xs cursor-pointer">
            Open Portal Sign In →
          </button>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <a href="https://www.jacresults.com/" target="_blank" rel="noopener noreferrer"
            class="p-3.5 rounded-[4px] border leg-border hover:border-[var(--vm-brass-500)] font-semibold leg-text-primary flex items-center justify-between transition-colors">
            <span>JAC Board Results</span><span class="t-gold">↗</span>
          </a>
          <a href="https://ekalyan.cgg.gov.in/" target="_blank" rel="noopener noreferrer"
            class="p-3.5 rounded-[4px] border leg-border hover:border-[var(--vm-brass-500)] font-semibold leg-text-primary flex items-center justify-between transition-colors">
            <span>e-Kalyan Scholarship</span><span class="t-gold">↗</span>
          </a>
        </div>
      </div>
    `;
    const authBtn = document.getElementById("lim-open-portal-auth");
    if (authBtn) {
      authBtn.addEventListener("click", () => {
        closeAdaptiveModal();
        openCurvedAuthModal(isPublicPortalUser() ? "profile" : "welcome");
      });
    }
  }

  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

function openPortalSearchModal() {
  const modal = ensureAdaptiveModal();
  document.getElementById("lim-badge").textContent = "QUICK PORTAL SEARCH • CTRL + K";
  document.getElementById("lim-title").textContent = "Search Notices, Papers, Faculty & Pages";

  const body = document.getElementById("lim-body");
  body.innerHTML = `
    <input id="lim-search-input" type="search" placeholder="Type e.g. Question Bank, e-Kalyan, JAC, Gallery, Faculty..."
      class="w-full px-4 py-2.5 sacred-input text-sm" />
    <div id="lim-search-results" class="space-y-2 max-h-[340px] overflow-y-auto"></div>
  `;

  const input = document.getElementById("lim-search-input");
  const resultsBox = document.getElementById("lim-search-results");

  const quickNavEntries = [
    { key: "papers", label: "Question Bank & Practice Sheets (Class 1–12)" },
    { key: "guru-stambh", label: "Guru Stambh — Verified Faculty Directory" },
    { key: "gaurav-stambh", label: "Gaurav Stambh — Alumni & Toppers Wall" },
    { key: "gallery", label: "Campus Photo & Video Gallery" },
    { key: "schemes", label: "Jharkhand Government Scholarships (e-Kalyan, CMMSS, GSCCS)" },
    { key: "academics", label: "Academics & JAC Syllabus (Class 1–12)" }
  ];

  const renderResults = (term) => {
    const q = term.trim().toLowerCase();
    const matchedNav = quickNavEntries.filter((x) => !q || x.label.toLowerCase().includes(q));
    const matchedNotices = liveNoticesList
      .map((n, idx) => ({ idx, title: n.titleEn || n.titleHi || "", desc: n.descEn || n.descHi || "", date: n.date || "" }))
      .filter((n) => !q || n.title.toLowerCase().includes(q) || n.desc.toLowerCase().includes(q))
      .slice(0, 6);

    if (matchedNav.length === 0 && matchedNotices.length === 0) {
      resultsBox.innerHTML = `<p class="text-xs leg-text-muted text-center py-6">No matching results found.</p>`;
      return;
    }

    resultsBox.innerHTML =
      matchedNav
        .map(
          (item) => `
            <button type="button" data-sq-nav="${item.key}"
              class="w-full text-left px-3.5 py-2.5 rounded-[4px] bg-[var(--vm-recess)] hover:border-[var(--vm-brass-500)] border leg-border text-xs font-semibold leg-text-primary flex items-center justify-between transition-colors cursor-pointer">
              <span>${escapeSafe(item.label)}</span><span class="t-gold">→</span>
            </button>
          `
        )
        .join("") +
      matchedNotices
        .map(
          (n) => `
            <button type="button" data-sq-notice="${n.idx}"
              class="w-full text-left px-3.5 py-2.5 rounded-[4px] bg-[var(--vm-recess)] hover:border-[var(--vm-brass-500)] border leg-border text-xs leg-text-primary transition-colors cursor-pointer">
              <div class="font-semibold truncate">${escapeSafe(n.title)}</div>
              <div class="text-[11px] leg-text-muted mt-0.5">${escapeSafe(n.date)}</div>
            </button>
          `
        )
        .join("");

    resultsBox.querySelectorAll("[data-sq-nav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        closeAdaptiveModal();
        handleNavSelection(btn.getAttribute("data-sq-nav"));
      });
    });

    resultsBox.querySelectorAll("[data-sq-notice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const notice = liveNoticesList[Number(btn.getAttribute("data-sq-notice"))];
        if (notice) openNoticeViewerModal(notice);
      });
    });
  };

  renderResults("");
  input.addEventListener("input", (e) => renderResults(e.target.value));

  modal.classList.remove("hidden");
  modal.classList.add("flex");
  setTimeout(() => input.focus(), 60);
}

// ============================================================================
// 7. HERITAGE ARCH-DOMED AUTH MODAL (ZERO BLUR, CLASS 1–12 + TEACHER PHOTO)
// ============================================================================
function closeCurvedAuthModal() {
  const modal = document.getElementById("legacy-auth-modal");
  if (!modal || modal.classList.contains("hidden")) return;
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

function mountCurvedAuthModal() {
  if (document.getElementById("legacy-auth-modal")) return;

  const modal = document.createElement("div");
  modal.id = "legacy-auth-modal";
  modal.className = "fixed inset-0 z-[9996] hidden items-center justify-center p-3 sm:p-5 overflow-y-auto";
  modal.innerHTML = `
    <div id="legacy-auth-card"
      class="relative w-full max-w-[420px] min-h-[520px] max-h-[92vh] overflow-hidden flex flex-col justify-between my-auto auth-sheet-animate">

      <button id="auth-close-btn" type="button" aria-label="Close Login"
        class="absolute top-4 right-4 z-20 w-9 h-9 rounded-full border border-white/25 bg-black/25 hover:bg-black/40 text-white flex items-center justify-center text-sm font-semibold transition-colors cursor-pointer">
        ✕
      </button>

      <!-- VIEW 1: WELCOME -->
      <div id="auth-view-welcome" class="relative z-10 flex-1 flex flex-col items-center justify-between px-7 py-10 text-center" style="color:var(--vm-on-navy)">
        <div class="pt-4 space-y-3">
          <div class="vm-niche vm-niche--emblem mx-auto">
            <img src="favicon-192.png" alt="School Emblem" onerror="this.style.display='none'" />
          </div>
          <div class="text-[11px] uppercase tracking-[0.18em]" style="color:var(--vm-brass-300)">S.S. +2 High School, Gola</div>
          <div class="text-xs opacity-80">Official Student &amp; Faculty Portal</div>
        </div>

        <div class="w-full space-y-4 my-auto py-6">
          <h2 class="text-3xl font-semibold tracking-tight">Welcome Back</h2>
          <p class="text-xs opacity-85 max-w-[280px] mx-auto leading-relaxed">
            Access your class dashboard, practice papers, syllabus, official notices, and verified faculty directory.
          </p>
          <div class="pt-3 space-y-3">
            <button type="button" data-auth-goto="signin"
              class="w-full min-h-[46px] py-2.5 vm-btn--brass text-sm tracking-wider uppercase cursor-pointer">
              SIGN IN
            </button>
            <button type="button" data-auth-goto="signup"
              class="w-full min-h-[46px] py-2.5 rounded-[10px] border border-white/50 hover:bg-white/10 text-white font-semibold text-sm tracking-wider uppercase transition-colors cursor-pointer">
              CREATE ACCOUNT
            </button>
          </div>
        </div>

        <div class="text-[11px] opacity-70 tracking-wide">Established 1940 • UDISE: 20240701206</div>
      </div>

      <!-- VIEW 2: SIGN IN -->
      <div id="auth-view-signin" class="hidden relative z-10 flex-1 flex flex-col justify-between">
        <div class="px-7 pt-8 pb-6" style="color:var(--vm-on-navy)">
          <button type="button" data-auth-goto="welcome" class="text-xs hover:underline mb-2.5 inline-flex items-center gap-1 cursor-pointer" style="color:var(--vm-brass-300)">← Back</button>
          <h2 class="text-2xl sm:text-3xl font-semibold leading-tight">Portal Sign In</h2>
          <p class="text-xs opacity-80 mt-1">Students &amp; Verified Faculty</p>
        </div>

        <form id="legacy-signin-form" class="bg-[var(--vm-surface)] border-t-2 border-[var(--vm-brass-500)] px-7 pt-7 pb-7 flex-1 flex flex-col justify-between space-y-5 overflow-y-auto">
          <div class="space-y-4">
            <div>
              <label class="block text-xs font-semibold t-gold mb-1">Email Address</label>
              <input id="signin-email" type="email" required placeholder="name@gmail.com"
                class="w-full px-3.5 py-2.5 sacred-input text-sm" />
            </div>

            <div>
              <label class="block text-xs font-semibold t-gold mb-1">Password</label>
              <div class="relative flex items-center">
                <input id="signin-password" type="password" required placeholder="••••••••"
                  class="w-full px-3.5 py-2.5 pr-10 sacred-input text-sm" />
                <button type="button" data-toggle-pass="signin-password"
                  class="absolute right-3 text-xs leg-text-muted hover:text-[var(--vm-ink)] cursor-pointer" aria-label="Show Password">👁</button>
              </div>
              <div class="text-right mt-1.5">
                <button id="auth-forgot-btn" type="button" class="text-xs font-semibold t-gold hover:underline cursor-pointer">Forgot password?</button>
              </div>
            </div>

            <div id="signin-status" class="hidden text-xs font-semibold p-2.5 rounded-[4px]"></div>

            <button id="signin-submit-btn" type="submit"
              class="w-full min-h-[46px] py-2.5 vm-btn--brass text-sm tracking-wider uppercase cursor-pointer">
              SIGN IN
            </button>
          </div>

          <div class="text-center pt-3 text-xs leg-text-muted">
            Don't have an account?
            <button type="button" data-auth-goto="signup" class="font-semibold t-gold hover:underline ml-1 cursor-pointer">Sign Up</button>
          </div>
        </form>
      </div>

      <!-- VIEW 3: CREATE ACCOUNT -->
      <div id="auth-view-signup" class="hidden relative z-10 flex-1 flex flex-col justify-between max-h-[92vh]">
        <div class="px-7 pt-6 pb-4 shrink-0" style="color:var(--vm-on-navy)">
          <button type="button" data-auth-goto="welcome" class="text-xs hover:underline mb-1.5 inline-flex items-center gap-1 cursor-pointer" style="color:var(--vm-brass-300)">← Back</button>
          <h2 class="text-2xl font-semibold leading-tight">Create Account</h2>
        </div>

        <form id="legacy-signup-form" class="bg-[var(--vm-surface)] border-t-2 border-[var(--vm-brass-500)] px-6 pt-5 pb-6 flex-1 overflow-y-auto space-y-3.5">
          <div class="grid grid-cols-2 gap-1.5 p-1 rounded-[10px] bg-[var(--vm-stone)] border leg-border">
            <button type="button" data-role-pick="student"
              class="auth-role-pill min-h-[38px] rounded-[8px] text-xs font-semibold bg-[var(--vm-navy-700)] text-[var(--vm-brass-300)] transition-colors cursor-pointer">
              Student
            </button>
            <button type="button" data-role-pick="teacher"
              class="auth-role-pill min-h-[38px] rounded-[8px] text-xs font-semibold leg-text-body transition-colors cursor-pointer">
              Teacher
            </button>
          </div>
          <input type="hidden" id="signup-role" value="student" />

          <div>
            <label class="block text-[11px] font-semibold t-gold mb-1">Full Name</label>
            <input id="signup-name" type="text" required placeholder="e.g. Rahul Kumar"
              class="w-full px-3 py-2 sacred-input text-sm" />
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-[11px] font-semibold t-gold mb-1">Email</label>
              <input id="signup-email" type="email" required placeholder="name@gmail.com"
                class="w-full px-3 py-2 sacred-input text-sm" />
            </div>
            <div>
              <label class="block text-[11px] font-semibold t-gold mb-1">Mobile No.</label>
              <input id="signup-phone" type="tel" required pattern="[0-9]{10}" placeholder="10-digit mobile"
                class="w-full px-3 py-2 sacred-input text-sm" />
            </div>
          </div>

          <div id="signup-student-fields" class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-[11px] font-semibold t-gold mb-1">Class</label>
              <select id="signup-class" class="w-full px-3 py-2 sacred-input text-sm">
                <option value="12">Class 12 (+2)</option>
                <option value="11">Class 11 (+2)</option>
                <option value="10" selected>Class 10 (Matric)</option>
                <option value="9">Class 9</option>
                <option value="8">Class 8</option>
                <option value="7">Class 7</option>
                <option value="6">Class 6</option>
                <option value="5">Class 5</option>
                <option value="4">Class 4</option>
                <option value="3">Class 3</option>
                <option value="2">Class 2</option>
                <option value="1">Class 1</option>
              </select>
            </div>
            <div>
              <label class="block text-[11px] font-semibold t-gold mb-1">Stream / Section</label>
              <select id="signup-stream" class="w-full px-3 py-2 sacred-input text-sm">
                <option value="General">General (1–10)</option>
                <option value="Science">Science (+2)</option>
                <option value="Arts">Arts (+2)</option>
                <option value="Commerce">Commerce (+2)</option>
              </select>
            </div>
          </div>

          <div id="signup-teacher-fields" class="hidden space-y-3">
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-[11px] font-semibold t-gold mb-1">Designation</label>
                <select id="signup-designation" class="w-full px-3 py-2 sacred-input text-sm">
                  <option value="PGT (+2 Teacher)">PGT (+2 Teacher)</option>
                  <option value="TGT (High School)">TGT (High School)</option>
                  <option value="PRT (Primary)">PRT (Primary)</option>
                  <option value="Lab / ICT Instructor">Lab / ICT Staff</option>
                </select>
              </div>
              <div>
                <label class="block text-[11px] font-semibold t-gold mb-1">Teaching Wing</label>
                <select id="signup-wing" class="w-full px-3 py-2 sacred-input text-sm">
                  <option value="11-12">Class 11–12 (+2)</option>
                  <option value="9-10">Class 9–10 (Matric)</option>
                  <option value="6-8">Class 6–8</option>
                  <option value="1-5">Class 1–5</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-[11px] font-semibold t-gold mb-1">Primary Subject</label>
                <input id="signup-subject" type="text" placeholder="e.g. Physics"
                  class="w-full px-3 py-2 sacred-input text-sm" />
              </div>
              <div>
                <label class="block text-[11px] font-semibold t-gold mb-1">Qualification</label>
                <input id="signup-qualification" type="text" placeholder="e.g. M.Sc, B.Ed"
                  class="w-full px-3 py-2 sacred-input text-sm" />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-[11px] font-semibold t-gold mb-1">Experience</label>
                <input id="signup-experience" type="text" placeholder="e.g. 10+ Years"
                  class="w-full px-3 py-2 sacred-input text-sm" />
              </div>
              <div>
                <label class="block text-[11px] font-semibold t-gold mb-1">Photo (Guru Stambh)</label>
                <input id="signup-photo" type="file" accept="image/*"
                  class="w-full text-[11px] leg-text-body file:mr-2 file:py-1.5 file:px-2.5 file:rounded file:border-0 file:bg-[var(--vm-recess)] file:text-[var(--vm-ink)] file:font-semibold" />
                <div id="signup-photo-preview" class="hidden mt-1.5 flex items-center gap-2 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400"></div>
              </div>
            </div>

            <div>
              <label class="block text-[11px] font-semibold t-gold mb-1">Short Message for Students</label>
              <input id="signup-thought" type="text" maxlength="160" placeholder="e.g. Discipline and curiosity build great futures."
                class="w-full px-3 py-2 sacred-input text-sm" />
            </div>
          </div>

          <div>
            <label class="block text-[11px] font-semibold t-gold mb-1">Password (Min 6 chars)</label>
            <div class="relative flex items-center">
              <input id="signup-password" type="password" required minlength="6" placeholder="Create strong password"
                class="w-full px-3 py-2 pr-10 sacred-input text-sm" />
              <button type="button" data-toggle-pass="signup-password"
                class="absolute right-3 text-xs leg-text-muted hover:text-[var(--vm-ink)] cursor-pointer" aria-label="Show Password">👁</button>
            </div>
          </div>

          <div id="signup-status" class="hidden text-xs font-semibold p-2.5 rounded-[4px]"></div>

          <button id="signup-submit-btn" type="submit"
            class="w-full min-h-[46px] py-2.5 vm-btn--brass text-sm tracking-wider uppercase cursor-pointer">
            SIGN UP
          </button>

          <div class="text-center pt-1 text-xs leg-text-muted">
            Already have an account?
            <button type="button" data-auth-goto="signin" class="font-semibold t-gold hover:underline ml-1 cursor-pointer">Sign In</button>
          </div>
        </form>
      </div>

      <!-- VIEW 4: PROFILE -->
      <div id="auth-view-profile" class="hidden relative z-10 flex-1 flex flex-col justify-between">
        <div class="px-7 pt-8 pb-6" style="color:var(--vm-on-navy)">
          <div class="text-[11px] uppercase tracking-widest" style="color:var(--vm-brass-300)">Authenticated Session</div>
          <h2 id="profile-name-display" class="text-2xl font-semibold mt-1">Welcome</h2>
          <p id="profile-role-badge" class="text-xs opacity-85 mt-1"></p>
        </div>

        <div class="bg-[var(--vm-surface)] border-t-2 border-[var(--vm-brass-500)] px-7 pt-6 pb-7 flex-1 flex flex-col justify-between space-y-5">
          <div id="profile-details-box" class="space-y-3 text-sm leg-text-body"></div>

          <div class="space-y-2.5">
            <button id="profile-open-dashboard-btn" type="button"
              class="w-full min-h-[46px] py-2.5 vm-btn--brass text-xs tracking-wider uppercase cursor-pointer">
              Open My Dashboard →
            </button>
            <button id="profile-logout-btn" type="button"
              class="w-full min-h-[42px] py-2 rounded-[10px] border leg-border leg-text-body hover:border-red-500 hover:text-red-500 font-semibold text-xs uppercase tracking-wider transition-colors cursor-pointer">
              Sign Out
            </button>
          </div>
        </div>
      </div>

    </div>
  `;

  document.body.appendChild(modal);

  document.getElementById("auth-close-btn").addEventListener("click", closeCurvedAuthModal);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeCurvedAuthModal();
  });

  modal.querySelectorAll("[data-auth-goto]").forEach((btn) => {
    btn.addEventListener("click", () => switchAuthView(btn.getAttribute("data-auth-goto")));
  });

  modal.querySelectorAll("[data-toggle-pass]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const inp = document.getElementById(btn.getAttribute("data-toggle-pass"));
      if (inp) inp.type = inp.type === "password" ? "text" : "password";
    });
  });

  modal.querySelectorAll("[data-role-pick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const role = btn.getAttribute("data-role-pick");
      document.getElementById("signup-role").value = role;

      modal.querySelectorAll("[data-role-pick]").forEach((b) => {
        const active = b.getAttribute("data-role-pick") === role;
        b.className = active
          ? "auth-role-pill min-h-[38px] rounded-[8px] text-xs font-semibold bg-[var(--vm-navy-700)] text-[var(--vm-brass-300)] transition-colors cursor-pointer"
          : "auth-role-pill min-h-[38px] rounded-[8px] text-xs font-semibold leg-text-body transition-colors cursor-pointer";
      });

      document.getElementById("signup-student-fields").classList.toggle("hidden", role !== "student");
      document.getElementById("signup-teacher-fields").classList.toggle("hidden", role !== "teacher");
    });
  });

  const signupPhotoInput = document.getElementById("signup-photo");
  if (signupPhotoInput) {
    signupPhotoInput.addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      const prevEl = document.getElementById("signup-photo-preview");
      if (!file) {
        signupTeacherPhotoDataUrl = "";
        if (prevEl) prevEl.classList.add("hidden");
        return;
      }
      if (prevEl) {
        prevEl.textContent = "Optimizing photo...";
        prevEl.classList.remove("hidden");
      }
      signupTeacherPhotoDataUrl = await compressAvatarFile(file);
      if (prevEl) {
        if (signupTeacherPhotoDataUrl) {
          const kb = Math.round((signupTeacherPhotoDataUrl.length * 3) / 4 / 1024);
          prevEl.innerHTML = `<img src="${signupTeacherPhotoDataUrl}" class="w-8 h-8 rounded object-cover object-top border border-emerald-600" /> <span>✓ Ready (${kb} KB)</span>`;
        } else {
          prevEl.textContent = "Could not read image. Try JPG/PNG.";
        }
      }
    });
  }

  document.getElementById("legacy-signin-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("signin-submit-btn");
    const status = document.getElementById("signin-status");
    const email = document.getElementById("signin-email").value.trim();
    const pass = document.getElementById("signin-password").value;

    if (!initFirebaseSafe() || !fbAuth) {
      showAuthStatus(status, "Firebase Auth is not initialized.", true);
      return;
    }

    btn.disabled = true;
    btn.textContent = "VERIFYING ACCOUNT...";
    try {
      const cred = await signInWithEmailAndPassword(fbAuth, email, pass);
      currentUser = cred.user;
      const freshProfile = await fetchFreshUserProfile(cred.user.uid);

      if (!freshProfile) {
        showAuthStatus(status, "This account is not a Student/Teacher portal profile.", true);
        return;
      }

      updateAuthHeaderButton();
      showAuthStatus(status, "Signed in successfully!", false);
      switchAuthView("profile");
    } catch (err) {
      showAuthStatus(status, err.message.replace("Firebase:", "").trim(), true);
    } finally {
      btn.disabled = false;
      btn.textContent = "SIGN IN";
    }
  });

  document.getElementById("auth-forgot-btn").addEventListener("click", async () => {
    const email = document.getElementById("signin-email").value.trim();
    const status = document.getElementById("signin-status");
    if (!email) {
      showAuthStatus(status, "Enter your email address first to receive a reset link.", true);
      return;
    }
    if (!initFirebaseSafe() || !fbAuth) return;
    try {
      await sendPasswordResetEmail(fbAuth, email);
      showAuthStatus(status, "Password reset link sent to your email!", false);
    } catch (err) {
      showAuthStatus(status, err.message.replace("Firebase:", "").trim(), true);
    }
  });

  document.getElementById("legacy-signup-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("signup-submit-btn");
    const status = document.getElementById("signup-status");

    if (!initFirebaseSafe() || !fbAuth || !fbDb) {
      showAuthStatus(status, "Firebase service unavailable.", true);
      return;
    }

    const pickedRole = document.getElementById("signup-role").value;
    const fullName = document.getElementById("signup-name").value.trim();
    const email = document.getElementById("signup-email").value.trim();
    const phone = document.getElementById("signup-phone").value.trim();
    const password = document.getElementById("signup-password").value;

    const profileData = {
      fullName,
      email,
      phone,
      role: pickedRole === "teacher" ? "pending_teacher" : "student",
      approved: pickedRole === "student",
      createdAt: new Date().toISOString()
    };

    if (pickedRole === "student") {
      profileData.classLevel = document.getElementById("signup-class").value;
      profileData.stream = document.getElementById("signup-stream").value;
    } else {
      profileData.designation = document.getElementById("signup-designation").value;
      profileData.wing = document.getElementById("signup-wing").value;
      profileData.subject = document.getElementById("signup-subject").value.trim() || "General";
      profileData.qualification = document.getElementById("signup-qualification").value.trim() || "Faculty Member";
      profileData.experience = document.getElementById("signup-experience").value.trim() || "Dedicated Service";
      profileData.thoughtForStudents = document.getElementById("signup-thought").value.trim() || "";

      if (signupTeacherPhotoDataUrl) {
        profileData.photoDataUrl = signupTeacherPhotoDataUrl;
      } else {
        const photoInput = document.getElementById("signup-photo");
        const photoFile = photoInput && photoInput.files && photoInput.files[0];
        if (photoFile) profileData.photoDataUrl = await compressAvatarFile(photoFile);
      }
    }

    btn.disabled = true;
    btn.textContent = "CREATING ACCOUNT...";
    try {
      const cred = await createUserWithEmailAndPassword(fbAuth, email, password);
      await setDoc(doc(fbDb, "users", cred.user.uid), profileData);
      currentUser = cred.user;
      currentUserProfile = profileData;
      signupTeacherPhotoDataUrl = "";
      const prevEl = document.getElementById("signup-photo-preview");
      if (prevEl) {
        prevEl.innerHTML = "";
        prevEl.classList.add("hidden");
      }
      updateAuthHeaderButton();
      showAuthStatus(
        status,
        pickedRole === "teacher"
          ? "Account created! Pending Admin verification."
          : "Student account created successfully!",
        false
      );
      switchAuthView("profile");
    } catch (err) {
      showAuthStatus(status, err.message.replace("Firebase:", "").trim(), true);
    } finally {
      btn.disabled = false;
      btn.textContent = "SIGN UP";
    }
  });

  document.getElementById("profile-open-dashboard-btn").addEventListener("click", () => {
    closeCurvedAuthModal();
    if (typeof window.openPortalDashboard === "function") {
      window.openPortalDashboard();
    }
  });

  document.getElementById("profile-logout-btn").addEventListener("click", async () => {
    if (fbAuth) await signOut(fbAuth);
    currentUser = null;
    currentUserProfile = null;
    updateAuthHeaderButton();
    switchAuthView("welcome");
  });
}

function showAuthStatus(el, msg, isError) {
  if (!el) return;
  el.textContent = msg;
  el.className = isError
    ? "text-xs font-semibold p-2.5 rounded-[4px] bg-red-600/10 border border-red-600/40 text-red-600 dark:text-red-300 block"
    : "text-xs font-semibold p-2.5 rounded-[4px] bg-emerald-600/10 border border-emerald-600/40 text-emerald-700 dark:text-emerald-300 block";
}

function renderProfileSheet() {
  if (!isPublicPortalUser()) return;
  const p = currentUserProfile;
  document.getElementById("profile-name-display").textContent = p.fullName || currentUser.email;

  const isApprovedTeacher = p.role === "teacher" && p.approved === true;
  const isPendingTeacher = p.role === "pending_teacher" || (p.role === "teacher" && !p.approved);

  const roleText = isApprovedTeacher
    ? `Verified Faculty • ${p.designation || "Teacher"} (${p.subject || "General"})`
    : isPendingTeacher
    ? "Teacher Account (Pending Admin Verification)"
    : `Student • Class ${p.classLevel || "N/A"} (${p.stream || "General"})`;

  document.getElementById("profile-role-badge").textContent = roleText;
  document.getElementById("profile-details-box").innerHTML = `
    <div class="p-3.5 rounded-[4px] bg-[var(--vm-recess)] border leg-border space-y-1.5 text-xs">
      <div><span class="leg-text-muted">Email:</span> <strong class="leg-text-primary">${escapeSafe(currentUser.email)}</strong></div>
      <div><span class="leg-text-muted">Mobile:</span> <strong class="leg-text-primary">${escapeSafe(p.phone || "Not set")}</strong></div>
      <div><span class="leg-text-muted">Account Status:</span>
        <strong class="${p.approved ? "text-emerald-600 dark:text-emerald-400" : "t-saffron"}">
          ${p.approved ? "✓ Verified Active" : "Awaiting Admin Verification"}
        </strong>
      </div>
    </div>
  `;

  const dashBtn = document.getElementById("profile-open-dashboard-btn");
  if (dashBtn) {
    if (isPendingTeacher) {
      dashBtn.disabled = true;
      dashBtn.textContent = "Waiting for Principal / Admin Approval";
      dashBtn.className = "w-full min-h-[46px] py-2.5 rounded-[10px] bg-[var(--vm-stone)] leg-text-muted font-semibold text-xs tracking-wider uppercase cursor-not-allowed";
    } else {
      dashBtn.disabled = false;
      dashBtn.textContent = isApprovedTeacher ? "Open Teacher Command Studio →" : "Open My Student Dashboard →";
      dashBtn.className = "w-full min-h-[46px] py-2.5 vm-btn--brass text-xs tracking-wider uppercase cursor-pointer";
    }
  }
}

async function switchAuthView(viewName) {
  ["welcome", "signin", "signup", "profile"].forEach((v) => {
    const el = document.getElementById(`auth-view-${v}`);
    if (el) el.classList.toggle("hidden", v !== viewName);
  });

  if (viewName === "profile" && currentUser) {
    await fetchFreshUserProfile(currentUser.uid);
    if (isPublicPortalUser()) renderProfileSheet();
    else switchAuthView("welcome");
  }
}

function openCurvedAuthModal(initialView = "welcome") {
  mountCurvedAuthModal();
  switchAuthView(initialView);
  const modal = document.getElementById("legacy-auth-modal");
  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

window.openSchoolPortalAuth = openCurvedAuthModal;

// ============================================================================
// 8. CLEAN BRIDGE FOR DASHBOARDS, ADMIN & QUESTION PAPER STUDIO
// ============================================================================
window.LegacyPortalBridge = {
  getSession: () => ({
    user: currentUser,
    profile: currentUserProfile,
    isPortalUser: isPublicPortalUser(),
    db: fbDb,
    auth: fbAuth
  }),
  refreshProfile: () => (currentUser ? fetchFreshUserProfile(currentUser.uid) : Promise.resolve(null)),
  openNoticeViewer: openNoticeViewerModal,
  setActiveNavTab,
 refreshNotices: async () => {
    try {
      sessionStorage.removeItem(NOTICE_CACHE_KEY);
    } catch (e) {}
    await syncMarqueeNotices(true);
    window.dispatchEvent(new CustomEvent("backend-ready"));
  }
};

document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) {
    e.preventDefault();
    openPortalSearchModal();
    return;
  }
  if (e.key === "Escape") {
    closeAdaptiveModal();
    closeCurvedAuthModal();
    closeMobileDrawer();
  }
});

// ============================================================================
// 9. BOOTSTRAP (SANDHYA AARTI DEFAULT + MPA-SMART ROUTER)
// ============================================================================
function bootLegacyPortal() {
  document.documentElement.lang = "en";
  injectStructuralMotionStyles();
  mountLegacyHeader();
  installMPASmartWrappers();

  let savedTheme = "dark";
  try {
    savedTheme = localStorage.getItem(THEME_STORAGE_KEY) || "dark";
  } catch (e) {}
  applyEyeFriendlyTheme(savedTheme);

  initFirebaseSafe();
  syncMarqueeNotices(false);

  setTimeout(installMPASmartWrappers, 300);
  window.addEventListener("load", () => {
    installMPASmartWrappers();
    setTimeout(installMPASmartWrappers, 400);
  });

  window.addEventListener("backend-ready", () => {
    initFirebaseSafe();
    installMPASmartWrappers();
    setTimeout(() => syncMarqueeNotices(false), 350);
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootLegacyPortal);
} else {
  bootLegacyPortal();
}
