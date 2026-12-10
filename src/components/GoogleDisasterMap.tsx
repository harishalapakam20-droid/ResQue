import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  CloudRain,
  Crosshair,
  Layers,
  MapPinPlus,
  Minus,
  Navigation,
  Plus,
  RefreshCw,
  ShieldAlert,
  Truck,
  Warehouse as WarehouseIcon,
} from 'lucide-react';
import {
  DEMO_MAP_FACILITIES,
  INDIA_COUNTRY_CENTER,
  INDIA_DEFAULT_CENTER,
  INDIA_HUB_PRESETS,
  INDIA_MAP_FACILITIES,
  isIndiaCoordinates,
} from '../data/demoScenario';
import { useAuth } from '../context/AuthContext';
import { useOperations } from '../context/OperationsContext';
import { DisasterType, SeverityLevel, WeatherResult } from '../types';

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
const DEFAULT_CENTER = INDIA_DEFAULT_CENTER;

type MapLayerFilter = 'All' | 'Disasters' | 'Warehouses' | 'Vehicles' | 'Facilities' | 'Hazards';

interface SelectedPinInfo {
  id: string;
  title: string;
  category: string;
  lat: number;
  lng: number;
  details: string;
  status?: string;
}

function MapOverlaysController({
  showDisasters,
  showHazards,
  selectedMissionId,
  isIndiaActive,
}: {
  showDisasters: boolean;
  showHazards: boolean;
  selectedMissionId: string | null;
  isIndiaActive: boolean;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const { disasters, missions } = useOperations();

  const circlesRef = useRef<google.maps.Circle[]>([]);
  const hazardLinesRef = useRef<google.maps.Polyline[]>([]);
  const routePolylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedRouteKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ReturnType<typeof google.maps.routes.Route.computeRoutes>;
  } | null>(null);

  // Render disaster radius circles
  useEffect(() => {
    circlesRef.current.forEach((c) => c.setMap(null));
    circlesRef.current = [];
    if (!map || !showDisasters || typeof google === 'undefined') return;

    const created = disasters
      .filter((d) => d.status !== 'Resolved')
      .map((d) => {
        const strokeColor =
          d.severity === 'Critical' ? '#EF4444' : d.severity === 'High' ? '#F97316' : '#FACC15';
        return new google.maps.Circle({
          map,
          center: { lat: d.lat, lng: d.lng },
          radius: d.radiusKm * 1000,
          strokeColor,
          strokeOpacity: 0.75,
          strokeWeight: 1.5,
          fillColor: strokeColor,
          fillOpacity: 0.14,
          clickable: false,
        });
      });
    circlesRef.current = created;

    return () => {
      created.forEach((c) => c.setMap(null));
    };
  }, [map, disasters, showDisasters]);

  // Render hazardous/blocked road segments
  useEffect(() => {
    hazardLinesRef.current.forEach((p) => p.setMap(null));
    hazardLinesRef.current = [];
    if (!map || !showHazards || typeof google === 'undefined') return;

    const facilitySource = isIndiaActive ? INDIA_MAP_FACILITIES : DEMO_MAP_FACILITIES;
    const hazards = facilitySource.filter(
      (f) => f.kind === 'Hazard Segment' && typeof f.endLat === 'number' && typeof f.endLng === 'number'
    );
    const created = hazards.map(
      (h) =>
        new google.maps.Polyline({
          map,
          path: [
            { lat: h.lat, lng: h.lng },
            { lat: h.endLat!, lng: h.endLng! },
          ],
          strokeColor: h.severity === 'Critical' ? '#EF4444' : '#F97316',
          strokeOpacity: 0.9,
          strokeWeight: 6,
          clickable: false,
        })
    );
    hazardLinesRef.current = created;

    return () => {
      created.forEach((p) => p.setMap(null));
    };
  }, [map, showHazards, isIndiaActive]);

  // Compute & render active mission route using modern Route.computeRoutes()
  const activeMission = useMemo(
    () =>
      missions.find((m) => m.id === selectedMissionId) ||
      missions.find((m) => m.status === 'In Transit' || m.status === 'Dispatched' || m.status === 'Approved') ||
      null,
    [missions, selectedMissionId]
  );

  const originLat = activeMission?.originLat ?? 0;
  const originLng = activeMission?.originLng ?? 0;
  const destLat = activeMission?.destinationLat ?? 0;
  const destLng = activeMission?.destinationLng ?? 0;
  const hasRouteMission = Boolean(activeMission);

  useEffect(() => {
    if (!map || !hasRouteMission || typeof google === 'undefined') {
      routePolylinesRef.current.forEach((p) => p.setMap(null));
      routePolylinesRef.current = [];
      return;
    }

    const requestKey = `${originLat},${originLng}->${destLat},${destLng}`;
    if (!routesLib?.Route?.computeRoutes) {
      routePolylinesRef.current.forEach((p) => p.setMap(null));
      const fallbackLine = new google.maps.Polyline({
        map,
        path: [
          { lat: originLat, lng: originLng },
          { lat: destLat, lng: destLng },
        ],
        strokeColor: '#06B6D4',
        strokeOpacity: 0.75,
        strokeWeight: 4,
      });
      routePolylinesRef.current = [fallbackLine];
      return;
    }

    if (lastFetchedRouteKeyRef.current === requestKey) {
      routePolylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    let activePromise: ReturnType<typeof google.maps.routes.Route.computeRoutes>;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      routePolylinesRef.current.forEach((p) => p.setMap(null));
      routePolylinesRef.current = [];
      lastFetchedRouteKeyRef.current = null;

      activePromise = routesLib.Route.computeRoutes({
        origin: { lat: originLat, lng: originLng },
        destination: { lat: destLat, lng: destLng },
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      });
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastFetchedRouteKeyRef.current = requestKey;

        if (!routes || routes.length === 0) return;
        const primaryRoute = routes[0];
        const polylines = primaryRoute.createPolylines();
        polylines.forEach((p: google.maps.Polyline) => {
          p.setOptions({
            strokeColor: '#06B6D4',
            strokeOpacity: 0.95,
            strokeWeight: 5,
          });
          p.setMap(map);
        });
        routePolylinesRef.current = polylines;
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastFetchedRouteKeyRef.current = requestKey;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT') || msg.includes('429')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        // Fallback corridor polyline so visual operational route remains visible if Routes API quota is capped
        const fallbackLine = new google.maps.Polyline({
          map,
          path: [
            { lat: originLat, lng: originLng },
            { lat: destLat, lng: destLng },
          ],
          strokeColor: '#06B6D4',
          strokeOpacity: 0.75,
          strokeWeight: 4,
        });
        routePolylinesRef.current = [fallbackLine];
      });

    return () => {
      cancelled = true;
    };
  }, [map, routesLib, hasRouteMission, originLat, originLng, destLat, destLng]);

  useEffect(() => {
    return () => {
      routePolylinesRef.current.forEach((p) => p.setMap(null));
      routePolylinesRef.current = [];
    };
  }, []);

  return null;
}

