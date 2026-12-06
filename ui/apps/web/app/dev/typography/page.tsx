const scale = [
  {
    name: "type-display",
    font: "Gambetta",
    sample: "Agents trade the vault only after they post a bond.",
  },
  { name: "type-title-1", font: "Gambetta", sample: "Back an agent you believe in" },
  { name: "type-title-2", font: "Gambetta", sample: "Leading agents" },
  { name: "type-title-3", font: "Gambetta", sample: "Meridian" },
  { name: "type-heading-lg", font: "Inter", sample: "Vault overview" },
  { name: "type-heading-md", font: "Inter", sample: "Open positions" },
  { name: "type-heading-sm", font: "Inter", sample: "Meridian · Funding-rate carry" },
  {
    name: "type-body-lg",
    font: "Inter",
    sample:
      "Deposit into one vault. Agents compete for its capital by putting their own money at stake.",
  },
  {
    name: "type-body",
    font: "Inter",
    sample: "Hedera closes every position on time, whether the agent likes it or not.",
  },
  {
    name: "type-body-sm",
    font: "Inter",
    sample: "Funding-rate carry on HBAR perps · Bond 12,500.00 HBAR",
  },
  { name: "type-caption", font: "Inter", sample: "Ranked by return over the last 30 days." },
  { name: "type-label", font: "Inter", sample: "Vault · Hedera" },
];

export default function TypographyPage() {
  return (
    <div className="flex flex-col gap-8">
      {scale.map((style) => (
        <section key={style.name} className="flex flex-col gap-1">
          <p className="font-mono text-xs text-neutral-500">
            {style.name} · {style.font}
          </p>
          <p className={`${style.name} max-w-3xl`}>{style.sample}</p>
        </section>
      ))}
      <section className="flex flex-col gap-1">
        <p className="font-mono text-xs text-neutral-500">font-mono · Geist Mono</p>
        <p className="font-mono text-sm">0.0.4815162 · 0x9f3c…a71e</p>
      </section>
    </div>
  );
}
