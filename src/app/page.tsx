import { Checker } from "@/components/Checker";

export default function Home() {
  return (
    <main className="page">
      <header className="header">
        <div>
          <h1>RateLens</h1>
          <p>Is this KOL&apos;s quote fair for the views they&apos;re likely to get?</p>
        </div>
        <span className="badge">Runs in your browser · nothing is uploaded</span>
      </header>
      <Checker />
      <footer className="footer">
        Estimates come from the creator&apos;s recent posts and your own target; they are not guarantees. Defaults marked
        &ldquo;assumption&rdquo; are not from a cited source. All demo data is synthetic.
      </footer>
    </main>
  );
}
