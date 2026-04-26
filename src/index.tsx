// ArtistHub - Main Application Entry
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { serveStatic } from 'hono/cloudflare-workers'
import { Bindings } from './types'
import authRoutes from './routes/auth'
import artistRoutes from './routes/artists'
import eventRoutes from './routes/events'
import adminRoutes from './routes/admin'
import paymentRoutes from './routes/payments'

const app = new Hono<{ Bindings: Bindings }>()

// CORS
app.use('/api/*', cors({
  origin: '*',
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
}))

// Allow embedding in iframes (for preview URLs)
app.use('*', async (c, next) => {
  await next()
  c.res.headers.delete('X-Frame-Options')
  c.res.headers.set('Content-Security-Policy', "frame-ancestors *")
})

// Static files
app.use('/static/*', serveStatic({ root: './' }))

// API Routes
app.route('/api/auth', authRoutes)
app.route('/api/artists', artistRoutes)
app.route('/api/events', eventRoutes)
app.route('/api/admin', adminRoutes)
app.route('/api/payments', paymentRoutes)
app.route('/api', paymentRoutes) // for notifications endpoint

// Health check
app.get('/api/health', (c) => c.json({ status: 'ok', app: 'ArtistHub', version: '1.0.0' }))

// Serve frontend SPA
app.get('*', (c) => {
  return c.html(getHTML())
})

