const steps = [50, 100, 200, 300, 400, 500, 600, 700, 800];

const raw = ["neutral", "rose", "green", "red", "amber"];

const semantic = [
  { name: "canvas", points: "neutral-50" },
  { name: "surface", points: "white" },
  { name: "fg", points: "neutral-800" },
  { name: "fg-muted", points: "neutral-700" },
  { name: "border", points: "neutral-200" },
  { name: "accent", points: "rose-800" },
  { name: "accent-soft", points: "rose-100" },
  { name: "on-accent", points: "white" },
  { name: "success", points: "green-700" },
  { name: "success-soft", points: "green-50" },
  { name: "danger", points: "red-700" },
  { name: "danger-soft", points: "red-50" },
  { name: "warning", points: "amber-700" },
  { name: "warning-soft", points: "amber-50" },
];

function Swatch({ color, label, sub }: { color: string; label: string; sub?: string }) {
  return (
    <div className="w-24">
      <div className="h-14 rounded-md border border-border" style={{ background: color }} />
      <p className="mt-1 type-caption font-mono">{label}</p>
      {sub && <p className="type-caption font-mono text-fg-muted">{sub}</p>}
    </div>
  );
}

export default function ColorsPage() {
  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-6">
        <h2 className="type-heading-md">Raw scales</h2>
        {raw.map((name) => (
          <div key={name}>
            <p className="type-heading-sm">{name}</p>
            <div className="mt-2 flex gap-1">
              {steps.map((step) => (
                <Swatch key={step} color={`var(--color-${name}-${step})`} label={String(step)} />
              ))}
            </div>
          </div>
        ))}
      </section>

      <section>
        <h2 className="type-heading-md">Semantic</h2>
        <div className="mt-4 flex flex-wrap gap-x-1 gap-y-4">
          {semantic.map((token) => (
            <Swatch
              key={token.name}
              color={`var(--color-${token.name})`}
              label={token.name}
              sub={`→ ${token.points}`}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
