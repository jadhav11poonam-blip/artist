// ===========================
// ArtistHub - Frontend App
// ===========================

const API = '';
let currentUser = null;
let selectedRole = 'organizer';

// ---- API Helper ----
async function api(method, url, data = null) {
  const token = localStorage.getItem('ah_token');
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }
  };
  if (data) opts.body = JSON.stringify(data);
  try {
    const res = await fetch(API + url, opts);
    return await res.json();
  } catch (e) {
    return { error: 'Network error: ' + e.message };
  }
}

// ---- Notifications ----
function notify(msg, type = 'success') {
  const colors = { success: '#10b981', error: '#ef4444', info: '#3b82f6', warning: '#f59e0b' };
  const icons = { success: 'fa-check-circle', error: 'fa-times-circle', info: 'fa-info-circle', warning: 'fa-exclamation-triangle' };
  const c = document.getElementById('notifContainer');
  const d = document.createElement('div');
  d.className = 'notif-item';
  d.style.cssText = `background:rgba(15,15,26,0.98); border-left:4px solid ${colors[type]}; color:#e2e8f0;`;
  d.innerHTML = `<i class="fas ${icons[type]} mr-2" style="color:${colors[type]}"></i>${msg}`;
  c.appendChild(d);
  setTimeout(() => d.remove(), 4000);
}

// ---- Modal helpers ----
function closeModal(id) { document.getElementById(id).style.display = 'none'; }
function showLogin() {
  closeModal('registerModal');
  document.getElementById('loginModal').style.display = 'flex';
}
function showRegister(role) {
  closeModal('loginModal');
  document.getElementById('registerModal').style.display = 'flex';
  if (role) selectRole(role);
  // Auto-fill referral code from URL if present
  const urlRef = new URLSearchParams(window.location.search).get('ref');
  if (urlRef) {
    const inp = document.getElementById('refCodeInput');
    if (inp) { inp.value = urlRef.toUpperCase(); inp.style.borderColor = 'rgba(249,115,22,0.6)'; }
  }
}
function selectRole(role) {
  selectedRole = role;
  document.getElementById('roleArtist').classList.toggle('active', role === 'artist');
  document.getElementById('roleOrganizer').classList.toggle('active', role === 'organizer');
  document.getElementById('registerRoleNote').innerHTML = role === 'artist'
    ? 'As an artist, your profile will be reviewed by admin before going live.'
    : 'As an organizer, you can create events and book artists.';
}

// ---- Auth ----
async function doLogin() {
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  if (!email || !password) return notify('Enter email and password', 'error');
  const res = await api('POST', '/api/auth/login', { email, password });
  if (res.error) return notify(res.error, 'error');
  localStorage.setItem('ah_token', res.token);
  localStorage.setItem('ah_user', JSON.stringify(res.user));
  currentUser = res.user;
  closeModal('loginModal');
  notify('Welcome back, ' + res.user.name + '!');
  initApp();
}

async function doRegister() {
  const name = document.getElementById('regName').value.trim();
  const email = document.getElementById('regEmail').value.trim();
  const phone = document.getElementById('regPhone').value.trim();
  const password = document.getElementById('regPassword').value;
  if (!name || !email || !password) return notify('All fields required', 'error');

  // Read referral code from URL or input
  const urlRef = new URLSearchParams(window.location.search).get('ref') || '';
  const inputRef = document.getElementById('refCodeInput') ? document.getElementById('refCodeInput').value.trim() : '';
  const referral_code = (inputRef || urlRef).toUpperCase();

  const res = await api('POST', '/api/auth/register', { name, email, phone, password, role: selectedRole, referral_code: referral_code || undefined });
  if (res.error) return notify(res.error, 'error');
  localStorage.setItem('ah_token', res.token);
  localStorage.setItem('ah_user', JSON.stringify(res.user));
  currentUser = res.user;
  closeModal('registerModal');
  notify(res.message || 'Registered successfully!');
  initApp();
}

function logout() {
  localStorage.removeItem('ah_token');
  localStorage.removeItem('ah_user');
  currentUser = null;
  showApp('landingPage');
  notify('Logged out successfully', 'info');
}

// ---- App Routing ----
function showApp(id) {
  ['landingPage', 'mainApp'].forEach(a => {
    const el = document.getElementById(a);
    el.classList.remove('active');
    el.style.display = 'none';
  });
  const el = document.getElementById(id);
  el.classList.add('active');
  el.style.display = 'block';
  // Reset scroll to top
  window.scrollTo(0, 0);
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
  // Ensure body can scroll
  document.body.style.overflow = 'auto';
  document.documentElement.style.overflow = 'auto';
}

function initApp() {
  if (!currentUser) { showApp('landingPage'); return; }
  showApp('mainApp');
  setupSidebar();
  loadNotifications();
  if (currentUser.role === 'super_admin') renderAdminDashboard();
  else if (currentUser.role === 'artist') renderArtistDashboard();
  else renderOrganizerDashboard();
}

// ---- Sidebar ----
function setupSidebar() {
  const user = currentUser;
  document.getElementById('sidebarUserInfo').innerHTML = `
    <div style="color:#34d399;font-weight:700;font-size:13px">${user.name}</div>
    <div style="color:#92400e;text-transform:capitalize;font-size:11px">${user.role.replace('_',' ')}</div>
  `;
  document.getElementById('topbarUser').innerHTML = `<span style="color:#f97316;font-size:12px">${user.name.split(' ')[0]}</span>`;

  const navItems = {
    super_admin: [
      { icon: 'fa-tachometer-alt', label: 'Dashboard', fn: 'renderAdminDashboard' },
      { icon: 'fa-user-check', label: 'Approvals', fn: 'renderArtistApprovals' },
      { icon: 'fa-users', label: 'All Artists', fn: 'renderAllArtists' },
      { icon: 'fa-calendar-alt', label: 'All Events', fn: 'renderAdminEvents' },
      { icon: 'fa-money-bill-wave', label: 'Payments', fn: 'renderAdminPayments' },
      { icon: 'fa-share-alt', label: 'Referrals', fn: 'renderAdminReferrals' },
      { icon: 'fa-user-friends', label: 'Users', fn: 'renderAdminUsers' },
    ],
    artist: [
      { icon: 'fa-tachometer-alt', label: 'Dashboard', fn: 'renderArtistDashboard' },
      { icon: 'fa-user-circle', label: 'My Profile', fn: 'renderArtistProfile' },
      { icon: 'fa-film', label: 'My Works', fn: 'renderArtistWorks' },
      { icon: 'fa-calendar-check', label: 'Availability', fn: 'renderArtistCalendar' },
      { icon: 'fa-tags', label: 'My Rates', fn: 'renderArtistRates' },
      { icon: 'fa-handshake', label: 'Bookings', fn: 'renderArtistBookings' },
      { icon: 'fa-rupee-sign', label: 'Payments', fn: 'renderArtistPayments' },
      { icon: 'fa-share-alt', label: 'Refer & Earn', fn: 'renderArtistReferral' },
    ],
    organizer: [
      { icon: 'fa-tachometer-alt', label: 'Dashboard', fn: 'renderOrganizerDashboard' },
      { icon: 'fa-plus-circle', label: 'Create Event', fn: 'renderCreateEvent' },
      { icon: 'fa-calendar-alt', label: 'My Events', fn: 'renderMyEvents' },
      { icon: 'fa-search', label: 'Find Artists', fn: 'renderFindArtists' },
      { icon: 'fa-rupee-sign', label: 'Payments', fn: 'renderOrgPayments' },
    ]
  };

  const items = navItems[user.role] || [];

  // Sidebar nav items
  document.getElementById('sidebarNav').innerHTML = items.map((item, idx) => `
    <div class="nav-item" id="navItem_${idx}" onclick="window['${item.fn}'](); setActiveNav(this); if(isMobile())closeSidebar();"
      style="display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:8px;cursor:pointer;margin-bottom:4px;color:#94a3b8;transition:all 0.2s;font-size:14px;font-weight:500">
      <i class="fas ${item.icon}" style="width:18px;text-align:center;flex-shrink:0"></i>
      <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${item.label}</span>
    </div>
  `).join('');

  // Bottom nav bar (mobile) - show first 5 items
  const bottomItems = items.slice(0, 5);
  const bottomNav = document.getElementById('bottomNav');
  if (bottomNav) {
    bottomNav.innerHTML = bottomItems.map((item, idx) => `
      <button class="bottom-nav-item" id="bnav_${idx}" onclick="window['${item.fn}'](); setBottomNav(${idx});">
        <i class="fas ${item.icon}"></i>
        <span>${item.label}</span>
      </button>
    `).join('') + `
      <button class="bottom-nav-item" onclick="toggleSidebar()">
        <i class="fas fa-ellipsis-h"></i>
        <span>More</span>
      </button>
    `;
  }
}

function setActiveNav(el) {
  document.querySelectorAll('.nav-item').forEach(n => {
    n.classList.remove('active-nav');
    n.style.background = 'transparent';
    n.style.color = '#94a3b8';
  });
  el.classList.add('active-nav');
  el.style.background = 'rgba(5,150,105,0.18)';
  el.style.color = '#34d399';
}

function setBottomNav(idx) {
  document.querySelectorAll('.bottom-nav-item').forEach((b, i) => {
    b.classList.toggle('active', i === idx);
  });
}

function setPage(title) {
  document.getElementById('pageTitle').textContent = title;
  document.getElementById('pageContent').classList.remove('fade-in');
  void document.getElementById('pageContent').offsetWidth;
  document.getElementById('pageContent').classList.add('fade-in');
  // Scroll to top of page when navigating
  window.scrollTo({ top: 0, behavior: 'smooth' });
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
  // Ensure overflow is allowed
  document.body.style.overflow = 'auto';
  document.documentElement.style.overflow = 'auto';
}

function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  const closeBtn = document.getElementById('sidebarCloseBtn');
  const isOpen = sidebar.classList.contains('open');
  if (isOpen) {
    sidebar.classList.remove('open');
    overlay && overlay.classList.remove('active');
    if (closeBtn) closeBtn.style.display = 'none';
  } else {
    sidebar.classList.add('open');
    overlay && overlay.classList.add('active');
    if (closeBtn) closeBtn.style.display = 'flex';
  }
}

function closeSidebar() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  const closeBtn = document.getElementById('sidebarCloseBtn');
  sidebar.classList.remove('open');
  overlay && overlay.classList.remove('active');
  if (closeBtn) closeBtn.style.display = 'none';
}

function isMobile() { return window.innerWidth <= 768; }

// ---- Notifications ----
async function loadNotifications() {
  const res = await api('GET', '/api/notifications');
  if (res.notifications) {
    const unread = res.notifications.filter(n => !n.is_read).length;
    const badge = document.getElementById('notifBadge');
    if (unread > 0) { badge.style.display = 'flex'; badge.textContent = unread; }
    const list = document.getElementById('notifList');
    if (res.notifications.length === 0) {
      list.innerHTML = '<div style="padding:16px;text-align:center;color:#64748b;font-size:13px">No notifications</div>';
    } else {
      list.innerHTML = res.notifications.slice(0, 10).map(n => `
        <div style="padding:10px 12px;border-radius:8px;margin-bottom:4px;background:${n.is_read ? 'transparent' : 'rgba(124,58,237,0.08)'};border-left:3px solid ${n.type==='success'?'#10b981':n.type==='warning'?'#f59e0b':'#3b82f6'}">
          <div style="font-size:13px;font-weight:600;color:#e2e8f0">${n.title}</div>
          <div style="font-size:12px;color:#64748b;margin-top:2px">${n.message.substring(0,80)}...</div>
          <div style="font-size:11px;color:#475569;margin-top:4px">${new Date(n.created_at).toLocaleDateString()}</div>
        </div>
      `).join('');
    }
  }
}

function toggleNotifications() {
  const d = document.getElementById('notifDropdown');
  d.style.display = d.style.display === 'none' ? 'block' : 'none';
  if (d.style.display === 'block') loadNotifications();
}

// Close dropdown when clicking outside
document.addEventListener('click', e => {
  const dd = document.getElementById('notifDropdown');
  if (dd && !dd.contains(e.target) && !e.target.closest('button[onclick*="toggleNotif"]')) {
    dd.style.display = 'none';
  }
});

// ============================
// ADMIN DASHBOARD
// ============================
async function renderAdminDashboard() {
  setPage('Admin Dashboard');
  document.getElementById('pageContent').innerHTML = '<div style="text-align:center;padding:3rem"><i class="fas fa-spinner fa-spin" style="font-size:2rem;color:#7c3aed"></i></div>';
  const res = await api('GET', '/api/admin/dashboard');
  if (res.error) { document.getElementById('pageContent').innerHTML = `<div style="color:#ef4444">${res.error}</div>`; return; }
  const s = res.stats;
  document.getElementById('pageContent').innerHTML = `
    <div class="stats-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:0.75rem;margin-bottom:1.5rem">
      ${statCard('Approved Artists', s.total_artists, 'fa-star', '#f59e0b')}
      ${statCard('Pending Approval', s.pending_artists, 'fa-clock', '#ef4444', 'renderArtistApprovals')}
      ${statCard('Organizers', s.total_organizers, 'fa-users', '#3b82f6')}
      ${statCard('Total Events', s.total_events, 'fa-calendar', '#10b981')}
      ${statCard('Bookings', s.confirmed_bookings, 'fa-handshake', '#a78bfa')}
      ${statCard('Revenue', '₹' + fmtNum(s.platform_revenue), 'fa-rupee-sign', '#f43f5e')}
    </div>
    <div class="two-col" style="display:grid;grid-template-columns:1fr 1fr;gap:1.5rem">
      <div class="ah-card" style="padding:1.5rem">
        <h3 style="font-size:1rem;font-weight:700;margin-bottom:1rem;color:#f59e0b"><i class="fas fa-clock mr-2"></i>Pending Artist Approvals (${res.recent_pending_artists?.length || 0})</h3>
        ${(res.recent_pending_artists || []).length === 0 ? '<div style="color:#64748b;text-align:center;padding:1rem">All caught up! ✅</div>' :
          (res.recent_pending_artists || []).map(a => `
          <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid rgba(255,255,255,0.05)">
            <div>
              <div style="font-weight:600;font-size:14px">${a.name}</div>
              <div style="font-size:12px;color:#64748b">${a.email} · ${a.category || 'N/A'}</div>
            </div>
            <div style="display:flex;gap:6px">
              <button class="btn-success" style="padding:4px 12px;font-size:12px" onclick="approveArtist(${a.user_id})">Approve</button>
              <button class="btn-danger" style="padding:4px 12px;font-size:12px" onclick="rejectArtist(${a.user_id})">Reject</button>
            </div>
          </div>`).join('')}
        <button class="btn-outline" style="width:100%;margin-top:1rem;font-size:13px" onclick="renderArtistApprovals()">View All Pending →</button>
      </div>
      <div class="ah-card" style="padding:1.5rem">
        <h3 style="font-size:1rem;font-weight:700;margin-bottom:1rem;color:#a78bfa"><i class="fas fa-calendar-alt mr-2"></i>Recent Events</h3>
        ${(res.recent_events || []).length === 0 ? '<div style="color:#64748b;text-align:center;padding:1rem">No events yet</div>' :
          (res.recent_events || []).map(e => `
          <div style="padding:10px 0;border-bottom:1px solid rgba(255,255,255,0.05)">
            <div style="font-weight:600;font-size:14px">${e.title}</div>
            <div style="font-size:12px;color:#64748b">${e.organizer_name} · ${e.event_date} · <span class="badge badge-${e.status==='confirmed'?'approved':e.status==='open'?'pending':'approved'}">${e.status}</span></div>
          </div>`).join('')}
      </div>
    </div>
  `;
}

function statCard(label, val, icon, color, fn = '') {
  return `<div class="ah-card" style="padding:1rem 1.2rem;cursor:${fn?'pointer':'default'}" ${fn?`onclick="${fn}()"`:''}> 
    <div style="display:flex;align-items:center;gap:10px">
      <div style="width:42px;height:42px;border-radius:10px;background:${color}22;display:flex;align-items:center;justify-content:center;flex-shrink:0">
        <i class="fas ${icon}" style="color:${color};font-size:1.1rem"></i>
      </div>
      <div style="min-width:0">
        <div style="font-size:1.4rem;font-weight:800;color:${color};line-height:1.2">${val}</div>
        <div style="font-size:11px;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${label}</div>
      </div>
    </div>
  </div>`;
}

// ---- Artist Approvals ----
async function renderArtistApprovals() {
  setPage('Artist Approvals');
  document.getElementById('pageContent').innerHTML = '<div style="text-align:center;padding:3rem"><i class="fas fa-spinner fa-spin" style="font-size:2rem;color:#7c3aed"></i></div>';
  const res = await api('GET', '/api/admin/artists?status=pending');
  document.getElementById('pageContent').innerHTML = `
    <div style="margin-bottom:1.5rem;display:flex;align-items:center;justify-content:space-between">
      <h2 style="font-size:1.3rem;font-weight:700">Pending Artist Approvals <span style="color:#ef4444">(${(res.artists||[]).length})</span></h2>
    </div>
    ${(res.artists||[]).length === 0 
      ? '<div class="ah-card" style="padding:3rem;text-align:center;color:#64748b"><i class="fas fa-check-circle" style="font-size:3rem;color:#10b981;display:block;margin-bottom:1rem"></i>No pending approvals!</div>'
      : `<div style="display:grid;gap:1rem">${(res.artists||[]).map(a => artistApprovalCard(a)).join('')}</div>`
    }
  `;
}

