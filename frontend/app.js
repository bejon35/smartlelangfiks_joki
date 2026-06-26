
// Menentukan alamat API sesuai port frontend yang sedang dibuka.
const API = ['5173', '5174', '3000', '4173'].includes(window.location.port) ? 'http://127.0.0.1:8000' : window.location.origin;
// Mengubah alamat HTTP menjadi WebSocket untuk fitur live bidding.
const WS_API = API.replace(/^http/, 'ws');
// Menyimpan state global frontend agar data tidak tersebar di banyak variabel.
const state = {
  // Menyimpan token JWT dari localStorage bila user sebelumnya sudah login.
  token: localStorage.getItem('lt_token') || '',
  // Menyimpan data user aktif dari endpoint /auth/me.
  user: null,
  // Menyimpan daftar lelang yang dimuat dari backend.
  auctions: [],
  // Menyimpan daftar transaksi yang dimuat dari backend.
  transactions: [],
  // Menyimpan daftar pembayaran yang dimuat dari backend.
  payments: [],
  // Menyimpan rekomendasi harga AI terakhir untuk form petani.
  latestRecommendation: null,
  // Menyimpan harga pembuka yang ditulis penjual sebelum saran harga dihitung.
  basePriceBeforeRecommendation: null,
  // Menyimpan koneksi WebSocket live bidding yang sedang aktif.
  liveSocket: null,
  // Timer frontend untuk memperbarui hitung mundur pembayaran 30 menit.
  paymentDeadlineTimer: null,
  // Mencegah refresh berulang ketika hitung mundur baru saja habis.
  deadlineRefreshAt: 0,
};
// Helper query selector agar pemanggilan elemen lebih ringkas.
const $ = (selector, root = document) => root.querySelector(selector);
// Helper query selector all agar hasil NodeList langsung menjadi Array.
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
// Mengambil nama halaman dari atribut body untuk menentukan inisialisasi fitur.
const currentPage = document.body.dataset.page || 'home';
// Daftar halaman yang hanya boleh dibuka setelah pengguna berhasil login.
const protectedPageFiles = new Set(['lelang.html', 'petani.html', 'pembeli.html', 'admin.html', 'transaksi.html', 'pengiriman.html', 'pengaturan.html']);

