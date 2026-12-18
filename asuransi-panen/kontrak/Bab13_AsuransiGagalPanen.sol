// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

/// @title AsuransiGagalPanen
/// @notice Asuransi indeks curah hujan: kalau total hujan selama periode polis di bawah
///         ambang, petani bisa klaim dan dana cair otomatis dari dana jaminan.
/// Peran: admin (penyedia dana), pencatat (oracle simulasi), petani (pembeli polis).
contract AsuransiGagalPanen {
    enum Status { Aktif, Dicairkan, Berakhir, Kedaluwarsa }

    struct Produk {
        string nama;
        uint256 ambangMm;            // klaim jika total hujan < ambang (mm)
        uint256 nilaiPertanggungan;  // wei yang dibayar saat klaim
        uint256 premi;               // wei yang dibayar petani saat beli
        uint256 durasi;              // detik
        bool aktif;
    }

    struct Polis {
        address petani;
        uint256 produkId;
        string lahan;
        uint256 mulai;
        uint256 selesai;
        uint256 totalHujanMm;
        Status status;
    }

    struct Catatan {
        uint256 waktu;
        uint256 mm;
    }

    address public admin;
    address public pencatat;
    uint256 public constant MASA_KLAIM = 7 days;  // batas klaim setelah periode polis selesai
    uint256 public totalKewajiban;   // total nilai pertanggungan polis yang masih aktif
    uint256 public polisAktif;       // jumlah polis berstatus Aktif
    uint256 public totalPremi;       // akumulasi premi yang diterima
    uint256 public totalKlaim;       // akumulasi klaim yang sudah dibayar
    bool public dijeda;              // true = penjualan polis baru dihentikan sementara
    bool private terkunci;

    Produk[] public daftarProduk;
    Polis[] public daftarPolis;
    mapping(uint256 => Catatan[]) private riwayat;
    mapping(address => uint256[]) private polisPetani;

    event ProdukDibuat(uint256 indexed produkId, string nama, uint256 ambangMm, uint256 nilaiPertanggungan, uint256 premi, uint256 durasi);
    event ProdukDinonaktifkan(uint256 indexed produkId);
    event DanaDisetor(address indexed admin, uint256 jumlah);
    event DanaDitarik(address indexed admin, uint256 jumlah);
    event PencatatDiubah(address indexed pencatatBaru);
    event PolisDibeli(uint256 indexed polisId, address indexed petani, uint256 produkId);
    event HujanDicatat(uint256 indexed polisId, uint256 mm, uint256 totalMm);
    event KlaimDicairkan(uint256 indexed polisId, address indexed petani, uint256 jumlah);
    event PolisBerakhir(uint256 indexed polisId);
    event PolisKedaluwarsa(uint256 indexed polisId);
    event PenjualanDijeda(bool dijeda);

    modifier hanyaAdmin() {
        require(msg.sender == admin, "Bukan admin");
        _;
    }

    modifier hanyaPencatat() {
        require(msg.sender == pencatat, "Bukan pencatat");
        _;
    }

    modifier tidakReentrant() {
        require(!terkunci, "Reentrancy ditolak");
        terkunci = true;
        _;
        terkunci = false;
    }

    constructor(address _pencatat) {
        require(_pencatat != address(0), "Alamat pencatat tidak valid");
        admin = msg.sender;
        pencatat = _pencatat;
    }

    // ---------------- Admin ----------------

    function setorDanaJaminan() external payable hanyaAdmin {
        require(msg.value > 0, "Jumlah harus lebih dari 0");
        emit DanaDisetor(msg.sender, msg.value);
    }

    function tarikDanaBebas(uint256 jumlahWei) external hanyaAdmin tidakReentrant {
        require(jumlahWei > 0, "Jumlah harus lebih dari 0");
        require(jumlahWei <= danaBebas(), "Melebihi dana bebas");
        (bool ok, ) = admin.call{value: jumlahWei}("");
        require(ok, "Transfer gagal");
        emit DanaDitarik(msg.sender, jumlahWei);
    }

    function buatProduk(
        string calldata nama,
        uint256 ambangMm,
        uint256 nilaiPertanggungan,
        uint256 premi,
        uint256 durasi
    ) external hanyaAdmin returns (uint256 produkId) {
        require(bytes(nama).length > 0, "Nama produk wajib diisi");
        require(ambangMm > 0, "Ambang harus lebih dari 0");
        require(nilaiPertanggungan > 0, "Nilai pertanggungan harus lebih dari 0");
        require(premi > 0, "Premi harus lebih dari 0");
        require(durasi > 0, "Durasi harus lebih dari 0");
        daftarProduk.push(Produk(nama, ambangMm, nilaiPertanggungan, premi, durasi, true));
        produkId = daftarProduk.length - 1;
        emit ProdukDibuat(produkId, nama, ambangMm, nilaiPertanggungan, premi, durasi);
    }

    function nonaktifkanProduk(uint256 produkId) external hanyaAdmin {
        require(produkId < daftarProduk.length, "Produk tidak ada");
        daftarProduk[produkId].aktif = false;
        emit ProdukDinonaktifkan(produkId);
    }

    function jeda(bool nilai) external hanyaAdmin {
        dijeda = nilai;
        emit PenjualanDijeda(nilai);
    }

    function ubahPencatat(address baru) external hanyaAdmin {
        require(polisAktif == 0, "Masih ada polis aktif");
        require(baru != address(0), "Alamat pencatat tidak valid");
        pencatat = baru;
        emit PencatatDiubah(baru);
    }

    // ---------------- Petani ----------------

    function beliPolis(uint256 produkId, string calldata lahan) external payable returns (uint256 polisId) {
        require(!dijeda, "Penjualan polis sedang dijeda");
        require(produkId < daftarProduk.length, "Produk tidak ada");
        Produk storage pr = daftarProduk[produkId];
        require(pr.aktif, "Produk tidak aktif");
        require(bytes(lahan).length > 0, "Nama lahan wajib diisi");
        require(msg.sender != pencatat, "Pencatat tidak boleh jadi petani");
        require(msg.value == pr.premi, "Premi harus pas sesuai produk");

        totalKewajiban += pr.nilaiPertanggungan;
        require(address(this).balance >= totalKewajiban, "Dana jaminan tidak cukup");

        daftarPolis.push(Polis(msg.sender, produkId, lahan, block.timestamp, block.timestamp + pr.durasi, 0, Status.Aktif));
        polisId = daftarPolis.length - 1;
        polisPetani[msg.sender].push(polisId);
        polisAktif += 1;
        totalPremi += msg.value;
        emit PolisDibeli(polisId, msg.sender, produkId);
    }

    function klaim(uint256 polisId) external tidakReentrant {
        Polis storage p = _ambil(polisId);
        require(msg.sender == p.petani, "Bukan pemilik polis");
        require(p.status == Status.Aktif, "Polis sudah selesai");
        require(block.timestamp > p.selesai, "Periode polis belum selesai");
        require(block.timestamp <= p.selesai + MASA_KLAIM, "Masa klaim sudah lewat");
        Produk storage pr = daftarProduk[p.produkId];
        require(p.totalHujanMm < pr.ambangMm, "Hujan mencukupi, tidak ada klaim");

        uint256 jumlah = pr.nilaiPertanggungan;
        p.status = Status.Dicairkan;
        totalKewajiban -= jumlah;
        polisAktif -= 1;
        totalKlaim += jumlah;
        (bool ok, ) = p.petani.call{value: jumlah}("");
        require(ok, "Transfer gagal");
        emit KlaimDicairkan(polisId, p.petani, jumlah);
    }

    // Boleh dipanggil siapa saja untuk menutup polis dan membebaskan dana jaminan:
    // - hujan cukup (tidak berhak klaim) -> Berakhir
    // - petani tidak klaim sampai masa klaim habis -> Kedaluwarsa
    function tutupPolis(uint256 polisId) external {
        Polis storage p = _ambil(polisId);
        require(p.status == Status.Aktif, "Polis sudah selesai");
        require(block.timestamp > p.selesai, "Periode polis belum selesai");
        Produk storage pr = daftarProduk[p.produkId];

        if (p.totalHujanMm >= pr.ambangMm) {
            p.status = Status.Berakhir;
            emit PolisBerakhir(polisId);
        } else {
            require(block.timestamp > p.selesai + MASA_KLAIM, "Hujan kurang, petani berhak klaim");
            p.status = Status.Kedaluwarsa;
            emit PolisKedaluwarsa(polisId);
        }
        totalKewajiban -= pr.nilaiPertanggungan;
        polisAktif -= 1;
    }

    // ---------------- Pencatat ----------------

    function catatHujan(uint256 polisId, uint256 mm) external hanyaPencatat {
        Polis storage p = _ambil(polisId);
        require(p.status == Status.Aktif, "Polis sudah selesai");
        require(block.timestamp <= p.selesai, "Periode polis sudah selesai");
        p.totalHujanMm += mm;
        riwayat[polisId].push(Catatan(block.timestamp, mm));
        emit HujanDicatat(polisId, mm, p.totalHujanMm);
    }

    // ---------------- Baca ----------------

    function jumlahProduk() external view returns (uint256) { return daftarProduk.length; }
    function jumlahPolis() external view returns (uint256) { return daftarPolis.length; }

    function danaBebas() public view returns (uint256) {
        return address(this).balance - totalKewajiban;
    }

    function saldo() external view returns (uint256) { return address(this).balance; }

    function statistik() external view returns (
        uint256 saldoKontrak, uint256 kewajiban, uint256 bebas, uint256 nProduk,
        uint256 nPolis, uint256 aktif, uint256 premi, uint256 klaimDibayar, bool terjeda
    ) {
        return (address(this).balance, totalKewajiban, danaBebas(), daftarProduk.length,
            daftarPolis.length, polisAktif, totalPremi, totalKlaim, dijeda);
    }

    function sisaWaktu(uint256 polisId) external view returns (uint256) {
        Polis storage p = _ambil(polisId);
        return p.selesai > block.timestamp ? p.selesai - block.timestamp : 0;
    }

    function layakKlaim(uint256 polisId) external view returns (bool) {
        Polis storage p = _ambil(polisId);
        return p.status == Status.Aktif
            && block.timestamp > p.selesai
            && block.timestamp <= p.selesai + MASA_KLAIM
            && p.totalHujanMm < daftarProduk[p.produkId].ambangMm;
    }

    function daftarPolisPetani(address petani) external view returns (uint256[] memory) {
        return polisPetani[petani];
    }

    function riwayatHujan(uint256 polisId) external view returns (uint256[] memory waktu, uint256[] memory mm) {
        Catatan[] storage c = riwayat[polisId];
        waktu = new uint256[](c.length);
        mm = new uint256[](c.length);
        for (uint256 i = 0; i < c.length; i++) {
            waktu[i] = c[i].waktu;
            mm[i] = c[i].mm;
        }
    }

    function _ambil(uint256 polisId) private view returns (Polis storage) {
        require(polisId < daftarPolis.length, "Polis tidak ada");
        return daftarPolis[polisId];
    }
}