function artistApprovalCard(a) {
  return `<div class="ah-card" style="padding:1.5rem">
    <div style="display:flex;align-items:flex-start;gap:1rem;flex-wrap:wrap">
      <div style="width:60px;height:60px;border-radius:50%;background:linear-gradient(135deg,#7c3aed,#4f46e5);display:flex;align-items:center;justify-content:center;font-size:1.5rem;flex-shrink:0">${a.name?a.name[0].toUpperCase():'A'}</div>
      <div style="flex:1;min-width:200px">
        <div style="font-size:1.1rem;font-weight:700">${a.name}</div>
        <div style="color:#64748b;font-size:13px">${a.email} · ${a.phone || 'N/A'}</div>
        <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">
          ${a.category ? `<span class="badge" style="background:rgba(124,58,237,0.2);color:#a78bfa">${a.category}</span>` : ''}
          ${a.city ? `<span class="badge" style="background:rgba(59,130,246,0.2);color:#60a5fa">${a.city}</span>` : ''}
          <span class="badge badge-pending">Pending Review</span>
        </div>
        ${a.bio ? `<div style="font-size:13px;color:#94a3b8;margin-top:8px">${a.bio.substring(0,120)}...</div>` : ''}
        <div style="font-size:12px;color:#475569;margin-top:6px">Registered: ${new Date(a.registered_at).toLocaleDateString('en-IN')}</div>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px">
        <button class="btn-success" style="padding:8px 20px" onclick="approveArtist(${a.user_id})"><i class="fas fa-check mr-1"></i>Approve</button>
        <button class="btn-danger" style="padding:8px 20px" onclick="rejectArtist(${a.user_id})"><i class="fas fa-times mr-1"></i>Reject</button>
      </div>
    </div>
  </div>`;
}

async function approveArtist(userId) {
  const res = await api('PUT', `/api/admin/artists/${userId}/approve`, { note: 'Profile approved by admin' });
  if (res.success) { notify(res.message, 'success'); renderAdminDashboard(); }
  else notify(res.error, 'error');
}

async function rejectArtist(userId) {
  const note = prompt('Reason for rejection:');
  if (note === null) return;
  const res = await api('PUT', `/api/admin/artists/${userId}/reject`, { note: note || 'Does not meet requirements' });
  if (res.success) { notify('Artist rejected', 'warning'); renderArtistApprovals(); }
  else notify(res.error, 'error');
}

// ---- All Artists (Admin) ----
async function renderAllArtists() {
  setPage('All Artists');
  document.getElementById('pageContent').innerHTML = '<div style="text-align:center;padding:3rem"><i class="fas fa-spinner fa-spin" style="font-size:2rem;color:#7c3aed"></i></div>';
  const res = await api('GET', '/api/admin/artists');
  document.getElementById('pageContent').innerHTML = `
    <div style="margin-bottom:1rem;display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <input type="text" placeholder="Search artists..." class="ah-input" style="max-width:300px" oninput="filterAdminArtists(this.value)">
      <select class="ah-input" style="max-width:160px" onchange="filterAdminArtistsByStatus(this.value)">
        <option value="">All Status</option>
        <option value="approved">Approved</option>
        <option value="pending">Pending</option>
        <option value="rejected">Rejected</option>
      </select>
    </div>
    <div style="display:grid;gap:10px" id="adminArtistList">
      ${(res.artists||[]).map(a => `
        <div class="ah-card" style="padding:0.9rem">
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">
            <div style="width:40px;height:40px;border-radius:50%;background:linear-gradient(135deg,#f97316,#fbbf24);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:15px;flex-shrink:0">${a.name?a.name[0]:''}</div>
            <div style="min-width:0;flex:1">
              <div style="font-weight:600;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${a.name} ${a.stage_name?`<span style="color:#f97316;font-size:12px">(${a.stage_name})</span>`:''}</div>
              <div style="font-size:11px;color:#64748b;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${a.email} · ${a.category||'N/A'} · ${a.city||'N/A'}</div>
            </div>
            <span class="badge badge-${a.approval_status}" style="flex-shrink:0">${a.approval_status}</span>
          </div>
          <!-- Earnings Summary Row -->
          <div id="earnings-row-${a.user_id}" style="background:rgba(16,185,129,0.06);border:1px solid rgba(16,185,129,0.15);border-radius:8px;padding:8px 10px;margin-bottom:8px;display:none">
            <div style="font-size:11px;color:#6ee7b7;font-weight:600;margin-bottom:6px"><i class="fas fa-chart-line mr-1"></i>EARNINGS BREAKDOWN</div>
            <div id="earnings-data-${a.user_id}" style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;font-size:12px">
              <div style="text-align:center"><div style="color:#64748b;font-size:10px">Direct Events</div><div style="color:#10b981;font-weight:700">Loading...</div></div>
            </div>
          </div>
          <div class="card-actions" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            ${a.is_featured ? '<span class="badge" style="background:rgba(245,158,11,0.2);color:#f59e0b"><i class="fas fa-star mr-1"></i>Featured</span>' : ''}
            ${a.approval_status==='pending' ? `<button class="btn-success" style="padding:4px 10px;font-size:11px" onclick="approveArtist(${a.user_id})"><i class="fas fa-check mr-1"></i>Approve</button>` : ''}
            <button onclick="toggleArtistEarnings(${a.user_id})" style="background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.3);color:#10b981;padding:4px 8px;border-radius:6px;cursor:pointer;font-size:11px"><i class="fas fa-rupee-sign mr-1"></i>Earnings</button>
            <button onclick="toggleFeatured(${a.user_id})" style="background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.3);color:#f59e0b;padding:4px 8px;border-radius:6px;cursor:pointer;font-size:11px">${a.is_featured?'Unfeature':'⭐ Feature'}</button>
            <button onclick="showResetPasswordModal(${a.user_id},'${(a.name||'').replace(/'/g,"\\'")} (${(a.email||'')})')" style="background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.3);color:#f87171;padding:4px 8px;border-radius:6px;cursor:pointer;font-size:11px;font-weight:600"><i class="fas fa-key mr-1"></i>Reset Pwd</button>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

// Toggle artist earnings panel
async function toggleArtistEarnings(userId) {
  const row = document.getElementById(`earnings-row-${userId}`);
  const dataDiv = document.getElementById(`earnings-data-${userId}`);
  if (!row) return;
  if (row.style.display === 'none') {
    row.style.display = 'block';
    dataDiv.innerHTML = '<div style="color:#64748b;font-size:12px;text-align:center;padding:4px"><i class="fas fa-spinner fa-spin mr-1"></i>Loading...</div>';
    const res = await api('GET', `/api/admin/artists/${userId}/earnings`);
    if (res.success) {
      const d = res.direct_earnings;
      const r = res.referral_earnings;
      dataDiv.innerHTML = `
        <div style="text-align:center;padding:4px;background:rgba(16,185,129,0.06);border-radius:6px">
          <div style="color:#64748b;font-size:10px;margin-bottom:2px">🎭 Direct Events</div>
          <div style="color:#10b981;font-weight:800;font-size:14px">₹${fmtNum(d.released)}</div>
          <div style="color:#64748b;font-size:10px">Released</div>
          ${d.pending > 0 ? `<div style="color:#f59e0b;font-size:10px;margin-top:2px">₹${fmtNum(d.pending)} pending</div>` : ''}
          <div style="color:#94a3b8;font-size:10px;margin-top:2px">${d.completed_events} events</div>
        </div>
        <div style="text-align:center;padding:4px;background:rgba(245,158,11,0.06);border-radius:6px">
          <div style="color:#64748b;font-size:10px;margin-bottom:2px">🎁 Referral</div>
          <div style="color:#f59e0b;font-weight:800;font-size:14px">₹${fmtNum(r.paid)}</div>
          <div style="color:#64748b;font-size:10px">Paid</div>
          ${r.pending > 0 ? `<div style="color:#f59e0b;font-size:10px;margin-top:2px">₹${fmtNum(r.pending)} pending</div>` : ''}
          <div style="color:#94a3b8;font-size:10px;margin-top:2px">${r.referral_count} referrals</div>
        </div>
        <div style="text-align:center;padding:4px;background:rgba(167,139,250,0.08);border-radius:6px;border:1px solid rgba(167,139,250,0.2)">
          <div style="color:#64748b;font-size:10px;margin-bottom:2px">💰 GRAND TOTAL</div>
          <div style="color:#a78bfa;font-weight:900;font-size:15px">₹${fmtNum(res.grand_total)}</div>
          <div style="color:#64748b;font-size:10px">All Time</div>
        </div>
      `;
    } else {
      dataDiv.innerHTML = '<div style="color:#ef4444;font-size:12px;text-align:center">Failed to load</div>';
    }
  } else {
    row.style.display = 'none';
  }
}

async function toggleFeatured(userId) {
  const res = await api('PUT', `/api/admin/artists/${userId}/feature`);
  if (res.success) { notify('Updated!'); renderAllArtists(); }
}

// ---- Reset Artist Password (Admin) ----
function showResetPasswordModal(userId, artistLabel) {
  // Remove old modal if exists
  const old = document.getElementById('resetPwdModal');
  if (old) old.remove();

  const modal = document.createElement('div');
  modal.id = 'resetPwdModal';
  modal.className = 'modal-backdrop';
  modal.style.display = 'flex';
  modal.innerHTML = `
    <div class="modal" style="max-width:420px">
      <div style="text-align:center;margin-bottom:1.5rem">
        <div style="font-size:2.5rem;margin-bottom:0.5rem">🔐</div>
        <h2 style="font-weight:900;background:linear-gradient(135deg,#ef4444,#f97316);-webkit-background-clip:text;-webkit-text-fill-color:transparent;margin:0;font-size:1.4rem">Reset Password</h2>
        <p style="color:#92400e;font-size:13px;margin-top:6px">Artist: <strong style="color:#34d399">${artistLabel}</strong></p>
      </div>
      <div style="background:rgba(239,68,68,0.08);border:1px solid rgba(239,68,68,0.25);border-radius:10px;padding:12px;font-size:12px;color:#fca5a5;margin-bottom:1.2rem">
        <i class="fas fa-exclamation-triangle mr-1"></i>
        हा artist चा password तुम्ही set करणार आहात. Artist ला नवीन password सांगणे आवश्यक आहे.
      </div>
      <div style="margin-bottom:1rem">
        <label style="font-size:13px;color:#94a3b8;display:block;margin-bottom:6px">New Password <span style="color:#ef4444">*</span></label>
        <input type="text" id="resetPwdInput" class="ah-input" placeholder="नवीन password टाका (min 6 chars)" autocomplete="off">
      </div>
      <div style="margin-bottom:1.5rem">
        <label style="font-size:13px;color:#94a3b8;display:block;margin-bottom:6px">Confirm Password <span style="color:#ef4444">*</span></label>
        <input type="text" id="resetPwdConfirm" class="ah-input" placeholder="Confirm password" autocomplete="off">
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <button class="btn-outline" onclick="document.getElementById('resetPwdModal').remove()">
          <i class="fas fa-times mr-1"></i>Cancel
        </button>
        <button class="btn-danger" onclick="doResetArtistPassword(${userId})" style="background:linear-gradient(135deg,#ef4444,#dc2626)">
          <i class="fas fa-key mr-1"></i>Reset Password
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  setTimeout(() => document.getElementById('resetPwdInput')?.focus(), 100);
}

async function doResetArtistPassword(userId) {
  const newPwd = document.getElementById('resetPwdInput')?.value?.trim();
  const confirmPwd = document.getElementById('resetPwdConfirm')?.value?.trim();

  if (!newPwd || newPwd.length < 6) {
    return notify('Password कमीत कमी 6 characters असणे आवश्यक आहे!', 'error');
  }
  if (newPwd !== confirmPwd) {
    return notify('दोन्ही passwords जुळत नाहीत!', 'error');
  }

  const btn = document.querySelector('#resetPwdModal .btn-danger');
  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i>Resetting...'; }

  const res = await api('PUT', `/api/admin/artists/${userId}/reset-password`, { new_password: newPwd });

  if (res.success) {
    document.getElementById('resetPwdModal')?.remove();
    notify('✅ ' + res.message, 'success');
  } else {
    notify(res.error || 'Password reset failed', 'error');
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-key mr-1"></i>Reset Password'; }
  }
}

// ---- Admin Referral Commissions ----
async function renderAdminReferrals() {
  setPage('Referral Commissions');
  document.getElementById('pageContent').innerHTML = '<div style="text-align:center;padding:3rem"><i class="fas fa-spinner fa-spin" style="font-size:2rem;color:#f97316"></i></div>';
  const res = await api('GET', '/api/admin/referrals');
  const commissions = res.commissions || [];
  const pendingAmt = res.total_pending || 0;
  const paidAmt = res.total_paid || 0;

  document.getElementById('pageContent').innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:1rem;margin-bottom:1.5rem">
      ${statCard('Total Commissions', commissions.length, 'fa-share-alt', '#f97316')}
      ${statCard('Pending Payout', '₹' + fmtNum(pendingAmt), 'fa-clock', '#fbbf24')}
      ${statCard('Total Paid', '₹' + fmtNum(paidAmt), 'fa-check-circle', '#10b981')}
    </div>
    <div style="margin-bottom:1rem;display:flex;align-items:center;justify-content:space-between">
      <h3 style="font-weight:700;color:#fef3c7"><i class="fas fa-share-alt mr-2" style="color:#f97316"></i>All Referral Commissions (2% per event)</h3>
    </div>
    <div style="display:grid;gap:10px">
      ${commissions.length === 0 ? '<div class="ah-card" style="padding:2rem;text-align:center;color:#64748b">No referral commissions yet.<br><small>Artists can refer other artists using their unique referral link.</small></div>' :
        commissions.map(r => `
          <div class="ah-card" style="padding:1rem;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
            <div>
              <div style="font-weight:700;color:#fef3c7">
                <i class="fas fa-user-plus mr-1" style="color:#f97316"></i>
                ${r.referrer_name} <span style="color:#64748b;font-size:12px">(${r.referrer_email})</span>
              </div>
              <div style="font-size:13px;color:#92400e;margin-top:4px">
                Referred: <strong style="color:#34d399">${r.referred_name}</strong> · Event: <span style="color:#94a3b8">${r.event_title || 'N/A'}</span>
              </div>
              <div style="font-size:12px;color:#64748b;margin-top:2px">
                Event Value: ₹${fmtNum(r.total_event_amount)} · Rate: ${r.commission_rate}% · Date: ${r.event_date || ''}
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:10px">
              <div style="text-align:right">
                <div style="font-size:1.3rem;font-weight:900;background:linear-gradient(135deg,#f97316,#fbbf24);-webkit-background-clip:text;-webkit-text-fill-color:transparent">₹${fmtNum(r.commission_amount)}</div>
                <span class="badge ${r.status==='paid'?'badge-approved':'badge-pending'}">${r.status}</span>
              </div>
              ${r.status === 'pending' ? `
                <button class="btn-success" style="padding:6px 14px;font-size:13px" onclick="payReferralCommission(${r.id})">
                  <i class="fas fa-paper-plane mr-1"></i>Mark Paid
                </button>` : `<i class="fas fa-check-circle" style="color:#10b981;font-size:1.5rem"></i>`}
            </div>
          </div>`).join('')}
    </div>
  `;
}

async function payReferralCommission(id) {
  const res = await api('PUT', `/api/admin/referrals/${id}/pay`);
  if (res.success) { notify('✅ ' + res.message, 'success'); renderAdminReferrals(); }
  else notify(res.error || 'Failed', 'error');
}