// Membuat URL login dengan tujuan aman setelah autentikasi berhasil.
function loginHref(nextHref = '') {
  const cleanNext = String(nextHref || '').replace(/^\.\//, '').split('#')[0];
  if (!protectedPageFiles.has(cleanNext)) return './login.html';
  return `./login.html?next=${encodeURIComponent(cleanNext)}`;
}

// Mengambil tujuan setelah login hanya dari daftar halaman internal yang diizinkan.
function requestedNextHref() {
  const next = new URLSearchParams(window.location.search).get('next') || '';
  const cleanNext = next.replace(/^\.\//, '').split('#')[0];
  return protectedPageFiles.has(cleanNext) ? `./${cleanNext}` : '';
}

// Memastikan tujuan setelah login sesuai dengan role akun. Admin boleh membuka seluruh halaman operasional.
function canRoleOpenHref(role, href) {
  const file = String(href || '').replace(/^\.\//, '').split('?')[0].split('#')[0];
  if (!file || file === 'index.html' || file === 'login.html') return true;
  if (role === 'admin') return protectedPageFiles.has(file);
  if (['lelang.html', 'transaksi.html', 'pengiriman.html', 'pengaturan.html'].includes(file)) return ['petani', 'pembeli'].includes(role);
  if (file === 'petani.html') return role === 'petani';
  if (file === 'pembeli.html') return role === 'pembeli';
  return false;
}

// Menentukan halaman workspace berdasarkan jenis akun yang tersimpan pada backend.
function workspaceHref(role) {
  // Mengarahkan petani ke workspace pembuatan dan monitoring lelang.
  if (role === 'petani') return './petani.html';
  // Mengarahkan admin ke workspace monitoring sistem.
  if (role === 'admin') return './admin.html';
  // Mengarahkan pembeli atau user belum dikenali ke workspace pembeli sebagai fallback aman.
  return './pembeli.html';
}

// Membuat label jenis akun agar istilah teknis role tidak perlu tampil di header.
function accountTypeLabel(role) {
  // Peta label jenis akun yang ditampilkan hanya pada halaman pengaturan.
  const map = { admin: 'Admin Sistem', petani: 'Penjual', pembeli: 'Pembeli' };
  // Mengembalikan label sesuai role atau strip bila role belum tersedia.
  return map[role] || '-';
}

// Menentukan class tema visual berdasarkan role agar setiap area kerja punya warna penanda.
function roleThemeClass(role) {
  // Admin menggunakan kuning, penjual menggunakan hijau, dan pembeli menggunakan biru.
  const map = { admin: 'theme-admin', petani: 'theme-penjual', pembeli: 'theme-pembeli' };
  // Mengembalikan class tema atau string kosong bila belum login.
  return map[role] || '';
}

// Memasang tema role pada body tanpa menampilkan role di header utama.
function applyRoleTheme() {
  // Menghapus seluruh class tema lama agar warna tidak tertinggal saat ganti akun.
  document.body.classList.remove('theme-admin', 'theme-penjual', 'theme-pembeli');
  // Menambahkan tema sesuai akun aktif bila user sudah login.
  if (state.user) document.body.classList.add(roleThemeClass(state.user.role));
}

// Mengubah daftar role backend menjadi label yang ramah pengguna.
function allowedRoleLabels(roles = []) {
  // Menghasilkan label role yang dipisahkan koma untuk pesan akses ditolak.
  return roles.map(accountTypeLabel).join(', ');
}

// Menentukan apakah halaman aktif termasuk kelompok workspace role.
function isWorkspacePage(page) {
  // Halaman petani, pembeli, dan admin diperlakukan sebagai satu menu netral bernama Workspace.
  return ['petani', 'pembeli', 'admin'].includes(page);
}

// Mengubah angka menjadi format rupiah Indonesia.
function formatCurrency(value) {
  // Membuat formatter mata uang Rupiah tanpa digit desimal.
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value || 0));
}

// Mengubah tanggal ISO dari backend menjadi format Indonesia.
function formatDate(value) {
  // Mengembalikan strip bila tanggal tidak tersedia.
  if (!value) return '-';
  // Memformat tanggal dan jam agar mudah dibaca pengguna lokal.
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

// Membersihkan teks sebelum dimasukkan ke innerHTML agar aman dari karakter HTML mentah.
function escapeHtml(value) {
  // Mengonversi nilai null atau undefined menjadi string kosong yang aman.
  return String(value ?? '')
    // Mengganti ampersand agar tidak dibaca sebagai entity HTML.
    .replaceAll('&', '&amp;')
    // Mengganti tanda lebih kecil agar tidak membuka tag HTML.
    .replaceAll('<', '&lt;')
    // Mengganti tanda lebih besar agar tidak menutup tag HTML.
    .replaceAll('>', '&gt;')
    // Mengganti kutip ganda agar aman di atribut HTML.
    .replaceAll('"', '&quot;')
    // Mengganti kutip tunggal agar aman di atribut HTML.
    .replaceAll("'", '&#039;');
}

// Mengubah path file backend menjadi URL yang dapat dibuka dari mode Vite maupun mode satu server.
function resolveAssetUrl(path) {
  const value = String(path || '').trim();
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith('/')) return `${API}${value}`;
  return `${API}/${value.replace(/^\.\//, '')}`;
}

// Membuat label status menjadi bahasa Indonesia yang lebih jelas.
function statusLabel(status) {
  // Peta label status dari backend ke teks frontend.
  const map = { open: 'Dibuka', closed: 'Ditutup', cancelled: 'Dibatalkan', draft: 'Draft', pending_payment: 'Menunggu Bayar', paid: 'Lunas', failed: 'Kedaluwarsa/Gagal', pending: 'Menunggu Pembayaran', waiting_confirmation: 'Menunggu Konfirmasi', packed: 'Dikemas', shipped: 'Dikirim', delivered: 'Diterima' };
  // Mengembalikan label yang cocok atau status asli bila tidak terdaftar.
  return map[status] || status || '-';
}

// Menghitung sisa waktu pembayaran dari deadline ISO yang dikirim backend.
function paymentTimeRemaining(deadline) {
  const target = Date.parse(deadline || '');
  if (!Number.isFinite(target)) return null;
  return Math.max(0, target - Date.now());
}

// Memformat sisa waktu menjadi MM:SS agar mudah dipantau pembeli dan admin.
function formatPaymentCountdown(deadline) {
  const remaining = paymentTimeRemaining(deadline);
  if (remaining === null) return '--:--';
  const totalSeconds = Math.ceil(remaining / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

// Membuat panel tenggat pembayaran yang diperbarui setiap detik.
function renderPaymentDeadline(deadline, compact = false) {
  if (!deadline) return '';
  const countdown = formatPaymentCountdown(deadline);
  return `<div class="payment-deadline ${compact ? 'is-compact' : ''}" data-payment-deadline="${escapeHtml(deadline)}"><span>Batas pembayaran</span><strong data-deadline-countdown>${countdown}</strong><small>30 menit sejak transaksi dibuat</small></div>`;
}

// Memperbarui seluruh countdown dan meminta data baru saat tenggat berakhir.
function startPaymentDeadlineTicker() {
  if (state.paymentDeadlineTimer) window.clearInterval(state.paymentDeadlineTimer);
  const tick = async () => {
    const nodes = $$('[data-payment-deadline]');
    let hasExpired = false;
    nodes.forEach((node) => {
      const remaining = paymentTimeRemaining(node.dataset.paymentDeadline);
      const output = $('[data-deadline-countdown]', node);
      if (!output || remaining === null) return;
      output.textContent = remaining > 0 ? formatPaymentCountdown(node.dataset.paymentDeadline) : 'WAKTU HABIS';
      node.classList.toggle('is-expired', remaining <= 0);
      if (remaining <= 0) hasExpired = true;
    });
    if (hasExpired && Date.now() - state.deadlineRefreshAt > 5000 && state.token) {
      state.deadlineRefreshAt = Date.now();
      try { await refreshCurrentPageData(); } catch (_) { /* refresh berikutnya akan mencoba lagi */ }
    }
  };
  tick();
  state.paymentDeadlineTimer = window.setInterval(tick, 1000);
}

// Mengambil kategori produk dari pilihan radio Sayur atau Buah.
function selectedCategory() {
  const selected = $('input[name="category"]:checked');
  return selected ? selected.value : '';
}

// Menentukan ikon komoditas sederhana berdasarkan kategori produk.
function cropIcon(category = '') {
  // Menormalkan kategori menjadi huruf kecil agar pencarian lebih stabil.
  const value = String(category).toLowerCase();
  // Mengembalikan ikon padi untuk kategori beras atau padi.
  if (value.includes('beras') || value.includes('padi')) return '🌾';
  // Mengembalikan ikon cabai untuk kategori cabai.
  if (value.includes('cabai') || value.includes('chili')) return '🌶️';
  // Mengembalikan ikon kentang untuk kategori kentang.
  if (value.includes('kentang')) return '🥔';
  // Mengembalikan ikon sayuran untuk kategori sayur.
  if (value.includes('sayur')) return '🥬';
  // Mengembalikan ikon buah untuk kategori buah.
  if (value.includes('buah')) return '🍊';
  // Mengembalikan ikon kopi untuk kategori kopi.
  if (value.includes('kopi')) return '☕';
  // Mengembalikan ikon default bila kategori tidak dikenali.
  return '🌱';
}

// Menampilkan pesan kecil di kanan bawah layar.
function toast(title, message = '', type = 'success') {
  // Mengambil wrapper toast dari halaman.
  const wrap = $('#toastWrap');
  // Menghentikan fungsi bila wrapper tidak tersedia.
  if (!wrap) return;
  // Membuat elemen toast baru.
  const node = document.createElement('div');
  // Memberi class berdasarkan tipe pesan.
  node.className = `toast ${type}`;
  // Mengisi konten toast dengan teks yang sudah diamankan.
  node.innerHTML = `<strong>${escapeHtml(title)}</strong><p>${escapeHtml(message)}</p>`;
  // Menambahkan toast ke wrapper.
  wrap.appendChild(node);
  // Mengatur timer untuk menghilangkan toast otomatis.
  window.setTimeout(() => {
    // Membuat animasi toast memudar.
    node.style.opacity = '0';
    // Menggeser toast sedikit ke bawah saat hilang.
    node.style.transform = 'translateY(8px)';
    // Menghapus node setelah animasi selesai.
    window.setTimeout(() => node.remove(), 200);
  }, 3600);
}

// Menyimpan atau menghapus token JWT pada state dan localStorage.
function setToken(token) {
  // Menyimpan token baru ke state global.
  state.token = token || '';
  // Menyimpan token ke localStorage bila tersedia.
  if (state.token) localStorage.setItem('lt_token', state.token);
  // Menghapus token dari localStorage bila kosong.
  else localStorage.removeItem('lt_token');
}

// Membuat header Authorization untuk endpoint yang membutuhkan login.
function authHeaders(extra = {}) {
  // Menyalin header tambahan agar tidak mengubah objek asli.
  const headers = { ...extra };
  // Menambahkan Bearer token bila user sudah login.
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  // Mengembalikan header siap pakai.
  return headers;
}

// Helper fetch terpusat agar penanganan error API konsisten.
async function request(path, options = {}) {
  // Mengirim request ke backend sesuai path dan opsi yang diberikan.
  const res = await fetch(`${API}${path}`, options);
  // Membaca content-type untuk menentukan cara parsing respons.
  const contentType = res.headers.get('content-type') || '';
  // Mengubah respons JSON menjadi objek, selain itu menjadi teks biasa.
  const data = contentType.includes('application/json') ? await res.json() : await res.text();
  // Mengecek status HTTP dan menyiapkan pesan error bila gagal.
  if (!res.ok) {
    // Mengambil detail error dari respons FastAPI bila tersedia.
    const detail = typeof data === 'object' && data !== null ? data.detail : data;
    // Menggabungkan error validasi Pydantic agar mudah dibaca.
    const message = Array.isArray(detail) ? detail.map((item) => item.msg || item).join(', ') : detail;
    // Melempar error agar bisa ditangkap oleh pemanggil.
    throw new Error(message || `Request gagal: ${res.status}`);
  }
  // Mengembalikan data sukses ke pemanggil.
  return data;
}

// Memuat data user aktif berdasarkan token yang tersimpan.
async function hydrateUser() {
  // Mengosongkan user bila token belum ada.
  if (!state.token) {
    state.user = null;
    updateSessionUi();
    return;
  }
  // Mencoba mengambil profil user dari backend.
  try {
    // Memanggil endpoint /auth/me dengan token JWT.
    state.user = await request('/auth/me', { headers: authHeaders() });
  } catch (error) {
    // Menghapus token bila token invalid atau expired.
    setToken('');
    // Mengosongkan user aktif setelah token dihapus.
    state.user = null;
  }
  // Memperbarui tampilan header sesuai status login.
  updateSessionUi();
  // Memperbarui warna penanda role setelah data user diketahui.
  applyRoleTheme();
}

// Memperbarui nama user, tombol login, tombol logout, link workspace, dan navigasi aktif.
function updateSessionUi() {
  // Mengambil elemen nama sesi di header.
  const sessionName = $('#sessionName');
  // Mengambil link login di header.
  const loginLink = $('#loginLink');
  // Mengambil tombol logout di header.
  const logoutBtn = $('#logoutBtn');
  // Mengambil link workspace netral yang tidak menampilkan nama role.
  const workspaceLink = $('#workspaceLink');
  // Menampilkan nama akun saja tanpa menyebutkan role pada header.
  if (state.user && sessionName) sessionName.textContent = state.user.name;
  // Menampilkan status belum login bila user tidak ada.
  if (!state.user && sessionName) sessionName.textContent = 'Belum login';
  // Mengarahkan menu Workspace ke halaman sesuai jenis akun setelah user login.
  if (workspaceLink) workspaceLink.href = state.user ? workspaceHref(state.user.role) : loginHref('');
  // Mengatur seluruh link operasional agar pengguna selalu login terlebih dahulu.
  $$('a[data-nav], a[data-auth-href]').forEach((link) => {
    const nav = link.dataset.nav || '';
    const declaredHref = link.dataset.authHref || link.getAttribute('href') || '';
    if (!link.dataset.originalHref && declaredHref && !declaredHref.includes('login.html?next=')) link.dataset.originalHref = declaredHref;
    const originalHref = link.dataset.authHref || link.dataset.originalHref || declaredHref;
    const requiresLogin = Boolean(link.dataset.authHref) || ['lelang', 'workspace', 'transaksi', 'pengiriman', 'pengaturan'].includes(nav);
    if (!requiresLogin) return;
    if (!state.user) {
      const targetHref = nav === 'workspace' ? '' : originalHref;
      link.href = loginHref(targetHref);
      link.setAttribute('aria-label', `${link.textContent.trim()} — login diperlukan`);
      return;
    }
    if (nav === 'workspace') {
      link.href = workspaceHref(state.user.role);
    } else if (originalHref && canRoleOpenHref(state.user.role, originalHref)) {
      link.href = originalHref;
    } else {
      link.href = workspaceHref(state.user.role);
    }
    link.removeAttribute('aria-label');
  });
  // Menyembunyikan tombol Masuk setelah sesi aktif. toggleAttribute dipakai agar status DOM konsisten di seluruh halaman.
  if (loginLink) loginLink.toggleAttribute('hidden', Boolean(state.user));
  // Menampilkan hanya tombol Keluar setelah sesi aktif.
  if (logoutBtn) logoutBtn.toggleAttribute('hidden', !state.user);
  // Menyembunyikan seluruh ajakan login lain setelah sesi aktif agar tidak ada tombol Masuk ganda.
  $$('[data-guest-only]').forEach((element) => element.toggleAttribute('hidden', Boolean(state.user)));
  // Menampilkan aksi khusus user setelah login dan mengarahkannya ke workspace sesuai role.
  $$('[data-user-only]').forEach((element) => {
    element.toggleAttribute('hidden', !state.user);
    if (state.user && element.matches('a')) element.href = workspaceHref(state.user.role);
  });
  // Menandai navigasi halaman aktif, termasuk halaman role sebagai menu Workspace.
  $$('[data-nav]').forEach((link) => {
    // Memeriksa apakah link mewakili halaman yang sedang dibuka.
    const directActive = link.dataset.nav === currentPage;
    // Memeriksa apakah link workspace harus aktif untuk halaman petani, pembeli, atau admin.
    const workspaceActive = link.dataset.nav === 'workspace' && isWorkspacePage(currentPage);
    // Mengaktifkan class active bila salah satu kondisi terpenuhi.
    link.classList.toggle('active', directActive || workspaceActive);
  });
}

// Melakukan penjagaan halaman berdasarkan role yang diizinkan.
function guardPage(roles = []) {
  // Mengizinkan halaman publik tanpa role khusus.
  if (!roles.length) return true;
  // Mengarahkan pengguna yang belum login ke halaman autentikasi dan menyimpan halaman tujuan.
  if (!state.user) {
    const currentFile = window.location.pathname.split('/').pop() || 'index.html';
    window.location.replace(loginHref(currentFile));
    return false;
  }
  // Admin sistem diberi hak inspeksi penuh ke seluruh workspace agar dapat mengecek halaman penjual, pembeli, transaksi, pengiriman, dan detail live.
  const isAdminOverride = state.user.role === 'admin';
  // Menampilkan pesan bila role user tidak sesuai dan bukan admin.
  if (!isAdminOverride && !roles.includes(state.user.role)) {
    showForbidden(roles);
    return false;
  }
  // Membuka konten setelah autentikasi dan role berhasil divalidasi.
  document.body.classList.remove('auth-pending');
  // Mengizinkan halaman bila user login dan role sesuai atau admin.
  return true;
}

// Mengganti konten main dengan pesan wajib login.
function showAuthRequired() {
  // Membuka body agar pesan autentikasi terlihat pada halaman protected.
  document.body.classList.remove('auth-pending');
  // Mengambil area main halaman.
  const main = $('main');
  // Menghentikan fungsi bila main tidak ditemukan.
  if (!main) return;
  // Menampilkan empty state dengan tombol login.
  main.innerHTML = `<section class="page-hero auth-state"><span class="eyebrow">Akses aman</span><h1>Silakan masuk terlebih dahulu.</h1><p>Halaman ini hanya dapat dibuka oleh akun yang sudah terverifikasi.</p><a class="btn btn-primary" href="./login.html">Masuk Sekarang</a></section>`;
}

// Mengganti konten main dengan pesan role tidak sesuai.
function showForbidden(roles) {
  // Membuka body agar pesan akses ditolak terlihat pada halaman protected.
  document.body.classList.remove('auth-pending');
  // Mengambil area main halaman.
  const main = $('main');
  // Menghentikan fungsi bila main tidak ditemukan.
  if (!main) return;
  // Menampilkan role yang diizinkan dalam teks.
  const allowed = allowedRoleLabels(roles);
  // Menampilkan pesan forbidden.
  main.innerHTML = `<section class="page-hero auth-state"><span class="eyebrow">Akses ditolak</span><h1>Akun Anda tidak memiliki izin untuk halaman ini.</h1><p>Halaman ini tersedia untuk: ${escapeHtml(allowed)}.</p><a class="btn btn-soft" href="./pengaturan.html">Lihat Pengaturan</a></section>`;
}

// Mengambil daftar lelang dari backend sesuai filter opsional.
async function loadAuctions(targetSelector = '#auctionList', forceStatus = '') {
  // Mengosongkan daftar bila user belum login karena endpoint membutuhkan token.
  if (!state.token) {
    renderEmpty(targetSelector, 'Login untuk memuat daftar lelang.');
    return [];
  }
  // Membuat query parameter pencarian.
  const params = new URLSearchParams();
  // Mengambil keyword dari input filter bila ada.
  const keyword = $('#searchKeyword')?.value?.trim();
  // Mengambil kategori dari input filter bila ada.
  const category = $('#filterCategory')?.value?.trim();
  // Mengambil status dari input filter bila ada atau forceStatus dari halaman tertentu.
  const status = forceStatus || $('#filterStatus')?.value || '';
  // Menambahkan keyword ke query bila tersedia.
  if (keyword) params.set('keyword', keyword);
  // Menambahkan kategori ke query bila tersedia.
  if (category) params.set('category', category);
  // Menambahkan status ke query bila tersedia.
  if (status) params.set('status', status);
  // Menyusun path endpoint beserta query string.
  const path = `/auctions${params.toString() ? `?${params.toString()}` : ''}`;
  // Mengambil data lelang dari backend.
  state.auctions = await request(path, { headers: authHeaders() });
  // Merender daftar lelang pada target yang diminta.
  renderAuctions(targetSelector, state.auctions);
  // Mengembalikan daftar lelang untuk fungsi lain.
  return state.auctions;
}

// Merender empty state pada container tertentu.
function renderEmpty(targetSelector, message) {
  // Mengambil container berdasarkan selector.
  const wrap = $(targetSelector);
  // Menghentikan fungsi bila container tidak ada di halaman.
  if (!wrap) return;
  // Mengisi container dengan pesan data kosong.
  wrap.innerHTML = `<div class="empty-state">${escapeHtml(message)}</div>`;
}

// Menentukan apakah user boleh melakukan bid pada lelang tertentu.
function canBid(item) {
  // Bid hanya boleh dilakukan oleh akun pembeli pada lelang yang masih terbuka.
  const roleAllowed = state.user && state.user.role === 'pembeli';
  return roleAllowed && item.status === 'open' && Number(item.seller_id) !== Number(state.user.id);
}

// Menentukan apakah user boleh menutup lelang tertentu.
function canClose(item) {
  // Admin dapat menutup semua lelang, sedangkan petani hanya miliknya sendiri.
  return state.user && item.status === 'open' && (state.user.role === 'admin' || state.user.id === item.seller_id);
}

// Merender daftar lelang menjadi kartu UI.
function renderAuctions(targetSelector, items) {
  // Mengambil container kartu lelang.
  const wrap = $(targetSelector);
  // Menghentikan fungsi bila container tidak ada.
  if (!wrap) return;
  // Menampilkan empty state bila daftar kosong.
  if (!items.length) {
    renderEmpty(targetSelector, 'Belum ada data lelang untuk ditampilkan.');
    return;
  }
  // Mengisi container dengan gabungan kartu lelang.
  wrap.innerHTML = items.map(renderAuctionCard).join('');
}

// Membuat satu kartu lelang dalam bentuk string HTML.
function renderAuctionCard(item) {
  // Menghitung nominal minimal bid berikutnya.
  const nextBid = Number(item.current_price || item.base_price || 0) + Number(item.min_bid_increment || 1000);
  // Kontrol bid hanya dirender untuk akun pembeli yang memang berhak melakukan penawaran.
  const bidControls = canBid(item) ? `<div class="inline-bid"><input data-bid-input="${item.id}" type="number" min="${nextBid}" step="1000" value="${nextBid}" /><button class="btn btn-primary btn-small" data-place-bid="${item.id}" type="button">Bid</button></div>` : '';
  // Menentukan tombol tutup lelang bila role berwenang.
  const closeButton = canClose(item) ? `<button class="btn btn-danger btn-small" data-close-auction="${item.id}" type="button">Tutup Lelang</button>` : '';
  // Menambahkan identitas penjual khusus pada tampilan admin tanpa membuka aksi bid.
  const adminSellerMeta = state.user?.role === 'admin' ? `<span>Penjual #${item.seller_id}</span>` : '';
  // Menampilkan gambar produk yang benar-benar tersimpan di server.
  const productImage = item.image_url
    ? `<div class="auction-product-image"><img src="${escapeHtml(resolveAssetUrl(item.image_url))}" alt="Foto ${escapeHtml(item.title)}" loading="lazy" /></div>`
    : `<div class="auction-product-image is-empty"><span>${cropIcon(item.category)}</span><small>Belum ada foto</small></div>`;
  // Mengembalikan markup kartu lelang.
  return `<article class="auction-card" data-auction-card="${item.id}">${productImage}<div class="auction-top"><span class="crop-icon">${cropIcon(item.category)}</span><span class="status-chip ${escapeHtml(item.status)}">${statusLabel(item.status)}</span></div><h3>${escapeHtml(item.title)}</h3><div class="auction-meta"><span>${escapeHtml(item.category)}</span><span>${escapeHtml(item.quantity)} ${escapeHtml(item.unit)}</span><span>${escapeHtml(item.quality_grade || '-')}</span>${adminSellerMeta}</div><div class="price-line"><span>Harga tertinggi</span><strong>${formatCurrency(item.current_price)}</strong><small>Saran: ${item.ai_recommended_price ? formatCurrency(item.ai_recommended_price) : '-'}</small></div><div class="card-actions">${bidControls}<button class="btn btn-light btn-small" data-live-auction="${item.id}" type="button">Buka Detail</button>${closeButton}</div></article>`;
}

// Memuat riwayat lelang milik user aktif.
async function loadMyAuctionHistory() {
  // Menghentikan fungsi bila container petani tidak tersedia.
  if (!$('#farmerAuctionList')) return;
  // Mengambil history dari endpoint backend.
  const items = await request('/auctions/history/me', { headers: authHeaders() });
  // Merender history ke halaman petani.
  renderAuctions('#farmerAuctionList', items);
  // Memperbarui total lelang petani.
  if ($('#farmerAuctionTotal')) $('#farmerAuctionTotal').textContent = items.length;
  // Memperbarui jumlah lelang aktif petani.
  if ($('#farmerOpenTotal')) $('#farmerOpenTotal').textContent = items.filter((item) => item.status === 'open').length;
}

// Mengambil rekomendasi harga AI untuk form petani.
async function handleRecommendation() {
  // Menyimpan harga awal yang ditentukan penjual sebelum rekomendasi dihitung.
  const originalBasePrice = Number($('#base_price').value);
  // Memastikan harga awal penjual valid agar pilihan pemulihan harga tidak menghasilkan nilai kosong atau nol.
  if (!Number.isFinite(originalBasePrice) || originalBasePrice <= 0) {
    throw new Error('Isi Harga Pembuka dengan nilai lebih dari Rp0 sebelum menghitung saran.');
  }
  // Menyusun payload rekomendasi dari field form.
  const payload = { category: selectedCategory(), quantity: Number($('#quantity').value), unit: $('#unit').value, quality_grade: $('#quality_grade').value, harvest_date: $('#harvest_date').value || null };
  // Mengirim payload ke endpoint AI price recommendation.
  const rec = await request('/auctions/price-recommendation', { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(payload) });
  // Menyimpan rekomendasi terakhir dan harga awal penjual ke state.
  state.latestRecommendation = rec;
  state.basePriceBeforeRecommendation = originalBasePrice;
  // Menampilkan rentang harga AI ke UI.
  $('#aiPriceValue').textContent = `${formatCurrency(rec.min_price)} - ${formatCurrency(rec.max_price)}`;
  // Menegaskan bahwa rekomendasi hanya menjadi bahan pertimbangan penjual.
  $('#aiPriceNote').textContent = `Saran utama ${formatCurrency(rec.recommended_price)} · Confidence ${Math.round((rec.confidence || 0) * 100)}%. Pilihan harga akhir tetap pada penjual.`;
  // Menampilkan dua pilihan harga setelah proses perhitungan selesai.
  $('#priceChoiceActions').hidden = false;
  $('#useAiPriceBtn').disabled = false;
  $('#useOriginalPriceBtn').disabled = false;
  // Mengubah label tombol agar penjual dapat memperbarui perhitungan bila data berubah.
  $('#recommendPriceBtn').textContent = 'Hitung Ulang';
}

// Membuat payload lelang baru dari form petani.
function buildAuctionPayload() {
  // Mengambil waktu saat ini sebagai start_time.
  const now = new Date();
  // Mengambil durasi lelang dari select durasi.
  const durationDays = Number($('#durationDays').value || 1);
  // Menghitung end_time berdasarkan durasi hari.
  const end = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);
  // Mengambil tanggal panen dari input date.
  const harvestDate = $('#harvest_date').value;
  // Mengembalikan objek payload sesuai schema FastAPI.
  return { title: $('#title').value.trim(), category: selectedCategory(), description: $('#description').value.trim(), quantity: Number($('#quantity').value), unit: $('#unit').value.trim(), quality_grade: $('#quality_grade').value, harvest_location: $('#harvest_location').value.trim(), harvest_date: harvestDate ? new Date(`${harvestDate}T00:00:00`).toISOString() : null, base_price: Number($('#base_price').value), min_bid_increment: Number($('#min_bid_increment').value), start_time: now.toISOString(), end_time: end.toISOString() };
}

// Mengirim form lelang baru ke backend.
async function handleCreateAuction(event) {
  // Mencegah reload halaman saat form submit.
  event.preventDefault();
  // Mengambil form dan tombol submit untuk validasi serta pencegahan submit ganda.
  const form = event.currentTarget;
  const submitButton = form?.querySelector('button[type="submit"]');
  // Menjalankan validasi browser secara eksplisit sebelum request dikirim.
  if (form && !form.checkValidity()) {
    form.reportValidity();
    return;
  }
  // Memastikan halaman benar-benar dipakai oleh akun penjual atau admin.
  if (!state.user || !['petani', 'admin'].includes(state.user.role)) {
    throw new Error('Hanya akun penjual yang dapat memublikasikan lelang.');
  }
  // Memastikan kategori radio telah dipilih.
  if (!selectedCategory()) throw new Error('Pilih kategori Sayur atau Buah.');
  // Gambar produk diwajibkan agar unggahan penjual dapat diverifikasi dan langsung tampil pada kartu lelang.
  const file = $('#auctionImage')?.files?.[0];
  if (!file) throw new Error('Pilih gambar produk sebelum memublikasikan lelang.');
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Gambar produk harus berformat JPG, PNG, atau WEBP.');
  if (file.size > 8 * 1024 * 1024) throw new Error('Ukuran gambar produk maksimal 8 MB.');
  // Membuat payload dari field form.
  const payload = buildAuctionPayload();
  // Harga pembuka adalah keputusan penjual dan hanya harus berupa nominal Rupiah positif.
  if (!Number.isFinite(payload.base_price) || payload.base_price <= 0) {
    throw new Error('Harga Pembuka harus lebih dari Rp0.');
  }
  // Kenaikan bid juga harus positif agar lelang dapat berjalan.
  if (!Number.isFinite(payload.min_bid_increment) || payload.min_bid_increment <= 0) {
    throw new Error('Minimal Kenaikan Bid harus lebih dari Rp0.');
  }
  // Menonaktifkan tombol sementara untuk mencegah lelang tercatat dua kali.
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = 'Memublikasikan...';
  }
  try {
    // Mengirim data lelang baru ke backend. Rekomendasi AI tidak membatasi harga ini.
    const auction = await request('/auctions', { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(payload) });
    // Mengunggah gambar setelah lelang dibuat dan memastikan URL gambar benar-benar tersimpan.
    const uploadedAuction = await uploadAuctionImage(auction.id, file);
    if (!uploadedAuction?.image_url) throw new Error('Gambar produk belum tersimpan. Silakan ulangi unggahan.');
    if ($('#auctionImageStatus')) $('#auctionImageStatus').textContent = 'Gambar berhasil diunggah dan tersimpan pada server.';
    // Memberi notifikasi sukses hanya setelah data lelang dan gambar sama-sama berhasil.
    toast('Lelang dan gambar berhasil dipublikasikan', uploadedAuction.title, 'success');
    // Memuat ulang daftar lelang petani.
    await loadMyAuctionHistory();
  } finally {
    // Mengaktifkan kembali tombol baik request berhasil maupun gagal.
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = 'Publikasikan Lelang';
    }
  }
}

