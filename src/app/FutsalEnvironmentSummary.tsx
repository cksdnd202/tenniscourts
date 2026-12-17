import type { Court } from "./types";
export function FutsalEnvironmentSummary({court}: {court: Court}) {
 const labels = [[court.has_indoor_courts,"실내"], [court.has_outdoor_courts,"실외"], [court.has_outdoor_canopy,"천막"], [court.has_outdoor_dome,"돔/그물"]].filter(([value]) => value === true).map(([,label]) => String(label));
 return <div className="mt-3 flex h-7 shrink-0 items-start gap-2 overflow-hidden" aria-label="풋살장 환경">{labels.map(label => <span key={label} className="rounded bg-[#303225] px-2 py-1 text-xs text-white">{label}</span>)}</div>;
}