// ---- Artist Referral & Earn ----
async function renderArtistReferral() {
  setPage('Refer & Earn');
  document.getElementById('pageContent').innerHTML = '<div style="text-align:center;padding:3rem"><i class="fas fa-spinner fa-spin" style="font-size:2rem;color:#f97316"></i></div>';
  const res = await api('GET', '/api/artists/referral/info');
  if (res.error) return (document.getElementById('pageContent').innerHTML = '<div class="ah-card" style="padding:2rem;text-align:center;color:#ef4444">' + res.error + '</div>');

  const code = res.referral_code || '';
  const referralLink = window.location.origin + '/?ref=' + code;
  const referred = res.referred_artists || [];
  const commissions = res.commissions || [];
  const totalEarned = res.total_earned || 0;
  const totalPending = res.total_pending || 0;

  document.getElementById('pageContent').innerHTML = `
    <!-- Stats -->
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:1rem;margin-bottom:1.5rem">
      ${statCard('Artists Referred', referred.length, 'fa-user-plus', '#f97316')}
      ${statCard('Commission Earned', '₹' + fmtNum(totalEarned), 'fa-check-circle', '#10b981')}
      ${statCard('Pending Payout', '₹' + fmtNum(totalPending), 'fa-clock', '#fbbf24')}
      ${statCard('Commission Rate', '2% per event', 'fa-percent', '#fb923c')}
    </div>

    <!-- Referral Link Card -->
    <div class="ah-card gradient-border" style="padding:2rem;margin-bottom:1.5rem">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:1.5rem">
        <div style="width:50px;height:50px;border-radius:14px;background:linear-gradient(135deg,#f97316,#fbbf24);display:flex;align-items:center;justify-content:center;font-size:1.5rem">🔗</div>
        <div>
          <h3 style="font-weight:800;font-size:1.2rem;color:#fef3c7;margin:0">तुमचा Referral Link</h3>
          <p style="color:#92400e;font-size:13px;margin:4px 0 0">हा link share करा आणि प्रत्येक event वर <strong style="color:#34d399">2% commission</strong> मिळवा!</p>
        </div>
      </div>

      <!-- Referral Code -->
      <div style="background:rgba(249,115,22,0.08);border:1px solid rgba(251,191,36,0.3);border-radius:12px;padding:1rem;margin-bottom:1rem">
        <div style="font-size:12px;color:#92400e;margin-bottom:6px;font-weight:600">तुमचा Referral Code</div>
        <div style="display:flex;align-items:center;gap:10px">
          <div style="font-size:1.8rem;font-weight:900;letter-spacing:4px;background:linear-gradient(135deg,#f97316,#fbbf24);-webkit-background-clip:text;-webkit-text-fill-color:transparent">${code}</div>
          <button onclick="copyToClipboard('${code}','code')" style="background:rgba(249,115,22,0.15);border:1px solid rgba(251,191,36,0.3);color:#34d399;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12px;font-weight:700">
            <i class="fas fa-copy mr-1"></i>Copy Code
          </button>
        </div>
      </div>

      <!-- Full Link -->
      <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);border-radius:12px;padding:1rem;margin-bottom:1.2rem">
        <div style="font-size:12px;color:#92400e;margin-bottom:6px;font-weight:600">Full Referral Link</div>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <div style="font-size:13px;color:#94a3b8;word-break:break-all;flex:1;font-family:monospace">${referralLink}</div>
          <button onclick="copyToClipboard('${referralLink}','link')" style="background:rgba(249,115,22,0.15);border:1px solid rgba(251,191,36,0.3);color:#34d399;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12px;font-weight:700;white-space:nowrap">
            <i class="fas fa-copy mr-1"></i>Copy Link
          </button>
        </div>
      </div>

      <!-- Share Buttons -->
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <button onclick="shareWhatsApp('${referralLink}')" style="background:rgba(37,211,102,0.15);border:1px solid rgba(37,211,102,0.3);color:#25d366;padding:10px 18px;border-radius:10px;cursor:pointer;font-weight:700;font-size:14px">
          <i class="fab fa-whatsapp mr-2"></i>WhatsApp वर Share करा
        </button>
        <button onclick="copyToClipboard('${referralLink}','link')" style="background:rgba(249,115,22,0.15);border:1px solid rgba(251,191,36,0.3);color:#34d399;padding:10px 18px;border-radius:10px;cursor:pointer;font-weight:700;font-size:14px">
          <i class="fas fa-link mr-2"></i>Link Copy करा
        </button>
      </div>

      <!-- How it Works -->
      <div style="margin-top:1.5rem;padding:1rem;background:rgba(249,115,22,0.06);border-radius:10px;border:1px solid rgba(251,191,36,0.15)">
        <div style="font-weight:700;color:#34d399;margin-bottom:8px"><i class="fas fa-info-circle mr-1"></i>कसे काम करते?</div>
        <div style="font-size:13px;color:#92400e;line-height:1.8">
          1️⃣ वरील link/code इतर artists ना share करा<br>
          2️⃣ ते तुमच्या link वरून register करतात<br>
          3️⃣ ते आमच्या platform वरून event complete करतात<br>
          4️⃣ तुम्हाला <strong style="color:#34d399">त्या event च्या total value च्या 2% commission</strong> मिळते<br>
          5️⃣ हे प्रत्येक event साठी lifetime मिळत राहते! 🎉
        </div>
      </div>
    </div>

    <!-- Referred Artists -->
    <div class="ah-card" style="padding:1.5rem;margin-bottom:1.5rem">
      <h3 style="font-weight:700;color:#fef3c7;margin-bottom:1rem"><i class="fas fa-users mr-2" style="color:#f97316"></i>तुम्ही Refer केलेले Artists (${referred.length})</h3>
      ${referred.length === 0 ? '<div style="text-align:center;color:#64748b;padding:1rem">अजून कोणी join केले नाही. तुमचा referral link share करा!</div>' :
        referred.map(r => `
          <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid rgba(255,255,255,0.05)">
            <div style="display:flex;align-items:center;gap:10px">
              <div style="width:36px;height:36px;border-radius:50%;background:linear-gradient(135deg,#f97316,#fbbf24);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px">${r.name?r.name[0]:''}</div>
              <div>
                <div style="font-weight:600;color:#fef3c7">${r.name} ${r.stage_name?'<span style="color:#92400e;font-size:12px">('+r.stage_name+')</span>':''}</div>
                <div style="font-size:12px;color:#64748b">${r.email} · Joined: ${new Date(r.created_at).toLocaleDateString('en-IN')}</div>
              </div>
            </div>
            <span class="badge badge-${r.approval_status==='approved'?'approved':'pending'}">${r.approval_status||'pending'}</span>
          </div>`).join('')}
    </div>

    <!-- Commission History -->
    <div class="ah-card" style="padding:1.5rem">
      <h3 style="font-weight:700;color:#fef3c7;margin-bottom:1rem"><i class="fas fa-history mr-2" style="color:#10b981"></i>Commission History</h3>
      ${commissions.length === 0 ? '<div style="text-align:center;color:#64748b;padding:1rem">अजून कोणतेही commissions नाहीत.<br><small>तुमच्या referred artists चे events complete झाल्यावर येईल.</small></div>' :
        commissions.map(c => `
          <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid rgba(255,255,255,0.05)">
            <div>
              <div style="font-weight:600;color:#fef3c7">${c.event_title}</div>
              <div style="font-size:12px;color:#64748b">${c.referred_artist_name} · ${c.event_date} · Event Value: ₹${fmtNum(c.total_event_amount)}</div>
            </div>
            <div style="text-align:right">
              <div style="font-weight:800;font-size:1.1rem;color:#10b981">+₹${fmtNum(c.commission_amount)}</div>
              <span class="badge ${c.status==='paid'?'badge-approved':'badge-pending'}">${c.status}</span>
            </div>
          </div>`).join('')}
    </div>
  `;
}

function copyToClipboard(text, type) {
  navigator.clipboard.writeText(text).then(() => {
    notify(type === 'code' ? '✅ Referral code copied!' : '✅ Referral link copied!', 'success');
  }).catch(() => {
    // Fallback
    const el = document.createElement('textarea');
    el.value = text; document.body.appendChild(el); el.select();
    document.execCommand('copy'); document.body.removeChild(el);
    notify('✅ Copied!', 'success');
  });
}

function shareWhatsApp(link) {
  const msg = encodeURIComponent('🎬 ArtistHub वर join व्हा!\n\nमाझ्या referral link वरून register करा आणि India च्या premier artist booking platform वर तुमचे events book करा.\n\n👉 ' + link + '\n\n#ArtistHub #ArtistBooking');
  window.open('https://wa.me/?text=' + msg, '_blank');
}

// ---- Admin Events ----
async function renderAdminEvents() {
  setPage('All Events');
  document.getElementById('pageContent').innerHTML = '<div style="text-align:center;padding:3rem"><i class="fas fa-spinner fa-spin" style="font-size:2rem;color:#7c3aed"></i></div>';
  const res = await api('GET', '/api/admin/events');
  document.getElementById('pageContent').innerHTML = `
    <div style="display:grid;gap:10px">
      ${(res.events||[]).length === 0 ? '<div class="ah-card" style="padding:2rem;text-align:center;color:#64748b">No events yet</div>' :
        (res.events||[]).map(e => `
          <div class="ah-card" style="padding:1.2rem">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px">
              <div>
                <div style="font-weight:700;font-size:1rem">${e.title}</div>
                <div style="font-size:13px;color:#64748b;margin-top:4px">
                  <span><i class="fas fa-user mr-1"></i>${e.organizer_name}</span> · 
                  <span><i class="fas fa-calendar mr-1"></i>${e.event_date}</span> · 
                  <span><i class="fas fa-tag mr-1"></i>${e.event_type}</span>
                </div>
                <div style="font-size:12px;color:#475569;margin-top:4px">
                  Budget: ₹${fmtNum(e.budget_min)} - ₹${fmtNum(e.budget_max)} · Requests: ${e.request_count||0}
                </div>
              </div>
              <span class="badge badge-${e.status==='confirmed'?'approved':e.status==='open'?'pending':'approved'}">${e.status}</span>
            </div>
          </div>`).join('')}
    </div>
  `;
}

// ---- Admin Payments ----
async function renderAdminPayments() {
  setPage('Payment Management');
  document.getElementById('pageContent').innerHTML = '<div style="text-align:center;padding:3rem"><i class="fas fa-spinner fa-spin" style="font-size:2rem;color:#7c3aed"></i></div>';
  const res = await api('GET', '/api/admin/payments');
  document.getElementById('pageContent').innerHTML = `
    <div style="display:grid;gap:10px">
      ${(res.payments||[]).length === 0 ? '<div class="ah-card" style="padding:2rem;text-align:center;color:#64748b">No payments yet</div>' :
        (res.payments||[]).map(p => `
          <div class="ah-card" style="padding:1.2rem">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
              <div>
                <div style="font-weight:700">${p.event_title}</div>
                <div style="font-size:13px;color:#64748b">${p.organizer_name} → ${p.artist_name} · ${p.event_date}</div>
                <div style="font-size:12px;margin-top:6px">
                  <span style="color:#10b981;font-weight:700">₹${fmtNum(p.total_amount)} total</span> · 
                  <span style="color:#f59e0b">₹${fmtNum(p.platform_fee)} platform fee</span> · 
                  <span style="color:#a78bfa">₹${fmtNum(p.artist_amount)} to artist</span>
                </div>
                ${p.transaction_id ? `<div style="font-size:11px;color:#475569;margin-top:4px">TXN: ${p.transaction_id}</div>` : ''}
              </div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <span class="badge ${p.payment_status==='released_to_artist'?'badge-approved':p.payment_status==='paid_to_platform'?'badge-confirmed':p.payment_status==='refunded'?'badge-rejected':'badge-pending'}">${p.payment_status.replace(/_/g,' ')}</span>
                ${p.payment_status==='paid_to_platform' ? `<button class="btn-success" style="padding:6px 14px;font-size:13px" onclick="releasePayment(${p.id})"><i class="fas fa-paper-plane mr-1"></i>Release to Artist</button>` : ''}
                ${(p.payment_status==='paid_to_platform' || p.payment_status==='pending') ? `<button onclick="showCancelBookingModal(${p.booking_id},'${(p.event_title||'').replace(/'/g,"\\'")}',${p.payment_status==='paid_to_platform'?'true':'false'},'renderAdminPayments')" style="background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.3);color:#f87171;padding:5px 12px;border-radius:6px;cursor:pointer;font-size:12px"><i class="fas fa-ban mr-1"></i>Cancel & Refund</button>` : ''}
              </div>
            </div>
          </div>`).join('')}
    </div>
  `;
}

async function releasePayment(id) {
  if (!confirm('Release payment to artist? (90% of total)')) return;
  const res = await api('PUT', `/api/admin/payments/${id}/release`);
  if (res.success) { notify(res.message, 'success'); renderAdminPayments(); }
  else notify(res.error, 'error');
}

// ---- Admin Users ----
// ============================
// USER MANAGEMENT (Admin)
// ============================

async function renderAdminUsers() {
  setPage('User Management');
  const res = await api('GET', '/api/admin/users');
  const roleColors = { super_admin: '#ef4444', artist: '#f59e0b', organizer: '#3b82f6' };
  document.getElementById('pageContent').innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;flex-wrap:wrap;gap:8px">
      <h3 style="font-weight:700;color:#fef3c7;margin:0"><i class="fas fa-users mr-2"></i>All Users (${(res.users||[]).length})</h3>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <input class="ah-input" style="width:200px;padding:8px 12px;font-size:13px" placeholder="🔍 Search users..." oninput="filterUsersList(this.value)">
        <button class="btn-primary" style="padding:8px 14px;font-size:13px;white-space:nowrap" onclick="showCreateUserModal()">
          <i class="fas fa-user-plus mr-1"></i>New User
        </button>
      </div>
    </div>
    <div id="usersList" style="display:grid;gap:8px">
      ${(res.users||[]).map(u => `
        <div class="ah-card user-card" style="padding:1rem" data-name="${(u.name||'').replace(/"/g,'&quot;')}" data-email="${u.email||''}">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
            <div style="display:flex;align-items:center;gap:10px;flex:1;min-width:0">
              <div style="width:44px;height:44px;border-radius:50%;background:linear-gradient(135deg,${roleColors[u.role]||'#7c3aed'},${roleColors[u.role]||'#4f46e5'}99);display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:700;flex-shrink:0;opacity:${u.is_active?1:0.5}">${u.name?u.name[0].toUpperCase():'?'}</div>
              <div style="min-width:0">
                <div style="font-weight:700;font-size:14px;${u.is_active?'':'color:#64748b;text-decoration:line-through'}">${u.name}</div>
                <div style="font-size:12px;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${u.email}${u.phone?' · '+u.phone:''}</div>
                <div style="font-size:11px;color:#475569;margin-top:2px">Joined: ${new Date(u.created_at).toLocaleDateString('en-IN')}</div>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">
              <span class="badge" style="background:${roleColors[u.role]||'#7c3aed'}22;color:${roleColors[u.role]||'#a78bfa'};text-transform:capitalize">${u.role.replace('_',' ')}</span>
              <span class="badge ${u.is_active?'badge-approved':'badge-rejected'}">${u.is_active?'Active':'Disabled'}</span>
              <button class="btn-outline" style="padding:4px 9px;font-size:11px;border-color:rgba(96,165,250,0.4);color:#60a5fa" onclick="viewUserDetail(${u.id})">
                <i class="fas fa-eye mr-1"></i>Detail
              </button>
              ${u.role !== 'super_admin' ? `
              <button class="btn-outline" style="padding:4px 9px;font-size:11px" onclick="showUserResetPwd(${u.id},'${(u.name||'').replace(/'/g,"\\'")}','${u.email}')">
                <i class="fas fa-key mr-1"></i>Pwd
              </button>
              <button class="btn-outline" style="padding:4px 9px;font-size:11px;border-color:${u.is_active?'rgba(251,191,36,0.4)':'rgba(16,185,129,0.4)'};color:${u.is_active?'#fbbf24':'#10b981'}" onclick="toggleUserStatus(${u.id},'${(u.name||'').replace(/'/g,"\\'")}',${u.is_active})">
                <i class="fas fa-${u.is_active?'ban':'check'} mr-1"></i>${u.is_active?'Disable':'Enable'}
              </button>
              <button class="btn-danger" style="padding:4px 9px;font-size:11px" onclick="deleteUserConfirm(${u.id},'${(u.name||'').replace(/'/g,"\\'")}')">
                <i class="fas fa-trash mr-1"></i>Del
              </button>` : ''}
            </div>
          </div>
        </div>`).join('')}
    </div>
  `;
}

function filterUsersList(q) {
  document.querySelectorAll('.user-card').forEach(el => {
    const name = el.dataset.name.toLowerCase();
    const email = el.dataset.email.toLowerCase();
    el.style.display = (name.includes(q.toLowerCase()) || email.includes(q.toLowerCase())) ? '' : 'none';
  });
}

// ---- Create User Modal ----
function showCreateUserModal() {
  const old = document.getElementById('createUserModal');
  if (old) old.remove();
  const modal = document.createElement('div');
  modal.id = 'createUserModal';
  modal.className = 'modal-backdrop';
  modal.style.display = 'flex';
  modal.innerHTML = `
    <div class="modal" style="max-width:460px;width:95%">
      <h3 style="font-weight:700;color:#f97316;margin-bottom:1rem"><i class="fas fa-user-plus mr-2"></i>Create New User</h3>
      <div style="display:grid;gap:10px">
        <div>
          <label style="font-size:12px;color:#94a3b8;display:block;margin-bottom:4px">Full Name *</label>
          <input id="cuName" class="ah-input" placeholder="User's full name">
        </div>
        <div>
          <label style="font-size:12px;color:#94a3b8;display:block;margin-bottom:4px">Email *</label>
          <input id="cuEmail" class="ah-input" type="email" placeholder="user@example.com">
        </div>
        <div>
          <label style="font-size:12px;color:#94a3b8;display:block;margin-bottom:4px">Phone</label>
          <input id="cuPhone" class="ah-input" type="tel" placeholder="9876543210">
        </div>
        <div>
          <label style="font-size:12px;color:#94a3b8;display:block;margin-bottom:4px">Role *</label>
          <select id="cuRole" class="ah-input">
            <option value="artist">Artist</option>
            <option value="organizer">Organizer</option>
            <option value="super_admin">Super Admin</option>
          </select>
        </div>
        <div>
          <label style="font-size:12px;color:#94a3b8;display:block;margin-bottom:4px">Password *</label>
          <input id="cuPwd" class="ah-input" type="password" placeholder="Min 6 characters">
        </div>
        <div>
          <label style="font-size:12px;color:#94a3b8;display:block;margin-bottom:4px">Confirm Password *</label>
          <input id="cuPwdC" class="ah-input" type="password" placeholder="Re-enter password">
        </div>
      </div>
      <div style="display:flex;gap:10px;margin-top:1.2rem">
        <button class="btn-outline" style="flex:1" onclick="document.getElementById('createUserModal').remove()">Cancel</button>
        <button class="btn-primary" style="flex:1" id="cuBtn" onclick="doCreateUser()">
          <i class="fas fa-user-plus mr-1"></i>Create User
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
  setTimeout(() => document.getElementById('cuName')?.focus(), 100);
}

async function doCreateUser() {
  const name = document.getElementById('cuName').value.trim();
  const email = document.getElementById('cuEmail').value.trim();
  const phone = document.getElementById('cuPhone').value.trim();
  const role = document.getElementById('cuRole').value;
  const pwd = document.getElementById('cuPwd').value;
  const pwdC = document.getElementById('cuPwdC').value;
  if (!name || !email || !role || !pwd) return notify('सर्व required fields भरा', 'error');
  if (pwd.length < 6) return notify('Password minimum 6 characters असावे', 'error');
  if (pwd !== pwdC) return notify('Passwords match होत नाहीत!', 'error');
  const btn = document.getElementById('cuBtn');
  btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i>Creating...';
  const res = await api('POST', '/api/admin/users', { name, email, phone, role, password: pwd });
  if (res.success) {
    document.getElementById('createUserModal').remove();
    notify('✅ ' + res.message, 'success');
    renderAdminUsers();
  } else {
    btn.disabled = false; btn.innerHTML = '<i class="fas fa-user-plus mr-1"></i>Create User';
    notify(res.error || 'Creation failed', 'error');
  }
}

// ---- Toggle User Status ----
async function toggleUserStatus(userId, userName, isActive) {
  const action = isActive ? 'disable' : 'enable';
  if (!confirm(`${userName} ला ${action} करायचे आहे का?`)) return;
  const res = await api('PUT', `/api/admin/users/${userId}/toggle`);
  if (res.success) {
    notify('✅ ' + res.message, 'success');
    renderAdminUsers();
  } else {
    notify(res.error || 'Failed', 'error');
  }
}