// Mengunggah gambar produk ke endpoint upload image.
async function uploadAuctionImage(auctionId, file) {
  // Membuat FormData untuk upload multipart.
  const formData = new FormData();
  // Menambahkan file dengan key sesuai parameter FastAPI.
  formData.append('file', file);
  // Mengirim file ke endpoint upload image dan mengembalikan objek lelang dengan image_url terbaru.
  return request(`/auctions/${auctionId}/image`, { method: 'POST', headers: authHeaders(), body: formData });
}

// Menempatkan bid baru pada lelang tertentu.
async function handlePlaceBid(auctionId) {
  // Proteksi frontend tambahan: admin dan penjual tidak pernah boleh mengajukan bid.
  if (!state.user || state.user.role !== 'pembeli') throw new Error('Bid hanya dapat diajukan oleh akun pembeli.');
  // Mengambil input bid berdasarkan id lelang.
  const input = $(`[data-bid-input="${auctionId}"]`);
  // Mengambil nominal bid dari input.
  const amount = Number(input?.value || 0);
  // Mengirim nominal bid ke endpoint bid.
  await request(`/auctions/${auctionId}/bid`, { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ amount }) });
  // Memberi notifikasi sukses.
  toast('Bid berhasil dikirim', formatCurrency(amount), 'success');
  // Memuat ulang daftar lelang sesuai halaman aktif.
  await refreshCurrentPageData();
}

// Menutup lelang dan memicu auto winner di backend.
async function handleCloseAuction(auctionId) {
  // Memanggil endpoint close auction.
  await request(`/auctions/${auctionId}/close`, { method: 'POST', headers: authHeaders() });
  // Menampilkan notifikasi setelah lelang ditutup.
  toast('Lelang ditutup', 'Pemenang otomatis dipilih berdasarkan bid tertinggi.', 'success');
  // Memuat ulang data halaman.
  await refreshCurrentPageData();
}