function MapViewportController({
  targetCenter,
  targetZoom,
}: {
  targetCenter: { lat: number; lng: number };
  targetZoom: number;
}) {
  const map = useMap();
  const prevRef = useRef<string>('');

  useEffect(() => {
    if (!map) return;
    const key = `${targetCenter.lat.toFixed(4)},${targetCenter.lng.toFixed(4)}@${targetZoom}`;
    if (prevRef.current === key) return;
    prevRef.current = key;
    map.panTo(targetCenter);
    map.setZoom(targetZoom);
  }, [map, targetCenter, targetZoom]);

  return null;
}

function ZoomControlsBar({
  recenterTarget,
  recenterZoom,
  onRecenter,
}: {
  recenterTarget: { lat: number; lng: number };
  recenterZoom: number;
  onRecenter: () => void;
}) {
  const map = useMap();
  return (
    <div className="flex items-center gap-1 bg-[#0F1623]/95 border border-slate-700 rounded-md p-1">
      <button
        type="button"
        onClick={() => map?.setZoom((map.getZoom() ?? recenterZoom) + 1)}
        className="p-1.5 text-slate-200 hover:bg-slate-800 rounded transition-colors"
        title="Zoom in"
        aria-label="Zoom in"
      >
        <Plus className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={() => map?.setZoom((map.getZoom() ?? recenterZoom) - 1)}
        className="p-1.5 text-slate-200 hover:bg-slate-800 rounded transition-colors"
        title="Zoom out"
        aria-label="Zoom out"
      >
        <Minus className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={() => {
          map?.panTo(recenterTarget);
          map?.setZoom(recenterZoom);
          onRecenter();
        }}
        className="p-1.5 text-slate-200 hover:bg-slate-800 rounded transition-colors"
        title="Recenter map"
        aria-label="Recenter map"
      >
        <Crosshair className="w-4 h-4" />
      </button>
    </div>
  );
}

