import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./ui/table";
import type { ClassifiedDelay } from "@/utils";

export function EventTable({
  classifiedDelays,
}: {
  classifiedDelays: ClassifiedDelay[];
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">
          Eventos ({classifiedDelays.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto  max-h-[50vh] h-[50vh] overflow-auto">
        <Table className="">
          <TableHeader>
            <TableRow>
              <TableHead>Máquina</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Inicio</TableHead>
              <TableHead>Fin</TableHead>
              <TableHead className="text-right">Duración (s)</TableHead>
              <TableHead>Causa</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {classifiedDelays.slice(0, 200).map((e) => (
              <TableRow key={e.id}>
                <TableCell>{e.machine_id}</TableCell>
                <TableCell className="capitalize">{e.type}</TableCell>
                <TableCell>{new Date(e.ts_start).toLocaleString()}</TableCell>
                <TableCell>{new Date(e.ts_end).toLocaleString()}</TableCell>
                <TableCell className="text-right">{e.duracion_s}</TableCell>
                <TableCell>
                  {e.type === "delay"
                    ? (e as any).classification?.cause ?? "—"
                    : "—"}
                </TableCell>
              </TableRow>
            ))}
            {classifiedDelays.length > 200 && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="text-center text-muted-foreground"
                >
                  Mostrando 200 de {classifiedDelays.length} eventos… Refiná los
                  filtros para ver más.
                </TableCell>
              </TableRow>
            )}
            {!classifiedDelays.length && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="text-center text-muted-foreground"
                >
                  Sin datos para los filtros seleccionados
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