// Mengubah detik tersisa dari backend menjadi format hari, jam, menit, dan detik.
function formatDuration(totalSeconds) {
  // Memastikan nilai detik selalu berupa angka non-negatif.
  const seconds = Math.max(Number(totalSeconds || 0), 0);
  // Menghitung jumlah hari penuh.
  const days = Math.floor(seconds / 86400);
  // Menghitung sisa jam setelah hari dikurangi.
  const hours = Math.floor((seconds % 86400) / 3600);
  // Menghitung sisa menit setelah jam dikurangi.
  const minutes = Math.floor((seconds % 3600) / 60);
  // Menghitung sisa detik setelah menit dikurangi.
  const secs = seconds % 60;
  // Menampilkan hari bila durasi lebih dari satu hari.
  if (days > 0) return `${days} hari ${hours} jam ${minutes} menit`;
  // Menampilkan jam bila durasi lebih dari satu jam.
  if (hours > 0) return `${hours} jam ${minutes} menit ${secs} detik`;
  // Menampilkan menit dan detik untuk durasi pendek.
  return `${minutes} menit ${secs} detik`;
}

// Menghitung sisa waktu dari tanggal selesai lelang yang dikirim backend.
function remainingFromEndTime(endTime) {
  // Mengembalikan nol bila tanggal selesai tidak tersedia.
  if (!endTime) return 0;
  // Mengurangi waktu selesai dengan waktu komputer saat ini.
  return Math.max(Math.floor((new Date(endTime).getTime() - Date.now()) / 1000), 0);
}

// Mengambil nama event WebSocket baik dari field event maupun type.
function liveEventName(data) {
  // Backend memakai field event, tetapi fallback type disediakan agar lebih tahan perubahan.
  return data?.event || data?.type || '';
}

// Mengisi daftar peserta live tanpa menampilkan JSON mentah.
function renderLiveParticipants(participants = []) {
  // Mengambil container peserta pada modal live.
  const wrap = $('#liveParticipants');
  // Menghentikan fungsi bila container tidak ditemukan.
  if (!wrap) return;
  // Menghitung jumlah peserta aktif.
  const total = participants.length;
  // Memperbarui angka peserta di kartu statistik.
  if ($('#liveParticipantCount')) $('#liveParticipantCount').textContent = total;
  // Menampilkan empty state bila belum ada peserta.
  if (!total) {
    // Mengisi teks kosong yang ramah pengguna.
    wrap.innerHTML = '<p class="muted live-empty">Belum ada peserta lain di ruang ini.</p>';
    // Menghentikan render lanjutan.
    return;
  }
  // Merender daftar peserta menjadi chip nama.
  wrap.innerHTML = participants.map((user) => `<span class="participant-chip">${escapeHtml(user.name || 'Pengunjung')}</span>`).join('');
}

// Mengisi daftar riwayat bid tanpa menampilkan array JSON.
function renderLiveBids(bids = []) {
  // Mengambil container riwayat bid pada modal live.
  const wrap = $('#liveBidFeed');
  // Menghentikan fungsi bila container tidak ditemukan.
  if (!wrap) return;
  // Menampilkan pesan bila riwayat bid kosong.
  if (!bids.length) {
    // Mengisi teks kosong agar panel tetap informatif.
    wrap.innerHTML = '<p class="muted live-empty">Belum ada bid pada lelang ini.</p>';
    // Menghentikan render lanjutan.
    return;
  }
  // Merender bid terbaru dalam bentuk baris ringkas.
  wrap.innerHTML = bids.map((bid) => `<div class="bid-row"><span>${escapeHtml(bid.buyer_name || 'Pembeli')}</span><strong>${formatCurrency(bid.amount)}</strong><small>${formatDate(bid.created_at)}</small></div>`).join('');
}

// Menambahkan satu baris bid baru ke panel riwayat bid.
function prependLiveBid(bid) {
  // Mengambil container riwayat bid.
  const wrap = $('#liveBidFeed');
  // Menghentikan fungsi bila container belum ada atau bid kosong.
  if (!wrap || !bid) return;
  // Menghapus empty state bila ada.
  $$('.live-empty', wrap).forEach((node) => node.remove());
  // Membuat elemen baris bid baru.
  const row = document.createElement('div');
  // Memberi class baris bid.
  row.className = 'bid-row highlight';
  // Mengisi baris bid dengan nama, nominal, dan waktu.
  row.innerHTML = `<span>${escapeHtml(bid.buyer_name || 'Pembeli')}</span><strong>${formatCurrency(bid.amount)}</strong><small>${formatDate(bid.created_at)}</small>`;
  // Menaruh bid terbaru di bagian atas.
  wrap.prepend(row);
}

// Memperbarui ringkasan live dari payload snapshot backend.
function renderLiveState(data) {
  // Memperbarui harga tertinggi jika tersedia.
  if ($('#liveHighestBid')) $('#liveHighestBid').textContent = formatCurrency(data.highest_bid || data.current_price || 0);
  // Memperbarui timer jika backend mengirim remaining_seconds.
  if ($('#liveTimer')) $('#liveTimer').textContent = formatDuration(data.remaining_seconds);
  // Memperbarui status lelang jika tersedia.
  if ($('#liveStatus')) $('#liveStatus').textContent = statusLabel(data.status || 'open');
  // Memperbarui daftar peserta berdasarkan payload backend.
  renderLiveParticipants(data.participants || []);
  // Memperbarui riwayat bid berdasarkan payload backend.
  renderLiveBids(data.bids || []);
}

// Membuat teks log live yang sudah diterjemahkan dari payload WebSocket.
function buildLiveLogText(data) {
  // Mengambil nama event dari payload.
  const eventName = liveEventName(data);
  // Mengembalikan null untuk timer agar log tidak dipenuhi spam hitung mundur.
  if (eventName === 'auction_timer') return null;
  // Membuat teks saat peserta masuk.
  if (eventName === 'user_join') return 'Peserta bergabung ke ruang lelang.';
  // Membuat teks saat peserta keluar.
  if (eventName === 'user_leave') return 'Peserta keluar dari ruang lelang.';
  // Membuat teks saat bid baru masuk.
  if (eventName === 'bid_update') return `${data.bid?.buyer_name || 'Pembeli'} melakukan bid ${formatCurrency(data.highest_bid || data.bid?.amount || 0)}.`;
  // Membuat teks saat lelang berakhir.
  if (eventName === 'auction_end') return 'Lelang selesai. Sistem memilih pemenang otomatis.';
  // Membuat teks error dari backend.
  if (eventName === 'error') return data.message || 'Terjadi error pada ruang live.';
  // Tidak menampilkan snapshot state sebagai log karena sudah masuk panel ringkasan.
  if (eventName === 'state') return null;
  // Fallback untuk event yang belum dikenali.
  return eventName ? `Event live: ${eventName}` : null;
}

// Membuka dialog live bidding untuk lelang tertentu.
async function openLiveAuction(auctionId) {
  // Mengambil elemen dialog live.
  const dialog = $('#liveDialog');
  // Mengambil elemen konten dialog.
  const content = $('#liveDialogContent');
  // Menghentikan fungsi bila dialog tidak tersedia pada halaman.
  if (!dialog || !content) return;
  // Menutup socket lama sebelum membuka socket baru.
  closeLiveSocket();
  // Mengambil detail lelang dari backend.
  const detail = await request(`/auctions/${auctionId}`, { headers: authHeaders() });
  // Menghitung sisa waktu awal dari end_time detail.
  const initialRemaining = remainingFromEndTime(detail.end_time);
  // Mengisi konten awal dialog dengan detail penjualan lengkap dan panel live yang rapi.
  const detailImage = detail.image_url ? `<div class="live-product-image"><img src="${escapeHtml(resolveAssetUrl(detail.image_url))}" alt="Foto ${escapeHtml(detail.title)}" /></div>` : '';
  content.innerHTML = `<div class="live-box"><div class="data-card-head"><div><span class="eyebrow">Detail Penjualan</span><h2>${escapeHtml(detail.title)}</h2><p class="muted">Informasi produk, status lelang, harga, peserta, dan riwayat bid.</p></div><button class="btn btn-light btn-small" id="closeLiveDialog" type="button">Tutup</button></div>${detailImage}<div class="auction-detail-grid"><div><span>ID Lelang</span><strong>#${detail.id}</strong></div><div><span>Penjual</span><strong>#${detail.seller_id}</strong></div><div><span>Kategori</span><strong>${escapeHtml(detail.category)}</strong></div><div><span>Jumlah</span><strong>${escapeHtml(detail.quantity)} ${escapeHtml(detail.unit)}</strong></div><div><span>Grade</span><strong>${escapeHtml(detail.quality_grade || '-')}</strong></div><div><span>Lokasi Panen</span><strong>${escapeHtml(detail.harvest_location || '-')}</strong></div><div><span>Harga Pembuka</span><strong>${formatCurrency(detail.base_price)}</strong></div><div><span>Kenaikan Minimal</span><strong>${formatCurrency(detail.min_bid_increment)}</strong></div><div><span>Berakhir</span><strong>${formatDate(detail.end_time)}</strong></div></div><div class="live-stat-grid"><div><span>Harga tertinggi</span><strong id="liveHighestBid">${formatCurrency(detail.current_price)}</strong></div><div><span>Sisa waktu</span><strong id="liveTimer">${formatDuration(initialRemaining)}</strong></div><div><span>Status</span><strong id="liveStatus">${statusLabel(detail.status)}</strong></div><div><span>Peserta live</span><strong id="liveParticipantCount">0</strong></div></div><div class="live-panel-grid"><section class="live-panel"><h3>Peserta Live</h3><div id="liveParticipants" class="participant-list"><p class="muted live-empty">Menunggu peserta...</p></div></section><section class="live-panel"><h3>Riwayat Bid</h3><div id="liveBidFeed" class="bid-feed"></div></section></div><div class="live-log-clean" id="liveLog"><p>Ruang live siap digunakan.</p></div></div>`;
  // Merender riwayat bid awal dari endpoint detail.
  renderLiveBids(detail.bids || []);
  // Menampilkan dialog ke layar.
  dialog.showModal();
  // Mengikat tombol tutup dialog.
  $('#closeLiveDialog').addEventListener('click', () => dialog.close());
  // Membuat parameter nama dan jenis akun agar peserta live tidak lagi tampil sebagai guest.
  const params = new URLSearchParams({ name: state.user?.name || 'Pengunjung', role: state.user?.role || 'guest' });
  // Membuat koneksi WebSocket ke room lelang.
  state.liveSocket = new WebSocket(`${WS_API}/auctions/${auctionId}/live?${params.toString()}`);
  // Menangani event WebSocket yang masuk.
  state.liveSocket.onmessage = (event) => appendLiveEvent(event.data);
  // Menampilkan pesan ketika socket terbuka.
  state.liveSocket.onopen = () => appendLiveEvent({ event: 'connected' });
  // Menampilkan pesan ketika socket tertutup.
  state.liveSocket.onclose = () => appendLiveEvent({ event: 'disconnected' });
  // Menutup socket ketika dialog ditutup.
  dialog.addEventListener('close', closeLiveSocket, { once: true });
}

// Menutup koneksi WebSocket bila masih aktif.
function closeLiveSocket() {
  // Mengecek apakah socket tersedia.
  if (state.liveSocket) {
    // Menutup koneksi socket aktif.
    state.liveSocket.close();
    // Mengosongkan referensi socket pada state.
    state.liveSocket = null;
  }
}

