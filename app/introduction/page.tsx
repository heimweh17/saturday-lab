import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Compass, LineChart } from "lucide-react";

export const metadata: Metadata = {
  title: "About | Saturday Lab",
  description: "College football rankings, scores, team reports and matchup forecasts.",
};

export default function IntroductionPage() {
  return (
    <main>
      <header className="route-intro">
        <h1>About</h1>
      </header>
      <div className="intro-grid">
        <section className="surface">
          <div className="intro-step-num"><CalendarDays size={15} /> 01</div>
          <h2>Scores</h2>
          <p><Link href="/games/">Scores &amp; schedule</Link> tracks finals and upcoming games continuously through the week and Saturdays.</p>
        </section>
        <section className="surface">
          <div className="intro-step-num"><LineChart size={15} /> 02</div>
          <h2>Rankings</h2>
          <p>National ratings lock every Monday once weekend data are complete. Live finals appear ahead of the next ranking update.</p>
        </section>
        <section className="surface">
          <div className="intro-step-num"><Compass size={15} /> 03</div>
          <h2>Teams &amp; archive</h2>
          <p>Every team and weekly snapshot has a permanent link with results, splits and frozen pregame win chances.</p>
        </section>
      </div>
      <section className="surface intro-next">
        <div>
          <h2>Under the hood</h2>
          <p><Link href="/methodology/">Methodology</Link> documents formulas and limits. <Link href="/model/">Model</Link> publishes full validation.</p>
        </div>
        <Link className="intro-action" href="/teams/">Teams →</Link>
      </section>
    </main>
  );
}
