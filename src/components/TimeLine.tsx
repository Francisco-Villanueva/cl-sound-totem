import type { TimelineItem } from "@/utils";

export function Timeline({ items }: { items: TimelineItem[] }) {
  if (!items.length) {
    return (
      <div className="text-sm text-muted-foreground">
        Sin eventos en el rango seleccionado.
      </div>
    );
  }
  const min = items[0].start.getTime();
  const max = items[items.length - 1].end.getTime();
  const total = Math.max(1, max - min);
  const color = (t: TimelineItem["type"]) =>
    t === "delay"
      ? "bg-red-500"
      : t === "stop"
      ? "bg-gray-400"
      : "bg-emerald-500";

  return (
    <div className="w-full space-y-2">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{new Date(min).toLocaleString()}</span>
        <span>{new Date(max).toLocaleString()}</span>
      </div>
      <div className="relative h-6 rounded-md bg-muted overflow-hidden">
        {items.map((it) => {
          const left = ((it.start.getTime() - min) / total) * 100;
          const width = ((it.end.getTime() - it.start.getTime()) / total) * 100;
          return (
            <div
              key={it.id}
              title={`${it.type.toUpperCase()} • ${(it.seconds / 60).toFixed(
                1
              )} min${it.cause ? ` • ${it.cause}` : ""}`}
              className={`absolute top-0 h-full ${color(
                it.type
              )} hover:opacity-80 transition-opacity`}
              style={{ left: `${left}%`, width: `${Math.max(0.2, width)}%` }}
            />
          );
        })}
      </div>
      <div className="flex gap-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-1">
          <span className="inline-block w-3 h-3 bg-emerald-500 rounded-sm" />
          Start
        </div>
        <div className="flex items-center gap-1">
          <span className="inline-block w-3 h-3 bg-red-500 rounded-sm" />
          Delay
        </div>
        <div className="flex items-center gap-1">
          <span className="inline-block w-3 h-3 bg-gray-400 rounded-sm" />
          Stop
        </div>
      </div>
    </div>
  );
}