// Menambahkan event live ke dialog tanpa menampilkan JSON mentah.
function appendLiveEvent(raw) {
  // Mengambil container log live.
  const log = $('#liveLog');
  // Menghentikan fungsi bila log belum tersedia.
  if (!log) return;
  // Menyiapkan variabel data event.
  let data = raw;
  // Mencoba parsing JSON bila data dari WebSocket masih berbentuk string.
  if (typeof raw === 'string') {
    // Menangkap error parsing agar UI tetap aman.
    try { data = JSON.parse(raw); } catch (_) { data = { event: 'message', message: raw }; }
  }
  // Mengambil nama event dari payload.
  const eventName = liveEventName(data);
  // Memperbarui ringkasan ketika backend mengirim snapshot state.
  if (eventName === 'state') renderLiveState(data);
  // Memperbarui harga tertinggi dan riwayat bid ketika ada bid baru.
  if (eventName === 'bid_update') {
    // Mengisi harga tertinggi terbaru.
    if ($('#liveHighestBid')) $('#liveHighestBid').textContent = formatCurrency(data.highest_bid || data.bid?.amount || 0);
    // Menambahkan bid terbaru ke feed.
    prependLiveBid(data.bid);
    // Memperbarui peserta bila payload menyertakan data peserta.
    renderLiveParticipants(data.participants || []);
  }
  // Memperbarui peserta saat user masuk atau keluar.
  if (eventName === 'user_join' || eventName === 'user_leave') renderLiveParticipants(data.participants || []);
  // Memperbarui timer tanpa menambah baris log berulang.
  if (eventName === 'auction_timer' && $('#liveTimer')) $('#liveTimer').textContent = formatDuration(data.remaining_seconds);
  // Memperbarui status saat lelang berakhir.
  if (eventName === 'auction_end' && $('#liveStatus')) $('#liveStatus').textContent = statusLabel('closed');
  // Membuat teks log yang ramah pengguna.
  let text = buildLiveLogText(data);
  // Membuat pesan khusus ketika socket berhasil dibuka.
  if (eventName === 'connected') text = 'Terhubung ke ruang lelang real-time.';
  // Membuat pesan khusus ketika socket ditutup.
  if (eventName === 'disconnected') text = 'Koneksi live ditutup.';
  // Menghentikan penambahan log bila event tidak perlu ditampilkan.
  if (!text) return;
  // Membuat elemen log baru.
  const p = document.createElement('p');
  // Mengisi teks log dengan hasil terjemahan, bukan JSON.
  p.textContent = text;
  // Menambahkan log ke container.
  log.appendChild(p);
  // Menggeser scroll ke bawah agar event terbaru terlihat.
  log.scrollTop = log.scrollHeight;
}

// Memuat transaksi yang dapat diakses user.
async function loadTransactions(targetSelector = '#transactionList') {
  // Menghentikan fungsi bila user belum login.
  if (!state.token) {
    renderEmpty(targetSelector, 'Login untuk memuat transaksi.');
    return [];
  }
  // Mengambil transaksi dari backend.
  state.transactions = await request('/transactions/me', { headers: authHeaders() });
  // Merender transaksi pada target.
  renderTransactions(targetSelector, state.transactions);
  // Mengembalikan daftar transaksi.
  return state.transactions;
}

// Merender daftar transaksi.
function renderTransactions(targetSelector, items) {
  // Mengambil container transaksi.
  const wrap = $(targetSelector);
  // Menghentikan fungsi bila container tidak tersedia.
  if (!wrap) return;
  // Menampilkan empty state bila tidak ada transaksi.
  if (!items.length) {
    renderEmpty(targetSelector, 'Belum ada transaksi. Transaksi muncul setelah lelang ditutup dan memiliki pemenang.');
    return;
  }
  // Mengisi container dengan kartu transaksi.
  wrap.innerHTML = items.map(renderTransactionCard).join('');
}


// Mengubah nama metode pembayaran menjadi label yang nyaman dibaca.
function paymentMethodLabel(method) {
  // Peta label metode agar nama internal tidak tampil mentah pada invoice.
  const map = { qris: 'QRIS', e_wallet: 'Dompet Digital', cash: 'Cash (Bukti Transaksi)' };
  // Mengembalikan label metode yang sesuai.
  return map[method] || method || '-';
}

// Mengambil data transaksi dari state berdasarkan id.
function findTransaction(transactionId) {
  // Mencari transaksi pada cache state agar tidak selalu request ulang ke backend.
  return state.transactions.find((item) => Number(item.id) === Number(transactionId));
}

// Mengambil data pembayaran dari state berdasarkan id.
function findPayment(paymentId) {
  // Mencari pembayaran pada cache state agar tombol aksi dapat bekerja dari halaman mana pun.
  return state.payments.find((item) => Number(item.id) === Number(paymentId));
}

// Menampilkan gambar QRIS simulasi dari aset yang dikirim pengguna.
function renderQrisCode(payload, paymentId) {
  // Payload dan id tetap diterima agar pemanggilan lama tidak perlu diubah.
  const reference = `${payload || ''}-${paymentId || ''}`;
  // Mengembalikan gambar QRIS statis yang lebih konsisten daripada pola grid buatan.
  return `<figure class="qris-visual" aria-label="QRIS simulasi" data-qris-reference="${escapeHtml(reference)}"><img src="./assets/qris-simulasi.png" alt="QRIS pembayaran simulasi" loading="lazy" /></figure>`;
}

// Membuat kartu transaksi dengan aksi invoice yang lebih jelas.
function renderTransactionCard(item) {
  // Invoice hanya dapat dibuat selama transaksi masih dalam periode pembayaran.
  const canInvoice = state.user && ['pembeli', 'admin'].includes(state.user.role) && item.status === 'pending_payment';
  const invoiceAction = canInvoice ? `<div class="invoice-create-row"><select data-payment-method="${item.id}" aria-label="Pilih metode pembayaran"><option value="qris">QRIS</option><option value="e_wallet">Dompet Digital</option><option value="cash">Cash — unggah foto bukti</option></select><button class="btn btn-primary btn-small" data-create-payment="${item.id}" type="button">Buat Pembayaran</button></div>` : '';
  const deadline = item.status === 'pending_payment' ? renderPaymentDeadline(item.payment_deadline, true) : '';
  const cancelledNotice = item.status === 'cancelled' ? '<div class="transaction-expired-note"><strong>Waktu pembayaran habis.</strong><span>Transaksi dibatalkan otomatis dan lelang telah dibuka kembali.</span></div>' : '';
  const status = statusLabel(item.status);
  return `<article class="data-card transaction-card"><div class="data-card-head"><div><span class="eyebrow">Transaksi</span><h3>#${item.id}</h3><span class="status-chip ${escapeHtml(item.status)}">${status}</span></div><strong class="amount-highlight">${formatCurrency(item.final_price)}</strong></div><div class="data-grid"><div><span>ID Lelang</span><strong>#${item.auction_id}</strong></div><div><span>Pengiriman</span><strong>${statusLabel(item.shipping_status)}</strong></div><div><span>Tanggal</span><strong>${formatDate(item.created_at)}</strong></div></div>${deadline}${cancelledNotice}${invoiceAction}</article>`;
}

// Membuat invoice pembayaran untuk transaksi.
async function handleCreatePembayaran(transactionId) {
  // Mengambil metode pembayaran dari select transaksi.
  const method = $(`[data-payment-method="${transactionId}"]`)?.value || 'qris';
  // Mengirim request pembuatan invoice ke backend.
  const payment = await request('/payments/invoices', { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ transaction_id: Number(transactionId), method }) });
  // Menampilkan notifikasi khusus bila metode QRIS.
  if (payment.method === 'qris') toast('QRIS siap dibayar', 'Kode pembayaran simulasi sudah tersedia.', 'success');
  else if (payment.method === 'cash') toast('Pembayaran cash dibuat', 'Unggah gambar bukti transaksi agar admin dapat mengonfirmasi pembayaran.', 'success');
  // Menampilkan notifikasi umum untuk metode lain.
  else toast('Invoice siap', `${payment.invoice_no} · ${formatCurrency(payment.amount)}`, 'success');
  // Memuat ulang data halaman agar invoice muncul di daftar pembayaran.
  await refreshCurrentPageData();
  // Arahkan pengguna langsung ke kartu pembayaran; khusus cash, fokuskan input foto.
  window.setTimeout(() => {
    const card = $(`[data-payment-card="${payment.id}"]`);
    card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (payment.method === 'cash') $(`[data-cash-proof-input="${payment.id}"]`)?.focus();
  }, 80);
}

// Memuat daftar pembayaran user.
async function loadPembayarans(targetSelector = '#paymentList') {
  // Menghentikan fungsi bila user belum login.
  if (!state.token) {
    renderEmpty(targetSelector, 'Login untuk memuat pembayaran.');
    return [];
  }
  // Mengambil history pembayaran dari backend.
  state.payments = await request('/payments/history', { headers: authHeaders() });
  // Merender daftar pembayaran.
  renderPembayarans(targetSelector, state.payments);
  // Mengembalikan daftar pembayaran.
  return state.payments;
}

// Merender daftar payment ke container.
function renderPembayarans(targetSelector, items) {
  // Mengambil container payment.
  const wrap = $(targetSelector);
  // Menghentikan fungsi bila container tidak tersedia.
  if (!wrap) return;
  // Menampilkan empty state bila belum ada payment.
  if (!items.length) {
    renderEmpty(targetSelector, 'Belum ada data pembayaran.');
    return;
  }
  // Mengisi container dengan kartu payment.
  wrap.innerHTML = items.map(renderPembayaranCard).join('');
}

// Membuat tombol aksi pembayaran sesuai status, metode, dan role.
function renderPaymentActions(item) {
  // Invoice PDF hanya muncul setelah status benar-benar paid.
  if (item.status === 'paid') {
    return `<div class="invoice-actions invoice-actions-paid"><button class="btn btn-primary btn-small" data-download-invoice="${item.id}" type="button">Cetak Invoice PDF</button></div>`;
  }

  // Pada dashboard admin tombol konfirmasi selalu terlihat untuk pembayaran yang belum lunas.
  // Pembayaran cash wajib memiliki bukti gambar sebelum tombol dapat digunakan.
  const isAdminView = state.user?.role === 'admin' || currentPage === 'admin';
  if (isAdminView && item.status !== 'failed') {
    const missingCashProof = item.method === 'cash' && !item.payment_url;
    const disabled = missingCashProof ? 'disabled aria-disabled="true" title="Pembeli belum mengunggah bukti transaksi cash"' : '';
    const label = missingCashProof ? 'Konfirmasi Pembayaran (Menunggu Bukti)' : 'Konfirmasi Pembayaran';
    return `<div class="admin-payment-confirm"><div><strong>Validasi Admin</strong><span>${missingCashProof ? 'Bukti transaksi cash belum tersedia.' : 'Periksa data pembayaran, lalu konfirmasi pelunasan.'}</span></div><button class="btn btn-primary btn-small" data-confirm-payment="${item.id}" type="button" ${disabled}>${label}</button></div>`;
  }

  // Pembeli mengajukan pembayaran QRIS untuk diperiksa admin.
  if (state.user?.role === 'pembeli' && item.method === 'qris' && item.status === 'pending') {
    return `<div class="invoice-actions"><button class="btn btn-primary btn-small" data-pay-qris="${item.id}" type="button">Ajukan Pembayaran QRIS</button></div>`;
  }
  // Pembeli mengajukan pembayaran dompet digital untuk diperiksa admin.
  if (state.user?.role === 'pembeli' && item.method === 'e_wallet' && item.status === 'pending') {
    return `<div class="invoice-actions"><button class="btn btn-primary btn-small" data-submit-payment="${item.id}" type="button">Ajukan Pembayaran</button></div>`;
  }
  return '';
}

// Membuat keterangan status yang menjelaskan kapan invoice dapat dicetak.
function paymentStatusNote(item) {
  if (item.status === 'paid') return 'Pembayaran telah dikonfirmasi admin. Invoice resmi sudah dapat dicetak.';
  if (item.status === 'waiting_confirmation') return 'Bukti atau pengajuan pembayaran telah diterima dan sedang menunggu konfirmasi admin.';
  if (item.status === 'failed') return 'Pembayaran ditolak atau gagal. Silakan lakukan pembayaran kembali.';
  if (item.method === 'cash') return 'Unggah bukti transaksi cash berupa gambar agar admin dapat melakukan konfirmasi.';
  return 'Selesaikan pembayaran, lalu ajukan kepada admin untuk diverifikasi.';
}

// Membuat panel QRIS yang rapi untuk invoice QRIS.
function renderQrisPanel(item) {
  if (item.method !== 'qris' || !item.qr_payload) return '';
  const instruction = item.status === 'paid'
    ? 'Pembayaran telah dikonfirmasi oleh admin.'
    : item.status === 'waiting_confirmation'
      ? 'Pembayaran sudah diajukan dan sedang diperiksa admin.'
      : 'Pindai QRIS simulasi, kemudian ajukan pembayaran kepada admin.';
  return `<div class="qris-panel"><div class="qris-media">${renderQrisCode(item.qr_payload, item.id)}</div><div class="qris-info"><strong>QRIS Simulasi</strong><p>${instruction}</p><span>Kode Referensi</span><code>${escapeHtml(item.invoice_no)}</code></div></div>`;
}

