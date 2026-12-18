import { ethers } from "ethers";
import { CONTRACT_ADDRESS, SEPOLIA_CHAIN_ID, EXPLORER, REPO_URL } from "./config.js";

const ABI = [
  "function admin() view returns (address)",
  "function pencatat() view returns (address)",
  "function MASA_KLAIM() view returns (uint256)",
  "function saldo() view returns (uint256)",
  "function totalKewajiban() view returns (uint256)",
  "function danaBebas() view returns (uint256)",
  "function jumlahProduk() view returns (uint256)",
  "function jumlahPolis() view returns (uint256)",
  "function polisAktif() view returns (uint256)",
  "function totalPremi() view returns (uint256)",
  "function totalKlaim() view returns (uint256)",
  "function dijeda() view returns (bool)",
  "function statistik() view returns (uint256 saldoKontrak, uint256 kewajiban, uint256 bebas, uint256 nProduk, uint256 nPolis, uint256 aktif, uint256 premi, uint256 klaimDibayar, bool terjeda)",
  "function daftarProduk(uint256) view returns (string nama, uint256 ambangMm, uint256 nilaiPertanggungan, uint256 premi, uint256 durasi, bool aktif)",
  "function daftarPolis(uint256) view returns (address petani, uint256 produkId, string lahan, uint256 mulai, uint256 selesai, uint256 totalHujanMm, uint8 status)",
  "function riwayatHujan(uint256) view returns (uint256[] waktu, uint256[] mm)",
  "function setorDanaJaminan() payable",
  "function tarikDanaBebas(uint256 jumlahWei)",
  "function buatProduk(string nama, uint256 ambangMm, uint256 nilaiPertanggungan, uint256 premi, uint256 durasi) returns (uint256)",
  "function nonaktifkanProduk(uint256 produkId)",
  "function jeda(bool nilai)",
  "function ubahPencatat(address baru)",
  "function beliPolis(uint256 produkId, string lahan) payable returns (uint256)",
  "function klaim(uint256 polisId)",
  "function tutupPolis(uint256 polisId)",
  "function catatHujan(uint256 polisId, uint256 mm)",
  "event ProdukDibuat(uint256 indexed produkId, string nama, uint256 ambangMm, uint256 nilaiPertanggungan, uint256 premi, uint256 durasi)",
  "event ProdukDinonaktifkan(uint256 indexed produkId)",
  "event DanaDisetor(address indexed admin, uint256 jumlah)",
  "event DanaDitarik(address indexed admin, uint256 jumlah)",
  "event PencatatDiubah(address indexed pencatatBaru)",
  "event PolisDibeli(uint256 indexed polisId, address indexed petani, uint256 produkId)",
  "event HujanDicatat(uint256 indexed polisId, uint256 mm, uint256 totalMm)",
  "event KlaimDicairkan(uint256 indexed polisId, address indexed petani, uint256 jumlah)",
  "event PolisBerakhir(uint256 indexed polisId)",
  "event PolisKedaluwarsa(uint256 indexed polisId)",
  "event PenjualanDijeda(bool dijeda)",
];

const S = { provider: null, signer: null, c: null, akun: null, admin: null, pencatat: null, masa: 604800,
  produk: [], polis: [], stat: null, blok: 0, saldoAkun: 0n, offset: 0, sibuk: false, log: [], tuntas: new Set(),
  f: { Saya: ["", "semua"], Cat: ["", "semua"] }, tab: "beranda", feed: [], waktuBlok: {}, uji: false };

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const sama = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
const short = (a) => (a ? String(a).slice(0, 6) + "…" + String(a).slice(-4) : "-");
const eth = (w) => Number(ethers.formatEther(w)).toLocaleString("id-ID", { maximumFractionDigits: 6 });
const tgl = (t) => new Date(t * 1000).toLocaleString("id-ID");
const now = () => Math.floor(Date.now() / 1000) + S.offset;
const isAdmin = () => sama(S.akun, S.admin);
const isPencatat = () => sama(S.akun, S.pencatat);
const kosong = (t) => `<div class="empty">${t}</div>`;

// Panggil fungsi kontrak; kalau gagal, sebut nama fungsinya (atau pakai nilai cadangan).
async function lihat(nama, fn, cadangan) {
  try { return await fn(); }
  catch (e) { if (cadangan !== undefined) return cadangan; throw new Error(`${nama}(): ${pesanError(e)}`); }
}

function tulis(el, html) { // render ulang tanpa menghapus isian form yang sedang diketik
  const v = {}; el.querySelectorAll("input[id]").forEach((i) => (v[i.id] = i.value));
  const fok = document.activeElement && document.activeElement.id;
  el.innerHTML = html;
  for (const [k, x] of Object.entries(v)) { const i = el.querySelector("#" + CSS.escape(k)); if (i) i.value = x; }
  if (fok) { const i = el.querySelector("#" + CSS.escape(fok)); if (i) i.focus(); }
}

function dur(d) {
  d = Math.max(0, Math.floor(d));
  if (!d) return "0 detik";
  const p = [[86400, "hari"], [3600, "jam"], [60, "menit"], [1, "detik"]], o = [];
  for (const [n, l] of p) { const v = Math.floor(d / n); if (v) { o.push(v + " " + l); d %= n; } }
  return o.slice(0, 2).join(" ");
}

function pesanError(e) {
  if (e?.code === "ACTION_REJECTED") return "user rejected action";
  return e?.reason || e?.revert?.args?.[0] || e?.shortMessage || e?.message || String(e);
}