// ---- Delete User ----
function deleteUserConfirm(userId, userName) {
  const old = document.getElementById('deleteUserModal');
  if (old) old.remove();
  const modal = document.createElement('div');
  modal.id = 'deleteUserModal';
  modal.className = 'modal-backdrop';
  modal.style.display = 'flex';
  modal.innerHTML = `
    <div class="modal" style="max-width:400px;text-align:center">
      <div style="font-size:3rem;margin-bottom:0.5rem">🗑️</div>
      <h3 style="font-weight:700;color:#ef4444;margin-bottom:0.5rem">Delete User?</h3>
      <p style="color:#94a3b8;font-size:14px;margin-bottom:0.5rem"><strong style="color:#34d399">${userName}</strong> ला permanently delete करायचे आहे का?</p>
      <p style="color:#f87171;font-size:12px;margin-bottom:1.5rem;background:rgba(239,68,68,0.08);border:1px solid rgba(239,68,68,0.2);border-radius:8px;padding:8px">
        ⚠️ हे action undo होणार नाही. त्यांचे सर्व profile, works, rates delete होतील.
      </p>
      <div style="display:flex;gap:10px">
        <button class="btn-outline" style="flex:1" onclick="document.getElementById('deleteUserModal').remove()">Cancel</button>
        <button class="btn-danger" style="flex:1" id="delUserBtn" onclick="doDeleteUser(${userId})">
          <i class="fas fa-trash mr-1"></i>Delete Permanently
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
}

async function doDeleteUser(userId) {
  const btn = document.getElementById('delUserBtn');
  btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i>Deleting...';
  const res = await api('DELETE', `/api/admin/users/${userId}`);
  if (res.success) {
    document.getElementById('deleteUserModal').remove();
    notify('✅ ' + res.message, 'success');
    renderAdminUsers();
  } else {
    btn.disabled = false; btn.innerHTML = '<i class="fas fa-trash mr-1"></i>Delete Permanently';
    notify(res.error || 'Delete failed', 'error');
  }
}

// ---- View User Detail / Portfolio ----
async function viewUserDetail(userId) {
  const old = document.getElementById('userDetailModal');
  if (old) old.remove();
  const modal = document.createElement('div');
  modal.id = 'userDetailModal';
  modal.className = 'modal-backdrop';
  modal.style.display = 'flex';
  modal.innerHTML = `<div class="modal" style="max-width:620px;width:95%;max-height:88vh;overflow-y:auto">
    <div style="text-align:center;padding:2rem 0"><i class="fas fa-spinner fa-spin" style="font-size:2rem;color:#f97316"></i></div>
  </div>`;
  document.body.appendChild(modal);
  modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });

  const res = await api('GET', `/api/admin/users/${userId}`);
  if (res.error) {
    modal.querySelector('.modal').innerHTML = `<p style="color:#ef4444;text-align:center">${res.error}</p>`;
    return;
  }
  const u = res.user;
  const p = res.profile;
  const roleColors = { super_admin: '#ef4444', artist: '#f59e0b', organizer: '#3b82f6' };
  const rc = roleColors[u.role] || '#7c3aed';

  let portfolioHTML = '';
  if (u.role === 'artist' && p) {
    const industries = (() => { try { return JSON.parse(p.industries || p.industry || '[]'); } catch(e) { return p.industry ? [p.industry] : []; } })();
    const langs = (() => { try { return JSON.parse(p.languages || '[]'); } catch(e) { return (p.languages||'').split(',').filter(Boolean); } })();
    portfolioHTML = `
      <div style="margin-top:1rem">
        <!-- Profile Info -->
        <div style="background:rgba(249,115,22,0.06);border:1px solid rgba(249,115,22,0.15);border-radius:12px;padding:1rem;margin-bottom:1rem">
          <div style="display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap">
            <div style="width:60px;height:60px;border-radius:50%;background:linear-gradient(135deg,#f97316,#fbbf24);display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:700;flex-shrink:0">${u.name?u.name[0].toUpperCase():'?'}</div>
            <div style="flex:1;min-width:0">
              <div style="font-size:16px;font-weight:800;color:#fef3c7">${p.stage_name || u.name}</div>
              <div style="font-size:12px;color:#f97316;margin-top:2px;text-transform:capitalize">${p.category || ''} ${p.experience_years ? '· ' + p.experience_years + ' yrs exp' : ''}</div>
              <div style="font-size:12px;color:#64748b;margin-top:2px">${p.city ? p.city + (p.state ? ', ' + p.state : '') : ''}</div>
              <div style="margin-top:6px">
                <span class="badge" style="background:${p.approval_status==='approved'?'#10b98122':'#f5940b22'};color:${p.approval_status==='approved'?'#10b981':'#f59e0b'}">${p.approval_status}</span>
                ${p.is_featured ? '<span class="badge" style="background:#fbbf2422;color:#34d399">⭐ Featured</span>' : ''}
              </div>
            </div>
          </div>
          ${p.bio ? `<p style="color:#a16207;font-size:13px;margin-top:10px;line-height:1.6">${p.bio}</p>` : ''}
          ${industries.length ? `<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:4px">${industries.map(i => `<span style="background:rgba(251,191,36,0.15);color:#34d399;padding:2px 8px;border-radius:20px;font-size:11px">${i}</span>`).join('')}</div>` : ''}
          ${langs.length ? `<div style="margin-top:6px;font-size:12px;color:#64748b">🗣️ ${langs.join(', ')}</div>` : ''}
        </div>

        <!-- Rate Packages -->
        ${(res.rates||[]).length > 0 ? `
        <div style="margin-bottom:1rem">
          <div style="font-weight:700;color:#34d399;font-size:13px;margin-bottom:6px">💰 Rate Packages</div>
          <div style="display:grid;gap:6px">
            ${res.rates.map(r => `
              <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(251,191,36,0.15);border-radius:8px;padding:8px 12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:4px">
                <span style="font-size:13px;font-weight:600;text-transform:capitalize">${r.event_type}</span>
                <span style="color:#10b981;font-size:13px;font-weight:700">₹${(r.min_rate||0).toLocaleString('en-IN')} – ₹${(r.max_rate||0).toLocaleString('en-IN')}</span>
              </div>`).join('')}
          </div>
        </div>` : ''}

        <!-- Works -->
        ${(res.works||[]).length > 0 ? `
        <div style="margin-bottom:1rem">
          <div style="font-weight:700;color:#34d399;font-size:13px;margin-bottom:6px">🎬 Works (${res.works.length})</div>
          <div style="display:grid;gap:6px">
            ${res.works.slice(0,5).map(w => `
              <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);border-radius:8px;padding:8px 12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:4px">
                <div>
                  <div style="font-size:13px;font-weight:600">${w.title}</div>
                  <div style="font-size:11px;color:#64748b">${w.type || ''} ${w.year ? '· ' + w.year : ''} ${w.role ? '· ' + w.role : ''}</div>
                </div>
                <span class="badge badge-${w.status==='released'?'approved':w.status==='ongoing'?'pending':'rejected'}" style="font-size:10px">${w.status}</span>
              </div>`).join('')}
          </div>
        </div>` : ''}

        <!-- Recent Bookings -->
        ${(res.bookings||[]).length > 0 ? `
        <div>
          <div style="font-weight:700;color:#34d399;font-size:13px;margin-bottom:6px">📋 Recent Bookings</div>
          <div style="display:grid;gap:6px">
            ${res.bookings.slice(0,4).map(b => `
              <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);border-radius:8px;padding:8px 12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:4px">
                <div style="font-size:13px">${b.event_title || 'Event'}</div>
                <span class="badge badge-${b.status==='confirmed'?'approved':b.status==='pending'?'pending':'rejected'}" style="font-size:10px">${b.status}</span>
              </div>`).join('')}
          </div>
        </div>` : ''}

        <!-- Social Links -->
        ${(p.social_instagram||p.social_youtube||p.social_facebook||p.imdb_url) ? `
        <div style="margin-top:1rem;display:flex;gap:10px;flex-wrap:wrap">
          ${p.social_instagram ? `<a href="${p.social_instagram}" target="_blank" style="color:#e4405f;font-size:13px"><i class="fab fa-instagram mr-1"></i>Instagram</a>` : ''}
          ${p.social_youtube ? `<a href="${p.social_youtube}" target="_blank" style="color:#ff0000;font-size:13px"><i class="fab fa-youtube mr-1"></i>YouTube</a>` : ''}
          ${p.social_facebook ? `<a href="${p.social_facebook}" target="_blank" style="color:#1877f2;font-size:13px"><i class="fab fa-facebook mr-1"></i>Facebook</a>` : ''}
          ${p.imdb_url ? `<a href="${p.imdb_url}" target="_blank" style="color:#f5c518;font-size:13px"><i class="fas fa-film mr-1"></i>IMDb</a>` : ''}
        </div>` : ''}
      </div>
    `;
  } else if (u.role === 'organizer') {
    portfolioHTML = `
      <div style="margin-top:1rem">
        ${(res.events||[]).length > 0 ? `
        <div style="margin-bottom:1rem">
          <div style="font-weight:700;color:#34d399;font-size:13px;margin-bottom:6px">📅 Events Created (${res.events.length})</div>
          <div style="display:grid;gap:6px">
            ${res.events.slice(0,5).map(e => `
              <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);border-radius:8px;padding:8px 12px">
                <div style="font-size:13px;font-weight:600">${e.title}</div>
                <div style="font-size:11px;color:#64748b">${e.event_type||''} · ${e.city||''} · ₹${(e.budget_min||0).toLocaleString('en-IN')}–₹${(e.budget_max||0).toLocaleString('en-IN')}</div>
              </div>`).join('')}
          </div>
        </div>` : '<p style="color:#64748b;font-size:13px">No events created yet.</p>'}
      </div>
    `;
  }

  const socials = p ? `${p.social_instagram||p.social_youtube||p.social_facebook||p.imdb_url ? '' : ''}` : '';

  modal.querySelector('.modal').innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:1rem">
      <div style="display:flex;align-items:center;gap:12px">
        <div style="width:52px;height:52px;border-radius:50%;background:linear-gradient(135deg,${rc},${rc}99);display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:700">${u.name?u.name[0].toUpperCase():'?'}</div>
        <div>
          <div style="font-size:18px;font-weight:800;color:#fef3c7">${u.name}</div>
          <div style="font-size:12px;color:#64748b">${u.email}${u.phone?' · '+u.phone:''}</div>
          <div style="display:flex;gap:6px;margin-top:4px;flex-wrap:wrap">
            <span class="badge" style="background:${rc}22;color:${rc};text-transform:capitalize">${u.role.replace('_',' ')}</span>
            <span class="badge ${u.is_active?'badge-approved':'badge-rejected'}">${u.is_active?'Active':'Disabled'}</span>
            ${u.referral_code ? `<span style="font-size:11px;color:#64748b">Code: <strong style="color:#34d399">${u.referral_code}</strong></span>` : ''}
          </div>
        </div>
      </div>
      <button onclick="document.getElementById('userDetailModal').remove()" style="background:none;border:none;color:#64748b;font-size:20px;cursor:pointer;padding:4px;flex-shrink:0">✕</button>
    </div>
    <div style="font-size:12px;color:#475569;margin-bottom:0.5rem">Joined: ${new Date(u.created_at).toLocaleDateString('en-IN')}</div>
    <hr style="border:none;border-top:1px solid rgba(255,255,255,0.07);margin:0.5rem 0">
    ${portfolioHTML || `<p style="color:#64748b;font-size:13px;text-align:center;padding:1rem 0">No detailed profile data available.</p>`}
    <div style="display:flex;gap:8px;margin-top:1rem;flex-wrap:wrap">
      ${u.role !== 'super_admin' ? `
      <button class="btn-outline" style="flex:1;min-width:120px;font-size:12px" onclick="document.getElementById('userDetailModal').remove();showUserResetPwd(${u.id},'${(u.name||'').replace(/'/g,"\\'")}','${u.email}')">
        <i class="fas fa-key mr-1"></i>Reset Password
      </button>
      <button class="btn-outline" style="flex:1;min-width:120px;font-size:12px;border-color:${u.is_active?'rgba(251,191,36,0.4)':'rgba(16,185,129,0.4)'};color:${u.is_active?'#fbbf24':'#10b981'}" onclick="document.getElementById('userDetailModal').remove();toggleUserStatus(${u.id},'${(u.name||'').replace(/'/g,"\\'")}',${u.is_active})">
        <i class="fas fa-${u.is_active?'ban':'check'} mr-1"></i>${u.is_active?'Disable':'Enable'}
      </button>` : ''}
      <button class="btn-outline" style="flex:1;min-width:120px;font-size:12px" onclick="document.getElementById('userDetailModal').remove()">Close</button>
    </div>
  `;
}

