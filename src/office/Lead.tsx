import { show, type Finding, type Table } from "@/lib/data";
import { Icon } from "./icons";

const ACROSS = 20, DOWN = 5, GAP = 22;
type Row = { name: string; value: number; says: string };

/** A hundred dots, coloured from the left, so two of them compare like bars. */
function Dots({ row, fill }: { row: Row; fill: string }) {
  const on = Math.max(0, Math.min(100, Math.round(row.value * 100)));
  return (
    <svg viewBox={`0 0 ${ACROSS * GAP} ${DOWN * GAP}`} className="mt-2.5 block w-full" role="img" aria-label={`${row.name}: ${on} of 100`}>
      {Array.from({ length: ACROSS }, (_, x) => {
        const column = Array.from({ length: DOWN }, (_, y) => ({ y, lit: x * DOWN + y < on }));
        return <g key={x}>
          {column.map(({ y }) => <circle key={y} cx={x * GAP + GAP / 2} cy={y * GAP + GAP / 2} r={8} fill="#d5def2" />)}
          {column[0].lit && <g className="enter" style={{ animationDelay: `${x * 35}ms` }}>{column.filter((c) => c.lit).map(({ y }) => <circle key={y} cx={x * GAP + GAP / 2} cy={y * GAP + GAP / 2} r={8} fill={fill} />)}</g>}
        </g>;
      })}
    </svg>
  );
}

/** The clearest finding, drawn against what it is compared with. */
export function Lead({ t, f, big, who, what, look }: { t: Table; f: Finding; big: string; who: string; what: string; look: () => void }) {
  const dots = f.kind === "lost" || f.kind === "thin" || f.kind === "biggest", fill = f.kind === "lost" ? "#b8500f" : "#1d4fe0", pct = (n: number) => `${Math.round(n * 100)}%`;
  const all = f.here.value + f.rest.value || 1, most = Math.max(f.here.value, f.rest.value) || 1;
  const rows: Row[] = f.kind === "thin" ? [{ name: `${who}: share of ${f.rest.name.toLowerCase()}`, value: f.rest.value, says: pct(f.rest.value) }, { name: `${who}: share of ${f.measure.name.toLowerCase()}`, value: f.here.value, says: pct(f.here.value) }]
    : f.kind === "biggest" ? [{ name: who, value: f.here.value / all, says: pct(f.here.value / all) }]
    : f.kind === "lost" ? [{ name: f.here.name, value: f.here.value, says: pct(f.here.value) }, { name: f.rest.name, value: f.rest.value, says: pct(f.rest.value) }]
    : (f.kind === "trend" ? [f.rest, f.here] : [f.here, f.rest]).map((p) => ({ name: p.name, value: p.value / most, says: show(t, f.measure, p.value) }));
  return (
    <div className="grid gap-x-12 gap-y-7 rounded-[20px] bg-sky/70 p-5 @min-[720px]:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] @min-[720px]:items-center md:p-7">
      <div>
        <p className="num text-[clamp(52px,6vw,80px)] font-semibold leading-none tracking-[-0.035em]" style={{ color: fill }}>{big}</p>
        <p className="mt-3 text-[20px] font-semibold leading-[26px]">{who}</p>
        <p className="mt-1 text-[16px] leading-[23px] text-dim">{what}</p>
        <button type="button" onClick={look} className="mt-4 inline-flex min-h-10 items-center gap-1.5 text-[15px] font-semibold text-go hover:underline">Look into it<Icon name="arrow" size={17} /></button>
      </div>
      <div>
        <ul className="grid gap-5">{rows.map((r) => <li key={r.name}>
          <p className="flex items-baseline justify-between gap-4 text-[15px] leading-[21px]"><span>{r.name}</span><b className="num font-semibold">{r.says}</b></p>
          {dots ? <Dots row={r} fill={fill} /> : <span className="mt-2.5 block h-9 rounded-[8px] bg-[#d5def2]"><span className="block h-full origin-left rounded-[8px] motion-safe:animate-[bar-out_0.6s_var(--ease-settle)]" style={{ width: `${Math.max(0, r.value) * 100}%`, background: fill }} /></span>}
        </li>)}</ul>
        {dots && <p className="mt-3 text-[14px] leading-[20px] text-dim">{f.kind === "lost" ? `Each dot is 1 in every 100 ${t.what}.` : "Each dot is 1% of the total."}</p>}
      </div>
    </div>
  );
}