function toast(pesan, tipe = "info", html = "") {
  const t = document.createElement("div");
  t.className = "toast " + tipe;
  t.innerHTML = esc(pesan) + html;
  $("#toasts").appendChild(t);
  setTimeout(() => t.remove(), tipe === "err" ? 9000 : 6000);
}

// ---------- koneksi ----------
async function pastikanSepolia() {
  let net = await S.provider.getNetwork();
  if (net.chainId !== SEPOLIA_CHAIN_ID) {
    try {
      await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0xaa36a7" }] });
      S.provider = new ethers.BrowserProvider(window.ethereum);
      net = await S.provider.getNetwork();
    } catch { /* pengguna menolak pindah jaringan */ }
  }
  const p = $("#netPill");
  p.querySelector("em").textContent = net.chainId === SEPOLIA_CHAIN_ID ? "Sepolia" : "Jaringan salah";
  p.className = "net " + (net.chainId === SEPOLIA_CHAIN_ID ? "ok" : "bad");
  if (net.chainId !== SEPOLIA_CHAIN_ID) throw new Error("MetaMask bukan pada Sepolia (chainId 11155111). Pindahkan jaringan lalu hubungkan ulang.");
}

async function hubungkan() {
  S.c = null;
  try {
    if (!window.ethereum) throw new Error("MetaMask tidak ditemukan. Pasang ekstensi MetaMask.");
    if (!ethers.isAddress(CONTRACT_ADDRESS) || CONTRACT_ADDRESS === ethers.ZeroAddress)
      throw new Error("CONTRACT_ADDRESS di src/config.js belum diisi alamat hasil deploy di Sepolia.");
    S.provider = new ethers.BrowserProvider(window.ethereum);
    await S.provider.send("eth_requestAccounts", []);
    await pastikanSepolia();
    if ((await S.provider.getCode(CONTRACT_ADDRESS)) === "0x") throw new Error("Tidak ada kontrak pada CONTRACT_ADDRESS di jaringan ini.");
    S.signer = await S.provider.getSigner();
    S.akun = await S.signer.getAddress();
    S.c = new ethers.Contract(CONTRACT_ADDRESS, ABI, S.signer);
    S.masa = Number(await lihat("MASA_KLAIM", () => S.c.MASA_KLAIM(), 604800n));
    await muat();
  } catch (e) { toast("Gagal menghubungkan: " + pesanError(e), "err"); }
}

// ---------- baca data ----------
async function muat() {
  if (!S.c) return;
  try {
    const c = S.c, rng = (n) => Array.from({ length: Number(n) }, (_, i) => i);
    const [admin, pencatat, blk, saldoAkun] = await Promise.all([lihat("admin", () => c.admin()), lihat("pencatat", () => c.pencatat()), S.provider.getBlock("latest"), S.provider.getBalance(S.akun)]);
    let st;
    try { st = await c.statistik(); }
    catch { // kontrak tanpa statistik(): baca satu per satu
      const v = await Promise.all([lihat("saldo", () => c.saldo()), lihat("totalKewajiban", () => c.totalKewajiban()), lihat("danaBebas", () => c.danaBebas()),
        lihat("jumlahProduk", () => c.jumlahProduk()), lihat("jumlahPolis", () => c.jumlahPolis()), lihat("polisAktif", () => c.polisAktif(), 0n),
        lihat("totalPremi", () => c.totalPremi(), 0n), lihat("totalKlaim", () => c.totalKlaim(), 0n), lihat("dijeda", () => c.dijeda(), false)]);
      st = { saldoKontrak: v[0], kewajiban: v[1], bebas: v[2], nProduk: v[3], nPolis: v[4], aktif: v[5], premi: v[6], klaimDibayar: v[7], terjeda: v[8] };
    }
    S.admin = admin; S.pencatat = pencatat; S.blok = blk.number; S.saldoAkun = saldoAkun;
    S.stat = { saldo: st.saldoKontrak, kew: st.kewajiban, bebas: st.bebas, np: Number(st.nProduk), npol: Number(st.nPolis), aktif: Number(st.aktif), premi: st.premi, klaim: st.klaimDibayar, jeda: st.terjeda };
    S.offset = blk.timestamp - Math.floor(Date.now() / 1000);
    S.produk = await Promise.all(rng(st.nProduk).map(async (i) => {
      const r = await c.daftarProduk(i);
      return { id: i, nama: r.nama, ambang: Number(r.ambangMm), nilai: r.nilaiPertanggungan, premi: r.premi, durasi: Number(r.durasi), aktif: r.aktif };
    }));
    S.polis = await Promise.all(rng(st.nPolis).map(async (i) => {
      const [r, h] = await Promise.all([c.daftarPolis(i), c.riwayatHujan(i)]);
      return { id: i, petani: r.petani, produkId: Number(r.produkId), lahan: r.lahan, mulai: Number(r.mulai), selesai: Number(r.selesai),
        total: Number(r.totalHujanMm), status: Number(r.status), riwayat: h.waktu.map((w, j) => ({ w: Number(w), mm: Number(h.mm[j]) })) };
    }));
    render();
    if (S.tab === "aktivitas") muatFeed();
  } catch (e) { toast("Gagal membaca data: " + pesanError(e), "err"); }
}