function getHTML(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ArtistHub - India's Premier Artist Booking Platform</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css" rel="stylesheet">
  <script src="https://cdn.jsdelivr.net/npm/axios@1.6.0/dist/axios.min.js"></script>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Poppins:wght@400;500;600;700;800;900&display=swap');
    :root {
      --primary:  #059669;
      --primary2: #047857;
      --accent:   #f59e0b;
      --accent2:  #d97706;
      --rose:     #e11d48;
      --dark:     #030712;
      --dark2:    #060b14;
      --card:     #0d1f17;
      --card2:    #091a12;
      --border:   rgba(5,150,105,0.22);
      --text:     #ecfdf5;
      --muted:    #6ee7b7;
      --success:  #10b981;
      --danger:   #f43f5e;
    }
    html { overflow-y: scroll; overflow-x: hidden; scroll-behavior: smooth; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Inter', 'Poppins', 'Segoe UI', sans-serif;
      background: var(--dark);
      background-image:
        radial-gradient(ellipse at 10% 10%, rgba(5,150,105,0.18) 0%, transparent 50%),
        radial-gradient(ellipse at 90% 90%, rgba(245,158,11,0.10) 0%, transparent 50%),
        radial-gradient(ellipse at 55% 40%, rgba(16,185,129,0.06) 0%, transparent 65%);
      color: var(--text);
      margin: 0; min-height: 100vh;
      overflow-x: hidden;
      overflow-y: auto;
    }
    .app { display: none; }
    .app.active { display: block; }
    /* Ensure mainApp scrolls properly */
    #mainApp { min-height: 100vh; }
    .main-content { min-height: 100vh; overflow-y: visible; }
    #pageContent { min-height: calc(100vh - 120px); }
    /* Scrollbar */
    ::-webkit-scrollbar { width: 6px; }
    ::-webkit-scrollbar-track { background: var(--dark); }
    ::-webkit-scrollbar-thumb { background: linear-gradient(var(--primary), var(--accent)); border-radius: 3px; }
    /* Loading */
    #loading { position: fixed; inset: 0; background: var(--dark); display: flex; align-items: center; justify-content: center; z-index: 9999; }
    /* Notifications */
    .notif { position: fixed; top: 1rem; right: 1rem; z-index: 9999; max-width: 350px; }
    .notif-item { padding: 12px 16px; border-radius: 8px; margin-bottom: 8px; font-size: 14px; animation: slideIn 0.3s ease; box-shadow: 0 4px 20px rgba(5,150,105,0.35); }
    @keyframes slideIn { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
    /* Modals */
    .modal-backdrop { position: fixed; inset: 0; background: rgba(0,5,2,0.90); display: flex; align-items: center; justify-content: center; z-index: 1000; backdrop-filter: blur(8px); }
    .modal { background: var(--card2); border: 1px solid rgba(5,150,105,0.32); border-radius: 20px; padding: 2rem; max-width: 500px; width: 90%; max-height: 90vh; overflow-y: auto; box-shadow: 0 20px 60px rgba(5,150,105,0.22), 0 0 0 1px rgba(245,158,11,0.06); }
    /* Sidebar */
    .sidebar { width: 260px; height: 100vh; background: var(--card2); border-right: 1px solid var(--border); position: fixed; left: 0; top: 0; z-index: 100; overflow: hidden; display: flex; flex-direction: column;
      background-image: linear-gradient(180deg, rgba(5,150,105,0.14) 0%, transparent 60%); }
    .sidebar > nav#sidebarNav { flex: 1; overflow-y: auto; min-height: 0; }
    .sidebar-logout { flex-shrink: 0; border-top: 1px solid rgba(255,255,255,0.06); }
    .main-content { margin-left: 260px; min-height: 100vh; overflow: visible; }
    @media(max-width: 768px) { .sidebar { transform: translateX(-100%); transition: transform 0.3s; } .sidebar.open { transform: translateX(0); } .main-content { margin-left: 0; } }
    /* Cards */
    .ah-card { background: var(--card); border: 1px solid var(--border); border-radius: 14px; overflow: hidden; transition: transform 0.2s, box-shadow 0.2s; }
    .ah-card:hover { transform: translateY(-3px); box-shadow: 0 10px 30px rgba(5,150,105,0.22); border-color: rgba(5,150,105,0.52); }
    /* Inputs */
    .ah-input { background: rgba(5,150,105,0.06); border: 1px solid rgba(5,150,105,0.3); color: var(--text); border-radius: 10px; padding: 10px 14px; width: 100%; outline: none; transition: border-color 0.2s, box-shadow 0.2s; }
    .ah-input:focus { border-color: var(--primary); box-shadow: 0 0 0 3px rgba(5,150,105,0.18); }
    /* Buttons */
    .btn-primary { background: linear-gradient(135deg, #059669, #047857); color: white; border: none; border-radius: 10px; padding: 10px 20px; cursor: pointer; font-weight: 700; font-family: inherit; transition: all 0.2s; box-shadow: 0 4px 15px rgba(5,150,105,0.4); }
    .btn-primary:hover { transform: translateY(-2px); box-shadow: 0 6px 20px rgba(5,150,105,0.6); }
    .btn-gold { background: linear-gradient(135deg, #f59e0b, #d97706); color: #030712; border: none; border-radius: 10px; padding: 10px 20px; cursor: pointer; font-weight: 700; font-family: inherit; transition: all 0.2s; box-shadow: 0 4px 15px rgba(245,158,11,0.4); }
    .btn-gold:hover { transform: translateY(-2px); box-shadow: 0 6px 20px rgba(245,158,11,0.6); }
    .btn-success { background: linear-gradient(135deg, #10b981, #059669); color: white; border: none; border-radius: 10px; padding: 10px 20px; cursor: pointer; font-weight: 700; font-family: inherit; }
    .btn-danger { background: linear-gradient(135deg, #f43f5e, #e11d48); color: white; border: none; border-radius: 10px; padding: 10px 20px; cursor: pointer; font-weight: 700; font-family: inherit; }
    .btn-outline { background: transparent; border: 1.5px solid rgba(5,150,105,0.5); color: #34d399; border-radius: 10px; padding: 10px 20px; cursor: pointer; font-weight: 600; font-family: inherit; transition: all 0.2s; }
    .btn-outline:hover { background: rgba(5,150,105,0.12); border-color: #059669; color: #6ee7b7; }
    /* Status badges */
    .badge { display: inline-block; padding: 3px 10px; border-radius: 20px; font-size: 12px; font-weight: 700; }
    .badge-pending { background: rgba(245,158,11,0.15); color: #fcd34d; border: 1px solid rgba(245,158,11,0.35); }
    .badge-approved { background: rgba(16,185,129,0.15); color: #34d399; border: 1px solid rgba(16,185,129,0.3); }
    .badge-rejected { background: rgba(244,63,94,0.15); color: #fb7185; border: 1px solid rgba(244,63,94,0.3); }
    .badge-confirmed { background: rgba(5,150,105,0.18); color: #34d399; border: 1px solid rgba(5,150,105,0.35); }
    /* Calendar */
    .cal-day { width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; border-radius: 8px; cursor: pointer; font-size: 13px; font-weight: 600; transition: all 0.2s; }
    .cal-available { background: rgba(16,185,129,0.2); color: #34d399; border: 1px solid rgba(16,185,129,0.4); }
    .cal-booked { background: rgba(239,68,68,0.2); color: #f87171; border: 1px solid rgba(239,68,68,0.4); }
    .cal-blocked { background: rgba(251,191,36,0.1); color: #fbbf24; border: 1px solid rgba(251,191,36,0.3); }
    .cal-empty { background: transparent; color: rgba(254,243,199,0.1); }
    .cal-day:hover:not(.cal-empty) { opacity: 0.85; transform: scale(1.12); }
    /* Rating stars */
    .stars { color: #fbbf24; }
    /* Tab navigation */
    .tab-btn { padding: 8px 16px; border-radius: 8px; cursor: pointer; font-weight: 600; font-size: 14px; font-family: inherit; transition: all 0.2s; border: none; }
    .tab-btn.active { background: linear-gradient(135deg, rgba(5,150,105,0.28), rgba(16,185,129,0.12)); color: #34d399; border: 1px solid rgba(5,150,105,0.45); }
    .tab-btn:not(.active) { color: #4b5563; background: transparent; }
    .tab-btn:not(.active):hover { color: #e2e8f0; background: rgba(255,255,255,0.05); }
    /* Artist card */
    .artist-avatar { width: 80px; height: 80px; border-radius: 50%; object-fit: cover; border: 3px solid var(--primary); }
    .gradient-border { border: 1px solid transparent; background: linear-gradient(var(--card), var(--card)) padding-box, linear-gradient(135deg, #059669, #f59e0b) border-box; }
    /* Animations */
    .fade-in { animation: fadeIn 0.4s ease; }
    @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
    /* Progress bar */
    .progress-bar { height: 4px; background: rgba(255,255,255,0.08); border-radius: 2px; overflow: hidden; }
    .progress-fill { height: 100%; background: linear-gradient(90deg, #059669, #f59e0b); border-radius: 2px; transition: width 0.5s; }
    /* Landing page */
    .hero-gradient { background: linear-gradient(160deg, #030712 0%, #071a0e 45%, #030712 100%); }
    .feature-card { background: rgba(5,150,105,0.07); border: 1px solid rgba(5,150,105,0.22); border-radius: 18px; padding: 2rem; text-align: center; transition: all 0.3s; }
    .feature-card:hover { background: rgba(5,150,105,0.13); transform: translateY(-5px); border-color: rgba(5,150,105,0.45); box-shadow: 0 12px 30px rgba(5,150,105,0.18); }
    select.ah-input option { background: #0d1f17; color: #ecfdf5; }
    /* Glow effects */
    .glow-primary { box-shadow: 0 0 20px rgba(5,150,105,0.38); }
    .text-gradient { background: linear-gradient(135deg, #059669, #f59e0b); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text; }


    /* ===== LANDING NAV ===== */
    .landing-nav {
      background: rgba(3,7,18,0.96);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      position: fixed; top: 0; width: 100%; z-index: 100;
      border-bottom: 1px solid rgba(5,150,105,0.22);
      box-shadow: 0 2px 24px rgba(0,0,0,0.6);
    }
    .landing-nav-inner {
      max-width: 1200px; margin: 0 auto;
      padding: 0.55rem 1.2rem;
      display: flex; align-items: center; justify-content: space-between;
      min-height: 52px;
    }
    .landing-nav-brand {
      display: flex; align-items: center; gap: 8px;
      flex: 1; min-width: 0;
    }
    .nav-emoji { font-size: 1.4rem; line-height: 1; flex-shrink: 0; }
    .nav-logo-text {
      font-size: 1.15rem; font-weight: 800;
      background: linear-gradient(135deg, #059669, #f59e0b);
      -webkit-background-clip: text; -webkit-text-fill-color: transparent;
      white-space: nowrap;
    }
    .nav-tagline {
      font-size: 8.5px; color: #374151; margin-top: -2px; letter-spacing: 0.8px;
      white-space: nowrap;
    }
    .landing-nav-btns {
      display: flex; gap: 8px; align-items: center; flex-shrink: 0;
    }

    /* ===== MOBILE RESPONSIVE ===== */
    /* Sidebar overlay for mobile */
    .sidebar-overlay { display:none; position:fixed; inset:0; background:rgba(0,0,0,0.6); z-index:99; backdrop-filter:blur(2px); }
    .sidebar-overlay.active { display:block; }

    /* Bottom Navigation Bar (mobile only) */
    .bottom-nav { display:none; position:fixed; bottom:0; left:0; right:0; z-index:200; background:var(--card2); border-top:1px solid rgba(5,150,105,0.22); padding:6px 0 env(safe-area-inset-bottom,6px); box-shadow:0 -4px 20px rgba(0,0,0,0.6); }
    .bottom-nav-item { display:flex; flex-direction:column; align-items:center; justify-content:center; flex:1; padding:6px 4px; cursor:pointer; border:none; background:none; color:#374151; font-size:10px; font-weight:600; font-family:inherit; transition:color 0.2s; min-width:0; }
    .bottom-nav-item.active { color:#34d399; }
    .bottom-nav-item i { font-size:18px; margin-bottom:3px; display:block; }
    .bottom-nav-item span { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:60px; }

    /* Responsive grid helpers */
    .grid-1-mobile { grid-template-columns: 1fr !important; }
    .hide-mobile { display:none !important; }

    @media (max-width: 768px) {
      /* Sidebar */
      .sidebar { transform: translateX(-100%); transition: transform 0.3s ease; z-index:200; width:280px; padding-bottom:20px; }
      .sidebar.open { transform: translateX(0); box-shadow:4px 0 30px rgba(0,0,0,0.5); }
      .main-content { margin-left: 0 !important; padding-bottom: 70px; }

      /* Menu button always visible on mobile */
      #menuBtn { display:flex !important; align-items:center; justify-content:center; width:36px; height:36px; }

      /* Bottom nav shown on mobile */
      .bottom-nav { display:flex; }

      /* Notifications dropdown full width on mobile */
      #notifDropdown { right:-60px !important; width:calc(100vw - 32px) !important; left:auto; }

      /* Modals full width on mobile */
      .modal { width:95% !important; padding:1.4rem !important; border-radius:16px !important; max-height:95vh !important; }

      /* Page content padding */
      #pageContent { padding:1rem !important; min-height: calc(100vh - 130px) !important; }

      /* Topbar */
      #topbarUser { display:none; }

      /* Cards no hover transform on mobile (touch) */
      .ah-card:hover { transform:none; border-color: rgba(5,150,105,0.38); }

      /* Stats grid 2 cols on mobile */
      .stats-grid { grid-template-columns:repeat(2,1fr) !important; gap:0.6rem !important; }

      /* Landing page responsive */
      .landing-stats { grid-template-columns:repeat(2,1fr) !important; }
      .landing-hero-btns { flex-direction:column; align-items:stretch; }
      .landing-hero-btns button { width:100% !important; }

      /* Two col grids become 1 col */
      .two-col { grid-template-columns:1fr !important; }

      /* Notif container position */
      .notif { top:auto; bottom:80px; right:0.5rem; left:0.5rem; max-width:100%; }
      .notif-item { font-size:13px; }

      /* Tab buttons wrap */
      .tab-wrap { flex-wrap:wrap !important; gap:6px !important; }
      .tab-btn { font-size:12px !important; padding:6px 10px !important; }

      /* Artist card actions wrap */
      .card-actions { flex-wrap:wrap !important; gap:6px !important; }
      .card-actions button { font-size:11px !important; padding:4px 8px !important; }

      /* Calendar grid */
      .cal-day { width:32px !important; height:32px !important; font-size:11px !important; }

      /* Form grids */
      .form-grid-2 { grid-template-columns:1fr !important; }

      /* Industry checkbox tiles smaller */
      #pIndustriesBox label { font-size:11px !important; padding:5px 8px !important; }

      /* Buttons full width in forms */
      .btn-full-mobile { width:100% !important; }

      /* Sidebar logout button */
      .sidebar-logout { position:relative !important; margin-top:0 !important; }

      /* Reset password modal */
      #resetPwdModal .modal { width:96% !important; }

      /* Admin artist list actions wrap */
      .artist-list-actions { flex-direction:column !important; align-items:flex-start !important; gap:6px !important; }
    }

    @media (max-width: 480px) {
      /* Extra small phones */
      .cal-day { width:28px !important; height:28px !important; font-size:10px !important; }
      .modal { padding:1.2rem !important; }
      #pageContent { padding:0.75rem !important; }
      .bottom-nav-item span { display:none; }
      .bottom-nav-item { padding:8px 4px; }
      .bottom-nav-item i { font-size:20px; margin-bottom:0; }
      /* Stats 2 col on very small */
      .stats-grid { grid-template-columns:repeat(2,1fr) !important; gap:0.5rem !important; }
      /* Topbar title shorter */
      #pageTitle { max-width:130px !important; font-size:0.85rem !important; }
    }

    /* Universal mobile helpers applied via JS */
    @media (max-width: 768px) {
      /* Landing nav compact on mobile */
      .nav-tagline { display: none !important; }
      .landing-nav-inner { padding: 0.45rem 0.8rem !important; min-height: 48px !important; }
      .nav-emoji { font-size: 1.25rem !important; }
      .nav-logo-text { font-size: 1rem !important; }
      .landing-nav-btns { gap: 6px !important; }
      .landing-nav-btns .btn-outline { padding: 6px 12px !important; font-size: 13px !important; }
      .landing-nav-btns .btn-primary { padding: 6px 12px !important; font-size: 13px !important; }
      /* All inline grid 2-col become 1-col */
      [style*="grid-template-columns:1fr 1fr"],
      [style*="grid-template-columns: 1fr 1fr"] { grid-template-columns: 1fr !important; }
      /* All repeat 3/4 grids become 2-col */
      [style*="repeat(3,1fr)"],
      [style*="repeat(4,1fr)"] { grid-template-columns: repeat(2,1fr) !important; }
      /* Auto-fit min 280px reduce to min 140px */
      [style*="minmax(280px"] { grid-template-columns: repeat(auto-fill,minmax(140px,1fr)) !important; }
      [style*="minmax(180px"] { grid-template-columns: repeat(2,1fr) !important; }
      /* Bma card padding reduce */
      .ah-card { overflow: visible !important; }
      /* Prevent horizontal overflow */
      #pageContent > * { max-width: 100%; overflow-x: hidden; }
      /* Full width buttons on mobile inside cards */
      .ah-card button.btn-primary,
      .ah-card button.btn-gold { min-width: 0; }
      /* Flex items wrap on mobile */
      [style*="display:flex"][style*="gap"] { flex-wrap: wrap; }
    }
  </style>
</head>
<body>

<!-- Loading Screen -->
<div id="loading">
  <div style="text-align:center">
    <div style="font-size:3rem; margin-bottom:1rem">🎬</div>
    <h2 style="background:linear-gradient(135deg,#f97316,#fbbf24);-webkit-background-clip:text;-webkit-text-fill-color:transparent;font-size:1.8rem;font-weight:800;margin:0">ArtistHub</h2>
    <p style="color:#065f46; margin-top:8px">India's Premier Artist Booking Platform</p>
    <div style="width:200px; height:3px; background:rgba(251,191,36,0.15); border-radius:2px; margin:1.5rem auto; overflow:hidden">
      <div style="height:100%; width:60%; background:linear-gradient(90deg,#f97316,#fbbf24); border-radius:2px; animation:load 1s infinite alternate"></div>
    </div>
  </div>
  <style>@keyframes load{from{transform:translateX(-100%)}to{transform:translateX(200%)}}</style>
</div>

<!-- Notification Container -->
<div class="notif" id="notifContainer"></div>

<!-- ========== LANDING PAGE ========== -->
<div id="landingPage" class="app">
  <nav class="landing-nav">
    <div class="landing-nav-inner">
      <div class="landing-nav-brand">
        <span class="nav-emoji">🎭</span>
        <div>
          <span class="nav-logo-text">ArtistHub</span>
          <div class="nav-tagline">INDIA'S PREMIER ARTIST PLATFORM</div>
        </div>
      </div>
      <div class="landing-nav-btns">
        <button class="btn-outline" onclick="showLogin()">Login</button>
        <button class="btn-primary" onclick="showRegister()">Get Started</button>
      </div>
    </div>
  </nav>

  <!-- Hero -->
  <div class="hero-gradient" style="padding:5rem 1.5rem 3rem; text-align:center; position:relative; overflow:hidden">
    <div style="position:absolute; inset:0; background:radial-gradient(ellipse at 30% 30%, rgba(249,115,22,0.12) 0%, transparent 60%), radial-gradient(ellipse at 70% 80%, rgba(251,191,36,0.08) 0%, transparent 55%); pointer-events:none"></div>
    <div style="position:absolute; top:0; left:0; right:0; height:1px; background:linear-gradient(90deg, transparent, rgba(251,191,36,0.4), transparent)"></div>
    <div style="max-width:900px; margin:0 auto; position:relative; z-index:1">
      <div style="display:inline-block; background:rgba(124,58,237,0.15); border:1px solid rgba(124,58,237,0.4); border-radius:20px; padding:6px 20px; font-size:13px; color:#a78bfa; margin-bottom:1.5rem; font-weight:600">
        🌟 Connecting Artists with Event Organizers Across India
      </div>
      <h1 style="font-size:clamp(2.5rem,5vw,4rem); font-weight:900; line-height:1.1; margin:0 0 1.5rem; color:#e2e8f0">
        Book <span style="background:linear-gradient(135deg,#7c3aed,#06b6d4); -webkit-background-clip:text; -webkit-text-fill-color:transparent">Talented Artists</span><br>
        For Your <span style="background:linear-gradient(135deg,#06b6d4,#a78bfa); -webkit-background-clip:text; -webkit-text-fill-color:transparent">Dream Event</span>
      </h1>
      <p style="font-size:1.15rem; color:#94a3b8; max-width:600px; margin:0 auto 2.5rem; line-height:1.8">
        From Bollywood actors to Marathi theater artists, find and book verified performers for your corporate events, weddings, concerts & more.
      </p>
      <div style="display:flex; gap:1rem; justify-content:center; flex-wrap:wrap" class="landing-hero-btns">
        <button class="btn-gold" style="padding:14px 36px; font-size:1rem" onclick="showRegister('organizer')">
          <i class="fas fa-calendar-plus mr-2"></i>Book an Artist
        </button>
        <button class="btn-outline" style="padding:14px 36px; font-size:1rem" onclick="showRegister('artist')">
          <i class="fas fa-star mr-2"></i>Join as Artist
        </button>
      </div>
    </div>
  </div>

  <!-- Stats Bar -->
  <div style="background:linear-gradient(135deg,rgba(124,58,237,0.08),rgba(6,182,212,0.05)); border-top:1px solid rgba(124,58,237,0.15); border-bottom:1px solid rgba(124,58,237,0.15); padding:1.4rem 1rem">
    <div style="max-width:1000px; margin:0 auto; display:grid; grid-template-columns:repeat(4,1fr); gap:0.8rem; text-align:center" class="landing-stats">
      <div><div style="font-size:2.2rem; font-weight:900; background:linear-gradient(135deg,#7c3aed,#06b6d4);-webkit-background-clip:text;-webkit-text-fill-color:transparent">500+</div><div style="color:#94a3b8; font-size:13px; font-weight:600; margin-top:2px">Verified Artists</div></div>
      <div><div style="font-size:2.2rem; font-weight:900; background:linear-gradient(135deg,#06b6d4,#a78bfa);-webkit-background-clip:text;-webkit-text-fill-color:transparent">1200+</div><div style="color:#94a3b8; font-size:13px; font-weight:600; margin-top:2px">Events Booked</div></div>
      <div><div style="font-size:2.2rem; font-weight:900; background:linear-gradient(135deg,#a78bfa,#7c3aed);-webkit-background-clip:text;-webkit-text-fill-color:transparent">₹5Cr+</div><div style="color:#94a3b8; font-size:13px; font-weight:600; margin-top:2px">Payments Processed</div></div>
      <div><div style="font-size:2.2rem; font-weight:900; background:linear-gradient(135deg,#06b6d4,#7c3aed);-webkit-background-clip:text;-webkit-text-fill-color:transparent">15+</div><div style="color:#94a3b8; font-size:13px; font-weight:600; margin-top:2px">Industries Covered</div></div>
    </div>
  </div>

  <!-- Features -->
  <div style="max-width:1200px; margin:0 auto; padding:5rem 1.5rem">
    <h2 style="text-align:center; font-size:2rem; font-weight:900; margin-bottom:3rem; color:#ecfdf5">How It <span style="background:linear-gradient(135deg,#059669,#f59e0b);-webkit-background-clip:text;-webkit-text-fill-color:transparent">Works</span></h2>
    <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(260px,1fr)); gap:1.5rem">
      <div class="feature-card">
        <div style="font-size:3rem; margin-bottom:1rem">🎨</div>
        <h3 style="font-size:1.2rem; font-weight:700; margin-bottom:0.5rem; color:#34d399">Artist Registration</h3>
        <p style="color:#4b7c6a; font-size:14px; line-height:1.6">Artists register, upload their portfolio, set availability & rates. Admin reviews and approves profiles.</p>
      </div>
      <div class="feature-card">
        <div style="font-size:3rem; margin-bottom:1rem">🔍</div>
        <h3 style="font-size:1.2rem; font-weight:700; margin-bottom:0.5rem; color:#f59e0b">Smart Discovery</h3>
        <p style="color:#4b7c6a; font-size:14px; line-height:1.6">Organizers search artists by category, date, budget & location. Our smart filters show only available artists.</p>
      </div>
      <div class="feature-card">
        <div style="font-size:3rem; margin-bottom:1rem">📩</div>
        <h3 style="font-size:1.2rem; font-weight:700; margin-bottom:0.5rem; color:#6ee7b7">Direct Booking</h3>
        <p style="color:#4b7c6a; font-size:14px; line-height:1.6">Send booking requests to multiple artists. Artists accept or decline. You pick your favorite.</p>
      </div>
      <div class="feature-card">
        <div style="font-size:3rem; margin-bottom:1rem">💰</div>
        <h3 style="font-size:1.2rem; font-weight:700; margin-bottom:0.5rem; color:#fcd34d">Secure Payment</h3>
        <p style="color:#4b7c6a; font-size:14px; line-height:1.6">Payment held by platform. 90% released to artist after event. 10% platform fee only.</p>
      </div>
    </div>
  </div>

  <!-- Artist Categories -->
  <div style="background:linear-gradient(135deg,var(--card2),var(--card)); padding:4rem 1.5rem; border-top:1px solid var(--border)">
    <div style="max-width:1200px; margin:0 auto">
      <h2 style="text-align:center; font-size:2rem; font-weight:900; margin-bottom:2rem; color:#ecfdf5">Artist <span style="background:linear-gradient(135deg,#059669,#f59e0b);-webkit-background-clip:text;-webkit-text-fill-color:transparent">Categories</span></h2>
      <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(120px,1fr)); gap:1rem; text-align:center">
        ${['🎭 Actor', '🎵 Singer', '💃 Dancer', '😄 Comedian', '🎤 Anchor', '🎸 Band', '📽️ Director', '✍️ Writer'].map(c => `
          <div style="background:rgba(5,150,105,0.08); border:1px solid rgba(5,150,105,0.25); border-radius:14px; padding:1.2rem 0.8rem; font-size:13px; font-weight:700; cursor:pointer; transition:all 0.25s; color:#ecfdf5" onmouseover="this.style.background='rgba(5,150,105,0.22)';this.style.borderColor='rgba(245,158,11,0.5)';this.style.transform='translateY(-3px)'" onmouseout="this.style.background='rgba(5,150,105,0.08)';this.style.borderColor='rgba(5,150,105,0.25)';this.style.transform='translateY(0)'">${c}</div>
        `).join('')}
      </div>
    </div>
  </div>

  <!-- CTA -->
  <div style="padding:5rem 1.5rem; text-align:center; background:linear-gradient(135deg, rgba(5,150,105,0.10), rgba(245,158,11,0.06), rgba(5,150,105,0.08));">
    <h2 style="font-size:2.5rem; font-weight:900; margin-bottom:1rem; color:#ecfdf5">Ready to Get Started?</h2>
    <p style="color:#059669; margin-bottom:2rem; font-size:1.1rem">Join thousands of artists and event organizers across India</p>
    <button class="btn-gold" style="padding:16px 40px; font-size:1.1rem" onclick="showRegister()">Create Free Account</button>
  </div>

  <!-- Footer -->
  <footer style="background:linear-gradient(135deg,#020d07,#030712); border-top:1px solid rgba(5,150,105,0.18); padding:2.5rem 1.5rem; text-align:center">
    <div style="font-size:1.3rem; font-weight:900; background:linear-gradient(135deg,#059669,#f59e0b);-webkit-background-clip:text;-webkit-text-fill-color:transparent; margin-bottom:0.5rem">🎭 ArtistHub</div>
    <p style="color:#374151; font-size:13px">© 2025 ArtistHub. All rights reserved. | India's Premier Artist Booking Platform</p>
  </footer>
</div>

<!-- ========== MAIN APP (after login) ========== -->
<div id="mainApp" class="app">
  <!-- Sidebar Overlay (mobile) -->
  <div class="sidebar-overlay" id="sidebarOverlay" onclick="closeSidebar()"></div>

  <!-- Sidebar -->
  <div class="sidebar" id="sidebar">
    <div style="padding:1.1rem 1.4rem; border-bottom:1px solid rgba(124,58,237,0.18); background:linear-gradient(135deg,rgba(124,58,237,0.12),transparent); display:flex; align-items:center; justify-content:space-between">
      <div style="display:flex; align-items:center; gap:10px">
        <span style="font-size:1.4rem">🎬</span>
        <span style="font-weight:900; background:linear-gradient(135deg,#7c3aed,#06b6d4);-webkit-background-clip:text;-webkit-text-fill-color:transparent; font-size:1rem">ArtistHub</span>
      </div>
      <button onclick="closeSidebar()" style="background:none;border:none;color:#64748b;font-size:1.2rem;cursor:pointer;padding:4px;display:none" id="sidebarCloseBtn">✕</button>
    </div>
    <div id="sidebarUserInfo" style="padding:0.8rem 1.5rem; font-size:12px; color:#64748b; border-bottom:1px solid rgba(255,255,255,0.05)"></div>
    <nav style="padding:0.8rem; padding-bottom:16px" id="sidebarNav"></nav>
    <div style="padding:1rem; background:var(--card);" class="sidebar-logout">
      <button onclick="logout()" style="width:100%; background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.3); color:#f87171; padding:10px 14px; border-radius:8px; cursor:pointer; font-weight:700; font-family:inherit; font-size:14px; display:flex; align-items:center; justify-content:center; gap:8px; transition:all 0.2s" onmouseover="this.style.background='rgba(239,68,68,0.2)'" onmouseout="this.style.background='rgba(239,68,68,0.12)'">
        <i class="fas fa-sign-out-alt"></i> Logout
      </button>
    </div>
  </div>

  <!-- Main Content -->
  <div class="main-content">
    <!-- Top Bar -->
    <div style="background:rgba(13,13,26,0.97); backdrop-filter:blur(12px); border-bottom:1px solid rgba(124,58,237,0.18); padding:0.7rem 1rem; display:flex; align-items:center; justify-content:space-between; position:sticky; top:0; z-index:50; box-shadow:0 2px 20px rgba(0,0,0,0.4);">
      <div style="display:flex; align-items:center; gap:10px">
        <button onclick="toggleSidebar()" style="background:rgba(124,58,237,0.12); border:1px solid rgba(124,58,237,0.3); color:#a78bfa; font-size:1.1rem; cursor:pointer; width:36px; height:36px; border-radius:8px; display:flex; align-items:center; justify-content:center; flex-shrink:0" id="menuBtn"><i class="fas fa-bars"></i></button>
        <div id="pageTitle" style="font-size:1rem; font-weight:800; color:#e2e8f0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:160px"></div>
      </div>
      <div style="display:flex; align-items:center; gap:8px">
        <div style="position:relative">
          <button onclick="toggleNotifications()" style="background:rgba(124,58,237,0.12); border:1px solid rgba(124,58,237,0.3); color:#a78bfa; width:36px; height:36px; border-radius:8px; cursor:pointer; position:relative; display:flex; align-items:center; justify-content:center">
            <i class="fas fa-bell" style="font-size:14px"></i>
            <span id="notifBadge" style="display:none; position:absolute; top:-4px; right:-4px; background:#ef4444; color:white; font-size:9px; width:16px; height:16px; border-radius:50%; align-items:center; justify-content:center"></span>
          </button>
          <div id="notifDropdown" style="display:none; position:fixed; right:8px; top:56px; width:min(320px, calc(100vw - 16px)); background:var(--card2); border:1px solid rgba(124,58,237,0.25); border-radius:14px; overflow:hidden; z-index:300; box-shadow:0 10px 40px rgba(0,0,0,0.5);">
            <div style="padding:12px 16px; border-bottom:1px solid rgba(124,58,237,0.12); font-weight:700; color:#fbbf24; display:flex; justify-content:space-between; align-items:center">
              <span style="color:#a78bfa">🔔 Notifications</span>
              <button onclick="toggleNotifications()" style="background:none;border:none;color:#64748b;cursor:pointer;font-size:1rem">✕</button>
            </div>
            <div id="notifList" style="max-height:60vh; overflow-y:auto; padding:8px"></div>
          </div>
        </div>
        <div id="topbarUser" style="font-size:12px; color:#a78bfa; max-width:80px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; display:none"></div>
        <button onclick="logout()" title="Logout" style="background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.3); color:#f87171; width:36px; height:36px; border-radius:8px; cursor:pointer; display:flex; align-items:center; justify-content:center; font-size:14px; flex-shrink:0" onmouseover="this.style.background='rgba(239,68,68,0.25)'" onmouseout="this.style.background='rgba(239,68,68,0.12)'" id="topbarLogoutBtn">
          <i class="fas fa-sign-out-alt"></i>
        </button>
      </div>
    </div>
    <!-- Page Content -->
    <div id="pageContent" style="padding:1.5rem" class="fade-in"></div>
  </div>

  <!-- Bottom Navigation Bar (mobile) -->
  <div class="bottom-nav" id="bottomNav"></div>
</div>

<!-- ========== AUTH MODALS ========== -->
<div id="loginModal" style="display:none" class="modal-backdrop">
  <div class="modal">
    <div style="text-align:center; margin-bottom:1.5rem">
      <span style="font-size:2.5rem">🎬</span>
      <h2 style="font-weight:900; background:linear-gradient(135deg,#059669,#f59e0b);-webkit-background-clip:text;-webkit-text-fill-color:transparent; margin:0.5rem 0 0; font-size:1.6rem">Welcome Back</h2>
      <p style="color:#94a3b8; font-size:14px">Sign in to ArtistHub</p>
    </div>
    <div style="margin-bottom:1rem">
      <label style="font-size:13px; color:#94a3b8; display:block; margin-bottom:6px">Email Address</label>
      <input type="email" id="loginEmail" class="ah-input" placeholder="your@email.com">
    </div>
    <div style="margin-bottom:1.5rem">
      <label style="font-size:13px; color:#94a3b8; display:block; margin-bottom:6px">Password</label>
      <input type="password" id="loginPassword" class="ah-input" placeholder="••••••••" onkeydown="if(event.key==='Enter')doLogin()">
    </div>
    <button class="btn-primary" style="width:100%; padding:12px" onclick="doLogin()">
      <i class="fas fa-sign-in-alt mr-2"></i>Login
    </button>
    <div style="text-align:center; margin-top:1rem; font-size:14px; color:#34d399">
      Don't have an account? <a href="#" onclick="showRegister()" style="color:#f59e0b; font-weight:600">Register here</a>
    </div>
    <div style="margin-top:1rem; padding:12px; background:rgba(5,150,105,0.1); border:1px solid rgba(5,150,105,0.28); border-radius:10px; font-size:12px; color:#34d399">
      <strong style="color:#f59e0b">Demo Credentials:</strong><br>
      Admin: admin@artisthub.in / Admin@123<br>
      Organizer: event.organizer@example.com / Organizer@123<br>
      Artist: arun.kadam@example.com / Artist@123<br>
      <span style="color:#059669">Or register as Artist/Organizer</span>
    </div>
    <button onclick="closeModal('loginModal')" style="position:absolute; top:1rem; right:1rem; background:none; border:none; color:#64748b; font-size:1.2rem; cursor:pointer">✕</button>
  </div>
</div>

<div id="registerModal" style="display:none" class="modal-backdrop">
  <div class="modal">
    <div style="text-align:center; margin-bottom:1.5rem">
      <span style="font-size:2.5rem">🎭</span>
      <h2 style="font-weight:900; background:linear-gradient(135deg,#059669,#f59e0b);-webkit-background-clip:text;-webkit-text-fill-color:transparent; margin:0.5rem 0 0; font-size:1.6rem">Create Account</h2>
    </div>
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:1rem">
      <button id="roleArtist" class="tab-btn" onclick="selectRole('artist')">🎭 Artist</button>
      <button id="roleOrganizer" class="tab-btn active" onclick="selectRole('organizer')">🎪 Organizer</button>
    </div>
    <div id="registerRoleNote" style="background:rgba(5,150,105,0.1); border:1px solid rgba(5,150,105,0.28); border-radius:10px; padding:10px; font-size:12px; color:#34d399; margin-bottom:1rem; font-weight:500">
      As an organizer, you can create events and book artists.
    </div>
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:10px">
      <div>
        <label style="font-size:13px; color:#94a3b8; display:block; margin-bottom:6px">Full Name</label>
        <input type="text" id="regName" class="ah-input" placeholder="Your full name">
      </div>
      <div>
        <label style="font-size:13px; color:#94a3b8; display:block; margin-bottom:6px">Phone</label>
        <input type="text" id="regPhone" class="ah-input" placeholder="9876543210">
      </div>
    </div>
    <div style="margin-bottom:10px">
      <label style="font-size:13px; color:#94a3b8; display:block; margin-bottom:6px">Email</label>
      <input type="email" id="regEmail" class="ah-input" placeholder="your@email.com">
    </div>
    <div style="margin-bottom:1rem">
      <label style="font-size:13px; color:#94a3b8; display:block; margin-bottom:6px">Password (min 6 chars)</label>
      <input type="password" id="regPassword" class="ah-input" placeholder="••••••••">
    </div>
    <div style="margin-bottom:1.5rem">
      <label style="font-size:13px; color:#6ee7b7; display:block; margin-bottom:6px"><i class="fas fa-share-alt mr-1" style="color:#059669"></i>Referral Code <span style="color:#64748b;font-size:11px">(optional)</span></label>
      <input type="text" id="refCodeInput" class="ah-input" placeholder="AHXXXXXX (जर कोणी refer केले असेल)" style="text-transform:uppercase" oninput="this.value=this.value.toUpperCase()">
    </div>
    <button class="btn-primary" style="width:100%; padding:12px" onclick="doRegister()">
      <i class="fas fa-user-plus mr-2"></i>Create Account
    </button>
    <div style="text-align:center; margin-top:1rem; font-size:14px; color:#34d399">
      Already have account? <a href="#" onclick="showLogin()" style="color:#f59e0b; font-weight:600">Login here</a>
    </div>
    <button onclick="closeModal('registerModal')" style="position:absolute; top:1rem; right:1rem; background:none; border:none; color:#64748b; font-size:1.2rem; cursor:pointer">✕</button>
  </div>
</div>

<script src="/static/app.js"></script>
</body>
</html>`
}

export default app
