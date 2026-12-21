import Link from "next/link";

export default function NotFound() {
  return (
    <main className="page">
      <div className="card empty-state" style={{ maxWidth: 520, margin: "10vh auto 0" }}>
        <h2>Page not found · Halaman tidak ditemukan</h2>
        <p>RateLens is a single page.</p>
        <Link className="btn primary" href="/">
          Go to RateLens
        </Link>
      </div>
    </main>
  );
}
