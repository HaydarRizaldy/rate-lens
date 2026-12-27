import Link from "next/link";

const A = () => <span className="assume">asumsi</span>;

// Indonesian version of MethodologyEn.tsx: same sections, numbers and rules (PRD §7.9). Change both together.
export function MethodologyId() {
  return (
    <main className="page method">
      <p>
        <Link className="btn primary" href="/">
          ← Kembali ke RateLens
        </Link>
      </p>
      <h1>Cara kerja RateLens</h1>
      <p className="lead">
        RateLens menghitung berapa yang sebenarnya kamu bayar per view dari harga penawaran KOL dan postingan terbarunya. Hasilnya lalu
        dibandingkan dengan budget kamu, deal kamu sebelumnya, dan rentang pasar kalau kamu punya. Semuanya berjalan di browser dan data yang kamu
        isi tidak diunggah ke mana pun. Angka bertanda <A /> adalah patokan awal dari kami, bukan dari sumber yang dikutip. Sebagian besar bisa kamu
        ubah di formulir.
      </p>

      <nav className="card toc" aria-label="Di halaman ini">
        <a className="btn sm" href="#reach">1. Perkiraan views</a>
        <a className="btn sm" href="#prices">2. Harga per view</a>
        <a className="btn sm" href="#lenses">3. Tiga lensa</a>
        <a className="btn sm" href="#quality">4. Kualitas data</a>
        <a className="btn sm" href="#fair">5. Harga disarankan dan tawaran balik</a>
        <a className="btn sm" href="#shortlist">6. Shortlist</a>
        <a className="btn sm" href="#calibration">7. Cek kalibrasi</a>
        <a className="btn sm" href="#defaults">8. Nilai bawaan</a>
        <a className="btn sm" href="#limits">9. Keterbatasan</a>
      </nav>

      <section className="card" id="reach">
        <h2>1. Perkiraan views</h2>
        <p>Satu angka rata-rata tidak menunjukkan naik-turunnya views kreator. Karena itu RateLens memakai rentang dari postingan terbarunya:</p>
        <ol>
          <li>
            <strong>Bersihkan data.</strong> Postingan yang disematkan, baris ganda, dan postingan yang umurnya belum 7 hari <A /> disisihkan. Views
            postingan baru masih bertambah, sedangkan postingan yang disematkan terus mengumpulkan views selama berbulan-bulan.
          </li>
          <li>
            <strong>Pilih postingan yang sebanding.</strong> Kalau kreator punya 3 postingan bersponsor atau lebih, hanya itu yang dipakai, karena
            konten bersponsor sering dapat views lebih sedikit. Kalau kurang dari itu, yang dipakai postingan biasa, dikalikan faktor branded yang
            bawaannya nonaktif (1,0) <A />. Selama faktornya nonaktif, hasilnya disertai peringatan bahwa penawaran bisa terlihat lebih wajar dari
            sebenarnya.
          </li>
          <li>
            <strong>Ambil 12 postingan terbaru</strong>, lalu sisihkan outlier, yaitu views di bawah Q1 − 1,5 × IQR atau di atas Q3 + 1,5 × IQR. Ini
            hanya dilakukan kalau masih ada 6 postingan atau lebih. Outlier mana pun bisa kamu pakai lagi.
          </li>
          <li>
            <strong>Baca rentangnya:</strong> persentil ke-25, ke-50, dan ke-75 dari views (P25, P50, P75). Persentil dihitung dengan interpolasi
            linear, sama seperti <code>PERCENTILE.INC</code> di Excel, jadi angkanya bisa kamu cek sendiri di spreadsheet.
          </li>
        </ol>
        <p>
          Setiap postingan yang disisihkan ditampilkan beserta alasannya. Kalau kamu tidak punya data per postingan, mode cepat cukup meminta median
          views, ditambah angka terendah dan tertinggi kalau ada.
        </p>
      </section>

      <section className="card" id="prices">
        <h2>2. Harga per view</h2>
        <p>
          Harga penawaran dibagi dengan tiap perkiraan views. <strong>Kasus terbaik</strong> memakai P75, <strong>umumnya</strong> memakai P50, dan{" "}
          <strong>kasus terburuk</strong> memakai P25. Dari situ keluar biaya per view (CPV), per 1.000 views (CPM), dan per engagement (likes +
          comments + shares).
        </p>
      </section>

      <section className="card" id="lenses">
        <h2>3. Tiga lensa</h2>
        <p>
          Tiap lensa menilai penawaran sendiri-sendiri. Ketiganya ditampilkan berdampingan, karena kalau digabung jadi satu skor, perbedaan
          pendapatnya tidak kelihatan.
        </p>
        <h3>Lensa 1 · target CPM kamu</h3>
        <p>
          Biaya per 1.000 views yang masih kamu terima, berupa rentang atau satu angka ± 15% <A />.
        </p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Penilaian</th>
                <th scope="col">Aturan</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Kemahalan</th>
                <td>CPM di kasus terbaik pun masih di atas rentang kamu</td>
              </tr>
              <tr>
                <th scope="row">Murah</th>
                <td>CPM di kasus terburuk pun masih di bawah rentang kamu</td>
              </tr>
              <tr>
                <th scope="row">Wajar</th>
                <td>CPM umumnya ada di dalam rentang kamu</td>
              </tr>
              <tr>
                <th scope="row">Di batas</th>
                <td>CPM umumnya di luar rentang, tapi rentang terbaik sampai terburuknya masih beririsan; cenderung mahal atau cenderung murah</td>
              </tr>
            </tbody>
          </table>
        </div>
        <h3>Lensa 2 · deal kamu sebelumnya</h3>
        <p>
          Membandingkan harga penawaran dalam rupiah dengan catatan kamu sendiri. Deal yang catatannya menyebut paket (bundle, boost, ads, discount,
          visit, paket, diskon, dan sejenisnya <A />) tidak dihitung karena harganya tidak sebanding. Kamu tetap bisa memakainya lagi.
        </p>
        <ul>
          <li>
            <strong>Riwayat sendiri:</strong> harga kreator itu per bulan untuk platform dan jenis konten yang sama. Penawaran ditandai kalau selisihnya
            lebih dari 30% <A /> di atas atau di bawah harga terakhirnya.
          </li>
          <li>
            <strong>Pembanding</strong> menentukan penilaian lensa ini. Mereka adalah kreator lain di catatan deal kamu dengan platform, jenis konten,
            dan tier pengikut yang sama, masing-masing dihitung sekali dengan harga terakhirnya. Kalau ada 5 pembanding atau lebih <A />, penawaran di
            atas P75 mereka dinilai Kemahalan, di bawah P25 dinilai Murah, dan sisanya Wajar.
          </li>
        </ul>
        <h3>Lensa 3 · rentang pasar</h3>
        <p>
          Rentang CPM opsional dari sumber yang kamu percaya, dinilai dengan aturan yang sama seperti Lensa 1. RateLens tidak menyediakan angka pasar
          sendiri.
        </p>
      </section>

      <section className="card" id="quality">
        <h2>4. Kualitas data</h2>
        <p>
          <strong>Rendah</strong> untuk mode cepat, kalau postingan yang bisa dipakai kurang dari 6, atau kalau views P75 lebih dari 3× P25 <A />.{" "}
          <strong>Tinggi</strong> kalau ada 10 postingan atau lebih yang bisa dipakai. Selain itu <strong>Sedang</strong>. Label ini hanya
          menunjukkan seberapa banyak data di balik perkiraannya. Untuk melihat apakah perkiraannya tepat, pakai cek kalibrasi.
        </p>
      </section>

      <section className="card" id="fair">
        <h2>5. Harga disarankan dan tawaran balik</h2>
        <p>
          <strong>Harga disarankan</strong> = titik tengah rentang target kamu × views P50 ÷ 1.000. Kalau target belum diisi, yang dipakai rentang
          pasar. Kalau penawaran lebih tinggi dari harga ini dan penilaiannya bukan Wajar, RateLens menyiapkan tawaran balik dalam bahasa Inggris atau
          Indonesia dari template tetap. Isinya menyebut views kreator yang umum dan deal terakhir kamu dengannya, kalau ada. Penawaran yang Wajar tapi
          di atas harga disarankan dapat saran &quot;aman untuk diterima, atau coba harga yang disarankan&quot;. RateLens tidak pernah menyarankan
          kamu membayar lebih dari harga penawaran.
        </p>
        <p>
          Di Pengaturan, harga disarankan bisa dihitung dari <strong>kasus lemah</strong> (views P25) alih-alih views umumnya. Tawarannya jadi lebih
          rendah dan lebih hati-hati. Penilaiannya tidak berubah.
        </p>
      </section>

      <section className="card" id="shortlist">
        <h2>6. Shortlist</h2>
        <p>
          Unggah satu penawaran per kreator dan satu file postingan untuk semuanya. Tiap kreator dicek dengan cara yang sama, lalu diurutkan
          berdasarkan <strong>skor nilai</strong> = titik tengah target CPM kamu ÷ CPM umumnya kreator itu. Skor di atas 1 berarti lebih hemat dari
          target kamu. Tabelnya bisa diekspor ke CSV.
        </p>
      </section>

      <section className="card" id="calibration">
        <h2>7. Cek kalibrasi</h2>
        <p>
          Bagian ini menguji perkiraan views dengan postingan yang sudah tayang. Untuk tiap kreator di shortlist yang punya 7 postingan atau lebih yang
          bisa dipakai, RateLens menyembunyikan postingan terbarunya, memperkirakannya dari sisanya, lalu mengecek apakah views-nya masuk ke rentang
          P25–P75. Rentang yang terkalibrasi baik menangkap sekitar separuhnya. Hasilnya berupa persentase yang masuk dan median selisih per platform.
          Di demo sintetis, ini hanya menunjukkan bahwa pengecekannya berjalan, dan tidak menggambarkan akurasi pada kreator sungguhan.
        </p>
      </section>

      <section className="card" id="defaults">
        <h2>8. Nilai bawaan</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Pengaturan</th>
                <th scope="col">Bawaan</th>
                <th scope="col">Sumber</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["Umur postingan minimum", "7 hari", true],
                ["Faktor branded", "1,0 (nonaktif)", true],
                ["Dasar harga disarankan", "views umumnya (P50)", true],
                ["Postingan yang dipakai", "12 terbaru", true],
                ["Aturan outlier", "1,5 × IQR, mulai 6 postingan", false],
                ["Toleransi target", "± 15%", true],
                ["Batas kualitas data rendah", "P75 > 3 × P25", true],
                ["Batas riwayat sendiri", "± 30%", true],
                ["Pembanding minimum", "5 kreator", true],
                ["Kata kunci paket", "bundle, boost, ads, discount, visit…", true],
                ["Tier (pengikut)", "nano < 10K ≤ mikro < 100K ≤ menengah < 500K ≤ makro < 1M ≤ mega", true],
                ["Kalibrasi", "kreator dengan ≥ 7 postingan yang bisa dipakai", true],
              ].map(([name, value, assumption]) => (
                <tr key={name as string}>
                  <th scope="row">{name}</th>
                  <td>{value}</td>
                  <td>{assumption ? <A /> : "aturan umum"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card" id="limits">
        <h2>9. Keterbatasan</h2>
        <ul>
          <li>Paket bundling, hak pakai konten, eksklusivitas, dan whitelisting untuk iklan dihitung seolah-olah satu konten.</li>
          <li>Jangkauan hanya dihitung dari metrik postingan publik, tanpa lokasi audiens, kualitas audiens, atau tanda pengikut palsu.</li>
          <li>Lensa 2 bergantung pada kelengkapan catatan kamu, dan butuh 5 kreator pembanding untuk memberi penilaian.</li>
          <li>Angka bertanda asumsi tetap asumsi sampai ada sumber yang bisa dikutip atau kalibrasi kamu sendiri yang mendukungnya.</li>
          <li>Hasilnya berupa perkiraan dalam rentang, bukan jaminan. Semua data demo adalah data sintetis.</li>
        </ul>
      </section>

      <div className="to-top">
        <a className="btn primary" href="#top">
          ↑ Ke atas
        </a>
      </div>
    </main>
  );
}
