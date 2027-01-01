"use client";
import { useEffect, useState } from "react";
import type { Season } from "@/app/types";
import { ModelAudit } from "@/app/model-audit";
import { asset } from "@/lib/paths";

export function ModelPageClient() {
  const [data, setData] = useState<Season | null>(null);
  useEffect(() => {
    fetch(asset("/data/2026.json")).then((r) => r.json()).then((d) => setData(d as Season));
  }, []);
  return (
    <main>
      <div className="route-intro">
        <h1>Model v6</h1>
      </div>
      {data ? <ModelAudit data={data} /> : <div className="skeleton" style={{ height: 300 }} />}
    </main>
  );
}