// Menampilkan unggahan atau pratinjau bukti transaksi khusus metode cash.
function renderCashProofPanel(item) {
  if (item.method !== 'cash') return '';
  const proofUrl = resolveAssetUrl(item.payment_url);
  if (proofUrl) {
    return `<section class="cash-proof-panel has-proof"><div class="cash-proof-copy"><span class="eyebrow">Bukti Transaksi Cash</span><strong>Gambar sudah diunggah</strong><p>Admin dapat memeriksa gambar berikut sebelum mengonfirmasi pembayaran.</p></div><a class="cash-proof-preview" href="${escapeHtml(proofUrl)}" target="_blank" rel="noopener noreferrer"><img src="${escapeHtml(proofUrl)}" alt="Bukti transaksi cash ${escapeHtml(item.invoice_no)}" loading="lazy" /><span>Buka gambar penuh</span></a></section>`;
  }

  const canUploadProof = ['pembeli', 'admin'].includes(state.user?.role) && ['pending', 'waiting_confirmation'].includes(item.status);
  if (canUploadProof) {
    const isAdmin = state.user?.role === 'admin';
    const title = isAdmin ? 'Unggah bukti cash untuk transaksi ini' : 'Unggah foto bukti transaksi di sini';
    const button = isAdmin ? 'Unggah Bukti Cash' : 'Unggah dan Ajukan ke Admin';
    const note = isAdmin
      ? 'Admin dapat mengunggah gambar apabila bukti diterima secara langsung dari pembeli.'
      : 'Pilih satu gambar JPG, PNG, atau WEBP dengan ukuran maksimal 5 MB.';
    return `<section class="cash-proof-panel needs-upload"><div class="cash-proof-copy"><span class="eyebrow">Pembayaran Cash</span><strong>${title}</strong><p>${note}</p></div><div class="cash-proof-upload"><label class="cash-proof-file-label"><span>Pilih Foto Bukti</span><input type="file" accept="image/jpeg,image/png,image/webp" data-cash-proof-input="${item.id}" aria-label="Pilih gambar bukti transaksi cash" /></label><small data-cash-proof-name="${item.id}">Belum ada foto dipilih</small><button class="btn btn-primary" data-upload-cash-proof="${item.id}" type="button">${button}</button></div></section>`;
  }

  return `<section class="cash-proof-panel is-empty"><div class="cash-proof-copy"><span class="eyebrow">Bukti Transaksi Cash</span><strong>Belum ada gambar</strong><p>Pembeli belum mengunggah bukti transaksi. Konfirmasi admin belum dapat dilakukan.</p></div></section>`;
}

// Membuat kartu pembayaran yang terang, mudah dibaca, dan memiliki aksi yang tegas.
function renderPembayaranCard(item) {
  const paidClass = item.status === 'paid' ? 'is-paid' : '';
  const paidAt = item.paid_at ? formatDate(item.paid_at) : 'Belum dikonfirmasi';
  const qris = renderQrisPanel(item);
  const cashProof = renderCashProofPanel(item);
  const actions = renderPaymentActions(item);
  const statusNote = paymentStatusNote(item);
  const deadline = ['pending', 'waiting_confirmation'].includes(item.status) ? renderPaymentDeadline(item.payment_deadline) : '';
  return `<article class="invoice-card ${paidClass}" data-payment-card="${item.id}"><div class="invoice-head"><div class="invoice-title-row"><span class="eyebrow">Invoice Pembayaran</span><span class="status-chip ${escapeHtml(item.status)}">${statusLabel(item.status)}</span></div><h3 class="invoice-number" title="${escapeHtml(item.invoice_no)}">${escapeHtml(item.invoice_no)}</h3><strong class="invoice-amount">${formatCurrency(item.amount)}</strong></div><p class="payment-status-note ${escapeHtml(item.status)}">${escapeHtml(statusNote)}</p>${deadline}<div class="invoice-detail-grid"><div><span>Metode</span><strong>${paymentMethodLabel(item.method)}</strong></div><div><span>Provider</span><strong>${escapeHtml(item.provider)}</strong></div><div><span>Transaksi</span><strong>#${item.transaction_id}</strong></div><div><span>Dibuat</span><strong>${formatDate(item.created_at)}</strong></div><div><span>Dibayar</span><strong>${paidAt}</strong></div></div>${qris}${cashProof}${actions}</article>`;
}

// Mengajukan pembayaran non-QRIS kepada admin untuk diperiksa.
async function handleSubmitPembayaran(paymentId) {
  // Mengubah status menjadi waiting_confirmation tanpa langsung melunasi transaksi.
  await request(`/payments/${paymentId}/simulate`, { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ status: 'waiting_confirmation' }) });
  // Menampilkan notifikasi pengajuan.
  toast('Pembayaran diajukan', 'Admin akan memeriksa dan mengonfirmasi pelunasan.', 'success');
  // Memuat ulang data halaman.
  await refreshCurrentPageData();
}

// Mengunggah bukti transaksi cash berupa gambar dan mengajukannya kepada admin.
async function handleUploadCashProof(paymentId) {
  const input = $(`[data-cash-proof-input="${paymentId}"]`);
  const file = input?.files?.[0];
  if (!file) throw new Error('Pilih gambar bukti transaksi terlebih dahulu.');
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) throw new Error('Bukti transaksi harus berupa JPG, PNG, atau WEBP.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Ukuran bukti transaksi maksimal 5 MB.');

  const form = new FormData();
  form.append('proof', file);
  await request(`/payments/${paymentId}/proof`, { method: 'POST', headers: authHeaders(), body: form });
  toast('Bukti transaksi diunggah', 'Pembayaran cash sekarang menunggu konfirmasi admin.', 'success');
  await refreshCurrentPageData();
}

// Mengonfirmasi pelunasan pembayaran. Aksi ini hanya tersedia untuk admin.
async function handleConfirmPembayaran(paymentId) {
  // Mengirim status paid ke backend. Backend juga memverifikasi role admin.
  await request(`/payments/${paymentId}/simulate`, { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ status: 'paid' }) });
  // Menampilkan notifikasi sukses.
  toast('Pelunasan dikonfirmasi', 'Transaksi telah lunas dan invoice PDF dapat dicetak.', 'success');
  // Memuat ulang data halaman.
  await refreshCurrentPageData();
}

// Memproses pembayaran QRIS simulasi sebagai pengajuan kepada admin.
async function handleQrisPayment(paymentId) {
  // Mengambil payment dari state untuk validasi metode.
  const payment = findPayment(paymentId) || await request(`/payments/${paymentId}`, { headers: authHeaders() });
  // Menolak bila metode bukan QRIS agar alur tetap spesifik.
  if (payment.method !== 'qris') throw new Error('Pembayaran ini bukan metode QRIS.');
  // Mengirim status menunggu konfirmasi, bukan langsung paid.
  await request(`/payments/${paymentId}/simulate`, { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ status: 'waiting_confirmation' }) });
  // Menampilkan notifikasi bahwa pembayaran sudah diajukan.
  toast('Pembayaran QRIS diajukan', `${payment.invoice_no} sedang menunggu konfirmasi admin.`, 'success');
  // Memuat ulang data agar status invoice langsung berubah.
  await refreshCurrentPageData();
}

// Membersihkan teks agar aman dimasukkan ke dokumen PDF sederhana.
function pdfText(value) {
  // Menghapus karakter non-ASCII yang berisiko tidak terbaca oleh font standar PDF.
  return String(value ?? '-').replace(/[\u2013\u2014]/g, '-').replace(/[^\x20-\x7E]/g, ' ').replace(/[()\\]/g, (m) => `\\${m}`);
}

// Membuat satu baris teks PDF pada koordinat tertentu.
function pdfLine(text, x, y, size = 11, bold = false) {
  // Menghasilkan perintah PDF text object dengan font Helvetica.
  return `BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x} ${y} Td (${pdfText(text)}) Tj ET\n`;
}