// ---- Reset Password Modal ----
function showUserResetPwd(userId, userName, userEmail) {
  const existing = document.getElementById('userResetPwdModal');
  if (existing) existing.remove();
  const modal = document.createElement('div');
  modal.id = 'userResetPwdModal';
  modal.className = 'modal-backdrop';
  modal.style.display = 'flex';
  modal.innerHTML = `
    <div class="modal" style="max-width:420px">
      <h3 style="font-weight:700;color:#f97316;margin-bottom:0.5rem"><i class="fas fa-key mr-2"></i>Reset Password</h3>
      <p style="color:#64748b;font-size:13px;margin-bottom:1rem">User: <strong style="color:#34d399">${userName}</strong> (${userEmail})</p>
      <div style="background:rgba(239,68,68,0.08);border:1px solid rgba(239,68,68,0.2);border-radius:8px;padding:10px;font-size:12px;color:#f87171;margin-bottom:1rem">
        ⚠️ User ला नवीन password कळवायला विसरू नका.
      </div>
      <div style="margin-bottom:10px">
        <label style="font-size:12px;color:#94a3b8;display:block;margin-bottom:6px">New Password</label>
        <input type="password" id="userNewPwd" class="ah-input" placeholder="Min 6 characters" autocomplete="new-password">
      </div>
      <div style="margin-bottom:1.5rem">
        <label style="font-size:12px;color:#94a3b8;display:block;margin-bottom:6px">Confirm Password</label>
        <input type="password" id="userConfirmPwd" class="ah-input" placeholder="Re-enter password">
      </div>
      <div style="display:flex;gap:10px">
        <button class="btn-outline" style="flex:1" onclick="document.getElementById('userResetPwdModal').remove()">Cancel</button>
        <button class="btn-danger" style="flex:1" id="userResetBtn" onclick="doUserResetPwd(${userId})">
          <i class="fas fa-key mr-1"></i>Reset Password
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
}

async function doUserResetPwd(userId) {
  const np = document.getElementById('userNewPwd').value;
  const cp = document.getElementById('userConfirmPwd').value;
  if (!np || np.length < 6) return notify('Password must be at least 6 characters', 'error');
  if (np !== cp) return notify('Passwords do not match!', 'error');
  const btn = document.getElementById('userResetBtn');
  btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i>Resetting...';
  const res = await api('PUT', `/api/admin/artists/${userId}/reset-password`, { new_password: np });
  if (res.success) {
    document.getElementById('userResetPwdModal').remove();
    notify('✅ ' + res.message, 'success');
  } else {
    btn.disabled = false; btn.innerHTML = '<i class="fas fa-key mr-1"></i>Reset Password';
    notify(res.error || 'Reset failed', 'error');
  }
}

// ============================
// ARTIST DASHBOARD
// ============================
async function renderArtistDashboard() {
  setPage('Artist Dashboard');
  const res = await api('GET', '/api/artists/my/profile');
  if (res.error) { document.getElementById('pageContent').innerHTML = `<div style="color:#ef4444;padding:2rem">${res.error}</div>`; return; }
  const p = res.profile;
  const statusColors = { pending: '#f59e0b', approved: '#10b981', rejected: '#ef4444' };
  const statusMsg = { pending: '⏳ Your profile is under review by admin.', approved: '✅ Your profile is live and visible to organizers!', rejected: '❌ Your profile was rejected. Please contact support.' };
  document.getElementById('pageContent').innerHTML = `
    <div class="ah-card gradient-border" style="padding:1.5rem;margin-bottom:1.5rem">
      <div style="display:flex;align-items:center;gap:1rem;flex-wrap:wrap">
        <div style="width:70px;height:70px;border-radius:50%;background:linear-gradient(135deg,#f97316,#fbbf24);display:flex;align-items:center;justify-content:center;font-size:2rem;font-weight:700;flex-shrink:0;overflow:hidden;border:3px solid rgba(249,115,22,0.4)">
          ${(p.profile_photo_url||p.avatar_url) ? '<img src="'+(p.profile_photo_url||p.avatar_url)+'" style="width:100%;height:100%;object-fit:cover">' : (p.name?p.name[0]:'')}
        </div>
        <div style="flex:1">
          <h2 style="font-size:1.4rem;font-weight:800;margin:0">${p.stage_name || p.name}</h2>
          <div style="color:#64748b;font-size:14px;margin-top:4px">${p.category} · ${p.city||''} ${p.state||''}</div>
          <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">
            <span class="badge" style="background:${statusColors[p.approval_status]}22;color:${statusColors[p.approval_status]}">${statusMsg[p.approval_status]}</span>
          </div>
        </div>
        <button class="btn-primary" onclick="renderArtistProfile()"><i class="fas fa-edit mr-2"></i>Edit Profile</button>
      </div>
    </div>
    <div class="stats-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:0.75rem;margin-bottom:1.5rem">
      ${statCard('Total Works', (p.works||[]).length, 'fa-film', '#a78bfa')}
      ${statCard('Rate Packages', (p.rates||[]).length, 'fa-tags', '#f59e0b')}
      ${statCard('Total Bookings', p.total_bookings||0, 'fa-handshake', '#10b981')}
      ${statCard('Rating', p.rating ? p.rating.toFixed(1) + '⭐' : 'N/A', 'fa-star', '#f43f5e')}
    </div>
    <div class="two-col" style="display:grid;grid-template-columns:1fr 1fr;gap:1.5rem;flex-wrap:wrap">
      <div class="ah-card" style="padding:1.5rem">
        <h3 style="font-weight:700;margin-bottom:1rem;color:#f59e0b"><i class="fas fa-tags mr-2"></i>My Rates</h3>
        ${(p.rates||[]).length === 0 ? '<div style="color:#64748b;font-size:13px">No rates added. <a href="#" onclick="renderArtistRates()" style="color:#a78bfa">Add rates →</a></div>' :
          (p.rates||[]).map(r => `
            <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.05);font-size:13px">
              <span style="color:#94a3b8;text-transform:capitalize">${r.event_type.replace('_',' ')}</span>
              <span style="color:#10b981;font-weight:600">₹${fmtNum(r.min_rate)} - ₹${fmtNum(r.max_rate)}</span>
            </div>`).join('')}
        <button class="btn-outline" style="width:100%;margin-top:1rem;font-size:13px" onclick="renderArtistRates()">Manage Rates →</button>
      </div>
      <div class="ah-card" style="padding:1.5rem">
        <h3 style="font-weight:700;margin-bottom:1rem;color:#a78bfa"><i class="fas fa-film mr-2"></i>Recent Works</h3>
        ${(p.works||[]).slice(0,3).length === 0 ? '<div style="color:#64748b;font-size:13px">No works added. <a href="#" onclick="renderArtistWorks()" style="color:#a78bfa">Add works →</a></div>' :
          (p.works||[]).slice(0,3).map(w => `
            <div style="padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.05);font-size:13px">
              <div style="font-weight:600">${w.title}</div>
              <div style="color:#64748b">${w.type} · ${w.year||'N/A'} · <span class="badge badge-${w.status==='upcoming'?'pending':'approved'}">${w.status}</span></div>
            </div>`).join('')}
        <button class="btn-outline" style="width:100%;margin-top:1rem;font-size:13px" onclick="renderArtistWorks()">Manage Works →</button>
      </div>
    </div>
  `;
}

// ---- Artist Profile Edit ----
async function renderArtistProfile() {
  setPage('Edit Profile');
  const res = await api('GET', '/api/artists/my/profile');
  const p = res.profile || {};
  const langs = p.languages ? JSON.parse(p.languages) : [];
  const photoSrc = p.profile_photo_url || p.avatar_url || '';
  document.getElementById('pageContent').innerHTML = `
    <div class="ah-card" style="padding:2rem;max-width:700px;margin:0 auto">
      <h3 style="font-weight:700;margin-bottom:1.5rem;color:#f97316"><i class="fas fa-user-edit mr-2"></i>Edit Artist Profile</h3>

      <!-- Profile Photo Upload -->
      <div style="margin-bottom:1.5rem;text-align:center">
        <div style="position:relative;display:inline-block">
          <div id="profilePhotoPreview" style="width:100px;height:100px;border-radius:50%;background:linear-gradient(135deg,#f97316,#fbbf24);display:flex;align-items:center;justify-content:center;font-size:2.5rem;font-weight:700;margin:0 auto;overflow:hidden;border:3px solid rgba(249,115,22,0.5);cursor:pointer" onclick="document.getElementById('profilePhotoInput').click()">
            ${photoSrc ? '<img id="profilePhotoImg" src="'+photoSrc+'" style="width:100%;height:100%;object-fit:cover">' : '<span id="profilePhotoInitial">'+(p.name?p.name[0]:'?')+'</span>'}
          </div>
          <div style="position:absolute;bottom:0;right:0;width:28px;height:28px;background:#f97316;border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;border:2px solid var(--card)" onclick="document.getElementById('profilePhotoInput').click()">
            <i class="fas fa-camera" style="font-size:11px;color:white"></i>
          </div>
        </div>
        <input type="file" id="profilePhotoInput" accept="image/*" style="display:none" onchange="previewProfilePhoto(this)">
        <div style="font-size:11px;color:#92400e;margin-top:8px">Click on photo to change · Max 500KB · JPG/PNG</div>
        <input type="hidden" id="pPhotoUrl" value="${photoSrc}">
      </div>

      <div class="form-grid-2" style="display:grid;grid-template-columns:1fr 1fr;gap:1rem;margin-bottom:1rem">
        <div><label class="lbl">Stage Name</label><input id="pStageName" class="ah-input" value="${p.stage_name||''}" placeholder="Your stage name"></div>
        <div><label class="lbl">Category</label>
          <select id="pCategory" class="ah-input">
            ${['actor','singer','dancer','comedian','anchor','band','other'].map(c => `<option value="${c}" ${p.category===c?'selected':''}>${c.charAt(0).toUpperCase()+c.slice(1)}</option>`).join('')}
          </select>
        </div>
        <div style="grid-column:1/-1"><label class="lbl">Industries <span style="color:#f97316;font-size:11px">(एकापेक्षा जास्त select करता येतात)</span></label>
          <div id="pIndustriesBox" style="display:flex;flex-wrap:wrap;gap:8px;padding:10px;background:rgba(255,255,255,0.04);border:1px solid rgba(251,191,36,0.2);border-radius:10px;">
            ${(()=>{
              const ALL_INDUSTRIES = [
                {v:'bollywood', l:'🎬 Bollywood'},
                {v:'marathi', l:'🎭 Marathi'},
                {v:'punjabi', l:'🎵 Punjabi'},
                {v:'south', l:'🌴 South (Tamil/Telugu/Kannada/Malayalam)'},
                {v:'bhojpuri', l:'🎤 Bhojpuri'},
                {v:'gujarati', l:'🪗 Gujarati'},
                {v:'rajasthani', l:'🏜️ Rajasthani'},
                {v:'odia', l:'🎨 Odia'},
                {v:'bengali', l:'🎼 Bengali'},
                {v:'assamese', l:'🌿 Assamese'},
                {v:'tv', l:'📺 TV / Daily Soap'},
                {v:'web', l:'💻 Web Series / OTT'},
                {v:'theater', l:'🎪 Theater / Natak'},
                {v:'corporate', l:'🏢 Corporate Events'},
                {v:'multi', l:'🌐 Multi Industry'},
                {v:'other', l:'✨ Other'},
              ];
              // Parse saved industries
              let saved = [];
              try { saved = p.industries ? JSON.parse(p.industries) : (p.industry ? [p.industry] : []); } catch(e){}
              return ALL_INDUSTRIES.map(ind => {
                const checked = saved.includes(ind.v);
                const borderColor = checked ? 'rgba(249,115,22,0.6)' : 'rgba(255,255,255,0.1)';
                const bgColor = checked ? 'rgba(249,115,22,0.15)' : 'transparent';
                const textColor = checked ? '#fb923c' : '#94a3b8';
                return '<label style="display:flex;align-items:center;gap:6px;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:13px;font-weight:600;border:1px solid ' + borderColor + ';background:' + bgColor + ';transition:all 0.2s;color:' + textColor + '" onclick="toggleIndustry(\'' + ind.v + '\',this)">'
                  + '<input type="checkbox" id="ind_' + ind.v + '" value="' + ind.v + '" ' + (checked ? 'checked' : '') + ' style="display:none">'
                  + ind.l
                  + '</label>';
              }).join('');
            })()}
          </div>
          <div style="font-size:11px;color:#92400e;margin-top:4px"><i class="fas fa-info-circle mr-1"></i>Orange highlight म्हणजे selected. Click करून toggle करा.</div>
        </div>
        <div><label class="lbl">Experience (Years)</label><input id="pExp" class="ah-input" type="number" value="${p.experience_years||0}"></div>
        <div><label class="lbl">City</label><input id="pCity" class="ah-input" value="${p.city||''}" placeholder="Mumbai"></div>
        <div><label class="lbl">State</label><input id="pState" class="ah-input" value="${p.state||''}" placeholder="Maharashtra"></div>
      </div>
      <div style="margin-bottom:1rem"><label class="lbl">Bio / About You</label><textarea id="pBio" class="ah-input" rows="3" placeholder="Tell organizers about yourself...">${p.bio||''}</textarea></div>
      <div style="margin-bottom:1rem"><label class="lbl">Languages (comma separated)</label><input id="pLangs" class="ah-input" value="${langs.join(', ')}" placeholder="Hindi, Marathi, English"></div>
      <div style="margin-bottom:1.5rem">
        <h4 style="font-size:14px;font-weight:700;color:#94a3b8;margin-bottom:10px">Social Media & Links</h4>
        <div class="form-grid-2" style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <div><label class="lbl"><i class="fab fa-instagram" style="color:#e4405f"></i> Instagram URL</label><input id="pInsta" class="ah-input" value="${p.social_instagram||''}" placeholder="https://instagram.com/..."></div>
          <div><label class="lbl"><i class="fab fa-youtube" style="color:#ff0000"></i> YouTube URL</label><input id="pYT" class="ah-input" value="${p.social_youtube||''}" placeholder="https://youtube.com/..."></div>
          <div><label class="lbl"><i class="fab fa-facebook" style="color:#1877f2"></i> Facebook URL</label><input id="pFB" class="ah-input" value="${p.social_facebook||''}" placeholder="https://facebook.com/..."></div>
          <div><label class="lbl">IMDb URL</label><input id="pIMDB" class="ah-input" value="${p.imdb_url||''}" placeholder="https://imdb.com/name/..."></div>
        </div>
      </div>
      <button class="btn-primary" style="padding:12px 32px" onclick="saveArtistProfile()"><i class="fas fa-save mr-2"></i>Save Profile</button>
    </div>
    <style>.lbl{font-size:12px;color:#64748b;display:block;margin-bottom:6px}</style>
  `;
}

function toggleIndustry(val, labelEl) {
  const cb = document.getElementById('ind_' + val);
  if (!cb) return;
  cb.checked = !cb.checked;
  if (cb.checked) {
    labelEl.style.border = '1px solid rgba(249,115,22,0.6)';
    labelEl.style.background = 'rgba(249,115,22,0.15)';
    labelEl.style.color = '#fb923c';
  } else {
    labelEl.style.border = '1px solid rgba(255,255,255,0.1)';
    labelEl.style.background = 'transparent';
    labelEl.style.color = '#94a3b8';
  }
}

function previewProfilePhoto(input) {
  const file = input.files[0];
  if (!file) return;
  if (file.size > 600 * 1024) { notify('Image must be under 500KB. Please compress it.', 'error'); return; }
  const reader = new FileReader();
  reader.onload = function(e) {
    const dataUrl = e.target.result;
    const preview = document.getElementById('profilePhotoPreview');
    preview.innerHTML = '<img src="'+dataUrl+'" style="width:100%;height:100%;object-fit:cover;border-radius:50%">';
    document.getElementById('pPhotoUrl').value = dataUrl;
    notify('✅ Photo ready to save!', 'success');
  };
  reader.readAsDataURL(file);
}

async function saveArtistProfile() {
  const langs = document.getElementById('pLangs').value.split(',').map(l => l.trim()).filter(Boolean);
  // Collect selected industries from checkboxes
  const industryCheckboxes = document.querySelectorAll('#pIndustriesBox input[type="checkbox"]:checked');
  const industries = Array.from(industryCheckboxes).map(cb => cb.value);
  if (industries.length === 0) return notify('कमीत कमी एक Industry select करा!', 'error');

  const photoUrl = document.getElementById('pPhotoUrl')?.value || '';

  const data = {
    stage_name: document.getElementById('pStageName').value,
    category: document.getElementById('pCategory').value,
    industry: industries[0], // primary (backward compat)
    industries: industries,  // all selected
    experience_years: parseInt(document.getElementById('pExp').value) || 0,
    city: document.getElementById('pCity').value,
    state: document.getElementById('pState').value,
    bio: document.getElementById('pBio').value,
    languages: JSON.stringify(langs),
    profile_photo_url: photoUrl || null,
    social_instagram: document.getElementById('pInsta').value,
    social_youtube: document.getElementById('pYT').value,
    social_facebook: document.getElementById('pFB').value,
    imdb_url: document.getElementById('pIMDB').value
  };
  const btn = document.querySelector('[onclick="saveArtistProfile()"]');
  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Saving...'; }
  const res = await api('PUT', '/api/artists/profile', data);
  if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-save mr-2"></i>Save Profile'; }
  if (res.success) { notify('✅ Profile saved successfully!', 'success'); renderArtistDashboard(); }
  else notify(res.error || 'Failed to save', 'error');
}

// ---- Artist Works ----
async function renderArtistWorks() {
  setPage('My Works & Portfolio');
  const res = await api('GET', '/api/artists/my/profile');
  const works = res.profile?.works || [];
  const past = works.filter(w => w.status === 'released');
  const current = works.filter(w => w.status === 'ongoing');
  const upcoming = works.filter(w => w.status === 'upcoming');
  document.getElementById('pageContent').innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1.5rem;flex-wrap:wrap;gap:10px">
      <div style="display:flex;gap:8px">
        <button class="tab-btn active" onclick="filterWorks('all',this)">All (${works.length})</button>
        <button class="tab-btn" onclick="filterWorks('released',this)">Released (${past.length})</button>
        <button class="tab-btn" onclick="filterWorks('ongoing',this)">Ongoing (${current.length})</button>
        <button class="tab-btn" onclick="filterWorks('upcoming',this)">Upcoming (${upcoming.length})</button>
      </div>
      <button class="btn-primary" onclick="showAddWork()"><i class="fas fa-plus mr-2"></i>Add Work</button>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:1rem" id="worksList">
      ${works.length === 0 ? '<div class="ah-card" style="padding:2rem;text-align:center;color:#64748b;grid-column:1/-1">No works added yet. Add your movies, nataks, albums!</div>' :
        works.map(w => workCard(w)).join('')}
    </div>
  `;
}

function workCard(w) {
  const typeIcons = { movie:'🎬', web_series:'📺', natak:'🎭', album:'🎵', tv_show:'📡', advertisement:'📢', other:'🎪' };
  const statusColors = { released:'#10b981', upcoming:'#f59e0b', ongoing:'#3b82f6' };
  return `<div class="ah-card" style="padding:1.2rem" data-status="${w.status}">
    <div style="display:flex;justify-content:space-between;align-items:flex-start">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
        <span style="font-size:1.5rem">${typeIcons[w.type]||'🎪'}</span>
        <div>
          <div style="font-weight:700;font-size:14px">${w.title}</div>
          <div style="font-size:12px;color:#64748b">${w.type.replace('_',' ')} · ${w.year||'N/A'}</div>
        </div>
      </div>
      <div style="display:flex;gap:4px">
        <button onclick="editWork(${w.id})" style="background:rgba(124,58,237,0.2);border:none;color:#a78bfa;width:28px;height:28px;border-radius:6px;cursor:pointer;font-size:11px"><i class="fas fa-edit"></i></button>
        <button onclick="deleteWork(${w.id})" style="background:rgba(239,68,68,0.2);border:none;color:#ef4444;width:28px;height:28px;border-radius:6px;cursor:pointer;font-size:11px"><i class="fas fa-trash"></i></button>
      </div>
    </div>
    ${w.role ? `<div style="font-size:13px;color:#94a3b8">Role: <strong>${w.role}</strong></div>` : ''}
    ${w.platform ? `<div style="font-size:12px;color:#64748b">Platform: ${w.platform}</div>` : ''}
    <div style="margin-top:8px">
      <span class="badge" style="background:${statusColors[w.status]}22;color:${statusColors[w.status]}">${w.status}</span>
    </div>
  </div>`;
}

function filterWorks(status, btn) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('#worksList [data-status]').forEach(el => {
    el.style.display = (status === 'all' || el.dataset.status === status) ? 'block' : 'none';
  });
}

function showAddWork() {
  showWorkModal();
}

