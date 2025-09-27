// analytics.ts
// Utilidades TypeScript para el MVP de Sound Totem (UI + KPIs)

//////////////////////////
// Tipos de dominio
//////////////////////////
export type Machine = {
  id: string; // "M01"
  nombre: string;
  line: string;
  plant: string;
  is_active: boolean;
};

export type User = {
  id: string;
  name: string;
  email: string;
  role: "viewer" | "supervisor" | "admin";
};

export type Shift = {
  id: string; // "S1"
  nombre: string; // "Mañana"
  start_time: string; // "06:00:00"
  end_time: string; // "14:00:00"
};

export type EventType = "start" | "delay" | "stop";

export type Event = {
  id: string;
  machine_id: string;
  type: EventType;
  ts_start: string; // ISO string
  ts_end: string; // ISO string
  duracion_s: number;
  source: "audio" | "manual";
};

export type DelayClassification = {
  id: string;
  event_id: string; // referencia a Event.id
  cause: string;
  sub_cause: string | null;
  note: string;
  user_id: string;
  ts: string; // ISO string (timestamp de clasificación)
};

export type CauseCatalog = {
  id: number;
  cause: string;
  sub_cause: string | null;
};

export type Seed = {
  Machine: Machine[];
  User: User[];
  Shift: Shift[];
  Event: Event[];
  DelayClassification: DelayClassification[];
  CausesCatalog: CauseCatalog[];
};

//////////////////////////
// Helpers de fechas
//////////////////////////

/**
 * Convierte "HH:mm:ss" a {hours, minutes, seconds}
 */
function parseHms(hms: string) {
  const [hh, mm, ss] = hms.split(":").map(Number);
  return { hours: hh, minutes: mm, seconds: ss };
}

/**
 * ¿[tsStart, tsEnd) intersecta con el turno?
 * Soporta turno noche (p.ej. 22:00–06:00 día siguiente).
 * El parámetro dayAnchor fija el “día de calendario” del turno (yyyy-mm-dd),
 * útil para UI con selector de fecha + turno.
 */
export function intersectsShift(
  tsStart: Date,
  tsEnd: Date,
  shift: Shift,
  dayAnchor: Date
): boolean {
  const day = new Date(
    Date.UTC(
      dayAnchor.getUTCFullYear(),
      dayAnchor.getUTCMonth(),
      dayAnchor.getUTCDate()
    )
  );

  const { hours: sh, minutes: sm, seconds: ss } = parseHms(shift.start_time);
  const { hours: eh, minutes: em, seconds: es } = parseHms(shift.end_time);

  const shiftStart = new Date(day);
  shiftStart.setUTCHours(sh, sm, ss, 0);

  let shiftEnd = new Date(day);
  shiftEnd.setUTCHours(eh, em, es, 0);

  // Turno que cruza medianoche
  if (shiftEnd <= shiftStart) {
    shiftEnd = new Date(shiftEnd.getTime() + 24 * 3600 * 1000);
  }

  // Intersección de intervalos [a,b) & [c,d)
  return tsStart < shiftEnd && tsEnd > shiftStart;
}

/**
 * Retorna segundos de superposición entre [aStart,aEnd) y [bStart,bEnd)
 */
function overlapSeconds(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date
): number {
  const start = Math.max(aStart.getTime(), bStart.getTime());
  const end = Math.min(aEnd.getTime(), bEnd.getTime());
  return Math.max(0, Math.floor((end - start) / 1000));
}

//////////////////////////
// Join & filtros
//////////////////////////

export type ClassifiedDelay = Event & {
  classification?: Pick<
    DelayClassification,
    "cause" | "sub_cause" | "note" | "user_id" | "ts"
  >;
};

export function indexById<T extends { id: string | number }>(
  arr: T[]
): Record<string, T> {
  return arr.reduce<Record<string, T>>((acc, item) => {
    acc[String(item.id)] = item;
    return acc;
  }, {});
}

/**
 * Une eventos con su clasificación (si existe).
 * Solo agrega clasificación cuando type === "delay".
 */
export function joinDelayClassifications(
  events: Event[],
  classifications: DelayClassification[]
): ClassifiedDelay[] {
  const byEvent = classifications.reduce<Record<string, DelayClassification>>(
    (acc, c) => {
      acc[c.event_id] = c;
      return acc;
    },
    {}
  );

  return events.map<ClassifiedDelay>((e) => {
    if (e.type !== "delay") return { ...e };
    const c = byEvent[e.id];
    return c
      ? {
          ...e,
          classification: {
            cause: c.cause,
            sub_cause: c.sub_cause,
            note: c.note,
            user_id: c.user_id,
            ts: c.ts,
          },
        }
      : { ...e };
  });
}