// Menghasilkan file PDF invoice sederhana tanpa library eksternal.
function buildInvoicePdf(payment, transaction) {
  const width = 595;
  const height = 842;
  let content = '';

  // Latar putih terang dengan bingkai hijau lembut.
  content += '1 1 1 rg 0 0 595 842 re f\n';
  content += '0.96 0.99 0.97 rg 30 30 535 782 re f\n';
  content += '0.55 0.76 0.63 RG 1.2 w 30 30 535 782 re S\n';

  // Header terang agar judul, invoice, dan nominal mudah dibaca saat dicetak.
  content += '0.87 0.97 0.91 rg 30 686 535 126 re f\n';
  content += '0.05 0.32 0.19 rg\n';
  content += pdfLine('E-SMARTLELANG', 54, 778, 11, true);
  content += pdfLine('INVOICE PEMBAYARAN', 54, 748, 22, true);
  content += pdfLine('Pasar Lelang Pertanian', 54, 728, 10, false);

  // Stempel lunas yang hanya tersedia setelah admin mengonfirmasi pembayaran.
  content += '0.08 0.55 0.31 rg 445 755 90 32 re f\n';
  content += '1 1 1 rg\n';
  content += pdfLine('LUNAS', 470, 765, 12, true);

  content += '0.04 0.23 0.14 rg\n';
  content += pdfLine(payment.invoice_no, 54, 660, 15, true);
  content += pdfLine(`Dikonfirmasi admin: ${payment.paid_at ? formatDate(payment.paid_at) : '-'}`, 54, 639, 9, false);
  content += pdfLine(formatCurrency(payment.amount).replace(/\u00a0/g, ' '), 360, 656, 18, true);

  // Ringkasan pembayaran dalam tabel terang.
  const rows = [
    ['Metode Pembayaran', paymentMethodLabel(payment.method)],
    ['Provider', payment.provider],
    ['ID Transaksi', `#${payment.transaction_id}`],
    ['ID Lelang', transaction ? `#${transaction.auction_id}` : '-'],
    ['Nilai Transaksi', formatCurrency(payment.amount).replace(/\u00a0/g, ' ')],
    ['Tanggal Invoice', formatDate(payment.created_at)],
    ['Tanggal Pelunasan', payment.paid_at ? formatDate(payment.paid_at) : '-'],
  ];
  let y = 598;
  rows.forEach(([label, value], index) => {
    content += `${index % 2 === 0 ? '1 1 1' : '0.94 0.98 0.95'} rg 50 ${y - 12} 495 32 re f\n`;
    content += '0.80 0.89 0.82 RG 50 ' + (y - 12) + ' 495 32 re S\n';
    content += '0.14 0.25 0.18 rg\n';
    content += pdfLine(label, 66, y, 9, true);
    content += pdfLine(value, 230, y, 10, false);
    y -= 38;
  });

  // Keterangan validasi dibuat jelas tanpa blok warna gelap.
  content += '0.89 0.97 0.91 rg 50 240 495 82 re f\n';
  content += '0.34 0.67 0.46 RG 1 w 50 240 495 82 re S\n';
  content += '0.04 0.30 0.18 rg\n';
  content += pdfLine('VALIDASI PEMBAYARAN', 68, 292, 11, true);
  content += pdfLine('Pembayaran telah diperiksa dan dikonfirmasi oleh admin E-SmartLelang.', 68, 270, 9, false);
  content += pdfLine(`Metode: ${paymentMethodLabel(payment.method)} | Referensi: ${payment.invoice_no}`, 68, 251, 9, false);

  content += '0.76 0.86 0.79 RG 45 165 m 550 165 l S\n';
  content += '0.12 0.24 0.17 rg\n';
  content += pdfLine('Catatan', 54, 140, 10, true);
  content += pdfLine('Invoice ini sah setelah konfirmasi admin dan dapat digunakan sebagai bukti pembayaran.', 54, 121, 9, false);
  content += pdfLine('Simpan dokumen ini bersama bukti transaksi untuk kebutuhan administrasi.', 54, 104, 9, false);
  content += pdfLine(`Dicetak: ${formatDate(new Date().toISOString())}`, 54, 62, 8, false);

  const objects = [];
  objects.push('1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n');
  objects.push('2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n');
  objects.push(`3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >> endobj\n`);
  objects.push('4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n');
  objects.push('5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj\n');
  objects.push(`6 0 obj << /Length ${content.length} >> stream\n${content}endstream endobj\n`);
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((obj) => { offsets.push(pdf.length); pdf += obj; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => { pdf += `${String(offset).padStart(10, '0')} 00000 n \n`; });
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([pdf], { type: 'application/pdf' });
}

// Mengunduh invoice sebagai PDF.
async function handleDownloadInvoice(paymentId) {
  // Mengambil data payment dari state atau backend.
  const payment = findPayment(paymentId) || await request(`/payments/${paymentId}`, { headers: authHeaders() });
  // Menolak proses cetak sebelum admin mengonfirmasi pelunasan.
  if (payment.status !== 'paid') throw new Error('Invoice hanya dapat dicetak setelah admin mengonfirmasi pelunasan.');
  // Mengambil data transaksi terkait dari state atau backend.
  const transaction = findTransaction(payment.transaction_id) || await request(`/transactions/${payment.transaction_id}`, { headers: authHeaders() }).catch(() => null);
  // Membuat blob PDF invoice.
  const blob = buildInvoicePdf(payment, transaction);
  // Membuat URL sementara untuk file PDF.
  const url = URL.createObjectURL(blob);
  // Membuat elemen anchor untuk download.
  const link = document.createElement('a');
  // Mengisi URL download.
  link.href = url;
  // Mengisi nama file invoice.
  link.download = `${payment.invoice_no}.pdf`;
  // Menambahkan anchor sementara ke halaman.
  document.body.appendChild(link);
  // Menjalankan klik download.
  link.click();
  // Menghapus anchor dari halaman.
  link.remove();
  // Mencabut URL sementara agar memori bersih.
  URL.revokeObjectURL(url);
}

// Merender daftar pengiriman berdasarkan transaksi user.
function renderShipping(items, targetSelector = '#shippingList') {
  // Mengambil container pengiriman.
  const wrap = $(targetSelector);
  // Menghentikan fungsi bila halaman tidak memiliki container pengiriman.
  if (!wrap) return;
  // Menampilkan empty state bila data kosong.
  if (!items.length) {
    renderEmpty(targetSelector, 'Belum ada transaksi untuk pengiriman.');
    return;
  }
  // Mengisi container dengan kartu shipping.
  wrap.innerHTML = items.map(renderShippingCard).join('');
}

// Membuat kartu pengiriman.
function renderShippingCard(item) {
  // Menentukan field pengiriman tambahan untuk petani dan admin.
  const sellerFields = state.user && ['petani', 'admin'].includes(state.user.role) ? `<input data-courier="${item.id}" placeholder="Kurir" value="${escapeHtml(item.courier || '')}" /><input data-tracking="${item.id}" placeholder="Nomor resi" value="${escapeHtml(item.tracking_number || '')}" /><input data-estimated="${item.id}" placeholder="Estimasi pengiriman" value="${escapeHtml(item.estimated_delivery || '')}" /><select data-ship-status="${item.id}"><option value="packed" ${item.shipping_status === 'packed' ? 'selected' : ''}>Dikemas</option><option value="shipped" ${item.shipping_status === 'shipped' ? 'selected' : ''}>Dikirim</option><option value="delivered" ${item.shipping_status === 'delivered' ? 'selected' : ''}>Diterima</option></select>` : '';
  // Mengembalikan markup kartu pengiriman.
  return `<article class="data-card"><div class="data-card-head"><div><h3>Pengiriman Transaksi #${item.id}</h3><span class="status-chip ${escapeHtml(item.shipping_status || 'packed')}">${statusLabel(item.shipping_status || 'packed')}</span></div><strong>${formatCurrency(item.final_price)}</strong></div><div class="form-stack"><input data-address="${item.id}" placeholder="Alamat pembeli" value="${escapeHtml(item.shipping_address || '')}" />${sellerFields}<button class="btn btn-primary btn-small" data-update-shipping="${item.id}" type="button">Simpan Pengiriman</button></div></article>`;
}

// Mengirim pembaruan data pengiriman ke backend.
async function handleUpdateShipping(transactionId) {
  // Membuat payload awal berisi alamat pengiriman.
  const payload = { shipping_address: $(`[data-address="${transactionId}"]`)?.value || '' };
  // Menambahkan kurir bila field tersedia.
  if ($(`[data-courier="${transactionId}"]`)) payload.courier = $(`[data-courier="${transactionId}"]`).value;
  // Menambahkan nomor tracking bila field tersedia.
  if ($(`[data-tracking="${transactionId}"]`)) payload.tracking_number = $(`[data-tracking="${transactionId}"]`).value;
  // Menambahkan estimasi pengiriman bila field tersedia.
  if ($(`[data-estimated="${transactionId}"]`)) payload.estimated_delivery = $(`[data-estimated="${transactionId}"]`).value;
  // Menambahkan status pengiriman bila field tersedia.
  if ($(`[data-ship-status="${transactionId}"]`)) payload.shipping_status = $(`[data-ship-status="${transactionId}"]`).value;
  // Mengirim PATCH ke endpoint shipment.
  await request(`/transactions/${transactionId}/shipment`, { method: 'PATCH', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(payload) });
  // Menampilkan notifikasi sukses.
  toast('Pengiriman diperbarui', `Transaksi #${transactionId}`, 'success');
  // Memuat ulang data halaman.
  await refreshCurrentPageData();
}

// Memuat statistik beranda sederhana.
async function loadHomeStats() {
  // Menghentikan fungsi bila bukan halaman beranda.
  if (currentPage !== 'home') return;
  // Menghentikan fungsi bila user belum login.
  if (!state.token) return;
  // Memuat daftar lelang untuk statistik.
  const auctions = await request('/auctions', { headers: authHeaders() });
  // Memuat payment untuk statistik paid.
  const payments = await request('/payments/history', { headers: authHeaders() }).catch(() => []);
  // Menyaring lelang open.
  const open = auctions.filter((item) => item.status === 'open');
  // Mencari harga tertinggi dari lelang yang ada.
  const highest = [...auctions].sort((a, b) => Number(b.current_price) - Number(a.current_price))[0];
  // Menampilkan total lelang.
  $('#homeAuctionTotal').textContent = auctions.length;
  // Menampilkan total lelang aktif.
  $('#homeOpenTotal').textContent = open.length;
  // Menampilkan total payment paid.
  $('#homePaidTotal').textContent = payments.filter((item) => item.status === 'paid').length;
  // Menampilkan harga tertinggi.
  $('#homeHighestBid').textContent = highest ? formatCurrency(highest.current_price) : formatCurrency(0);
  // Menampilkan judul lelang tertinggi.
  $('#homeHighestTitle').textContent = highest ? highest.title : 'Belum ada data lelang.';
}


// Memuat daftar user untuk pemantauan admin.
async function loadAdminUsers() {
  // Menghentikan fungsi bila container user tidak tersedia.
  if (!$('#adminUserList')) return [];
  // Mengambil data user dari endpoint khusus admin.
  const users = await request('/admin/users', { headers: authHeaders() });
  // Mengisi daftar user dengan kartu ringkas.
  $('#adminUserList').innerHTML = users.map((user) => `<article class="mini-user-card"><strong>${escapeHtml(user.name)}</strong><span>${escapeHtml(user.email)}</span><small>${accountTypeLabel(user.role)} · ${user.is_active ? 'Aktif' : 'Nonaktif'}</small></article>`).join('');
  // Mengembalikan user untuk kebutuhan statistik bila diperlukan.
  return users;
}

// Memuat data admin dan memperbarui statistik monitoring.
async function loadAdminData() {
  // Memuat user agar admin dapat memantau akun sistem.
  await loadAdminUsers();
  // Memuat semua lelang untuk admin.
  const auctions = await loadAuctions('#adminAuctionList');
  // Memuat semua transaksi untuk admin.
  const transactions = await loadTransactions('#adminTransactionList');
  // Memuat semua payment untuk admin.
  const payments = await loadPembayarans('#adminPembayaranList');
  // Merender daftar pengiriman pada halaman admin.
  renderShipping(transactions, '#adminShippingList');
  // Memperbarui total lelang admin.
  if ($('#adminAuctionTotal')) $('#adminAuctionTotal').textContent = auctions.length;
  // Memperbarui total transaksi admin.
  if ($('#adminTransactionTotal')) $('#adminTransactionTotal').textContent = transactions.length;
  // Memperbarui total payment admin.
  if ($('#adminPembayaranTotal')) $('#adminPembayaranTotal').textContent = payments.length;
  // Memperbarui total waiting confirmation.
  if ($('#adminWaitingTotal')) $('#adminWaitingTotal').textContent = payments.filter((item) => item.status === 'waiting_confirmation').length;
}

// Memuat ulang data sesuai halaman aktif.
async function refreshCurrentPageData() {
  // Memuat data beranda bila halaman aktif adalah home.
  if (currentPage === 'home') await loadHomeStats();
  // Memuat history petani bila halaman aktif adalah petani.
  if (currentPage === 'petani') await loadMyAuctionHistory();
  // Memuat marketplace bila halaman aktif adalah lelang.
  if (currentPage === 'lelang') await loadAuctions('#auctionList');
  // Memuat data pembeli bila halaman aktif adalah pembeli.
  if (currentPage === 'pembeli') {
    await loadAuctions('#buyerAuctionList', 'open');
    await loadTransactions('#buyerTransactionList');
    await loadPembayarans('#buyerPaymentList');
  }
  // Memuat data admin bila halaman aktif adalah admin.
  if (currentPage === 'admin') await loadAdminData();
  // Memuat transaksi dan payment bila halaman aktif adalah transaksi.
  if (currentPage === 'transaksi') {
    await loadTransactions('#transactionList');
    await loadPembayarans('#paymentList');
  }
  // Memuat pengiriman bila halaman aktif adalah pengiriman.
  if (currentPage === 'pengiriman') {
    const transactions = await loadTransactions('#shippingList');
    renderShipping(transactions);
  }
}

// Mengikat event global yang berlaku di seluruh halaman.
function bindGlobalEvents() {
  // Mengikat tombol logout bila ada.
  $('#logoutBtn')?.addEventListener('click', () => {
    // Menghapus token saat logout.
    setToken('');
    // Setelah keluar, pengguna kembali ke beranda publik.
    window.location.href = './index.html';
  });
  // Menampilkan nama foto cash segera setelah file dipilih.
  document.addEventListener('change', (event) => {
    const input = event.target.closest('[data-cash-proof-input]');
    if (!input) return;
    const output = $(`[data-cash-proof-name="${input.dataset.cashProofInput}"]`);
    if (output) output.textContent = input.files?.[0]?.name || 'Belum ada foto dipilih';
  });
  // Mengikat klik dokumen untuk tombol dinamis.
  document.addEventListener('click', async (event) => {
    // Mengambil elemen target terdekat yang memiliki atribut aksi.
    const target = event.target.closest('[data-place-bid], [data-close-auction], [data-live-auction], [data-create-payment], [data-submit-payment], [data-confirm-payment], [data-upload-cash-proof], [data-pay-qris], [data-download-invoice], [data-update-shipping]');
    // Menghentikan handler bila klik bukan tombol aksi.
    if (!target) return;
    // Menangani error agar UI tidak crash.
    try {
      // Memproses aksi place bid.
      if (target.dataset.placeBid) await handlePlaceBid(target.dataset.placeBid);
      // Memproses aksi close auction.
      if (target.dataset.closeAuction) await handleCloseAuction(target.dataset.closeAuction);
      // Memproses aksi live auction.
      if (target.dataset.liveAuction) await openLiveAuction(target.dataset.liveAuction);
      // Memproses aksi create payment.
      if (target.dataset.createPayment) await handleCreatePembayaran(target.dataset.createPayment);
      // Memproses pengajuan pembayaran kepada admin.
      if (target.dataset.submitPayment) await handleSubmitPembayaran(target.dataset.submitPayment);
      // Memproses unggahan bukti transaksi cash oleh pembeli.
      if (target.dataset.uploadCashProof) await handleUploadCashProof(target.dataset.uploadCashProof);
      // Memproses konfirmasi pelunasan oleh admin.
      if (target.dataset.confirmPayment) await handleConfirmPembayaran(target.dataset.confirmPayment);
      // Memproses aksi QRIS simulasi.
      if (target.dataset.payQris) await handleQrisPayment(target.dataset.payQris);
      // Memproses aksi download invoice PDF.
      if (target.dataset.downloadInvoice) await handleDownloadInvoice(target.dataset.downloadInvoice);
      // Memproses aksi update shipping.
      if (target.dataset.updateShipping) await handleUpdateShipping(target.dataset.updateShipping);
    } catch (error) {
      // Menampilkan error API pada toast.
      toast('Terjadi error', error.message, 'error');
    }
  });
}

// Mengubah password akun aktif dengan verifikasi password lama.
async function handleChangePassword(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }
  const payload = {
    current_password: $('#currentPassword').value,
    new_password: $('#newPassword').value,
    confirm_password: $('#confirmPassword').value,
  };
  if (payload.new_password !== payload.confirm_password) throw new Error('Konfirmasi password baru tidak sama.');
  if (payload.current_password === payload.new_password) throw new Error('Password baru harus berbeda dari password saat ini.');
  const button = form.querySelector('button[type="submit"]');
  if (button) { button.disabled = true; button.textContent = 'Menyimpan...'; }
  try {
    const result = await request('/auth/password', { method: 'PATCH', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(payload) });
    form.reset();
    toast('Password berhasil diubah', result.message || 'Gunakan password baru pada login berikutnya.', 'success');
  } finally {
    if (button) { button.disabled = false; button.textContent = 'Simpan Password Baru'; }
  }
}