function showWorkModal(work = null) {
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.id = 'workModal';
  modal.innerHTML = `
    <div class="modal">
      <h3 style="font-weight:700;color:#a78bfa;margin-bottom:1.5rem">${work ? 'Edit' : 'Add'} Work / Credit</h3>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px">
        <div><label class="lbl">Title *</label><input id="wTitle" class="ah-input" value="${work?.title||''}" placeholder="Movie/Show/Album title"></div>
        <div><label class="lbl">Type *</label>
          <select id="wType" class="ah-input">
            ${['movie','web_series','natak','album','tv_show','advertisement','other'].map(t => `<option value="${t}" ${work?.type===t?'selected':''}>${t.replace('_',' ')}</option>`).join('')}
          </select>
        </div>
        <div><label class="lbl">Your Role</label><input id="wRole" class="ah-input" value="${work?.role||''}" placeholder="Lead Actor, Playback Singer..."></div>
        <div><label class="lbl">Year</label><input id="wYear" class="ah-input" type="number" value="${work?.year||new Date().getFullYear()}" min="1950" max="2030"></div>
        <div><label class="lbl">Status</label>
          <select id="wStatus" class="ah-input">
            <option value="released" ${work?.status==='released'?'selected':''}>Released</option>
            <option value="ongoing" ${work?.status==='ongoing'?'selected':''}>Ongoing / Current</option>
            <option value="upcoming" ${work?.status==='upcoming'?'selected':''}>Upcoming</option>
          </select>
        </div>
        <div><label class="lbl">Platform</label>
          <select id="wPlatform" class="ah-input">
            ${['theater','netflix','amazon','hotstar','zee5','sonyliv','youtube','other'].map(p => `<option value="${p}" ${work?.platform===p?'selected':''}>${p.charAt(0).toUpperCase()+p.slice(1)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div style="margin-bottom:1rem"><label class="lbl">Description</label><textarea id="wDesc" class="ah-input" rows="2">${work?.description||''}</textarea></div>
      <div style="margin-bottom:1.5rem"><label class="lbl">Poster/Thumbnail URL</label><input id="wPoster" class="ah-input" value="${work?.poster_url||''}" placeholder="https://..."></div>
      <div style="display:flex;gap:10px;justify-content:flex-end">
        <button class="btn-outline" onclick="closeWorkModal()">Cancel</button>
        <button class="btn-primary" onclick="saveWork(${work?.id||null})">${work ? 'Update' : 'Add Work'}</button>
      </div>
      <style>.lbl{font-size:12px;color:#64748b;display:block;margin-bottom:6px}</style>
    </div>
  `;
  document.body.appendChild(modal);
}

function closeWorkModal() {
  const m = document.getElementById('workModal');
  if (m) m.remove();
}

async function saveWork(id) {
  const data = {
    title: document.getElementById('wTitle').value,
    type: document.getElementById('wType').value,
    role: document.getElementById('wRole').value,
    year: parseInt(document.getElementById('wYear').value),
    status: document.getElementById('wStatus').value,
    platform: document.getElementById('wPlatform').value,
    description: document.getElementById('wDesc').value,
    poster_url: document.getElementById('wPoster').value
  };
  if (!data.title) return notify('Title is required', 'error');
  const res = id ? await api('PUT', `/api/artists/works/${id}`, data) : await api('POST', '/api/artists/works', data);
  if (res.success || res.id) { notify(id ? 'Work updated!' : 'Work added!', 'success'); closeWorkModal(); renderArtistWorks(); }
  else notify(res.error || 'Failed', 'error');
}

async function deleteWork(id) {
  if (!confirm('Delete this work?')) return;
  const res = await api('DELETE', `/api/artists/works/${id}`);
  if (res.success) { notify('Deleted!'); renderArtistWorks(); }
}

function editWork(id) {
  // Find work from current data - re-fetch
  api('GET', '/api/artists/my/profile').then(res => {
    const work = res.profile?.works?.find(w => w.id === id);
    if (work) showWorkModal(work);
  });
}

// ---- Artist Calendar ----
async function renderArtistCalendar() {
  setPage('Availability Calendar');
  const res = await api('GET', '/api/artists/my/profile');
  const availability = res.profile?.availability || [];
  const availMap = {};
  availability.forEach(a => { availMap[a.date] = a.status; });

  const now = new Date();
  let viewYear = now.getFullYear();
  let viewMonth = now.getMonth();

  function renderCal(year, month) {
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const monthName = new Date(year, month).toLocaleString('default', { month: 'long' });
    const days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    let html = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1rem">
        <button onclick="changeCalMonth(-1)" style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);color:#94a3b8;width:36px;height:36px;border-radius:8px;cursor:pointer"><i class="fas fa-chevron-left"></i></button>
        <div style="font-size:1.1rem;font-weight:700">${monthName} ${year}</div>
        <button onclick="changeCalMonth(1)" style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);color:#94a3b8;width:36px;height:36px;border-radius:8px;cursor:pointer"><i class="fas fa-chevron-right"></i></button>
      </div>
      <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin-bottom:8px">
        ${days.map(d => `<div style="text-align:center;font-size:12px;color:#475569;padding:6px 0;font-weight:600">${d}</div>`).join('')}
      </div>
      <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px">
        ${Array(firstDay).fill('<div></div>').join('')}
        ${Array.from({length:daysInMonth},(_,i)=>{
          const d = i+1;
          const dateStr = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
          const status = availMap[dateStr] || '';
          const isPast = new Date(dateStr) < new Date(now.toDateString());
          const cls = isPast ? 'cal-empty' : status === 'available' ? 'cal-available' : status === 'booked' ? 'cal-booked' : status === 'blocked' ? 'cal-blocked' : '';
          return `<div class="cal-day ${cls}" ${!isPast?`onclick="toggleDate('${dateStr}')"`:''}>${d}</div>`;
        }).join('')}
      </div>
      <div style="display:flex;gap:1rem;margin-top:1rem;flex-wrap:wrap">
        <div style="display:flex;align-items:center;gap:6px;font-size:12px"><div style="width:16px;height:16px;border-radius:4px;background:rgba(16,185,129,0.2);border:1px solid #10b981"></div> Available</div>
        <div style="display:flex;align-items:center;gap:6px;font-size:12px"><div style="width:16px;height:16px;border-radius:4px;background:rgba(239,68,68,0.2);border:1px solid #ef4444"></div> Booked</div>
        <div style="display:flex;align-items:center;gap:6px;font-size:12px"><div style="width:16px;height:16px;border-radius:4px;background:rgba(107,114,128,0.2);border:1px solid #6b7280"></div> Blocked</div>
      </div>
    `;
    return html;
  }

  window.changeCalMonth = function(dir) {
    viewMonth += dir;
    if (viewMonth > 11) { viewMonth = 0; viewYear++; }
    if (viewMonth < 0) { viewMonth = 11; viewYear--; }
    document.getElementById('calContainer').innerHTML = renderCal(viewYear, viewMonth);
  };

  window.toggleDate = async function(dateStr) {
    const current = availMap[dateStr] || '';
    const next = current === '' || current === 'blocked' ? 'available' : current === 'available' ? 'blocked' : 'available';
    availMap[dateStr] = next;
    const res2 = await api('POST', '/api/artists/availability', { dates: [{ date: dateStr, status: next }] });
    if (res2.success) {
      notify(dateStr + ' marked as ' + next, 'success');
      document.getElementById('calContainer').innerHTML = renderCal(viewYear, viewMonth);
    }
  };

  document.getElementById('pageContent').innerHTML = `
    <div style="max-width:600px;margin:0 auto">
      <div class="ah-card" style="padding:1.5rem;margin-bottom:1.5rem">
        <p style="color:#94a3b8;font-size:14px;margin-bottom:1rem"><i class="fas fa-info-circle mr-2" style="color:#3b82f6"></i>Click on any date to toggle between <strong style="color:#10b981">Available</strong> and <strong style="color:#6b7280">Blocked</strong>. Booked dates are set automatically.</p>
        <div id="calContainer">${renderCal(viewYear, viewMonth)}</div>
      </div>
    </div>
  `;
}

// ---- Artist Rates ----
async function renderArtistRates() {
  setPage('My Rate Packages');
  const res = await api('GET', '/api/artists/my/profile');
  const rates = res.profile?.rates || [];
  const eventTypes = ['corporate','wedding','concert','natak','film_shoot','tv_shoot','daily_soap','other'];
  document.getElementById('pageContent').innerHTML = `
    <div style="max-width:700px;margin:0 auto">
      <div class="ah-card" style="padding:1.5rem;margin-bottom:1.5rem">
        <h3 style="font-weight:700;color:#f59e0b;margin-bottom:1.5rem"><i class="fas fa-plus mr-2"></i>Add / Update Rate</h3>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-bottom:1rem">
          <div><label style="font-size:12px;color:#64748b;display:block;margin-bottom:6px">Event Type</label>
            <select id="rEventType" class="ah-input">
              ${eventTypes.map(t => `<option value="${t}">${t.replace('_',' ').toUpperCase()}</option>`).join('')}
            </select>
          </div>
          <div><label style="font-size:12px;color:#64748b;display:block;margin-bottom:6px">Min Rate (₹)</label>
            <input id="rMin" class="ah-input" type="number" placeholder="50000" min="0">
          </div>
          <div><label style="font-size:12px;color:#64748b;display:block;margin-bottom:6px">Max Rate (₹)</label>
            <input id="rMax" class="ah-input" type="number" placeholder="100000" min="0">
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:1rem">
          <div><label style="font-size:12px;color:#64748b;display:block;margin-bottom:6px">Base Duration (hours)</label>
            <input id="rDuration" class="ah-input" type="number" placeholder="2" min="1" max="24">
          </div>
          <div><label style="font-size:12px;color:#64748b;display:block;margin-bottom:6px">Notes</label>
            <input id="rNotes" class="ah-input" placeholder="Travel extra, etc...">
          </div>
        </div>
        <label style="display:flex;align-items:center;gap:8px;font-size:14px;color:#94a3b8;margin-bottom:1rem;cursor:pointer">
          <input type="checkbox" id="rTravel" style="width:16px;height:16px;accent-color:#7c3aed"> Travel/accommodation included in rate
        </label>
        <button class="btn-gold" onclick="saveRate()"><i class="fas fa-save mr-2"></i>Save Rate</button>
      </div>
      <div class="ah-card" style="padding:1.5rem">
        <h3 style="font-weight:700;margin-bottom:1rem">Current Rates</h3>
        ${rates.length === 0 ? '<div style="color:#64748b;text-align:center;padding:1rem">No rates set yet</div>' :
          `<div style="display:grid;gap:10px">${rates.map(r => `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:12px;background:rgba(255,255,255,0.03);border-radius:8px;border:1px solid rgba(255,255,255,0.05);flex-wrap:wrap;gap:8px">
              <div>
                <div style="font-weight:700;text-transform:capitalize">${r.event_type.replace('_',' ')}</div>
                <div style="font-size:1.1rem;color:#10b981;font-weight:800">₹${fmtNum(r.min_rate)} – ₹${fmtNum(r.max_rate)}</div>
                <div style="font-size:12px;color:#64748b">${r.duration_hours}h base · ${r.travel_included?'Travel included':'Travel extra'} ${r.notes?'· '+r.notes:''}</div>
              </div>
              <button onclick="deleteRate(${r.id})" style="background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.2);color:#ef4444;padding:6px 12px;border-radius:6px;cursor:pointer;font-size:12px">
                <i class="fas fa-trash"></i> Remove
              </button>
            </div>`).join('')}</div>`
        }
      </div>
    </div>
  `;
}

async function saveRate() {
  const data = {
    event_type: document.getElementById('rEventType').value,
    min_rate: parseInt(document.getElementById('rMin').value),
    max_rate: parseInt(document.getElementById('rMax').value),
    duration_hours: parseInt(document.getElementById('rDuration').value) || 2,
    travel_included: document.getElementById('rTravel').checked ? 1 : 0,
    notes: document.getElementById('rNotes').value
  };
  if (!data.min_rate || !data.max_rate) return notify('Enter min and max rates', 'error');
  if (data.min_rate > data.max_rate) return notify('Min rate cannot be greater than max', 'error');
  const res = await api('POST', '/api/artists/rates', data);
  if (res.success) { notify('Rate saved!', 'success'); renderArtistRates(); }
  else notify(res.error || 'Failed', 'error');
}

async function deleteRate(id) {
  if (!confirm('Remove this rate?')) return;
  const res = await api('DELETE', `/api/artists/rates/${id}`);
  if (res.success) { notify('Rate removed'); renderArtistRates(); }
}

// ---- Artist Bookings ----
async function renderArtistBookings() {
  setPage('My Booking Requests');
  document.getElementById('pageContent').innerHTML = '<div style="text-align:center;padding:3rem"><i class="fas fa-spinner fa-spin" style="font-size:2rem;color:#7c3aed"></i></div>';
  const res = await api('GET', '/api/artists/bookings/my');
  const bookings = res.bookings || [];
  document.getElementById('pageContent').innerHTML = `
    <div style="display:grid;gap:1rem">
      ${bookings.length === 0 ? '<div class="ah-card" style="padding:3rem;text-align:center;color:#64748b"><i class="fas fa-inbox" style="font-size:3rem;display:block;margin-bottom:1rem"></i>No booking requests yet</div>' :
        bookings.map(b => `
          <div class="ah-card" style="padding:1.5rem">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px">
              <div>
                <div style="font-size:1.1rem;font-weight:700">${b.event_title}</div>
                <div style="color:#64748b;font-size:13px;margin-top:4px">
                  <i class="fas fa-calendar mr-1"></i>${b.event_date} · <i class="fas fa-tag mr-1"></i>${b.event_type} · <i class="fas fa-map-marker-alt mr-1"></i>${b.city||'N/A'}
                </div>
                <div style="margin-top:8px">
                  <span style="color:#10b981;font-size:1.1rem;font-weight:800">₹${fmtNum(b.offered_amount)}</span>
                  <span style="color:#64748b;font-size:13px"> offered</span>
                </div>
                <div style="font-size:13px;color:#94a3b8;margin-top:6px">By: ${b.organizer_name} · ${b.organizer_phone||''}</div>
                ${b.message ? `<div style="font-size:13px;color:#64748b;margin-top:6px;background:rgba(255,255,255,0.03);padding:8px;border-radius:6px">"${b.message}"</div>` : ''}
              </div>
              <div style="display:flex;flex-direction:column;align-items:flex-end;gap:8px">
                <span class="badge badge-${b.status==='accepted'?'approved':b.status==='rejected'?'rejected':b.status==='confirmed'?'confirmed':b.status==='cancelled'?'rejected':'pending'}">${b.status}</span>
                ${b.status === 'pending' ? `
                  <div style="display:flex;gap:6px">
                    <button class="btn-success" style="padding:6px 16px;font-size:13px" onclick="respondBooking(${b.id},'accepted')"><i class="fas fa-check mr-1"></i>Accept</button>
                    <button class="btn-danger" style="padding:6px 16px;font-size:13px" onclick="respondBooking(${b.id},'rejected')"><i class="fas fa-times mr-1"></i>Decline</button>
                  </div>
                ` : ''}
                ${b.status === 'confirmed' ? `<div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px"><span style="color:#10b981;font-size:13px;font-weight:600">✅ Confirmed! Payment in process</span></div>` : ''}
                ${(b.status === 'accepted' || b.status === 'confirmed') ? `
                  <button onclick="showCancelBookingModal(${b.id},'${(b.event_title||'Event').replace(/'/g,"\\'")}',${b.status==='confirmed'?'true':'false'},'renderArtistBookings')" style="background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.3);color:#f87171;padding:4px 10px;border-radius:6px;cursor:pointer;font-size:11px"><i class="fas fa-ban mr-1"></i>Cancel</button>
                ` : ''}
              </div>
            </div>
          </div>`).join('')}
    </div>
  `;
}

async function respondBooking(id, status) {
  let note = '';
  if (status === 'rejected') {
    note = prompt('Reason for declining (optional):') || '';
  }
  const res = await api('PUT', `/api/artists/bookings/${id}/respond`, { status, note });
  if (res.success) { notify(res.message, 'success'); renderArtistBookings(); }
  else notify(res.error || 'Failed', 'error');
}

// ---- Cancel Booking (50% Refund Policy) ----
function showCancelBookingModal(bookingId, eventTitle, hasPaid, callerFn) {
  const old = document.getElementById('cancelBookingModal');
  if (old) old.remove();
  const modal = document.createElement('div');
  modal.id = 'cancelBookingModal';
  modal.className = 'modal-backdrop';
  modal.style.display = 'flex';
  modal.innerHTML = `
    <div class="modal" style="max-width:460px">
      <div style="text-align:center;margin-bottom:1.5rem">
        <div style="font-size:2.8rem;margin-bottom:0.5rem">⚠️</div>
        <h2 style="font-weight:900;background:linear-gradient(135deg,#ef4444,#f97316);-webkit-background-clip:text;-webkit-text-fill-color:transparent;margin:0;font-size:1.4rem">Cancel Booking</h2>
        <p style="color:#94a3b8;font-size:13px;margin-top:6px">Event: <strong style="color:#e2e8f0">${eventTitle}</strong></p>
      </div>
      ${hasPaid ? `
      <div style="background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.3);border-radius:10px;padding:12px;margin-bottom:1.2rem">
        <div style="font-weight:700;color:#fbbf24;font-size:13px;margin-bottom:6px"><i class="fas fa-info-circle mr-1"></i>Cancellation Policy</div>
        <div style="font-size:12px;color:#d97706">
          • Payment झाल्यामुळे <strong>50% Refund</strong> applicable आहे<br>
          • उरलेले 50% platform fee म्हणून retained केले जाईल<br>
          • Refund 3-5 business days मध्ये process होईल
        </div>
      </div>` : `
      <div style="background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.2);border-radius:10px;padding:12px;margin-bottom:1.2rem">
        <div style="font-size:12px;color:#6ee7b7">
          <i class="fas fa-check-circle mr-1"></i>Payment न झाल्यामुळे कोणताही refund deduction नाही. Booking free cancel होईल.
        </div>
      </div>`}
      <div style="margin-bottom:1.5rem">
        <label style="font-size:13px;color:#94a3b8;display:block;margin-bottom:6px">Cancellation Reason <span style="color:#ef4444">*</span></label>
        <textarea id="cancelReason" class="ah-input" rows="3" placeholder="Cancel करण्याचे कारण सांगा..."></textarea>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <button class="btn-outline" onclick="document.getElementById('cancelBookingModal').remove()">
          <i class="fas fa-arrow-left mr-1"></i>Back
        </button>
        <button class="btn-danger" id="confirmCancelBtn" onclick="doConfirmCancel(${bookingId},'${callerFn}')" style="background:linear-gradient(135deg,#ef4444,#dc2626)">
          <i class="fas fa-times mr-1"></i>${hasPaid ? 'Cancel & Get 50% Refund' : 'Cancel Booking'}
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
  setTimeout(() => document.getElementById('cancelReason')?.focus(), 100);
}

async function doConfirmCancel(bookingId, callerFn) {
  const reason = document.getElementById('cancelReason')?.value?.trim();
  if (!reason) return notify('कृपया cancellation reason टाका', 'error');
  const btn = document.getElementById('confirmCancelBtn');
  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i>Cancelling...'; }
  const res = await api('POST', `/api/payments/cancel/${bookingId}`, { reason });
  if (res.success) {
    document.getElementById('cancelBookingModal')?.remove();
    notify(`✅ Booking cancelled. ${res.refund_amount > 0 ? 'Refund ₹'+fmtNum(res.refund_amount)+' process होईल.' : 'No payment was made.'}`, 'success');
    if (callerFn === 'renderArtistBookings') renderArtistBookings();
    else if (callerFn === 'renderMyEvents') renderMyEvents();
    else if (callerFn === 'renderAdminPayments') renderAdminPayments();
    else if (callerFn === 'viewEventDetail') viewEventDetail(window._lastEventId);
  } else {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-times mr-1"></i>Cancel Booking'; }
    notify(res.error || 'Failed to cancel', 'error');
  }
}

// ---- Artist Payments ----
async function renderArtistPayments() {
  setPage('My Earnings');
  const res = await api('GET', '/api/payments/my');
  const payments = res.payments || [];
  const total = payments.filter(p => p.payment_status === 'released_to_artist').reduce((s, p) => s + p.artist_amount, 0);
  const pending = payments.filter(p => p.payment_status === 'paid_to_platform').reduce((s, p) => s + p.artist_amount, 0);
  document.getElementById('pageContent').innerHTML = `
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:1rem;margin-bottom:1.5rem">
      ${statCard('Total Earned', '₹'+fmtNum(total), 'fa-rupee-sign', '#10b981')}
      ${statCard('Pending Release', '₹'+fmtNum(pending), 'fa-clock', '#f59e0b')}
      ${statCard('Total Bookings', payments.length, 'fa-handshake', '#a78bfa')}
    </div>
    <div style="display:grid;gap:10px">
      ${payments.length === 0 ? '<div class="ah-card" style="padding:2rem;text-align:center;color:#64748b">No payments yet</div>' :
        payments.map(p => `
          <div class="ah-card" style="padding:1.2rem">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
              <div>
                <div style="font-weight:700">${p.event_title}</div>
                <div style="font-size:13px;color:#64748b">By: ${p.organizer_name} · ${p.event_date}</div>
                <div style="margin-top:6px">
                  <span style="color:#10b981;font-size:1.1rem;font-weight:800">₹${fmtNum(p.artist_amount)}</span>
                  <span style="color:#64748b;font-size:12px"> (90% of ₹${fmtNum(p.total_amount)})</span>
                </div>
              </div>
              <span class="badge ${p.payment_status==='released_to_artist'?'badge-approved':p.payment_status==='paid_to_platform'?'badge-confirmed':'badge-pending'}">${p.payment_status.replace(/_/g,' ')}</span>
            </div>
          </div>`).join('')}
    </div>
  `;
}

// ============================
// ORGANIZER DASHBOARD
// ============================
async function renderOrganizerDashboard() {
  setPage('Organizer Dashboard');
  const evRes = await api('GET', '/api/events');
  const events = evRes.events || [];
  const open = events.filter(e => e.status === 'open' || e.status === 'artists_requested').length;
  const confirmed = events.filter(e => e.status === 'confirmed').length;
  const completed = events.filter(e => e.status === 'completed').length;
  document.getElementById('pageContent').innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:1rem;margin-bottom:2rem">
      ${statCard('Total Events', events.length, 'fa-calendar', '#a78bfa')}
      ${statCard('Active Events', open, 'fa-clock', '#f59e0b')}
      ${statCard('Confirmed', confirmed, 'fa-check-circle', '#10b981')}
      ${statCard('Completed', completed, 'fa-flag', '#3b82f6')}
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem">
      <h3 style="font-weight:700;color:#e2e8f0">Recent Events</h3>
      <button class="btn-primary" onclick="renderCreateEvent()"><i class="fas fa-plus mr-2"></i>New Event</button>
    </div>
    <div style="display:grid;gap:10px">
      ${events.slice(0,5).length === 0 ? '<div class="ah-card" style="padding:2rem;text-align:center;color:#64748b">No events yet. Create your first event!</div>' :
        events.slice(0,5).map(e => eventCard(e)).join('')}
    </div>
  `;
}

function eventCard(e) {
  const statusColors = { open:'#f59e0b', artists_requested:'#3b82f6', confirmed:'#10b981', completed:'#a78bfa', cancelled:'#ef4444' };
  return `<div class="ah-card" style="padding:1.2rem;cursor:pointer" onclick="viewEventDetail(${e.id})">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:8px">
      <div>
        <div style="font-size:1rem;font-weight:700">${e.title}</div>
        <div style="font-size:13px;color:#64748b;margin-top:4px">
          <i class="fas fa-calendar mr-1"></i>${e.event_date} · 
          <i class="fas fa-tag mr-1"></i>${e.event_type.replace('_',' ')} ·
          <i class="fas fa-map-marker-alt mr-1"></i>${e.city||'N/A'}
        </div>
        <div style="font-size:13px;color:#94a3b8;margin-top:4px">Budget: <strong style="color:#10b981">₹${fmtNum(e.budget_min)} – ₹${fmtNum(e.budget_max)}</strong></div>
      </div>
      <span class="badge" style="background:${statusColors[e.status]||'#64748b'}22;color:${statusColors[e.status]||'#64748b'}">${e.status.replace('_',' ')}</span>
    </div>
  </div>`;
}

// ---- Create Event ----
function renderCreateEvent() {
  currentEventId = null; // Reset for new event
  setPage('Create New Event');
  document.getElementById('pageContent').innerHTML = `
    <div class="ah-card" style="padding:2rem;max-width:700px;margin:0 auto">
      <h3 style="font-weight:700;color:#34d399;margin-bottom:1.5rem"><i class="fas fa-calendar-plus mr-2"></i>Create Event</h3>
      <div style="margin-bottom:1rem">
        <label class="lbl">Event Title *</label>
        <input id="evTitle" class="ah-input" placeholder="E.g. Annual Company Gathering 2025">
      </div>
      <div class="form-grid-2" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:1rem">
        <div><label class="lbl">Event Type *</label>
          <select id="evType" class="ah-input" onchange="updateEventSearch()">
            ${['corporate','wedding','concert','natak','film_shoot','tv_shoot','daily_soap','other'].map(t => `<option value="${t}">${t.replace('_',' ').toUpperCase()}</option>`).join('')}
          </select>
        </div>
        <div><label class="lbl">Event Date *</label>
          <input id="evDate" class="ah-input" type="date" min="${new Date().toISOString().split('T')[0]}" onchange="updateEventSearch()">
        </div>
        <div><label class="lbl">Min Budget (₹) *</label>
          <input id="evBudgetMin" class="ah-input" type="number" placeholder="50000">
        </div>
        <div><label class="lbl">Max Budget (₹) *</label>
          <input id="evBudgetMax" class="ah-input" type="number" placeholder="150000" oninput="updateEventSearch()">
        </div>
        <div><label class="lbl">City</label>
          <input id="evCity" class="ah-input" placeholder="Mumbai">
        </div>
        <div><label class="lbl">Duration (hours)</label>
          <input id="evDuration" class="ah-input" type="number" value="2" min="1">
        </div>
      </div>
      <div style="margin-bottom:1rem">
        <label class="lbl">Venue</label>
        <input id="evVenue" class="ah-input" placeholder="Hotel Grand Hyatt, BKC">
      </div>
      <div style="margin-bottom:1rem">
        <label class="lbl">Event Description</label>
        <textarea id="evDesc" class="ah-input" rows="2" placeholder="Describe your event..."></textarea>
      </div>
      <div style="margin-bottom:1rem">
        <label class="lbl">Audience Size (approx)</label>
        <input id="evAudience" class="ah-input" type="number" placeholder="500">
      </div>
      <div style="margin-bottom:1.5rem">
        <label class="lbl">Special Requirements</label>
        <textarea id="evReq" class="ah-input" rows="2" placeholder="Any specific requirements for the artist..."></textarea>
      </div>
      <button class="btn-gold" style="padding:12px 32px;font-size:1rem;width:100%" id="createEventBtn" onclick="submitCreateEvent()">
        <i class="fas fa-search mr-2"></i>Create Event & Find Artists
      </button>
    </div>
    <div id="suggestedArtists" style="max-width:700px;margin:1.5rem auto"></div>
    <style>.lbl{font-size:12px;color:#64748b;display:block;margin-bottom:6px}</style>
  `;
}

let currentEventId = null; // Tracks current active event for booking requests

async function submitCreateEvent() {
  const titleEl = document.getElementById('evTitle');
  const dateEl = document.getElementById('evDate');
  const budMinEl = document.getElementById('evBudgetMin');
  const budMaxEl = document.getElementById('evBudgetMax');

  if (!titleEl?.value.trim()) return notify('कृपया Event Title टाका!', 'error');
  if (!dateEl?.value) return notify('कृपया Event Date select करा!', 'error');
  if (!budMinEl?.value) return notify('कृपया Min Budget टाका!', 'error');
  if (!budMaxEl?.value) return notify('कृपया Max Budget टाका!', 'error');

  const data = {
    title: titleEl.value.trim(),
    description: document.getElementById('evDesc')?.value || '',
    event_type: document.getElementById('evType').value,
    event_date: dateEl.value,
    budget_min: parseInt(budMinEl.value),
    budget_max: parseInt(budMaxEl.value),
    city: document.getElementById('evCity')?.value || '',
    duration_hours: parseInt(document.getElementById('evDuration')?.value) || 2,
    venue: document.getElementById('evVenue')?.value || '',
    audience_size: parseInt(document.getElementById('evAudience')?.value) || null,
    requirements: document.getElementById('evReq')?.value || ''
  };

  const btn = document.getElementById('createEventBtn');
  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Creating Event...'; }

  const res = await api('POST', '/api/events', data);

  if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-search mr-2"></i>Create Event & Find Artists'; }

  if (res.error) return notify('Error: ' + res.error, 'error');
  currentEventId = res.event_id;
  notify('🎉 Event created! Matching artists found!', 'success');
  renderSuggestedArtists(res.suggested_artists || [], data.budget_max);
  // Scroll to suggestions
  setTimeout(() => {
    const el = document.getElementById('suggestedArtists');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 300);
}

function renderSuggestedArtists(artists, budgetMax) {
  const container = document.getElementById('suggestedArtists');
  if (!container) return;
  if (artists.length === 0) {
    container.innerHTML = '<div class="ah-card" style="padding:1.5rem;text-align:center;color:#64748b">No matching artists found. Try adjusting your budget or date.</div>';
    return;
  }
  container.innerHTML = `
    <h3 style="font-weight:700;color:#f59e0b;margin-bottom:1rem"><i class="fas fa-star mr-2"></i>Matching Artists (${artists.length} found)</h3>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:1rem">
      ${artists.map(a => `
        <div class="ah-card" style="padding:1.2rem">
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
            <div style="width:48px;height:48px;border-radius:50%;background:linear-gradient(135deg,#7c3aed,#f59e0b);display:flex;align-items:center;justify-content:center;font-size:1.2rem;font-weight:700;flex-shrink:0">${a.name?a.name[0]:''}</div>
            <div>
              <div style="font-weight:700">${a.stage_name || a.name}</div>
              <div style="font-size:12px;color:#64748b">${a.category} · ${a.city||'N/A'}</div>
            </div>
          </div>
          ${a.rating ? `<div class="stars" style="font-size:13px;margin-bottom:8px">${'★'.repeat(Math.round(a.rating))} ${a.rating.toFixed(1)}</div>` : ''}
          <button class="btn-primary" style="width:100%;font-size:13px;padding:8px" onclick="sendRequest(${a.id},${budgetMax},'${(a.stage_name||a.name).replace(/'/g,"\\'")}')">
            <i class="fas fa-paper-plane mr-1"></i>Send Booking Request
          </button>
        </div>`).join('')}
    </div>
    <div style="margin-top:1rem">
      <button class="btn-outline" onclick="renderFindArtists()"><i class="fas fa-search mr-2"></i>Browse All Artists</button>
    </div>
  `;
}

async function updateEventSearch() {
  const type = document.getElementById('evType')?.value;
  const date = document.getElementById('evDate')?.value;
  const budgetMax = document.getElementById('evBudgetMax')?.value;
  if (!type || !date || !budgetMax) return;
  const res = await api('GET', `/api/events/suggestions/artists?event_type=${type}&date=${date}&budget_max=${budgetMax}`);
  if (res.artists && res.artists.length > 0) {
    const container = document.getElementById('suggestedArtists');
    if (container && !currentEventId) {
      container.innerHTML = `<div style="font-size:13px;color:#64748b;padding:12px;background:rgba(16,185,129,0.05);border:1px solid rgba(16,185,129,0.1);border-radius:8px"><i class="fas fa-info-circle mr-2" style="color:#10b981"></i>${res.artists.length} artists available for your criteria</div>`;
    }
  }
}

function sendRequest(artistId, budgetMax, artistName) {
  if (!currentEventId) return notify('Please create the event first', 'warning');
  const amount = prompt(`Enter offered amount for ${artistName} (max budget ₹${fmtNum(budgetMax)}):`);
  if (!amount || isNaN(amount)) return;
  const message = prompt('Add a message to the artist (optional):') || '';
  api('POST', `/api/events/${currentEventId}/request`, {
    artist_id: artistId,
    offered_amount: parseInt(amount),
    message
  }).then(res => {
    if (res.success) notify(`Request sent to ${artistName}!`, 'success');
    else notify(res.error || 'Failed to send request', 'error');
  });
}

// ---- My Events ----
async function renderMyEvents() {
  setPage('My Events');
  document.getElementById('pageContent').innerHTML = '<div style="text-align:center;padding:3rem"><i class="fas fa-spinner fa-spin" style="font-size:2rem;color:#7c3aed"></i></div>';
  const res = await api('GET', '/api/events');
  document.getElementById('pageContent').innerHTML = `
    <div style="display:flex;justify-content:flex-end;margin-bottom:1rem">
      <button class="btn-primary" onclick="renderCreateEvent()"><i class="fas fa-plus mr-2"></i>New Event</button>
    </div>
    <div style="display:grid;gap:1rem">
      ${(res.events||[]).length === 0 ? '<div class="ah-card" style="padding:3rem;text-align:center;color:#64748b">No events yet. Create your first event!</div>' :
        (res.events||[]).map(e => eventCard(e)).join('')}
    </div>
  `;
}

async function viewEventDetail(id) {
  window._lastEventId = id;
  setPage('Event Detail');
  const res = await api('GET', `/api/events/${id}`);
  if (res.error) return notify(res.error, 'error');
  const e = res.event;
  const bookings = e.bookings || [];
  document.getElementById('pageContent').innerHTML = `
    <button onclick="renderMyEvents()" style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);color:#94a3b8;padding:6px 14px;border-radius:6px;cursor:pointer;margin-bottom:1rem;font-size:13px">← Back</button>
    <div class="ah-card" style="padding:1.5rem;margin-bottom:1.5rem">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px">
        <div>
          <h2 style="font-size:1.4rem;font-weight:800;margin:0">${e.title}</h2>
          <div style="color:#64748b;font-size:13px;margin-top:6px">
            <span><i class="fas fa-calendar mr-1"></i>${e.event_date}</span> · 
            <span><i class="fas fa-tag mr-1"></i>${e.event_type}</span> · 
            <span><i class="fas fa-map-marker-alt mr-1"></i>${e.venue||''} ${e.city||''}</span>
          </div>
          <div style="margin-top:8px;color:#10b981;font-weight:700">Budget: ₹${fmtNum(e.budget_min)} – ₹${fmtNum(e.budget_max)}</div>
        </div>
        <span class="badge badge-${e.status==='confirmed'?'approved':e.status==='open'?'pending':'approved'}">${e.status}</span>
      </div>
    </div>
    <h3 style="font-weight:700;margin-bottom:1rem;color:#f59e0b"><i class="fas fa-handshake mr-2"></i>Booking Requests (${bookings.length})</h3>
    ${bookings.length === 0 ? '<div class="ah-card" style="padding:2rem;text-align:center;color:#64748b">No booking requests yet. Find artists and send requests.</div>' :
      `<div style="display:grid;gap:1rem">${bookings.map(b => `
        <div class="ah-card" style="padding:1.2rem">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
            <div style="display:flex;align-items:center;gap:10px">
              <div style="width:44px;height:44px;border-radius:50%;background:linear-gradient(135deg,#7c3aed,#f59e0b);display:flex;align-items:center;justify-content:center;font-weight:700">${b.artist_name?b.artist_name[0]:''}</div>
              <div>
                <div style="font-weight:700">${b.stage_name || b.artist_name}</div>
                <div style="font-size:12px;color:#64748b">${b.category} · ⭐${b.rating||'N/A'}</div>
                <div style="font-size:13px;color:#10b981;font-weight:600;margin-top:4px">Offered: ₹${fmtNum(b.offered_amount)}</div>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:8px">
              <span class="badge badge-${b.status==='accepted'?'approved':b.status==='rejected'?'rejected':b.status==='confirmed'?'confirmed':'pending'}">${b.status}</span>
              ${b.status === 'accepted' && e.status !== 'confirmed' ? `
                <button class="btn-success" style="padding:6px 16px;font-size:13px" onclick="confirmArtist(${e.id},${b.id})">
                  <i class="fas fa-check mr-1"></i>Confirm & Pay
                </button>` : ''}
              ${(b.status === 'accepted' || b.status === 'confirmed') && b.status !== 'cancelled' ? `
                <button onclick="showCancelBookingModal(${b.id},'${(e.title||'Event').replace(/'/g,"\\'")}',${b.status==='confirmed'?'true':'false'},'viewEventDetail')" style="background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.3);color:#f87171;padding:5px 12px;border-radius:6px;cursor:pointer;font-size:12px"><i class="fas fa-ban mr-1"></i>Cancel Booking</button>
              ` : ''}
            </div>
          </div>
          ${b.artist_response_note ? `<div style="margin-top:8px;font-size:13px;color:#94a3b8;background:rgba(255,255,255,0.03);padding:8px;border-radius:6px">${b.artist_response_note}</div>` : ''}
        </div>`).join('')}</div>`
    }
    ${e.status === 'open' || e.status === 'artists_requested' ? `<div style="margin-top:1.5rem"><button class="btn-outline" onclick="renderFindArtists()"><i class="fas fa-search mr-2"></i>Find More Artists</button></div>` : ''}
  `;
}

