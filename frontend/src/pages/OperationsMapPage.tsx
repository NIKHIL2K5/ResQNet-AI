import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MapContainer, TileLayer, Marker, Popup, Circle, Polyline } from 'react-leaflet';
import L from 'leaflet';
import { apiFetch } from '../lib/api';
import {
  AffectedZoneRecord,
  IncidentSummary,
  RoadHazardRecord,
  RouteRecord,
  SupplierRecord,
  VehicleRecord,
  WarehouseRecord,
} from '../lib/types';
import { Card, CardHeader, StatusBadge, SimulatedBadge } from '../components/ui/primitives';

const createDotIcon = (color: string) =>
  L.divIcon({
    className: 'custom-map-dot',
    html: `<div style="width:14px;height:14px;border-radius:9999px;background:${color};border:2px solid #ffffff;box-shadow:0 2px 6px rgba(18,48,74,0.45);"></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });

const ICONS = {
  incident: createDotIcon('#DC2626'),
  warehouse: createDotIcon('#2563EB'),
  supplier: createDotIcon('#6366F1'),
  vehicle: createDotIcon('#0D9488'),
};

export function OperationsMapPage() {
  const [filters, setFilters] = useState({
    incidents: true,
    zones: true,
    warehouses: true,
    suppliers: true,
    vehicles: true,
    hazards: true,
    routes: true,
  });
  const [selectedDetail, setSelectedDetail] = useState<{ title: string; details: object } | null>(null);

  const { data: incidents = [] } = useQuery({ queryKey: ['incidents'], queryFn: () => apiFetch<IncidentSummary[]>('/incidents') });
  const { data: zones = [] } = useQuery({ queryKey: ['zones'], queryFn: () => apiFetch<AffectedZoneRecord[]>('/affected-zones') });
  const { data: warehouses = [] } = useQuery({ queryKey: ['warehouses'], queryFn: () => apiFetch<WarehouseRecord[]>('/warehouses') });
  const { data: suppliers = [] } = useQuery({ queryKey: ['suppliers'], queryFn: () => apiFetch<SupplierRecord[]>('/suppliers') });
  const { data: vehicles = [] } = useQuery({ queryKey: ['fleet'], queryFn: () => apiFetch<VehicleRecord[]>('/fleet') });
  const { data: hazards = [] } = useQuery({ queryKey: ['road-hazards'], queryFn: () => apiFetch<RoadHazardRecord[]>('/road-hazards') });
  const { data: routes = [] } = useQuery({ queryKey: ['routes'], queryFn: () => apiFetch<RouteRecord[]>('/routes') });

  const toggle = (key: keyof typeof filters) => setFilters((f) => ({ ...f, [key]: !f[key] }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#12304A]">Emergency Operations Map</h1>
          <p className="text-xs text-[#64748B]">
            OpenStreetMap tactical overlay — Simulated entities are explicitly tagged as SIMULATED.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {Object.entries(filters).map(([k, active]) => (
            <button
              key={k}
              onClick={() => toggle(k as keyof typeof filters)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                active
                  ? 'border-[#2563EB]/40 bg-blue-50 text-[#2563EB]'
                  : 'border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#12304A]'
              }`}
            >
              {k}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        <Card className="overflow-hidden lg:col-span-3">
          <div className="h-[420px] w-full sm:h-[520px] lg:h-[640px]">
            <MapContainer center={[17.385, 78.515]} zoom={11} className="h-full w-full">
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />

              {filters.zones &&
                zones.map((z) => (
                  <Circle
                    key={z.id}
                    center={[z.latitude, z.longitude]}
                    radius={(z.radiusKm || 2.5) * 1000}
                    pathOptions={{
                      color: z.severity === 'CRITICAL' ? '#DC2626' : z.severity === 'HIGH' ? '#F59E0B' : '#2563EB',
                      fillOpacity: 0.18,
                    }}
                    eventHandlers={{
                      click: () => setSelectedDetail({ title: `Zone: ${z.name}`, details: z }),
                    }}
                  />
                ))}

              {filters.hazards &&
                hazards.map((h) => {
                  const coords = (h.geometryGeoJson?.coordinates || []).map((c: number[]): [number, number] => [c[1], c[0]]);
                  const color =
                    h.hazardStatus === 'FLOODED' || h.hazardStatus === 'BLOCKED'
                      ? '#DC2626'
                      : h.hazardStatus === 'VERIFIED_OPEN'
                      ? '#0D9488'
                      : '#F59E0B';
                  return coords.length >= 2 ? (
                    <Polyline
                      key={h.id}
                      positions={coords}
                      pathOptions={{ color, weight: 5, dashArray: h.hazardStatus === 'BLOCKED' ? '8, 6' : undefined }}
                      eventHandlers={{
                        click: () => setSelectedDetail({ title: `Road Segment: ${h.name}`, details: h }),
                      }}
                    />
                  ) : null;
                })}

              {filters.routes &&
                routes.map((r) => {
                  const coords = (r.geometryGeoJson?.coordinates || []).map((c: number[]): [number, number] => [c[1], c[0]]);
                  return coords.length >= 2 ? (
                    <Polyline
                      key={r.id}
                      positions={coords}
                      pathOptions={{ color: '#2563EB', weight: 3, opacity: 0.85 }}
                    />
                  ) : null;
                })}

              {filters.incidents &&
                incidents.map((inc) => (
                  <Marker
                    key={inc.id}
                    position={[inc.latitude, inc.longitude]}
                    icon={ICONS.incident}
                    eventHandlers={{
                      click: () => setSelectedDetail({ title: `Incident: ${inc.code}`, details: inc }),
                    }}
                  >
                    <Popup>
                      <div className="text-xs text-[#12304A]">
                        <strong>{inc.title}</strong>
                        <div>Severity: {inc.severity}</div>
                        <div>Affected Pop: {inc.totalAffectedPopulation}</div>
                        <div>Source: {inc.isSimulated ? 'SIMULATED' : 'VERIFIED'}</div>
                      </div>
                    </Popup>
                  </Marker>
                ))}

              {filters.warehouses &&
                warehouses.map((wh) => (
                  <Marker
                    key={wh.id}
                    position={[wh.latitude, wh.longitude]}
                    icon={ICONS.warehouse}
                    eventHandlers={{
                      click: () => setSelectedDetail({ title: `Warehouse: ${wh.name}`, details: wh }),
                    }}
                  >
                    <Popup>
                      <div className="text-xs text-[#12304A]">
                        <strong>{wh.name}</strong>
                        <div>{wh.address}</div>
                        <div>Status: {wh.isAvailable ? 'Available' : 'Unavailable'}</div>
                      </div>
                    </Popup>
                  </Marker>
                ))}

              {filters.suppliers &&
                suppliers.map((sup) => (
                  <Marker
                    key={sup.id}
                    position={[sup.latitude, sup.longitude]}
                    icon={ICONS.supplier}
                    eventHandlers={{
                      click: () => setSelectedDetail({ title: `Supplier: ${sup.name}`, details: sup }),
                    }}
                  />
                ))}

              {filters.vehicles &&
                vehicles
                  .filter((v) => v.currentLatitude !== null && v.currentLongitude !== null)
                  .map((v) => (
                    <Marker
                      key={v.id}
                      position={[v.currentLatitude!, v.currentLongitude!]}
                      icon={ICONS.vehicle}
                      eventHandlers={{
                        click: () => setSelectedDetail({ title: `Vehicle: ${v.registrationNo}`, details: v }),
                      }}
                    />
                  ))}
            </MapContainer>
          </div>
        </Card>

        {/* Legend & Inspector */}
        <div className="space-y-4">
          <Card>
            <CardHeader title="Map Legend" />
            <div className="space-y-2 p-4 text-xs text-[#12304A]">
              <div className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-[#DC2626]" /> Incident / Blocked Road</div>
              <div className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-[#2563EB]" /> Regional Warehouse</div>
              <div className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-indigo-500" /> Supplier Hub</div>
              <div className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-[#0D9488]" /> Fleet Vehicle / Safe Road</div>
              <div className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-amber-500" /> Restricted / Caution Road</div>
              <div className="flex items-center gap-2"><span className="h-0.5 w-4 bg-[#2563EB]" /> Planned Relief Route</div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Selected Entity Details" />
            <div className="p-4 text-xs">
              {!selectedDetail ? (
                <p className="text-[#64748B]">Click any marker, zone, or road segment on the map to inspect its live attributes.</p>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#12304A]">{selectedDetail.title}</span>
                    <SimulatedBadge isSimulated={Boolean((selectedDetail.details as Record<string, unknown>).isSimulated)} />
                  </div>
                  {Boolean((selectedDetail.details as Record<string, unknown>).status || (selectedDetail.details as Record<string, unknown>).hazardStatus) && (
                    <StatusBadge
                      status={String((selectedDetail.details as Record<string, unknown>).status || (selectedDetail.details as Record<string, unknown>).hazardStatus)}
                    />
                  )}
                  <pre className="max-h-64 overflow-auto rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px] text-[#12304A]">
                    {JSON.stringify(selectedDetail.details, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
