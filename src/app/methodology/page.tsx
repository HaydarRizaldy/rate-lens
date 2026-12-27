import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "How RateLens works · RateLens",
  description: "How RateLens estimates reach, prices a quote, rates it through three lenses, and checks its own calibration. Every default and limitation.",
};

const A = () => <span className="assume">assumption</span>;

// Plain-language companion to docs/FORMULAS.md; the numbers and rules here must match it (PRD §7.9).
export default function Methodology() {
  return (
    <main className="page method">
      <p>
        <Link className="btn primary" href="/">
          ← Back to RateLens
        </Link>
      </p>
      <h1>How RateLens works</h1>
      <p className="lead">
        RateLens turns a KOL&apos;s quote and their recent posts into what you&apos;d actually pay per view, and compares that with your own
        budget, your own past deals and, if you have one, a market range. Everything runs in your browser; nothing you enter is uploaded. Defaults
        marked <A /> are not from a cited source and can be changed.
      </p>

      <nav className="card toc" aria-label="On this page">
        <a className="btn sm" href="#reach">1. Expected views</a>
        <a className="btn sm" href="#prices">2. Price per view</a>
        <a className="btn sm" href="#lenses">3. The three lenses</a>
        <a className="btn sm" href="#quality">4. Data quality</a>
        <a className="btn sm" href="#fair">5. Suggested rate and counteroffer</a>
        <a className="btn sm" href="#shortlist">6. Shortlist</a>
        <a className="btn sm" href="#calibration">7. Calibration check</a>
        <a className="btn sm" href="#defaults">8. Defaults</a>
        <a className="btn sm" href="#limits">9. Limitations</a>
      </nav>

      <section className="card" id="reach">
        <h2>1. Expected views</h2>
        <p>RateLens doesn&apos;t use an average. It reads a range from the creator&apos;s recent posts:</p>
        <ol>
          <li>
            <strong>Clean.</strong> Pinned posts, duplicate rows and posts younger than 7 days <A /> are set aside. Young posts are still
            collecting views, and pinned ones collect views for months.
          </li>
          <li>
            <strong>Choose comparable posts.</strong> If the creator has 3 or more sponsored posts, only those are used, since sponsored content
            usually gets fewer views than normal posts. Otherwise their normal posts are used, multiplied by a branded factor that is off (1.0) by
            default <A />. When it&apos;s off, the result warns that the quote may look fairer than it is.
          </li>
          <li>
            <strong>Keep the 12 newest</strong>, then set aside outliers: views below Q1 − 1.5 × IQR or above Q3 + 1.5 × IQR, when 6 or more posts
            remain. You can put any outlier back.
          </li>
          <li>
            <strong>Read the range:</strong> the 25th, 50th and 75th percentile of views (P25, P50, P75). Percentiles use linear interpolation, the
            same as Excel&apos;s <code>PERCENTILE.INC</code>, so you can check any number in a spreadsheet.
          </li>
        </ol>
        <p>Every post that was set aside is listed with its reason. Without post data, quick mode takes a median (and optional low and high) instead.</p>
      </section>

      <section className="card" id="prices">
        <h2>2. Price per view</h2>
        <p>
          The quote is divided by each view estimate: <strong>best case</strong> uses P75 views, <strong>typical</strong> P50 and{" "}
          <strong>worst case</strong> P25. That gives cost per view (CPV), per 1,000 views (CPM) and per engagement (likes + comments + shares).
        </p>
      </section>

      <section className="card" id="lenses">
        <h2>3. The three lenses</h2>
        <p>Each lens rates the quote on its own. They are shown side by side and never blended into one score.</p>
        <h3>Lens 1 · your target CPM</h3>
        <p>
          Your acceptable cost per 1,000 views, as a range or one number ± 15% <A />.
        </p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Verdict</th>
                <th scope="col">Rule</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Overpriced</th>
                <td>even the best-case CPM is above your range</td>
              </tr>
              <tr>
                <th scope="row">Underpriced</th>
                <td>even the worst-case CPM is below your range</td>
              </tr>
              <tr>
                <th scope="row">Fair</th>
                <td>the typical CPM is inside your range</td>
              </tr>
              <tr>
                <th scope="row">Borderline</th>
                <td>the typical CPM is outside, but the best-to-worst range overlaps yours; it leans over or under</td>
              </tr>
            </tbody>
          </table>
        </div>
        <h3>Lens 2 · your past deals</h3>
        <p>
          Compares the quoted rate in rupiah with your own records. Deals whose notes mention a package (bundle, boost, ads, discount, visit, paket,
          diskon and similar <A />) are left out, since their price isn&apos;t comparable; you can put any of them back.
        </p>
        <ul>
          <li>
            <strong>Own history:</strong> the creator&apos;s rate per month for the same platform and deliverable. The quote is flagged above or
            below their latest rate when it differs by more than 30% <A />.
          </li>
          <li>
            <strong>Peers</strong> give the verdict: other creators in your deals with the same platform, deliverable and follower tier, each counted
            once at their latest rate. With 5 or more <A />, a quote above the peers&apos; P75 is Overpriced, below P25 Underpriced, otherwise Fair.
          </li>
        </ul>
        <h3>Lens 3 · market range</h3>
        <p>An optional CPM range from a source you trust, judged with the same rules as Lens 1. RateLens ships no market numbers of its own.</p>
      </section>

      <section className="card" id="quality">
        <h2>4. Data quality</h2>
        <p>
          <strong>Low</strong> in quick mode, with fewer than 6 usable posts, or when the P75 views are more than 3× the P25 <A />.{" "}
          <strong>High</strong> with 10 or more usable posts. <strong>Medium</strong> otherwise. It describes how much the estimate has to go
          on, not whether it turned out right; that&apos;s what the calibration check is for.
        </p>
      </section>

      <section className="card" id="fair">
        <h2>5. Suggested rate and counteroffer</h2>
        <p>
          <strong>Suggested rate</strong> = the middle of your target range × P50 views ÷ 1,000 (the market range is used when there&apos;s no
          target). When the quote is above it and the verdict isn&apos;t Fair, RateLens drafts a counteroffer in English or Bahasa Indonesia from a
          fixed template, citing the creator&apos;s typical views and, if you have one, your last deal with them. A Fair quote above the suggested
          rate gets &quot;fine to accept, or try the suggested rate&quot;. RateLens never suggests paying more than was quoted.
        </p>
        <p>
          In Settings you can base the suggested rate on the <strong>weak case</strong> (P25 views) instead of typical views. That gives a lower,
          more careful offer. It never changes a verdict.
        </p>
      </section>

      <section className="card" id="shortlist">
        <h2>6. Shortlist</h2>
        <p>
          Upload one quote per creator and one posts file for everyone. Each creator gets the same checks, and the list is ranked by{" "}
          <strong>value score</strong> = the middle of your target CPM ÷ the creator&apos;s typical CPM. Above 1 means better value than your
          target. The table exports as CSV.
        </p>
      </section>

      <section className="card" id="calibration">
        <h2>7. Calibration check</h2>
        <p>
          A range is only useful if real posts land in it. For each shortlisted creator with 7 or more usable posts, RateLens hides their newest
          post, predicts it from the rest, and checks whether its views fall inside the predicted P25–P75. A well-calibrated range catches about
          half. It reports that share and the median error per platform. On the synthetic demo this only shows the check works; it says nothing
          about accuracy on real creators.
        </p>
      </section>

      <section className="card" id="defaults">
        <h2>8. Defaults</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Setting</th>
                <th scope="col">Default</th>
                <th scope="col">Source</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["Minimum post age", "7 days", true],
                ["Branded factor", "1.0 (off)", true],
                ["Suggested rate based on", "typical views (P50)", true],
                ["Posts kept", "12 newest", true],
                ["Outlier rule", "1.5 × IQR, from 6 posts", false],
                ["Target tolerance", "± 15%", true],
                ["Low data quality spread", "P75 > 3 × P25", true],
                ["Own-history band", "± 30%", true],
                ["Peers needed", "5 creators", true],
                ["Package keywords", "bundle, boost, ads, discount, visit…", true],
                ["Tiers (followers)", "nano < 10K ≤ micro < 100K ≤ mid < 500K ≤ macro < 1M ≤ mega", false],
                ["Calibration", "creators with ≥ 7 usable posts", false],
              ].map(([name, value, assumption]) => (
                <tr key={name as string}>
                  <th scope="row">{name}</th>
                  <td>{value}</td>
                  <td>{assumption ? <A /> : "standard rule"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card" id="limits">
        <h2>9. Limitations</h2>
        <ul>
          <li>Bundles, usage rights, exclusivity and paid-ads whitelisting are priced as if they were one deliverable.</li>
          <li>Reach comes from public post metrics only: no audience location, audience quality or fake-follower signals.</li>
          <li>Lens 2 is only as good as your records, and needs 5 comparable creators to give a verdict.</li>
          <li>Defaults marked as assumptions stay assumptions until a cited source or your own calibration supports them.</li>
          <li>Estimates are ranges, not guarantees. All demo data is synthetic.</li>
        </ul>
      </section>
    </main>
  );
}