export type EventFilter = {
  machineId?: string;
  dateFrom?: Date; // inclusive
  dateTo?: Date; // exclusive
  shift?: { shift: Shift; dayAnchor: Date }; // aplica intersección con turno
  types?: EventType[]; // si se omite -> todos
};

/**
 * Filtra eventos por máquina, rango de fechas y/o turno.
 * La intersección con turno considera solo eventos que pisan el intervalo del turno.
 */
export function filterEvents(events: Event[], opts: EventFilter): Event[] {
  const { machineId, dateFrom, dateTo, shift, types } = opts;

  return events.filter((e) => {
    if (machineId && e.machine_id !== machineId) return false;
    if (types && !types.includes(e.type)) return false;

    const s = new Date(e.ts_start);
    const t = new Date(e.ts_end);

    if (dateFrom && t <= dateFrom) return false; // evento termina antes del from
    if (dateTo && s >= dateTo) return false; // evento empieza después del to

    if (shift) {
      return intersectsShift(s, t, shift.shift, shift.dayAnchor);
    }
    return true;
  });
}

//////////////////////////
// KPIs
//////////////////////////

export type KPIs = {
  totalDowntime_s: number;
  delayCount: number;
  causeRanking: Array<{
    cause: string;
    sub_cause: string | null;
    events: number;
    downtime_s: number;
  }>;
  worstMachineByDowntime?: { machine_id: string; downtime_s: number };
};

/**
 * Calcula KPIs a partir de eventos (idealmente ya filtrados por rango/turno)
 * y sus clasificaciones unidas (ClassifiedDelay).
 * - Downtime: suma de duracion_s de eventos type=delay
 * - Ranking de causas: por (cause, sub_cause), sumando eventos y downtime
 * - Peor máquina: mayor downtime acumulado
 */
export function computeKPIs(classifiedEvents: ClassifiedDelay[]): KPIs {
  const delays = classifiedEvents.filter((e) => e.type === "delay");

  // Totales
  const totalDowntime_s = delays.reduce((acc, e) => acc + e.duracion_s, 0);
  const delayCount = delays.length;

  // Ranking causas
  const causeKey = (c?: ClassifiedDelay["classification"]) =>
    c ? `${c.cause}||${c.sub_cause ?? ""}` : "UNCLASSIFIED||";

  const causeAgg = new Map<
    string,
    {
      cause: string;
      sub_cause: string | null;
      events: number;
      downtime_s: number;
    }
  >();

  for (const d of delays) {
    const key = causeKey(d.classification);
    const entry = causeAgg.get(key) || {
      cause: d.classification?.cause ?? "UNCLASSIFIED",
      sub_cause: d.classification?.sub_cause ?? null,
      events: 0,
      downtime_s: 0,
    };
    entry.events += 1;
    entry.downtime_s += d.duracion_s;
    causeAgg.set(key, entry);
  }

  const causeRanking = Array.from(causeAgg.values()).sort(
    (a, b) => b.downtime_s - a.downtime_s
  );

  // Peor máquina
  const byMachine = new Map<string, number>();
  for (const d of delays) {
    byMachine.set(
      d.machine_id,
      (byMachine.get(d.machine_id) ?? 0) + d.duracion_s
    );
  }
  let worstMachineByDowntime: KPIs["worstMachineByDowntime"] = undefined;
  for (const [machine_id, downtime_s] of byMachine) {
    if (
      !worstMachineByDowntime ||
      downtime_s > worstMachineByDowntime.downtime_s
    ) {
      worstMachineByDowntime = { machine_id, downtime_s };
    }
  }

  return { totalDowntime_s, delayCount, causeRanking, worstMachineByDowntime };
}

//////////////////////////
// Timeline por máquina
//////////////////////////

export type TimelineItem = {
  id: string;
  type: EventType;
  start: Date;
  end: Date;
  seconds: number;
  // para UI: etiquetas
  label?: string;
  cause?: string;
  sub_cause?: string | null;
};