async function confirmArtist(eventId, bookingId) {
  if (!confirm('Confirm this artist? You will be taken to payment.')) return;
  const res = await api('POST', `/api/events/${eventId}/confirm/${bookingId}`, {});
  if (res.success) {
    notify(res.message, 'success');
    const pi = res.payment_info;
    showPaymentModal(bookingId, pi);
  } else notify(res.error || 'Failed', 'error');
}

function showPaymentModal(bookingId, pi) {
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.id = 'payModal';
  modal.innerHTML = `
    <div class="modal">
      <h3 style="font-weight:700;color:#f59e0b;margin-bottom:1.5rem"><i class="fas fa-lock mr-2"></i>Secure Payment</h3>
      <div style="background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.2);border-radius:10px;padding:1rem;margin-bottom:1.5rem">
        <div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:14px">
          <span style="color:#94a3b8">Total Amount</span>
          <span style="font-weight:700;color:#e2e8f0">₹${fmtNum(pi.total)}</span>
        </div>
        <div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:14px">
          <span style="color:#94a3b8">Platform Fee (10%)</span>
          <span style="color:#f59e0b">₹${fmtNum(pi.platform_fee)}</span>
        </div>
        <div style="display:flex;justify-content:space-between;padding-top:8px;border-top:1px solid rgba(255,255,255,0.1);font-size:14px">
          <span style="color:#94a3b8">Artist Gets (90%)</span>
          <span style="color:#10b981;font-weight:700">₹${fmtNum(pi.artist_amount)}</span>
        </div>
        <p style="font-size:12px;color:#64748b;margin-top:10px"><i class="fas fa-shield-alt mr-1" style="color:#10b981"></i>Payment held securely until event completion</p>
      </div>
      <div style="margin-bottom:1rem">
        <label style="font-size:13px;color:#94a3b8;display:block;margin-bottom:8px">Payment Method</label>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          ${['upi','netbanking','card','wallet'].map(m => `
            <label style="display:flex;align-items:center;gap:8px;padding:10px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);border-radius:8px;cursor:pointer;font-size:13px">
              <input type="radio" name="payMethod" value="${m}" style="accent-color:#7c3aed" ${m==='upi'?'checked':''}>${m.toUpperCase()}
            </label>`).join('')}
        </div>
      </div>
      <div id="upiField" style="margin-bottom:1.5rem">
        <label style="font-size:12px;color:#64748b;display:block;margin-bottom:6px">UPI ID</label>
        <input id="upiInput" class="ah-input" placeholder="yourname@upi">
      </div>
      <button class="btn-gold" style="width:100%;padding:12px;font-size:1rem" onclick="processPayment(${bookingId})">
        <i class="fas fa-lock mr-2"></i>Pay ₹${fmtNum(pi.total)} Securely
      </button>
      <button onclick="closePayModal()" style="width:100%;margin-top:10px;background:transparent;border:1px solid rgba(255,255,255,0.1);color:#64748b;padding:10px;border-radius:8px;cursor:pointer">Cancel</button>
    </div>
  `;
  document.body.appendChild(modal);
  document.querySelectorAll('input[name="payMethod"]').forEach(r => {
    r.addEventListener('change', () => {
      document.getElementById('upiField').style.display = r.value === 'upi' ? 'block' : 'none';
    });
  });
}

