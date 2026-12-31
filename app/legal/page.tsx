import type { Metadata } from "next";
import Link from "next/link";
import { Database, Scale, Shield, Tag, AlertCircle, Code2 } from "lucide-react";
import { asset } from "@/lib/paths";

export const metadata: Metadata = {
  title: "Sources & Legal | Saturday Lab",
  description: "Data provenance, trademark notice and limitations for Saturday Lab.",
};

export default function LegalPage() {
  return (
    <main>
      <div className="route-intro">
        <h1>Sources &amp; legal</h1>
      </div>
      <article className="legal-grid">
        <section className="surface">
          <h2><Shield size={18} /> Independent project</h2>
          <p>Saturday Lab is an independent, noncommercial personal project. Not affiliated with or endorsed by the NCAA, ESPN, any conference or any university.</p>
        </section>
        <section className="surface">
          <h2><Tag size={18} /> Names &amp; marks</h2>
          <p>Team names, logos, conference names and related marks belong to their respective owners.</p>
        </section>
        <section className="surface">
          <h2><Database size={18} /> Data sources</h2>
          <p>Historical schedules, box scores and period scoring come from SportsDataverse (ESPN-derived). Future schedules use the public ESPN endpoint. EPA data come from cfbfastR; recruiting is a four-signed-class proxy.</p>
          <p><Link href="/methodology/#coverage">Coverage notes →</Link></p>
          <p><a href={asset("/data/linescore-sources.json")} download>Period-score hashes →</a></p>
        </section>
        <section className="surface">
          <h2><AlertCircle size={18} /> Forecast limits</h2>
          <p>Estimates only—not guarantees or betting advice. No verified injuries, future depth charts, full transfer rosters, weather or betting markets.</p>
        </section>
        <section className="surface">
          <h2><Code2 size={18} /> Reuse &amp; audit</h2>
          <p>Code, validation and JSON datasets are public for inspection.</p>
          <p><a href="https://github.com/heimweh17/saturday-lab" target="_blank" rel="noreferrer">GitHub repository →</a></p>
        </section>
        <section className="surface">
          <h2><Scale size={18} /> Privacy</h2>
          <p>Static site with no accounts, comments, ad profiles or first-party user database.</p>
        </section>
      </article>
    </main>
  );
}