export function buildMachineTimelines(
  classifiedEvents: ClassifiedDelay[]
): Record<string, TimelineItem[]> {
  const grouped = new Map<string, TimelineItem[]>();

  for (const e of classifiedEvents) {
    const start = new Date(e.ts_start);
    const end = new Date(e.ts_end);
    const item: TimelineItem = {
      id: e.id,
      type: e.type,
      start,
      end,
      seconds: e.duracion_s,
    };
    if (e.type === "delay" && e.classification) {
      item.label = e.classification.cause;
      item.cause = e.classification.cause;
      item.sub_cause = e.classification.sub_cause ?? null;
    }

    const arr = grouped.get(e.machine_id) ?? [];
    arr.push(item);
    grouped.set(e.machine_id, arr);
  }

  // ordenar por inicio
  for (const arr of grouped.values()) {
    arr.sort((a, b) => a.start.getTime() - b.start.getTime());
  }
  return Object.fromEntries(grouped);
}

//////////////////////////
// Downtime por turno (parcial de evento)
//////////////////////////

/**
 * Calcula el downtime en segundos de delays que pisan un turno específico,
 * prorrateando por la intersección del intervalo del evento con el del turno.
 */
export function downtimeByShiftSeconds(
  classifiedEvents: ClassifiedDelay[],
  shift: Shift,
  dayAnchor: Date
): number {
  const { hours: sh, minutes: sm, seconds: ss } = parseHms(shift.start_time);
  const { hours: eh, minutes: em, seconds: es } = parseHms(shift.end_time);

  const base = new Date(
    Date.UTC(
      dayAnchor.getUTCFullYear(),
      dayAnchor.getUTCMonth(),
      dayAnchor.getUTCDate()
    )
  );
  const shiftStart = new Date(base);
  shiftStart.setUTCHours(sh, sm, ss, 0);
  let shiftEnd = new Date(base);
  shiftEnd.setUTCHours(eh, em, es, 0);
  if (shiftEnd <= shiftStart)
    shiftEnd = new Date(shiftEnd.getTime() + 24 * 3600 * 1000);

  let total = 0;
  for (const e of classifiedEvents) {
    if (e.type !== "delay") continue;
    const s = new Date(e.ts_start);
    const t = new Date(e.ts_end);
    total += overlapSeconds(s, t, shiftStart, shiftEnd);
  }
  return total;
}

//////////////////////////
// Carga del seed (opcional)
//////////////////////////

/**
 * Si querés fetch desde /public/seed.json en Next.js:
 *
 * const seed = await (await fetch("/seed.json")).json() as Seed;
 * const store = buildStore(seed);
 */
export type Store = {
  machines: Machine[];
  users: User[];
  shifts: Shift[];
  events: Event[];
  classifications: DelayClassification[];
  causes: CauseCatalog[];
  // índices
  machineById: Record<string, Machine>;
  shiftById: Record<string, Shift>;
  userById: Record<string, User>;
};

export function buildStore(seed: Seed): Store {
  return {
    machines: seed.Machine,
    users: seed.User,
    shifts: seed.Shift,
    events: seed.Event,
    classifications: seed.DelayClassification,
    causes: seed.CausesCatalog,
    machineById: indexById(seed.Machine),
    shiftById: indexById(seed.Shift),
    userById: indexById(seed.User),
  };
}

//////////////////////////
// Ejemplo de uso
//////////////////////////

/*
import seed from "./seed.json"; // o fetch en runtime

const store = buildStore(seed);

// 1) Unir clasificaciones a eventos
const classified = joinDelayClassifications(store.events, store.classifications);

// 2) Filtrar por rango y turno (ej: día 2025-09-23, turno tarde S2)
const day = new Date("2025-09-23T00:00:00Z");
const s2 = store.shiftById["S2"];

const filtered = filterEvents(classified, {
  types: ["delay", "start", "stop"],
  dateFrom: new Date("2025-09-22T00:00:00Z"),
  dateTo: new Date("2025-09-25T00:00:00Z"),
  shift: { shift: s2, dayAnchor: day },
});

// 3) KPIs
const kpis = computeKPIs(filtered);
// kpis.totalDowntime_s, kpis.delayCount, kpis.causeRanking, kpis.worstMachineByDowntime

// 4) Timeline por máquina (para tus barras o gantt)
const timelines = buildMachineTimelines(filtered);

// 5) Downtime del turno específico (prorrateado)
const dtTurno = downtimeByShiftSeconds(filtered, s2, day);
*/