function closePayModal() {
  const m = document.getElementById('payModal');
  if (m) m.remove();
}

async function processPayment(bookingId) {
  const method = document.querySelector('input[name="payMethod"]:checked')?.value || 'upi';
  const upiId = document.getElementById('upiInput')?.value;
  const res = await api('POST', '/api/payments/process', {
    booking_id: bookingId,
    payment_method: method,
    upi_id: upiId
  });
  if (res.success) {
    closePayModal();
    notify(`Payment of ₹${fmtNum(res.payment_summary.total_paid)} successful! TXN: ${res.payment_summary.transaction_id}`, 'success');
    renderMyEvents();
  } else notify(res.error || 'Payment failed', 'error');
}

// ---- Find Artists ----
async function renderFindArtists() {
  setPage('Find Artists');
  document.getElementById('pageContent').innerHTML = `
    <div class="ah-card" style="padding:1.5rem;margin-bottom:1.5rem">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px">
        <div><label style="font-size:12px;color:#64748b;display:block;margin-bottom:6px">Category</label>
          <select id="fCategory" class="ah-input" onchange="searchArtists()">
            <option value="">All Categories</option>
            ${['actor','singer','dancer','comedian','anchor','band','other'].map(c => `<option value="${c}">${c.charAt(0).toUpperCase()+c.slice(1)}</option>`).join('')}
          </select>
        </div>
        <div><label style="font-size:12px;color:#64748b;display:block;margin-bottom:6px">Event Type</label>
          <select id="fEventType" class="ah-input">
            <option value="">Any Event</option>
            ${['corporate','wedding','concert','natak','film_shoot','tv_shoot','daily_soap'].map(t => `<option value="${t}">${t.replace('_',' ')}</option>`).join('')}
          </select>
        </div>
        <div><label style="font-size:12px;color:#64748b;display:block;margin-bottom:6px">Available Date</label>
          <input id="fDate" class="ah-input" type="date">
        </div>
        <div><label style="font-size:12px;color:#64748b;display:block;margin-bottom:6px">Max Budget (₹)</label>
          <input id="fBudget" class="ah-input" type="number" placeholder="100000">
        </div>
        <div><label style="font-size:12px;color:#64748b;display:block;margin-bottom:6px">Search by Name</label>
          <input id="fSearch" class="ah-input" placeholder="Artist name...">
        </div>
        <div style="display:flex;align-items:flex-end">
          <button class="btn-primary" style="width:100%;padding:10px" onclick="searchArtists()"><i class="fas fa-search mr-2"></i>Search</button>
        </div>
      </div>
    </div>
    <div id="artistResults"><div style="text-align:center;padding:2rem;color:#64748b">Enter search criteria and press Search</div></div>
  `;
  searchArtists();
}

async function searchArtists() {
  const params = new URLSearchParams();
  const cat = document.getElementById('fCategory')?.value;
  const et = document.getElementById('fEventType')?.value;
  const date = document.getElementById('fDate')?.value;
  const budget = document.getElementById('fBudget')?.value;
  const search = document.getElementById('fSearch')?.value;
  if (cat) params.append('category', cat);
  if (et) params.append('event_type', et);
  if (date) params.append('date', date);
  if (budget && et) { params.append('budget_max', budget); }
  if (search) params.append('search', search);

  document.getElementById('artistResults').innerHTML = '<div style="text-align:center;padding:2rem"><i class="fas fa-spinner fa-spin" style="font-size:1.5rem;color:#7c3aed"></i></div>';
  const res = await api('GET', '/api/artists?' + params.toString());
  const artists = res.artists || [];

  document.getElementById('artistResults').innerHTML = artists.length === 0
    ? '<div class="ah-card" style="padding:2rem;text-align:center;color:#64748b">No artists found matching your criteria</div>'
    : `<div style="margin-bottom:1rem;color:#94a3b8;font-size:14px">${artists.length} artist(s) found</div>
       <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:1rem">
         ${artists.map(a => artistSearchCard(a)).join('')}
       </div>`;
}

function artistSearchCard(a) {
  let ratesHtml = '';
  if (a.rates) {
    const ratesList = a.rates.split(',').slice(0, 3).map(r => {
      const [type, range] = r.split(':');
      if (!range) return '';
      const [min, max] = range.split('-');
      return `<div style="font-size:12px;color:#10b981">₹${fmtNum(parseInt(min||0))}–₹${fmtNum(parseInt(max||0))} <span style="color:#64748b">(${type.replace('_',' ')})</span></div>`;
    }).join('');
    ratesHtml = ratesList;
  }
  return `<div class="ah-card" style="padding:1.2rem">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
      <div style="width:52px;height:52px;border-radius:50%;background:linear-gradient(135deg,#7c3aed,#f59e0b);display:flex;align-items:center;justify-content:center;font-size:1.3rem;font-weight:700;flex-shrink:0">${a.name?a.name[0]:''}</div>
      <div style="flex:1">
        <div style="font-weight:700">${a.stage_name || a.name}</div>
        <div style="font-size:12px;color:#64748b">${a.category} · ${a.city||''}</div>
        ${a.rating ? `<div class="stars" style="font-size:12px">★ ${parseFloat(a.rating).toFixed(1)} (${a.rating_count||0})</div>` : ''}
      </div>
    </div>
    ${ratesHtml ? `<div style="margin-bottom:10px">${ratesHtml}</div>` : ''}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
      <button class="btn-outline" style="font-size:12px;padding:6px" onclick="viewArtistPublic(${a.id})"><i class="fas fa-eye mr-1"></i>View Profile</button>
      <button class="btn-primary" style="font-size:12px;padding:6px" onclick="quickSendRequest(${a.id},'${(a.stage_name||a.name).replace(/'/g,"\\'")}')"><i class="fas fa-paper-plane mr-1"></i>Send Request</button>
    </div>
  </div>`;
}

async function viewArtistPublic(id) {
  setPage('Artist Profile');
  const res = await api('GET', `/api/artists/${id}`);
  if (res.error) return notify(res.error, 'error');
  const a = res.artist;
  const works = a.works || [];
  const rates = a.rates || [];
  const avail = a.availability || [];
  const availDates = avail.filter(v => v.status === 'available').map(v => v.date);
  document.getElementById('pageContent').innerHTML = `
    <button onclick="renderFindArtists()" style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);color:#94a3b8;padding:6px 14px;border-radius:6px;cursor:pointer;margin-bottom:1rem;font-size:13px">← Back</button>
    <div class="ah-card gradient-border" style="padding:2rem;margin-bottom:1.5rem">
      <div style="display:flex;align-items:flex-start;gap:1.5rem;flex-wrap:wrap">
        <div style="width:80px;height:80px;border-radius:50%;background:linear-gradient(135deg,#7c3aed,#f59e0b);display:flex;align-items:center;justify-content:center;font-size:2rem;font-weight:700;flex-shrink:0">${a.name?a.name[0]:''}</div>
        <div style="flex:1">
          <h2 style="font-size:1.5rem;font-weight:800;margin:0">${a.stage_name || a.name}</h2>
          <div style="color:#64748b;margin-top:4px">${a.category} · ${a.industry||''} · ${a.city||''}, ${a.state||''}</div>
          ${a.rating ? `<div class="stars" style="margin-top:4px">★ ${parseFloat(a.rating).toFixed(1)} · ${a.experience_years||0} years experience</div>` : ''}
          <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">
            ${a.social_instagram ? `<a href="${a.social_instagram}" target="_blank" style="color:#e4405f;font-size:20px"><i class="fab fa-instagram"></i></a>` : ''}
            ${a.social_youtube ? `<a href="${a.social_youtube}" target="_blank" style="color:#ff0000;font-size:20px"><i class="fab fa-youtube"></i></a>` : ''}
            ${a.social_facebook ? `<a href="${a.social_facebook}" target="_blank" style="color:#1877f2;font-size:20px"><i class="fab fa-facebook"></i></a>` : ''}
            ${a.imdb_url ? `<a href="${a.imdb_url}" target="_blank" style="color:#f5c518;font-size:13px;border:1px solid #f5c518;padding:2px 8px;border-radius:4px">IMDb</a>` : ''}
          </div>
        </div>
        <button class="btn-gold" onclick="quickSendRequest(${a.id},'${(a.stage_name||a.name).replace(/'/g,"\\'")}')">
          <i class="fas fa-paper-plane mr-2"></i>Send Booking Request
        </button>
      </div>
      ${a.bio ? `<p style="color:#94a3b8;margin-top:1rem;font-size:14px;line-height:1.7">${a.bio}</p>` : ''}
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:1.5rem;flex-wrap:wrap">
      <div class="ah-card" style="padding:1.5rem">
        <h3 style="font-weight:700;color:#f59e0b;margin-bottom:1rem"><i class="fas fa-tags mr-2"></i>Rate Packages</h3>
        ${rates.length === 0 ? '<div style="color:#64748b;font-size:13px">Rates not specified</div>' :
          rates.map(r => `<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.05);font-size:13px">
            <span style="text-transform:capitalize;color:#94a3b8">${r.event_type.replace('_',' ')}</span>
            <span style="color:#10b981;font-weight:700">₹${fmtNum(r.min_rate)} – ₹${fmtNum(r.max_rate)}</span>
          </div>`).join('')}
      </div>
      <div class="ah-card" style="padding:1.5rem">
        <h3 style="font-weight:700;color:#a78bfa;margin-bottom:1rem"><i class="fas fa-calendar-check mr-2"></i>Available Dates (Next 30 days)</h3>
        ${availDates.length === 0 ? '<div style="color:#64748b;font-size:13px">No availability set</div>' :
          `<div style="display:flex;flex-wrap:wrap;gap:6px">${availDates.slice(0,12).map(d => `<span style="background:rgba(16,185,129,0.15);color:#10b981;border:1px solid rgba(16,185,129,0.3);padding:4px 10px;border-radius:6px;font-size:12px;font-weight:600">${d}</span>`).join('')}</div>`}
      </div>
    </div>
    <div class="ah-card" style="padding:1.5rem;margin-top:1.5rem">
      <h3 style="font-weight:700;color:#e2e8f0;margin-bottom:1rem"><i class="fas fa-film mr-2"></i>Works & Credits (${works.length})</h3>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px">
        ${works.length === 0 ? '<div style="color:#64748b;font-size:13px">No works listed</div>' :
          works.map(w => workCard(w)).join('')}
      </div>
    </div>
  `;
}

async function quickSendRequest(artistId, artistName) {
  const evRes = await api('GET', '/api/events');
  const openEvents = (evRes.events || []).filter(e => ['open','artists_requested'].includes(e.status));
  if (openEvents.length === 0) {
    if (confirm('No open events found. Create a new event first?')) renderCreateEvent();
    return;
  }
  const eventOptions = openEvents.map((e,i) => `${i+1}. ${e.title} (${e.event_date})`).join('\n');
  const choice = prompt(`Select event number to send request to ${artistName}:\n${eventOptions}`);
  if (!choice || isNaN(parseInt(choice))) return;
  const event = openEvents[parseInt(choice) - 1];
  if (!event) return notify('Invalid selection', 'error');
  const amount = prompt(`Enter offered amount for ${artistName}:\nEvent: ${event.title}`);
  if (!amount || isNaN(amount)) return;
  const msg = prompt('Message to artist (optional):') || '';
  const res = await api('POST', `/api/events/${event.id}/request`, { artist_id: artistId, offered_amount: parseInt(amount), message: msg });
  if (res.success) notify(`Request sent to ${artistName}!`, 'success');
  else notify(res.error || 'Failed', 'error');
}

// ---- Organizer Payments ----
async function renderOrgPayments() {
  setPage('My Payments');
  const res = await api('GET', '/api/payments/my');
  const payments = res.payments || [];
  const total = payments.reduce((s, p) => s + p.total_amount, 0);
  document.getElementById('pageContent').innerHTML = `
    <div style="margin-bottom:1.5rem">${statCard('Total Spent', '₹'+fmtNum(total), 'fa-rupee-sign', '#f43f5e')}</div>
    <div style="display:grid;gap:10px">
      ${payments.length === 0 ? '<div class="ah-card" style="padding:2rem;text-align:center;color:#64748b">No payments yet</div>' :
        payments.map(p => `
          <div class="ah-card" style="padding:1.2rem">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
              <div>
                <div style="font-weight:700">${p.event_title}</div>
                <div style="font-size:13px;color:#64748b">Artist: ${p.artist_name} · ${p.event_date}</div>
                <div style="font-size:1.1rem;color:#f59e0b;font-weight:800;margin-top:4px">₹${fmtNum(p.total_amount)}</div>
                ${p.transaction_id ? `<div style="font-size:12px;color:#475569">TXN: ${p.transaction_id}</div>` : ''}
              </div>
              <span class="badge ${p.payment_status==='released_to_artist'?'badge-approved':p.payment_status==='paid_to_platform'?'badge-confirmed':'badge-pending'}">${p.payment_status.replace(/_/g,' ')}</span>
            </div>
          </div>`).join('')}
    </div>
  `;
}

// ---- Utilities ----
function fmtNum(n) {
  if (!n) return '0';
  if (n >= 100000) return (n/100000).toFixed(1) + 'L';
  if (n >= 1000) return (n/1000).toFixed(0) + 'K';
  return n.toLocaleString('en-IN');
}

function filterAdminArtists(q) {
  document.querySelectorAll('#adminArtistList > div').forEach(el => {
    el.style.display = el.textContent.toLowerCase().includes(q.toLowerCase()) ? 'flex' : 'none';
  });
}

function filterAdminArtistsByStatus(status) {
  if (!status) { renderAllArtists(); return; }
  api('GET', `/api/admin/artists?status=${status}`).then(res => {
    const list = document.getElementById('adminArtistList');
    if (list) list.innerHTML = (res.artists||[]).map(a => `
      <div class="ah-card" style="padding:1rem;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
        <div style="display:flex;align-items:center;gap:12px">
          <div style="width:44px;height:44px;border-radius:50%;background:linear-gradient(135deg,#7c3aed,#f59e0b);display:flex;align-items:center;justify-content:center;font-weight:700">${a.name?a.name[0]:''}</div>
          <div>
            <div style="font-weight:600">${a.name}</div>
            <div style="font-size:12px;color:#64748b">${a.email} · ${a.category||'N/A'}</div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <span class="badge badge-${a.approval_status}">${a.approval_status}</span>
          ${a.approval_status==='pending'?`<button class="btn-success" style="padding:4px 12px;font-size:12px" onclick="approveArtist(${a.user_id})">Approve</button>`:''}
        </div>
      </div>`).join('');
  });
}

// ---- Init ----
window.addEventListener('load', () => {
  setTimeout(() => {
    const loadingEl = document.getElementById('loading');
    if (loadingEl) {
      loadingEl.style.display = 'none';
      loadingEl.style.visibility = 'hidden';
      loadingEl.style.pointerEvents = 'none';
    }
    // Ensure body scrolls freely
    document.body.style.overflow = 'auto';
    document.documentElement.style.overflow = 'auto';
    document.documentElement.style.overflowX = 'hidden';

    const token = localStorage.getItem('ah_token');
    const user = localStorage.getItem('ah_user');
    if (token && user) {
      try {
        currentUser = JSON.parse(user);
        initApp();
      } catch(e) {
        localStorage.removeItem('ah_token');
        localStorage.removeItem('ah_user');
        showApp('landingPage');
      }
    } else {
      showApp('landingPage');
      // Auto-open register modal if ?ref= present in URL
      const urlRef = new URLSearchParams(window.location.search).get('ref');
      if (urlRef) {
        setTimeout(() => showRegister('artist'), 600);
      }
    }
  }, 800);
});

// Close notifications on outside click
document.addEventListener('click', function(e) {
  const dd = document.getElementById('notifDropdown');
  const btn = e.target.closest('[onclick*="toggleNotifications"]');
  if (dd && !btn && !dd.contains(e.target)) dd.style.display = 'none';
});