export function GoogleDisasterMap({ compact = false }: { compact?: boolean }) {
  const { disasters, warehouses, vehicles, requests, missions, createDisaster } = useOperations();
  const { canManageDisasters } = useAuth();

  const [layerFilter, setLayerFilter] = useState<MapLayerFilter>('All');
  const [selectedPin, setSelectedPin] = useState<SelectedPinInfo | null>(null);
  const [selectedMissionId, setSelectedMissionId] = useState<string | null>(null);
  const [startpointSelection, setStartpointSelection] = useState<string>('active');
  const [pinMode, setPinMode] = useState(false);
  const [newPinCoords, setNewPinCoords] = useState<{ lat: number; lng: number } | null>(null);

  const [title, setTitle] = useState('');
  const [disasterType, setDisasterType] = useState<DisasterType>('Flood');
  const [severity, setSeverity] = useState<SeverityLevel>('High');
  const [locationName, setLocationName] = useState('');
  const [affectedPopulation, setAffectedPopulation] = useState('1500');
  const [radiusKm, setRadiusKm] = useState('4');
  const [description, setDescription] = useState('');
  const [savingDisaster, setSavingDisaster] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [weather, setWeather] = useState<WeatherResult | null>(null);
  const [loadingWeather, setLoadingWeather] = useState(false);

  const fetchWeather = useCallback(async (lat: number, lng: number, name: string) => {
    setLoadingWeather(true);
    try {
      const resp = await fetch('/api/weather', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat, lng, locationName: name }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as WeatherResult;
        setWeather(data);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoadingWeather(false);
    }
  }, []);

  const selectedIndiaHub = useMemo(
    () => INDIA_HUB_PRESETS.find((h) => h.id === startpointSelection) || null,
    [startpointSelection]
  );

  const isIndiaActive = useMemo(() => {
    if (startpointSelection === 'all-india' || selectedIndiaHub) return true;
    if (disasters.length === 0 && warehouses.length === 0) return true;
    return (
      disasters.some((d) => isIndiaCoordinates(d.lat, d.lng)) ||
      warehouses.some((w) => isIndiaCoordinates(w.lat, w.lng))
    );
  }, [startpointSelection, selectedIndiaHub, disasters, warehouses]);

  const activeMapCenter = useMemo(() => {
    if (startpointSelection === 'all-india') return INDIA_COUNTRY_CENTER;
    if (selectedIndiaHub) return { lat: selectedIndiaHub.lat, lng: selectedIndiaHub.lng };
    if (disasters[0]) return { lat: disasters[0].lat, lng: disasters[0].lng };
    if (warehouses[0]) return { lat: warehouses[0].lat, lng: warehouses[0].lng };
    return DEFAULT_CENTER;
  }, [startpointSelection, selectedIndiaHub, disasters, warehouses]);

  const activeMapZoom = startpointSelection === 'all-india' ? 5 : 11;

  const primaryLat = selectedIndiaHub?.lat ?? disasters[0]?.lat ?? warehouses[0]?.lat ?? DEFAULT_CENTER.lat;
  const primaryLng = selectedIndiaHub?.lng ?? disasters[0]?.lng ?? warehouses[0]?.lng ?? DEFAULT_CENTER.lng;
  const primaryName =
    selectedIndiaHub?.city ?? disasters[0]?.locationName ?? warehouses[0]?.locationName ?? 'Chennai, India';

  useEffect(() => {
    void fetchWeather(primaryLat, primaryLng, primaryName);
  }, [primaryLat, primaryLng, primaryName, fetchWeather]);

  const showDisasters = layerFilter === 'All' || layerFilter === 'Disasters';
  const showWarehouses = layerFilter === 'All' || layerFilter === 'Warehouses';
  const showVehicles = layerFilter === 'All' || layerFilter === 'Vehicles';
  const showFacilities = layerFilter === 'All' || layerFilter === 'Facilities';
  const showHazards = layerFilter === 'All' || layerFilter === 'Hazards';

  const handleMapClick = (ev: { detail: { latLng?: { lat: number; lng: number } | null } }) => {
    if (!pinMode || !ev.detail.latLng) return;
    setNewPinCoords({
      lat: Number(ev.detail.latLng.lat.toFixed(5)),
      lng: Number(ev.detail.latLng.lng.toFixed(5)),
    });
  };

  const handleCreateFromMap = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!newPinCoords) return;
    if (title.trim().length < 2 || locationName.trim().length < 2) {
      setFormError('Title and location name must be at least 2 characters.');
      return;
    }
    setSavingDisaster(true);
    try {
      await createDisaster({
        title: title.trim(),
        type: disasterType,
        severity,
        status: 'Active',
        locationName: locationName.trim(),
        lat: newPinCoords.lat,
        lng: newPinCoords.lng,
        radiusKm: Math.max(0.5, Number(radiusKm) || 3),
        affectedPopulation: Math.max(0, Math.round(Number(affectedPopulation) || 500)),
        weatherSummary: weather ? `${weather.condition}, ${weather.precipitationMm}mm precip` : 'Field report pending',
        description: description.trim() || 'Created directly via interactive command map.',
        isDemo: false,
      });
      setPinMode(false);
      setNewPinCoords(null);
      setTitle('');
      setLocationName('');
      setDescription('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create disaster event.');
    } finally {
      setSavingDisaster(false);
    }
  };

  if (!MAPS_API_KEY) {
    return (
      <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-6 text-sm text-slate-300 space-y-2">
        <p className="font-semibold text-yellow-400">Google Maps API Key Not Configured</p>
        <p className="text-slate-400">
          Configure <code className="font-mono text-slate-200">VITE_GOOGLE_MAPS_API_KEY</code> via Google Maps setup to render live interactive Google Maps.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0F1623] border border-slate-800 rounded-lg p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <Layers className="w-4 h-4 text-slate-400 mr-1" />
            {(['All', 'Disasters', 'Warehouses', 'Vehicles', 'Facilities', 'Hazards'] as MapLayerFilter[]).map(
              (filter) => (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setLayerFilter(filter)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    layerFilter === filter
                      ? 'bg-yellow-400 text-[#080B12] font-semibold'
                      : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {filter}
                </button>
              )
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={startpointSelection}
              onChange={(e) => setStartpointSelection(e.target.value)}
              aria-label="Select India startpoint hub"
              className="bg-slate-900 border border-cyan-500/40 rounded-md px-3 py-1.5 text-xs text-cyan-200 focus:outline-none focus:border-yellow-400"
            >
              <option value="active">Startpoint: Active Operations</option>
              <option value="all-india">India Overview (All Hubs)</option>
              {INDIA_HUB_PRESETS.map((hub) => (
                <option key={hub.id} value={hub.id}>
                  India Hub: {hub.city} ({hub.code})
                </option>
              ))}
            </select>

            {missions.length > 0 && (
              <select
                value={selectedMissionId || ''}
                onChange={(e) => setSelectedMissionId(e.target.value || null)}
                aria-label="Select active mission route"
                className="bg-slate-900 border border-slate-700 rounded-md px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-yellow-400"
              >
                <option value="">Active Route: Auto (First En Route)</option>
                {missions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.originWarehouseName} → {m.destinationName} ({m.status})
                  </option>
                ))}
              </select>
            )}

            {canManageDisasters && (
              <button
                type="button"
                onClick={() => {
                  setPinMode((prev) => !prev);
                  setNewPinCoords(null);
                }}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  pinMode
                    ? 'bg-red-600 text-white hover:bg-red-500'
                    : 'bg-yellow-400 text-[#080B12] hover:bg-yellow-300'
                }`}
              >
                <MapPinPlus className="w-4 h-4" />
                {pinMode ? 'Cancel Pin Placement' : 'Pin New Disaster on Map'}
              </button>
            )}
          </div>
        </div>
      )}

      {pinMode && (
        <div className="bg-yellow-400/10 border border-yellow-400/40 rounded-lg px-4 py-2.5 text-xs text-yellow-200 flex items-center justify-between gap-2">
          <span>Click anywhere on the Google Map below to place coordinates for a new disaster event.</span>
          {newPinCoords && (
            <span className="font-mono text-yellow-300">
              Selected: {newPinCoords.lat}, {newPinCoords.lng}
            </span>
          )}
        </div>
      )}

      <div className={`grid grid-cols-1 ${compact ? '' : 'xl:grid-cols-12'} gap-4`}>
        <div
          className={`${compact ? 'h-[360px]' : 'xl:col-span-9 h-[540px]'} relative rounded-lg overflow-hidden border border-slate-800 bg-[#0F1623]`}
        >
          <APIProvider apiKey={MAPS_API_KEY} libraries={['marker', 'routes']} language="en" region="IN">
            <GoogleMap
              defaultCenter={activeMapCenter}
              defaultZoom={activeMapZoom}
              mapId="DEMO_MAP_ID"
              gestureHandling="greedy"
              disableDefaultUI
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              onClick={handleMapClick}
              className="w-full h-full"
            >
              <MapViewportController targetCenter={activeMapCenter} targetZoom={activeMapZoom} />
              <MapOverlaysController
                showDisasters={showDisasters}
                showHazards={showHazards}
                selectedMissionId={selectedMissionId}
                isIndiaActive={isIndiaActive}
              />

              <div className="absolute top-3 left-3 z-10 flex flex-col gap-2">
                <ZoomControlsBar
                  recenterTarget={activeMapCenter}
                  recenterZoom={activeMapZoom}
                  onRecenter={() => setSelectedPin(null)}
                />
              </div>

              {/* Disaster Markers */}
              {showDisasters &&
                disasters.map((d) => (
                  <AdvancedMarker
                    key={d.id}
                    position={{ lat: d.lat, lng: d.lng }}
                    onClick={() =>
                      setSelectedPin({
                        id: d.id,
                        title: d.title,
                        category: `Disaster · ${d.type}`,
                        lat: d.lat,
                        lng: d.lng,
                        status: `${d.severity} / ${d.status}`,
                        details: `${d.locationName} · ${d.affectedPopulation.toLocaleString()} affected · ${d.weatherSummary || ''}`,
                      })
                    }
                  >
                    <Pin
                      background={d.severity === 'Critical' ? '#EF4444' : d.severity === 'High' ? '#F97316' : '#FACC15'}
                      borderColor="#080B12"
                      glyphColor="#080B12"
                    />
                  </AdvancedMarker>
                ))}

              {/* Warehouse Markers */}
              {showWarehouses &&
                warehouses.map((w) => (
                  <AdvancedMarker
                    key={w.id}
                    position={{ lat: w.lat, lng: w.lng }}
                    onClick={() =>
                      setSelectedPin({
                        id: w.id,
                        title: `${w.name} (${w.code})`,
                        category: 'Relief Warehouse',
                        lat: w.lat,
                        lng: w.lng,
                        status: w.status,
                        details: `${w.locationName} · Capacity ${w.capacityUnits.toLocaleString()} units`,
                      })
                    }
                  >
                    <Pin background="#22C55E" borderColor="#080B12" glyphColor="#080B12" />
                  </AdvancedMarker>
                ))}

              {/* Vehicle Markers */}
              {showVehicles &&
                vehicles.map((v) => (
                  <AdvancedMarker
                    key={v.id}
                    position={{ lat: v.lat, lng: v.lng }}
                    onClick={() =>
                      setSelectedPin({
                        id: v.id,
                        title: `${v.callsign} (${v.vehicleType})`,
                        category: 'Fleet Vehicle [Simulated Position]',
                        lat: v.lat,
                        lng: v.lng,
                        status: v.status,
                        details: `Driver: ${v.driverName} · Fuel ${v.fuelPercent}% · Cap ${v.capacityKg}kg · ${v.currentLocationName}`,
                      })
                    }
                  >
                    <Pin
                      background={v.status === 'En Route' ? '#06B6D4' : v.status === 'Maintenance' ? '#64748B' : '#FACC15'}
                      borderColor="#080B12"
                      glyphColor="#080B12"
                    />
                  </AdvancedMarker>
                ))}

              {/* Emergency Request Markers */}
              {showDisasters &&
                requests
                  .filter((r) => r.status !== 'Fulfilled' && r.status !== 'Rejected')
                  .map((r) => (
                    <AdvancedMarker
                      key={r.id}
                      position={{ lat: r.lat, lng: r.lng }}
                      onClick={() =>
                        setSelectedPin({
                          id: r.id,
                          title: `${r.organization} (${r.id})`,
                          category: `Emergency Request · Score ${r.priorityScore}`,
                          lat: r.lat,
                          lng: r.lng,
                          status: `${r.severity} / ${r.status}`,
                          details: `${r.emergencyType} · ${r.affectedPeople} people affected`,
                        })
                      }
                    >
                      <div className="w-3.5 h-3.5 rounded-full bg-red-500 border-2 border-white shadow" />
                    </AdvancedMarker>
                  ))}

              {/* India Startpoint Hub Markers (shown when selecting Pan-India or an India Hub preset not yet registered) */}
              {showWarehouses &&
                (startpointSelection === 'all-india' ? INDIA_HUB_PRESETS : selectedIndiaHub ? [selectedIndiaHub] : [])
                  .filter((hub) => !warehouses.some((w) => w.id === hub.id))
                  .map((hub) => (
                    <AdvancedMarker
                      key={hub.id}
                      position={{ lat: hub.lat, lng: hub.lng }}
                      onClick={() =>
                        setSelectedPin({
                          id: hub.id,
                          title: `${hub.name} (${hub.code})`,
                          category: `India Startpoint Hub · ${hub.state}`,
                          lat: hub.lat,
                          lng: hub.lng,
                          status: 'Ready Staging Point',
                          details: `${hub.locationName} · Available as dispatch origin across Inventory & Missions.`,
                        })
                      }
                    >
                      <Pin background="#06B6D4" borderColor="#080B12" glyphColor="#080B12" />
                    </AdvancedMarker>
                  ))}

              {/* Shelters, Hospitals, Distribution Centers & Hazard Nodes */}
              {(showFacilities || showHazards) &&
                (isIndiaActive ? INDIA_MAP_FACILITIES : DEMO_MAP_FACILITIES)
                  .filter((f) => (f.kind === 'Hazard Segment' ? showHazards : showFacilities))
                  .map((fac) => (
                    <AdvancedMarker
                      key={fac.id}
                      position={{ lat: fac.lat, lng: fac.lng }}
                      onClick={() =>
                        setSelectedPin({
                          id: fac.id,
                          title: fac.name,
                          category: fac.kind,
                          lat: fac.lat,
                          lng: fac.lng,
                          status: fac.severity || 'Operational',
                          details: fac.details,
                        })
                      }
                    >
                      <div
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border border-black/60 shadow ${
                          fac.kind === 'Hospital'
                            ? 'bg-rose-500 text-white'
                            : fac.kind === 'Shelter'
                              ? 'bg-indigo-500 text-white'
                              : fac.kind === 'Hazard Segment'
                                ? 'bg-orange-500 text-black'
                                : 'bg-teal-400 text-black'
                        }`}
                      >
                        {fac.kind === 'Hospital'
                          ? 'H'
                          : fac.kind === 'Shelter'
                            ? 'S'
                            : fac.kind === 'Hazard Segment'
                              ? '!'
                              : 'DC'}
                      </div>
                    </AdvancedMarker>
                  ))}

              {newPinCoords && (
                <AdvancedMarker position={newPinCoords}>
                  <Pin background="#FACC15" borderColor="#EF4444" glyphColor="#080B12" />
                </AdvancedMarker>
              )}

              {selectedPin && (
                <InfoWindow
                  position={{ lat: selectedPin.lat, lng: selectedPin.lng }}
                  onCloseClick={() => setSelectedPin(null)}
                >
                  <div className="text-slate-900 max-w-xs space-y-1 p-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      {selectedPin.category}
                    </div>
                    <div className="text-sm font-bold text-slate-950">{selectedPin.title}</div>
                    {selectedPin.status && (
                      <div className="text-xs font-medium text-slate-700">Status: {selectedPin.status}</div>
                    )}
                    <p className="text-xs text-slate-600 leading-snug">{selectedPin.details}</p>
                    <div className="text-[11px] font-mono text-slate-500">
                      {selectedPin.lat.toFixed(4)}, {selectedPin.lng.toFixed(4)}
                    </div>
                  </div>
                </InfoWindow>
              )}
            </GoogleMap>
          </APIProvider>

          {/* Compact Legend Bar */}
          <div className="absolute bottom-3 left-3 right-3 pointer-events-none flex flex-wrap items-center justify-between gap-2">
            <div className="pointer-events-auto bg-[#0F1623]/95 border border-slate-700 rounded-md px-3 py-1.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500" /> Critical Zone / Hazard
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-green-500" /> Warehouse
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" /> Active Route / En Route
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-yellow-400" /> Fleet Ready
              </span>
              <span className="text-slate-400 font-mono">Demo Locations &amp; Simulated Telemetry</span>
            </div>
          </div>
        </div>

        {!compact && (
          <div className="xl:col-span-3 space-y-4">
            {/* Weather Telemetry Card */}
            <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                  <CloudRain className="w-4 h-4 text-cyan-400" />
                  <span>Weather Telemetry</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void fetchWeather(primaryLat, primaryLng, primaryName);
                  }}
                  disabled={loadingWeather}
                  className="p-1 text-slate-400 hover:text-slate-100 transition-colors"
                  aria-label="Refresh weather"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingWeather ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {weather ? (
                <div className="space-y-2 text-xs">
                  <div className="text-slate-400 font-mono">{weather.label}</div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div className="bg-slate-900/70 border border-slate-800 rounded p-2">
                      <div className="text-slate-400">Temp / Rain</div>
                      <div className="text-sm font-mono font-semibold text-slate-100 tabular-nums">
                        {weather.temperatureC}°C · {weather.precipitationMm}mm
                      </div>
                    </div>
                    <div className="bg-slate-900/70 border border-slate-800 rounded p-2">
                      <div className="text-slate-400">Wind / Humidity</div>
                      <div className="text-sm font-mono font-semibold text-slate-100 tabular-nums">
                        {weather.windKph} kph · {weather.humidityPct}%
                      </div>
                    </div>
                  </div>
                  <div className="text-slate-300">{weather.condition}</div>
                  {weather.alerts.map((al, idx) => (
                    <div key={idx} className="p-2 rounded bg-orange-500/10 border border-orange-500/30 text-orange-300">
                      {al}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-slate-400">Loading weather telemetry...</div>
              )}
            </div>

            {/* Pin-to-Create Disaster Form OR Selected Marker Details */}
            {newPinCoords ? (
              <form
                onSubmit={(e) => void handleCreateFromMap(e)}
                className="bg-[#0F1623] border border-yellow-400/50 rounded-lg p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-yellow-300">Create Disaster at Pin</h3>
                  <span className="text-[11px] font-mono text-slate-400">
                    {newPinCoords.lat}, {newPinCoords.lng}
                  </span>
                </div>
                {formError && <p className="text-xs text-red-400">{formError}</p>}
                <input
                  type="text"
                  required
                  placeholder="Event title (e.g. East Dam Breach)"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-100"
                />
                <input
                  type="text"
                  required
                  placeholder="Location / Sector name"
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-100"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={disasterType}
                    onChange={(e) => setDisasterType(e.target.value as DisasterType)}
                    className="bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
                  >
                    <option value="Flood">Flood</option>
                    <option value="Earthquake">Earthquake</option>
                    <option value="Cyclone">Cyclone</option>
                    <option value="Wildfire">Wildfire</option>
                    <option value="Landslide">Landslide</option>
                    <option value="Other">Other</option>
                  </select>
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
                    className="bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
                  >
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={0}
                    placeholder="Affected people"
                    value={affectedPopulation}
                    onChange={(e) => setAffectedPopulation(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
                  />
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    placeholder="Radius (km)"
                    value={radiusKm}
                    onChange={(e) => setRadiusKm(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
                  />
                </div>
                <textarea
                  rows={2}
                  placeholder="Operational description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-100"
                />
                <button
                  type="submit"
                  disabled={savingDisaster}
                  className="w-full py-2 rounded bg-yellow-400 text-[#080B12] text-xs font-semibold hover:bg-yellow-300 transition-colors disabled:opacity-50"
                >
                  {savingDisaster ? 'Saving Event...' : 'Save Disaster Event'}
                </button>
              </form>
            ) : (
              <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                  <Navigation className="w-4 h-4 text-yellow-400" />
                  <span>Sector &amp; Asset Inspector</span>
                </h3>
                {selectedPin ? (
                  <div className="space-y-2 text-xs">
                    <div className="font-mono text-cyan-400">{selectedPin.category}</div>
                    <div className="text-sm font-semibold text-slate-100">{selectedPin.title}</div>
                    {selectedPin.status && <div className="text-slate-300">Status: {selectedPin.status}</div>}
                    <p className="text-slate-400 leading-relaxed">{selectedPin.details}</p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">
                    Click any marker on the map to inspect disaster telemetry, warehouse capacity, fleet position, or road hazard status.
                  </p>
                )}

                <div className="pt-2 border-t border-slate-800 space-y-2 text-xs">
                  <div className="flex items-center justify-between text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-red-400" /> Active Disasters
                    </span>
                    <span className="font-mono tabular-nums">{disasters.filter((d) => d.status === 'Active').length}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <WarehouseIcon className="w-3.5 h-3.5 text-green-400" /> Warehouses
                    </span>
                    <span className="font-mono tabular-nums">{warehouses.length}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-yellow-400" /> Fleet Tracked
                    </span>
                    <span className="font-mono tabular-nums">{vehicles.length}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
