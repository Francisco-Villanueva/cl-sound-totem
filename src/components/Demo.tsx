import { useEffect, useMemo, useState } from "react";
import type { Seed, Store, Shift, ClassifiedDelay, KPIs } from "../utils";
import {
  buildStore,
  joinDelayClassifications,
  filterEvents,
  computeKPIs,
  buildMachineTimelines,
  downtimeByShiftSeconds,
} from "../utils";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableCell,
  TableBody,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { KpiCard } from "./KpiCard";
import { Timeline } from "./TimeLine";
import { EventTable } from "./EventTables";
import { ModeToggle } from "./theme/ModeToggle";
// import { Button } from "@/components/ui/button"; // opcional si querés acciones

// ------- Helpers -------
function toISODate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const ALL = "ALL";
export default function DemoDashboardShadcn() {
  const [store, setStore] = useState<Store | null>(null);
  const [availableRange, setAvailableRange] = useState<{
    from: string;
    to: string;
  } | null>(null);

  // Filtros
  const [plant, setPlant] = useState<string>(ALL);
  const [line, setLine] = useState<string>(ALL);
  const [machineId, setMachineId] = useState<string>(ALL);
  const [shiftId, setShiftId] = useState<string>("S2");
  const [date, setDate] = useState<string>(toISODate(new Date()));
  const plantFilter = plant === ALL ? undefined : plant;
  const lineFilter = line === ALL ? undefined : line;
  const machineFilter = machineId === ALL ? undefined : machineId;
  // Cargar seed.json desde /public
  useEffect(() => {
    (async () => {
      const res = await fetch("/seed.json");
      const json = (await res.json()) as Seed;

      // calcular fecha mínima y máxima disponibles
      const tsStarts = json.Event.map((e) => new Date(e.ts_start).getTime());
      const minTs = Math.min(...tsStarts);
      const maxTs = Math.max(...tsStarts);
      const initDate = toISODate(new Date(minTs)); // 👈 primer día con eventos

      setDate(initDate);
      setStore(buildStore(json));

      // opcional: guardá el rango en estado si querés mostrarlo
      setAvailableRange({
        from: toISODate(new Date(minTs)),
        to: toISODate(new Date(maxTs)),
      });
    })();
  }, []);

  const shifts = store?.shifts ?? [];
  const shift: Shift | undefined = useMemo(
    () => shifts.find((s) => s.id === shiftId),
    [shifts, shiftId]
  );

  // Options dependientes
  const plants = useMemo(
    () => Array.from(new Set(store?.machines.map((m) => m.plant) ?? [])),
    [store]
  );
  const linesByPlant = useMemo(() => {
    if (!store) return [] as string[];
    return Array.from(
      new Set(
        store.machines
          .filter((m) => (plant ? m.plant === plant : true))
          .map((m) => m.line)
      )
    );
  }, [store, plant]);
  const machinesFiltered = useMemo(() => {
    if (!store) return [];
    return store.machines.filter(
      (m) =>
        (plantFilter ? m.plant === plantFilter : true) &&
        (lineFilter ? m.line === lineFilter : true)
    );
  }, [store, plantFilter, lineFilter]);

  // Eventos clasificados
  const classified: ClassifiedDelay[] = useMemo(() => {
    if (!store) return [];
    return joinDelayClassifications(store.events, store.classifications);
  }, [store]);

  // Fechas
  const dateFrom = useMemo(() => new Date(`${date}T00:00:00Z`), [date]);
  const dateTo = useMemo(() => new Date(`${date}T23:59:59Z`), [date]);
  const dayAnchor = useMemo(() => new Date(`${date}T00:00:00Z`), [date]);

  // Aplicar filtros
  const filtered = useMemo(() => {
    if (!shift) return [];
    return filterEvents(classified, {
      machineId: machineFilter,
      dateFrom,
      dateTo,
      shift: { shift, dayAnchor },
      types: ["start", "delay", "stop"],
    }) as ClassifiedDelay[];
  }, [classified, machineFilter, dateFrom, dateTo, shift, dayAnchor]);

  // KPIs
  const kpis: KPIs | null = useMemo(
    () => (filtered.length ? computeKPIs(filtered) : null),
    [filtered]
  );

  const topCauses = useMemo(
    () => (kpis ? kpis.causeRanking.slice(0, 5) : []),
    [kpis]
  );

  // Timeline por máquina
  const timelines = useMemo(() => buildMachineTimelines(filtered), [filtered]);
  const selectedTimeline = useMemo(
    () => (machineId ? timelines[machineId] ?? [] : []),
    [timelines, machineId]
  );

  // Downtime por turno
  const dtShiftMin = useMemo(() => {
    if (!filtered.length || !shift) return 0;
    return Math.round(downtimeByShiftSeconds(filtered, shift, dayAnchor) / 60);
  }, [filtered, shift, dayAnchor]);

  return (
    <div className="bg-muted w-screen h-full p-6  mx-auto space-y-6  ">
      <header className="flex justify-between px-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Sound Totem – Demo Dashboard
          </h1>

          {availableRange && (
            <p className="text-xs text-muted-foreground">
              Datos disponibles del <b>{availableRange.from}</b> al{" "}
              <b>{availableRange.to}</b>.
            </p>
          )}
        </div>
        <ModeToggle />
      </header>

      {/* Filtros */}
      <Card>
        <CardHeader className="">
          <CardTitle className="text-base">Filtros</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 lg:grid-cols-5">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">
                Fecha
              </label>
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">
                Turno
              </label>
              <Select value={shiftId} onValueChange={setShiftId}>
                <SelectTrigger>
                  <SelectValue placeholder="Elegí un turno" />
                </SelectTrigger>
                <SelectContent>
                  {shifts.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.nombre} ({s.start_time}–{s.end_time})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">
                Planta
              </label>
              <Select
                value={plant}
                onValueChange={(v) => {
                  setPlant(v);
                  setLine(ALL);
                  setMachineId(ALL);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Todas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todas</SelectItem>
                  {plants.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">
                Línea
              </label>
              <Select
                value={line}
                onValueChange={(v) => {
                  setLine(v);
                  setMachineId(ALL);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Todas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todas</SelectItem>
                  {linesByPlant.map((l) => (
                    <SelectItem key={l} value={l}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">
                Máquina
              </label>
              <Select value={machineId} onValueChange={setMachineId}>
                <SelectTrigger>
                  <SelectValue placeholder="Todas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todas</SelectItem>
                  {machinesFiltered?.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.nombre} ({m.line})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <KpiCard title="Delays" value={kpis?.delayCount ?? 0} />
        <KpiCard
          title="Downtime total"
          value={Math.round((kpis?.totalDowntime_s ?? 0) / 60)}
          suffix="min"
        />
        <KpiCard title="Downtime (turno)" value={dtShiftMin} suffix="min" />
        <KpiCard
          title="Peor máquina"
          value={kpis?.worstMachineByDowntime?.machine_id ?? "—"}
        />
      </div>

      {/* Top causas + Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-2  gap-6">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Top causas por downtime</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Causa</TableHead>
                  <TableHead className="text-right">Eventos</TableHead>
                  <TableHead className="text-right">Minutos</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {topCauses.map((c, i) => (
                  <TableRow key={i}>
                    <TableCell>
                      <div className="font-medium">{c.cause}</div>
                      {c.sub_cause ? (
                        <div className="text-xs text-muted-foreground">
                          {c.sub_cause}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right">{c.events}</TableCell>
                    <TableCell className="text-right">
                      {Math.round(c.downtime_s / 60)}
                    </TableCell>
                  </TableRow>
                ))}
                {!topCauses.length && (
                  <TableRow>
                    <TableCell
                      colSpan={3}
                      className="text-center text-muted-foreground"
                    >
                      Sin datos
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              Timeline{" "}
              {machineId ? `– ${machineId}` : "(seleccioná una máquina)"}
            </CardTitle>
            <CardDescription>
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
            </CardDescription>
          </CardHeader>
          <CardContent>
            {machineId !== ALL ? (
              <Timeline items={selectedTimeline} />
            ) : (
              <div className="space-y-2">
                {Object.keys(timelines).map((machineId) => (
                  <div className="lex gap-2 items-center">
                    <p>{machineId}</p>
                    <Timeline items={timelines[machineId]} />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Tabla de eventos */}
      <EventTable classifiedDelays={filtered} />
    </div>
  );
}
