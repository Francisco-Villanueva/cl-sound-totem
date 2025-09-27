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
