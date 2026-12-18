# Panen Aman — DApp Asuransi Gagal Panen (Sepolia)

## Isi proyek
- `kontrak/Bab13_AsuransiGagalPanen.sol` : tempel ke Remix (Solidity 0.8.26)
- `index.html`, `src/style.css`, `src/config.js`, `src/main.js`, `package.json`, `.gitignore`

## Deploy kontrak (Remix)
1. Compile `Bab13_AsuransiGagalPanen.sol` (0.8.26).
2. Environment: Injected Provider - MetaMask, jaringan Sepolia. Akun yang menekan Deploy = **admin**.
3. Constructor `_pencatat` = alamat akun pencatat. Deploy, salin alamat kontrak.
4. Petani = akun lain mana pun yang membeli polis.

## Jalankan frontend
1. Isi `CONTRACT_ADDRESS` (dan `REPO_URL`) di `src/config.js`.
2. `npm install` lalu `npm run dev`, buka http://localhost:5173/ di Chrome + MetaMask.

## Fitur kontrak
Setor/tarik dana jaminan, buat/nonaktifkan produk, beli polis (premi pas), catat hujan (hanya pencatat),
klaim (hanya petani, hanya jika hujan < ambang dan masih dalam masa klaim 7 hari), tutup polis (siapa saja:
hujan cukup -> Berakhir, atau klaim tidak diambil -> Kedaluwarsa), jeda penjualan, ganti pencatat
(hanya jika tidak ada polis aktif), statistik on-chain (polis aktif, total premi, total klaim).

## Navigasi
Dock bawah: Beranda, Lindungi, Polis, Aktivitas. Menu Pencatat dan Kelola muncul otomatis untuk akun pencatat/admin.
Untuk uji akses (akun biasa membuka menu itu): ketuk avatar di kanan atas -> aktifkan "Tampilkan semua menu".

## Fitur tampilan
Ringkasan + simulator klaim, katalog produk, Polis Saya (tabung hujan vs ambang, hitung mundur, grafik,
filter status & pencarian), Pencatat, Admin, Aktivitas on-chain (event kontrak), log transaksi + link Etherscan,
pra-cek transaksi (alasan penolakan tanpa gas), mode terang/gelap, responsif.

## Angka demo (anggaran kecil)
Setor 0.02 ETH; produk: ambang 100 mm, nilai 0.01, premi 0.001, durasi 300 detik (tombol "Isi contoh demo").