// ---------- tampilan ----------
const I = {
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v9a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1v-9"/>',
  shield: '<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Z"/><path d="m9 12 2 2 4-4"/>',
  file: '<path d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  pulse: '<path d="M3 12h4l2-6 4 12 2-6h6"/>',
  rain: '<path d="M7 15a4 4 0 0 1-.5-7.9A5.5 5.5 0 0 1 17 6.5 3.8 3.8 0 0 1 17 15H7Z"/><path d="M8 18l-1 2M12 18l-1 2M16 18l-1 2"/>',
  cog: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>',
  drop: '<path d="M12 3c3.5 4.4 6 7.3 6 10.5a6 6 0 0 1-12 0C6 10.3 8.5 7.4 12 3Z"/>',
};
const ico = (n, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${I[n]}</svg>`;
const LOGO = `<svg viewBox="0 0 40 40" width="100%" height="100%"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FADA4A"/><stop offset=".5" stop-color="#B5E04B"/><stop offset="1" stop-color="#2FB36D"/></linearGradient></defs><path d="M20 3c6 7.5 10.5 12.2 10.5 18.2A10.5 10.5 0 0 1 9.5 21.2C9.5 15.2 14 10.5 20 3Z" fill="url(#lg)"/><path d="M20 16v17M20 23c-3 0-5-1.8-5.6-4.4M20 27c3 0 5-1.8 5.6-4.4" stroke="#0d2a19" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`;
const emptyState = (t, btn = "") => `<div class="empty">${ico("drop", 34)}<p>${t}</p>${btn}</div>`;
const peranTeks = () => (isAdmin() ? "Admin" : isPencatat() ? "Pencatat" : "Petani");
const sec = (t, c, extra = "") => `<section class="sec"><div class="sec-h"><h3>${t}</h3>${extra}</div>${c}</section>`;

function render() { renderAvatar(); renderDock(); renderBeranda(); renderProduk(); renderSim(); renderPolisSaya(); renderPencatat(); renderAdmin(); renderSheet(); tick(); }

function renderAvatar() { $("#connectBtn").innerHTML = S.akun ? `<span class="dot-av"></span>${short(S.akun)}` : "Hubungkan"; }

function renderDock() {
  const t = [["beranda", "home", "Beranda"], ["lindungi", "shield", "Lindungi"], ["polis", "file", "Polis"], ["aktivitas", "pulse", "Aktivitas"]];
  if (S.c && (isPencatat() || S.uji)) t.push(["pencatat", "rain", "Pencatat"]);
  if (S.c && (isAdmin() || S.uji)) t.push(["admin", "cog", "Kelola"]);
  if (!t.some((x) => x[0] === S.tab)) S.tab = "beranda", $$(".view").forEach((v) => v.classList.toggle("on", v.id === "v-beranda"));
  $("#dock").innerHTML = t.map(([k, i, l]) => `<button data-aksi="tab" data-tab="${k}" class="${S.tab === k ? "on" : ""}">${ico(i)}<span>${l}</span></button>`).join("");
}

function statAdmin() {
  const s = S.stat; if (!s) return "";
  return [["Saldo kontrak", eth(s.saldo) + " ETH"], ["Kewajiban aktif", eth(s.kew) + " ETH"], ["Dana bebas", eth(s.bebas) + " ETH"],
    ["Polis aktif", s.aktif], ["Premi diterima", eth(s.premi) + " ETH"], ["Klaim dibayar", eth(s.klaim) + " ETH"]]
    .map(([k, v]) => `<div class="stat"><small>${k}</small><b>${v}</b></div>`).join("");
}

function baris(p, mode) {
  const pr = S.produk[p.produkId], st = status(p, pr), k = kunci(p, pr), pct = Math.min(100, (p.total / pr.ambang) * 100);
  const act = mode === "catat" ? [10, 25].map((v) => `<button class="btn ghost sm" data-aksi="catat-cepat" data-id="${p.id}" data-mm="${v}">+${v} mm</button>`).join("")
    : k === "klaim" ? `<button class="btn sm" data-aksi="klaim" data-id="${p.id}">Klaim</button>` : k === "tutup" ? `<button class="btn ghost sm" data-aksi="tutup" data-id="${p.id}">Tutup polis</button>` : "";
  return `<div class="row-p"><div class="rp-main"><b>${esc(p.lahan)}</b><small>${esc(pr.nama)} • polis #${p.id}</small><div class="bar"><i style="width:${pct}%"></i></div><small>${p.total} dari ${pr.ambang} mm</small></div>
    <div class="rp-side"><span class="badge ${st.k}">${st.t}</span><div class="rp-act">${act}</div></div></div>`;
}

function renderBeranda() {
  const el = $("#berandaBox");
  if (!S.c) { el.innerHTML = `<div class="welcome"><div class="logo-xl">${LOGO}</div><h1>Panen Aman</h1><p>Perlindungan panen berbasis curah hujan.</p><button class="btn lg" data-aksi="hubung">Hubungkan MetaMask</button></div>`; return; }
  const mine = S.polis.filter((p) => sama(p.petani, S.akun)), aktif = mine.filter((p) => p.status === 0);
  const nilai = (p) => S.produk[p.produkId].nilai, jum = (l) => l.reduce((a, p) => a + nilai(p), 0n);
  const perlu = aktif.filter((p) => ["klaim", "tutup"].includes(kunci(p, S.produk[p.produkId])));
  const jalan = aktif.filter((p) => kunci(p, S.produk[p.produkId]) === "berjalan");
  let h = `<p class="hi">Halo, ${peranTeks()}</p><div class="hero"><div class="hero-in"><small>Total perlindungan aktif</small><div class="big">${eth(jum(aktif))} <span>ETH</span></div>
    <div class="chips2"><span>${aktif.length} polis aktif</span><span>${eth(jum(mine.filter((p) => p.status === 1)))} ETH klaim diterima</span></div></div>
    <button class="btn light" data-aksi="tab" data-tab="lindungi">Lindungi lahan</button></div>`;
  if (isAdmin()) h += sec("Dana jaminan", `<div class="stats">${statAdmin()}</div>`);
  if (isPencatat()) {
    const run = S.polis.filter((p) => kunci(p, S.produk[p.produkId]) === "berjalan").reverse().slice(0, 5);
    h += sec("Menunggu data hujan", run.length ? run.map((p) => baris(p, "catat")).join("") : emptyState("Tidak ada polis yang sedang berjalan."), `<button class="link" data-aksi="tab" data-tab="pencatat">Lihat semua</button>`);
  }
  if (perlu.length) h += sec("Perlu tindakan", perlu.map((p) => baris(p, "petani")).join(""));
  h += sec("Polis berjalan", jalan.length ? jalan.map((p) => baris(p, "petani")).join("")
    : emptyState(mine.length ? "Tidak ada polis yang sedang berjalan." : "Anda belum punya polis.", `<button class="btn" data-aksi="tab" data-tab="lindungi">Lihat produk</button>`),
    mine.length ? `<button class="link" data-aksi="tab" data-tab="polis">Semua polis</button>` : "");
  el.innerHTML = h;
}

function renderSim() {
  const sel = $("#simProduk"), aktif = S.produk.filter((p) => p.aktif);
  if (!aktif.length) { sel.innerHTML = ""; $("#simHasil").textContent = "Belum ada produk."; $("#simHasil").className = "sim-out"; return; }
  const cur = sel.value;
  sel.innerHTML = aktif.map((p) => `<option value="${p.id}">${esc(p.nama)} (ambang ${p.ambang} mm)</option>`).join("");
  if (cur && aktif.some((p) => String(p.id) === cur)) sel.value = cur;
  hitungSim();
}

function hitungSim() {
  const p = S.produk[Number($("#simProduk").value)]; if (!p) return;
  const r = $("#simMm"); r.max = p.ambang * 2;
  if (Number(r.value) > Number(r.max)) r.value = r.max;
  const mm = Number(r.value), ok = mm < p.ambang, out = $("#simHasil");
  $("#simLabel").textContent = `Total hujan selama periode: ${mm} mm`;
  out.className = "sim-out" + (ok ? " ok" : "");
  out.textContent = ok ? `${mm} mm di bawah ambang ${p.ambang} mm: Anda berhak klaim ${eth(p.nilai)} ETH.` : `${mm} mm mencapai ambang ${p.ambang} mm: tidak ada klaim untuk periode ini.`;
}

function renderProduk() {
  const el = $("#produkList");
  if (!S.c) return (el.innerHTML = emptyState("Hubungkan dompet untuk melihat produk.", `<button class="btn" data-aksi="hubung">Hubungkan MetaMask</button>`));
  if (!S.produk.length) return (el.innerHTML = emptyState("Belum ada produk tersedia."));
  const dijeda = S.stat.jeda;
  tulis(el, S.produk.map((p) => {
    const kali = (Math.round((Number(ethers.formatEther(p.nilai)) / Number(ethers.formatEther(p.premi))) * 10) / 10).toString().replace(".", ",");
    return `<article class="card produk ${p.aktif ? "" : "off"}"><div class="p-top"><span class="p-ic">${ico("drop")}</span><div><h3>${esc(p.nama)}</h3><small>${p.aktif ? "Tersedia" : "Tidak tersedia"} • periode ${dur(p.durasi)}</small></div></div>
    <div class="duo"><div><small>Premi</small><b>${eth(p.premi)} ETH</b></div><div><small>Perlindungan</small><b>${eth(p.nilai)} ETH</b></div></div>
    <p class="note">Perlindungan <b>${kali}×</b> premi. Klaim cair jika hujan kurang dari <b>${p.ambang} mm</b> selama periode.</p>
    ${p.aktif && !dijeda ? `<div><label for="lahan-${p.id}">Nama lahan</label><input id="lahan-${p.id}" maxlength="60" placeholder="Sawah Kampung Baru" /><button class="btn" data-aksi="beli" data-id="${p.id}">Beli polis • ${eth(p.premi)} ETH</button></div>`
      : p.aktif ? `<p class="hint">Penjualan polis sedang dijeda.</p>` : ""}</article>`;
  }).join(""));
}

function kunci(p, pr) {
  if (p.status !== 0) return "selesai";
  if (now() <= p.selesai) return "berjalan";
  return p.total < pr.ambang && now() <= p.selesai + S.masa ? "klaim" : "tutup";
}

function status(p, pr) {
  if (p.status === 1) return { t: "Klaim dicairkan", k: "ok" };
  if (p.status === 2) return { t: "Berakhir • hujan cukup", k: "" };
  if (p.status === 3) return { t: "Kedaluwarsa", k: "" };
  return { berjalan: { t: "Berjalan", k: "live" }, klaim: { t: "Berhak klaim", k: "warn" }, tutup: { t: "Siap ditutup", k: "" } }[kunci(p, pr)];
}

function grafik(r) {
  if (!r.length) return `<small>Belum ada catatan hujan.</small>`;
  const d = r.slice(-14), mx = Math.max(...d.map((x) => x.mm), 1), W = d.length * 26;
  return `<small>Catatan hujan (${r.length} entri, mm)</small><svg viewBox="0 0 ${W} 64" style="width:${Math.min(W, 364)}px">${d.map((x, i) => {
    const h = Math.max(3, (x.mm / mx) * 58); return `<rect x="${i * 26 + 3}" y="${62 - h}" width="20" height="${h}" rx="3"><title>${x.mm} mm • ${tgl(x.w)}</title></rect>`;
  }).join("")}</svg>`;
}

function kartuPolis(p, mode) {
  const pr = S.produk[p.produkId], st = status(p, pr), k = kunci(p, pr);
  const max = Math.max(p.total, pr.ambang) * 1.25, fill = (p.total / max) * 100, mark = (pr.ambang / max) * 100;
  const aktif = p.status === 0, lewat = now() > p.selesai;
  const hintPetani = !lewat ? "Klaim bisa setelah periode selesai." : k === "klaim" ? "Hujan di bawah ambang: Anda berhak klaim." : p.total >= pr.ambang ? "Hujan mencukupi: polis dapat ditutup." : "Masa klaim habis: polis dapat ditutup.";
  const aksi = mode === "petani"
    ? (aktif ? `<button class="btn" data-aksi="klaim" data-id="${p.id}">Klaim polis</button><button class="btn ghost" data-aksi="tutup" data-id="${p.id}">Tutup polis</button><span class="hint">${hintPetani}</span>` : `<span class="hint">Polis sudah selesai.</span>`)
    : (aktif ? `<input id="mm-${p.id}" type="number" min="0" step="1" placeholder="mm" /><button class="btn sm" data-aksi="catat" data-id="${p.id}">Catat hujan</button>
       ${[10, 25, 50].map((v) => `<button class="btn ghost sm" data-aksi="catat-cepat" data-id="${p.id}" data-mm="${v}">+${v} mm</button>`).join("")}<span class="hint">${lewat ? "Periode selesai, pencatatan ditolak." : ""}</span>` : `<span class="hint">Polis sudah selesai.</span>`);
  return `<article class="polis"><div class="polis-top"><div><h3>${esc(p.lahan)}</h3><small>Polis #${p.id} • ${esc(pr.nama)} • ${mode === "pencatat" ? "petani " + short(p.petani) : "mulai " + tgl(p.mulai)}</small></div><span class="badge ${st.k}">${st.t}</span></div>
  <div class="polis-body">
    <div class="tube"><div class="fill" style="height:${Math.min(fill, 100)}%"></div><div class="mark" style="bottom:${mark}%"><span>${pr.ambang} mm</span></div></div>
    <div class="facts"><div><small>Total hujan</small><b>${p.total} mm</b></div><div><small>Ambang klaim</small><b>${pr.ambang} mm</b></div>
      <div><small>Perlindungan</small><b>${eth(pr.nilai)} ETH</b></div><div><small>Periode selesai</small><b>${tgl(p.selesai)}</b></div><div><small>Batas klaim</small><b>${tgl(p.selesai + S.masa)}</b></div></div>
    <div class="ring" data-ring data-mulai="${p.mulai}" data-selesai="${p.selesai}" data-aktif="${aktif ? 1 : 0}" data-id="${p.id}"><svg width="96" height="96" viewBox="0 0 96 96"><circle class="bg" cx="48" cy="48" r="40" fill="none" stroke-width="8"/><circle class="fg" cx="48" cy="48" r="40" fill="none" stroke-width="8" stroke-dasharray="251.3" stroke-dashoffset="251.3"/></svg><div class="txt">-</div></div>
  </div>
  <div class="chart">${grafik(p.riwayat)}</div><div class="polis-act">${aksi}</div></article>`;
}

const FILTER = [["semua", "Semua"], ["berjalan", "Berjalan"], ["klaim", "Berhak klaim"], ["tutup", "Siap ditutup"], ["selesai", "Selesai"]];
const chips = (k) => FILTER.map(([v, l]) => `<button class="chip ${S.f[k][1] === v ? "on" : ""}" data-aksi="filter" data-k="${k}" data-v="${v}">${l}</button>`).join("");
function saring(list, key) {
  const [q, f] = S.f[key];
  return list.filter((p) => (!q || p.lahan.toLowerCase().includes(q.toLowerCase())) && (f === "semua" || kunci(p, S.produk[p.produkId]) === f));
}

function renderPolisSaya() {
  const el = $("#polisSaya"); $("#chipsSaya").innerHTML = chips("Saya");
  if (!S.c) return (el.innerHTML = emptyState("Hubungkan dompet untuk melihat polis Anda.", `<button class="btn" data-aksi="hubung">Hubungkan MetaMask</button>`));
  const all = S.polis.filter((p) => sama(p.petani, S.akun)), mine = saring(all, "Saya").reverse();
  tulis(el, mine.length ? mine.map((p) => kartuPolis(p, "petani")).join("") : emptyState(all.length ? "Tidak ada polis yang cocok." : "Anda belum punya polis.", all.length ? "" : `<button class="btn" data-aksi="tab" data-tab="lindungi">Lindungi lahan</button>`));
}

function renderPencatat() {
  const b = $("#bannerPencatat"), el = $("#semuaPolis"); $("#chipsCat").innerHTML = chips("Cat");
  if (!S.c) { b.className = "banner"; b.textContent = "Hubungkan dompet terlebih dahulu."; return (el.innerHTML = ""); }
  b.className = "banner " + (isPencatat() ? "ok" : "warn");
  b.textContent = isPencatat() ? "Anda adalah pencatat resmi." : `Akun ini bukan pencatat (pencatat resmi: ${short(S.pencatat)}). Kontrak akan menolak pencatatan.`;
  const list = saring(S.polis, "Cat").reverse();
  tulis(el, list.length ? list.map((p) => kartuPolis(p, "pencatat")).join("") : emptyState(S.polis.length ? "Tidak ada polis yang cocok." : "Belum ada polis."));
}

function renderAdmin() {
  const b = $("#bannerAdmin");
  if (!S.c) { b.className = "banner"; b.textContent = "Hubungkan dompet terlebih dahulu."; return; }
  b.className = "banner " + (isAdmin() ? "ok" : "warn");
  b.textContent = isAdmin() ? "Anda adalah admin." : `Akun ini bukan admin (admin: ${short(S.admin)}). Kontrak akan menolak transaksi di halaman ini.`;
  $("#statsAdmin").innerHTML = statAdmin();
  $("#infoBebas").textContent = "Dana bebas: " + eth(S.stat.bebas) + " ETH";
  $("#jedaBox").innerHTML = `<div class="card-head"><h3>Penjualan polis</h3><span class="badge ${S.stat.jeda ? "warn" : "ok"}">${S.stat.jeda ? "Dijeda" : "Dibuka"}</span></div>
    <p class="muted">Masa klaim ${dur(S.masa)} setelah periode selesai.</p>
    <button class="btn ${S.stat.jeda ? "" : "ghost"}" data-aksi="jeda" data-v="${S.stat.jeda ? 0 : 1}">${S.stat.jeda ? "Buka penjualan" : "Jeda penjualan"}</button>`;
  $("#produkAdmin").innerHTML = S.produk.length ? S.produk.map((p) => `<div class="item"><div><b>#${p.id} ${esc(p.nama)}</b><br><small class="muted">${p.ambang} mm • premi ${eth(p.premi)} ETH • ${dur(p.durasi)}</small></div>
    ${p.aktif ? `<button class="btn ghost sm" data-aksi="nonaktif" data-id="${p.id}">Nonaktifkan</button>` : `<span class="badge">Nonaktif</span>`}</div>`).join("") : `<p class="muted">Belum ada produk.</p>`;
}

function renderSheet() {
  const b = $("#sheetBody");
  if (!S.akun) { b.innerHTML = `<p class="muted">Belum terhubung.</p><button class="btn" data-aksi="hubung">Hubungkan MetaMask</button>`; return; }
  const peran = [isAdmin() && "Admin", isPencatat() && "Pencatat", !isAdmin() && !isPencatat() && "Petani"].filter(Boolean);
  b.innerHTML = `<p>${peran.map((x) => `<span class="badge role">${x}</span>`).join(" ")}</p>
    <p class="addr">${esc(S.akun)}</p><button class="btn ghost sm" data-aksi="salin" data-v="${esc(S.akun)}">Salin alamat</button>
    <dl class="kv"><dt>Saldo</dt><dd>${eth(S.saldoAkun)} ETH</dd><dt>Jaringan</dt><dd>Sepolia (11155111)</dd><dt>Blok terakhir</dt><dd>#${S.blok}</dd>
    <dt>Kontrak</dt><dd><a target="_blank" rel="noopener" href="${EXPLORER}/address/${CONTRACT_ADDRESS}">${short(CONTRACT_ADDRESS)}</a></dd>
    ${/GANTI/.test(REPO_URL) ? "" : `<dt>Kode sumber</dt><dd><a target="_blank" rel="noopener" href="${REPO_URL}">GitHub</a></dd>`}</dl>
    <div class="switch"><div><b>Tampilkan semua menu</b><p>Buka halaman Pencatat dan Kelola dari akun mana pun (untuk pengujian).</p></div><button class="tog ${S.uji ? "on" : ""}" data-aksi="uji" aria-label="Mode uji"></button></div>`;
}

function tick() {
  let reload = false;
  $$("[data-ring]").forEach((r) => {
    const s = +r.dataset.selesai, m = +r.dataset.mulai, sisa = Math.max(0, s - now()), tot = s - m, on = r.dataset.aktif === "1";
    const tt = dur(sisa).split(" ");
    r.querySelector(".txt").innerHTML = on ? (sisa ? tt.slice(0, 2).join(" ") + "<br>" + tt.slice(2).join(" ") : "Periode<br>selesai") : "Selesai";
    r.querySelector(".fg").style.strokeDashoffset = 251.3 * (on ? 1 - sisa / tot : 1);
    if (on && !sisa && !S.tuntas.has(r.dataset.id)) { S.tuntas.add(r.dataset.id); reload = true; }
  });
  if (reload) muat();
}

// ---------- aktivitas on-chain ----------
function uraian(e) {
  const a = e.args;
  switch (e.fragment.name) {
    case "PolisDibeli": return ["s", `Polis #${a.polisId} dibeli oleh ${short(a.petani)}`];
    case "HujanDicatat": return ["", `Polis #${a.polisId}: +${a.mm} mm (total ${a.totalMm} mm)`];
    case "KlaimDicairkan": return ["s", `Polis #${a.polisId} klaim ${eth(a.jumlah)} ETH ke ${short(a.petani)}`];
    case "PolisBerakhir": return ["", `Polis #${a.polisId} ditutup (hujan cukup)`];
    case "PolisKedaluwarsa": return ["k", `Polis #${a.polisId} kedaluwarsa (klaim tidak diambil)`];
    case "ProdukDibuat": return ["", `Produk #${a.produkId} "${a.nama}" dibuat`];
    case "ProdukDinonaktifkan": return ["k", `Produk #${a.produkId} dinonaktifkan`];
    case "DanaDisetor": return ["s", `Dana jaminan disetor ${eth(a.jumlah)} ETH`];
    case "DanaDitarik": return ["k", `Dana bebas ditarik admin ${eth(a.jumlah)} ETH`];
    case "PencatatDiubah": return ["k", `Pencatat diganti ke ${short(a.pencatatBaru)}`];
    case "PenjualanDijeda": return ["k", a.dijeda ? "Penjualan polis dijeda" : "Penjualan polis dibuka"];
    default: return ["", e.fragment.name];
  }
}

async function muatFeed() {
  const el = $("#feed");
  if (!S.c) return (el.innerHTML = `<li>Hubungkan MetaMask untuk melihat aktivitas.</li>`);
  try {
    const ev = (await S.c.queryFilter("*", Math.max(0, S.blok - 9000), "latest")).filter((e) => e.fragment).slice(-60).reverse();
    await Promise.all([...new Set(ev.map((e) => e.blockNumber))].filter((n) => !S.waktuBlok[n]).map(async (n) => { S.waktuBlok[n] = (await S.provider.getBlock(n)).timestamp; }));
    el.innerHTML = ev.length ? ev.map((e) => { const [k, t] = uraian(e);
      return `<li><span class="dot ${k}"></span><div>${esc(t)}<small>${e.fragment.name} • blok #${e.blockNumber} • ${tgl(S.waktuBlok[e.blockNumber])}</small></div><a target="_blank" rel="noopener" href="${EXPLORER}/tx/${e.transactionHash}">${short(e.transactionHash)}</a></li>`; }).join("")
      : `<li>Belum ada event pada rentang blok ini.</li>`;
  } catch (e) { el.innerHTML = `<li>Riwayat event tidak bisa dibaca: ${esc(pesanError(e))}</li>`; }
}

// ---------- transaksi ----------
function catatLog(label, hash, ok, ev) {
  S.log.unshift({ w: new Date().toLocaleTimeString("id-ID"), label, hash, ok, ev });
  $("#logCount").textContent = S.log.length + " transaksi";
  $("#log").innerHTML = S.log.map((l) => `<li><span>${l.w} • ${esc(l.label)} ${l.ev ? `• <b>${esc(l.ev)}</b>` : ""} ${l.ok ? "✓" : "✗"}</span>${l.hash ? `<a target="_blank" rel="noopener" href="${EXPLORER}/tx/${l.hash}">${short(l.hash)}</a>` : ""}</li>`).join("");
}

function namaEvent(rc) {
  const n = [];
  for (const lg of rc.logs) { try { const x = S.c.interface.parseLog(lg); if (x) n.push(x.name); } catch { /* bukan milik ABI */ } }
  return n.join(", ");
}

// Pra-cek (eth_call): kalau kontrak pasti menolak, alasan langsung ditampilkan tanpa popup MetaMask dan tanpa gas.
async function kirim(label, metode, args = [], ov = {}) {
  if (!S.c) return toast("Hubungkan MetaMask terlebih dahulu.", "err");
  if (S.sibuk) return;
  S.sibuk = true; $$("button").forEach((b) => (b.disabled = true));
  try {
    try { await S.c[metode].staticCall(...args, ov); }
    catch (e) {
      if (e?.reason || e?.revert) { catatLog(label, null, false, "ditolak kontrak"); toast("Ditolak kontrak (pra-cek, tanpa gas): " + pesanError(e), "err"); return; }
      // alasan tidak terbaca (mis. gangguan RPC): lanjutkan, MetaMask yang menilai
    }
    toast(`Menunggu persetujuan ${label} di MetaMask…`);
    const tx = await S.c[metode](...args, ov);
    toast("Transaksi dikirim. Menunggu konfirmasi blok…", "info", ` <a target="_blank" rel="noopener" href="${EXPLORER}/tx/${tx.hash}">lihat</a>`);
    const rc = await tx.wait();
    if (rc.status !== 1) throw new Error("Transaksi tidak berhasil.");
    const ev = namaEvent(rc);
    catatLog(label, tx.hash, true, ev);
    toast(`Berhasil: ${label}${ev ? " • " + ev : ""}`, "ok");
    S.sibuk = false; await muat();
  } catch (e) {
    catatLog(label, null, false, "");
    toast("Transaksi gagal: " + pesanError(e), "err");
  } finally { S.sibuk = false; $$("button").forEach((b) => (b.disabled = false)); }
}

function bacaEther(id, nama) {
  const t = $(id).value.trim();
  if (!t) throw new Error(`${nama} wajib diisi.`);
  const w = ethers.parseEther(t);
  if (w <= 0n) throw new Error(`${nama} harus lebih dari 0.`);
  return w;
}
function bacaInt(id, nama) {
  const t = $(id).value.trim();
  if (!/^\d+$/.test(t) || BigInt(t) <= 0n) throw new Error(`${nama} harus bilangan bulat lebih dari 0.`);
  return BigInt(t);
}
const coba = (fn) => { try { fn(); } catch (e) { toast("Input tidak valid: " + pesanError(e), "err"); } };

function sheet(buka) { $("#sheet").hidden = !buka; if (buka) renderSheet(); }

function aksi(a, b) {
  const id = Number(b.dataset.id);
  switch (a) {
    case "tab": return tab(b.dataset.tab);
    case "hubung": return hubungkan();
    case "avatar": return S.c ? sheet(true) : hubungkan();
    case "tutup-sheet": return sheet(false);
    case "uji":
      S.uji = !S.uji;
      try { localStorage.setItem("uji", S.uji ? "1" : "0"); } catch { /* abaikan */ }
      renderDock(); return renderSheet();
    case "filter": S.f[b.dataset.k][1] = b.dataset.v; return b.dataset.k === "Saya" ? (renderPolisSaya(), tick()) : (renderPencatat(), tick());
    case "seg":
      $$("#seg button").forEach((x) => x.classList.toggle("on", x === b));
      $("#segSaya").hidden = b.dataset.v !== "saya"; $("#segChain").hidden = b.dataset.v !== "chain";
      return b.dataset.v === "chain" && muatFeed();
    case "beli": return coba(() => {
      const lahan = $(`#lahan-${id}`).value.trim();
      if (!lahan) throw new Error("Nama lahan wajib diisi.");
      kirim("beliPolis", "beliPolis", [id, lahan], { value: S.produk[id].premi });
    });
    case "klaim": return kirim(`klaim polis #${id}`, "klaim", [id]);
    case "tutup": return kirim(`tutupPolis #${id}`, "tutupPolis", [id]);
    case "catat": return coba(() => {
      const t = $(`#mm-${id}`).value.trim();
      if (!/^\d+$/.test(t)) throw new Error("Curah hujan harus bilangan bulat (mm), boleh 0.");
      kirim(`catatHujan #${id}`, "catatHujan", [id, BigInt(t)]);
    });
    case "catat-cepat": return kirim(`catatHujan #${id} (+${b.dataset.mm} mm)`, "catatHujan", [id, BigInt(b.dataset.mm)]);
    case "nonaktif": return kirim(`nonaktifkanProduk #${id}`, "nonaktifkanProduk", [id]);
    case "jeda": return kirim(b.dataset.v === "1" ? "jeda penjualan" : "buka penjualan", "jeda", [b.dataset.v === "1"]);
    case "muat-feed": return muatFeed();
    case "salin": return navigator.clipboard?.writeText(b.dataset.v).then(() => toast("Alamat disalin."), () => toast("Gagal menyalin.", "err"));
    case "maks": return S.stat && ($("#inTarik").value = ethers.formatEther(S.stat.bebas));
    case "isi-contoh":
      Object.entries({ "#pNama": "Padi Musim Kemarau", "#pAmbang": "100", "#pNilai": "0.01", "#pPremi": "0.001", "#pDurasi": "300", "#pSatuan": "1" }).forEach(([k, v]) => ($(k).value = v));
  }
}

function tab(n) {
  S.tab = n;
  $$(".view").forEach((v) => v.classList.toggle("on", v.id === "v-" + n));
  renderDock();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.addEventListener("click", (e) => { const b = e.target.closest("[data-aksi]"); if (b) aksi(b.dataset.aksi, b); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") sheet(false); });
$("#formSetor").addEventListener("submit", (e) => { e.preventDefault(); coba(() => { const w = bacaEther("#inSetor", "Jumlah"); kirim("setorDanaJaminan", "setorDanaJaminan", [], { value: w }); }); });
$("#formTarik").addEventListener("submit", (e) => { e.preventDefault(); coba(() => { const w = bacaEther("#inTarik", "Jumlah"); kirim("tarikDanaBebas", "tarikDanaBebas", [w]); }); });
$("#formPencatat").addEventListener("submit", (e) => { e.preventDefault(); coba(() => {
  const a = $("#inPencatat").value.trim(); if (!ethers.isAddress(a)) throw new Error("Alamat tidak valid.");
  kirim("ubahPencatat", "ubahPencatat", [a]); }); });
$("#formProduk").addEventListener("submit", (e) => { e.preventDefault(); coba(() => {
  const nama = $("#pNama").value.trim(); if (!nama) throw new Error("Nama produk wajib diisi.");
  const amb = bacaInt("#pAmbang", "Ambang"), nilai = bacaEther("#pNilai", "Perlindungan"), premi = bacaEther("#pPremi", "Premi");
  const d = bacaInt("#pDurasi", "Periode") * BigInt($("#pSatuan").value);
  kirim("buatProduk", "buatProduk", [nama, amb, nilai, premi, d]); }); });
[["Saya", renderPolisSaya], ["Cat", renderPencatat]].forEach(([k, fn]) => $("#q" + k).addEventListener("input", () => { S.f[k][0] = $("#q" + k).value.trim(); fn(); tick(); }));
$("#simProduk").addEventListener("change", hitungSim); $("#simMm").addEventListener("input", hitungSim);
$("#themeBtn").addEventListener("click", () => {
  const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("tema", t); } catch { /* abaikan */ }
});
try { const t = localStorage.getItem("tema"); if (t) document.documentElement.dataset.theme = t; S.uji = localStorage.getItem("uji") === "1"; } catch { /* abaikan */ }

document.body.insertAdjacentHTML("beforeend", `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FADA4A"/><stop offset=".5" stop-color="#B5E04B"/><stop offset="1" stop-color="#2FB36D"/></linearGradient>
  <linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fdcf8"/><stop offset="1" stop-color="#2aa7d8"/></linearGradient></defs></svg>`);
$("#logoMini").innerHTML = LOGO;

if (window.ethereum) {
  window.ethereum.on("accountsChanged", () => { toast("Akun berubah. Menghubungkan ulang…"); hubungkan(); });
  window.ethereum.on("chainChanged", () => location.reload());
  window.ethereum.request({ method: "eth_accounts" }).then((a) => { if (a.length) hubungkan(); }).catch(() => {});
}
setInterval(tick, 1000);
setInterval(() => { if (S.c && !S.sibuk) muat(); }, 15000);
render();