// Merender halaman pengaturan berdasarkan akun yang sedang login.
function renderSettingsPage() {
  // Menghentikan render bila user belum tersedia.
  if (!state.user) return;
  // Mengambil inisial dari nama user untuk avatar sederhana.
  const initial = state.user.name ? state.user.name.slice(0, 2).toUpperCase() : 'ES';
  // Mengisi avatar dengan inisial akun.
  if ($('#settingsInitial')) $('#settingsInitial').textContent = initial;
  // Mengisi nama pengguna pada panel pengaturan.
  if ($('#settingsName')) $('#settingsName').textContent = state.user.name;
  // Mengisi email pengguna pada panel pengaturan.
  if ($('#settingsEmail')) $('#settingsEmail').textContent = state.user.email;
  // Mengisi jenis akun pada panel pengaturan saja.
  if ($('#settingsRole')) $('#settingsRole').textContent = accountTypeLabel(state.user.role);
  // Mengisi status aktif akun.
  if ($('#settingsStatus')) $('#settingsStatus').textContent = state.user.is_active ? 'Aktif' : 'Nonaktif';
  // Mengisi nama workspace yang sesuai jenis akun.
  if ($('#settingsWorkspace')) $('#settingsWorkspace').textContent = accountTypeLabel(state.user.role);
  // Mengarahkan tombol workspace ke halaman kerja sesuai jenis akun.
  if ($('#settingsWorkspaceLink')) $('#settingsWorkspaceLink').href = workspaceHref(state.user.role);
}

// Mengikat tombol khusus pada halaman pengaturan.
function bindSettingsPage() {
  // Mengikat form ganti password untuk seluruh role.
  $('#changePasswordForm')?.addEventListener('submit', async (event) => {
    try { await handleChangePassword(event); } catch (error) { toast('Gagal mengubah password', error.message, 'error'); }
  });
  // Mengikat tombol keluar pada panel pengaturan.
  $('#settingsLogoutBtn')?.addEventListener('click', () => {
    // Menghapus token saat user menekan keluar dari halaman pengaturan.
    setToken('');
    // Setelah keluar, pengguna kembali ke beranda publik.
    window.location.href = './index.html';
  });
}

// Mengikat event spesifik halaman login.
function bindLoginPage() {
  // Mengikat form login.
  $('#loginForm')?.addEventListener('submit', async (event) => {
    // Mencegah reload halaman saat submit login.
    event.preventDefault();
    // Membuat payload form-urlencoded untuk OAuth2PasswordRequestForm FastAPI.
    const body = new URLSearchParams({ username: $('#loginEmail').value, password: $('#loginPassword').value });
    // Menangani proses login.
    try {
      // Mengirim kredensial ke endpoint login.
      const data = await request('/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
      // Menyimpan token hasil login.
      setToken(data.access_token);
      // Memuat profil user setelah token diterima.
      await hydrateUser();
      // Menampilkan notifikasi sukses.
      toast('Login berhasil', 'Mengarahkan ke halaman yang dapat diakses akun Anda.', 'success');
      // Mengutamakan halaman tujuan dari beranda, tetapi tetap memvalidasi role agar tidak melewati batas akses.
      const nextHref = requestedNextHref();
      window.location.href = nextHref && canRoleOpenHref(data.role, nextHref) ? nextHref : workspaceHref(data.role);
    } catch (error) {
      // Menampilkan error login.
      toast('Login gagal', error.message, 'error');
    }
  });
  // Mengikat form register.
  $('#registerForm')?.addEventListener('submit', async (event) => {
    // Mencegah reload halaman saat submit register.
    event.preventDefault();
    // Membuat payload register dari form.
    const payload = { name: $('#registerName').value, email: $('#registerEmail').value, password: $('#registerPassword').value, role: $('#registerRole').value };
    // Menangani proses register.
    try {
      // Mengirim payload register ke backend.
      await request('/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      // Membuat body login otomatis setelah akun berhasil dibuat.
      const loginBody = new URLSearchParams({ username: payload.email, password: payload.password });
      // Mengirim login otomatis agar user langsung masuk sesuai jenis akun yang dipilih.
      const data = await request('/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: loginBody });
      // Menyimpan token hasil login otomatis.
      setToken(data.access_token);
      // Memuat profil user setelah token tersimpan.
      await hydrateUser();
      // Menampilkan notifikasi bahwa akun siap digunakan.
      toast('Register berhasil', 'Mengarahkan ke halaman yang dapat diakses akun Anda.', 'success');
      // Mengarahkan user ke tujuan aman atau workspace sesuai jenis akun hasil registrasi.
      const nextHref = requestedNextHref();
      window.location.href = nextHref && canRoleOpenHref(data.role, nextHref) ? nextHref : workspaceHref(data.role);
    } catch (error) {
      // Menampilkan error register.
      toast('Register gagal', error.message, 'error');
    }
  });
}

// Mengikat event halaman petani.
function bindFarmerPage() {
  // Menampilkan pratinjau gambar sebelum lelang dipublikasikan.
  $('#auctionImage')?.addEventListener('change', (event) => {
    const file = event.target.files?.[0];
    const preview = $('#auctionImagePreview');
    const image = $('#auctionImagePreviewImg');
    if (!file) {
      if (preview) preview.hidden = true;
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      event.target.value = '';
      if (preview) preview.hidden = true;
      toast('Format gambar tidak didukung', 'Gunakan JPG, PNG, atau WEBP.', 'error');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      event.target.value = '';
      if (preview) preview.hidden = true;
      toast('Gambar terlalu besar', 'Ukuran maksimal gambar produk adalah 8 MB.', 'error');
      return;
    }
    if ($('#auctionImageName')) $('#auctionImageName').textContent = file.name;
    if ($('#auctionImageStatus')) $('#auctionImageStatus').textContent = 'Siap diunggah saat tombol Publikasikan Lelang ditekan.';
    if (image) image.src = URL.createObjectURL(file);
    if (preview) preview.hidden = false;
  });
  // Mengikat tombol rekomendasi AI.
  $('#recommendPriceBtn')?.addEventListener('click', async () => {
    // Menangani error rekomendasi AI.
    try { await handleRecommendation(); } catch (error) { toast('Rekomendasi gagal', error.message, 'error'); }
  });
  // Mengikat tombol gunakan rekomendasi AI.
  $('#useAiPriceBtn')?.addEventListener('click', () => {
    // Menghentikan fungsi bila belum ada rekomendasi.
    if (!state.latestRecommendation) return;
    // Mengisi harga pembuka dengan recommended_price AI sebagai pilihan penjual.
    $('#base_price').value = Math.round(state.latestRecommendation.recommended_price);
    // Menampilkan penegasan bahwa nilai masih dapat disunting secara manual.
    toast('Saran digunakan', 'Harga pembuka telah diisi dari saran pasar dan masih dapat Anda ubah.', 'success');
  });
  // Mengikat tombol untuk mempertahankan harga awal yang ditulis penjual.
  $('#useOriginalPriceBtn')?.addEventListener('click', () => {
    // Menghentikan fungsi bila harga awal belum pernah disimpan.
    if (!Number.isFinite(state.basePriceBeforeRecommendation)) return;
    // Mengembalikan input harga pembuka ke nilai sebelum rekomendasi dihitung.
    $('#base_price').value = Math.round(state.basePriceBeforeRecommendation);
    // Menegaskan bahwa rekomendasi tidak menggantikan keputusan harga penjual.
    toast('Harga awal digunakan', 'Harga pembuka yang Anda tentukan tetap dipertahankan.', 'success');
  });
  // Mengikat form buat lelang.
  $('#farmerAuctionForm')?.addEventListener('submit', async (event) => {
    // Menangani submit lelang baru.
    try { await handleCreateAuction(event); } catch (error) { toast('Gagal membuat lelang', error.message, 'error'); }
  });
}

// Mengikat event filter marketplace.
function bindMarketplacePage() {
  // Mengikat tombol filter lelang.
  $('#applyFilterBtn')?.addEventListener('click', async () => {
    // Menangani reload daftar setelah filter.
    try { await loadAuctions('#auctionList'); } catch (error) { toast('Filter gagal', error.message, 'error'); }
  });
}

// Menjalankan inisialisasi aplikasi setelah DOM siap.
async function init() {
  // Mengikat event global lebih dulu.
  bindGlobalEvents();
  // Memuat user aktif dari token.
  await hydrateUser();
  // Mengikat fitur login bila halaman login.
  if (currentPage === 'login') bindLoginPage();
  // Mengikat fitur pengaturan bila halaman pengaturan.
  if (currentPage === 'pengaturan') bindSettingsPage();
  // Mengikat fitur petani bila halaman petani.
  if (currentPage === 'petani') bindFarmerPage();
  // Mengikat fitur marketplace bila halaman lelang.
  if (currentPage === 'lelang') bindMarketplacePage();
  // Marketplace juga mewajibkan login agar seluruh aktivitas dimulai dari beranda dan autentikasi.
  if (currentPage === 'lelang' && !guardPage(['pembeli', 'petani', 'admin'])) return;
  // Menghentikan data load bila halaman role tidak lolos guard.
  if (currentPage === 'petani' && !guardPage(['petani'])) return;
  // Menghentikan data load bila pembeli tidak lolos guard.
  if (currentPage === 'pembeli' && !guardPage(['pembeli'])) return;
  // Menghentikan data load bila admin tidak lolos guard.
  if (currentPage === 'admin' && !guardPage(['admin'])) return;
  // Menghentikan data load bila transaksi belum login.
  if (currentPage === 'transaksi' && !guardPage(['pembeli', 'petani', 'admin'])) return;
  // Menghentikan data load bila pengiriman belum login.
  if (currentPage === 'pengiriman' && !guardPage(['pembeli', 'petani', 'admin'])) return;
  // Menghentikan data load bila pengaturan belum login.
  if (currentPage === 'pengaturan' && !guardPage(['pembeli', 'petani', 'admin'])) return;
  // Merender data pengaturan setelah guard berhasil.
  if (currentPage === 'pengaturan') renderSettingsPage();
  // Membuka konten halaman publik atau halaman protected yang sudah melewati guard.
  document.body.classList.remove('auth-pending');
  // Memuat data awal sesuai halaman.
  try { await refreshCurrentPageData(); } catch (error) { toast('Gagal memuat data', error.message, 'error'); }
  // Jalankan hitung mundur pembayaran setelah kartu transaksi selesai dirender.
  startPaymentDeadlineTicker();
}

// Menunggu DOMContentLoaded agar semua elemen HTML sudah tersedia.
document.addEventListener('DOMContentLoaded', init);
