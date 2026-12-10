export type UserRole =
  | 'Administrator'
  | 'Emergency Coordinator'
  | 'Warehouse Manager'
  | 'Fleet Manager'
  | 'Viewer';

export type SeverityLevel = 'Critical' | 'High' | 'Medium' | 'Low';

export type DisasterType =
  | 'Flood'
  | 'Earthquake'
  | 'Cyclone'
  | 'Wildfire'
  | 'Landslide'
  | 'Other';

export type DisasterStatus = 'Active' | 'Contained' | 'Resolved';

export type RequestStatus =
  | 'Pending'
  | 'Approved'
  | 'Assigned'
  | 'In Transit'
  | 'Fulfilled'
  | 'Rejected';

export type InventoryCategory =
  | 'Food and Drinking Water'
  | 'Medical Supplies'
  | 'First-Aid Kits'
  | 'Medicines'
  | 'Blankets'
  | 'Clothing'
  | 'Emergency Shelter Equipment'
  | 'Rescue Equipment'
  | 'Sanitation Supplies';

export const INVENTORY_CATEGORIES: InventoryCategory[] = [
  'Food and Drinking Water',
  'Medical Supplies',
  'First-Aid Kits',
  'Medicines',
  'Blankets',
  'Clothing',
  'Emergency Shelter Equipment',
  'Rescue Equipment',
  'Sanitation Supplies',
];

export type VehicleType =
  | 'Ambulance'
  | 'Rescue Truck'
  | 'Supply Truck'
  | 'Water Tanker'
  | 'Emergency Response Vehicle';

export const VEHICLE_TYPES: VehicleType[] = [
  'Ambulance',
  'Rescue Truck',
  'Supply Truck',
  'Water Tanker',
  'Emergency Response Vehicle',
];

export type VehicleStatus =
  | 'Available'
  | 'Assigned'
  | 'En Route'
  | 'Returning'
  | 'Maintenance';

export type MissionStatus =
  | 'Created'
  | 'Awaiting Approval'
  | 'Approved'
  | 'Dispatched'
  | 'In Transit'
  | 'Delivered'
  | 'Cancelled'
  | 'Failed'
  | 'Requires Attention';

export type AgentName =
  | 'Master Orchestrator'
  | 'Disaster Intelligence'
  | 'Emergency Prioritization'
  | 'Supply Chain'
  | 'Fleet Coordination'
  | 'Route Optimization';

export type NotificationType =
  | 'Emergency'
  | 'Critical'
  | 'Low Inventory'
  | 'Fleet'
  | 'Mission Delay'
  | 'Delivery'
  | 'AI Warning';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  organization?: string;
  notifyCritical?: boolean;
  notifyLowStock?: boolean;
  notifyMissions?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Disaster {
  id: string;
  title: string;
  type: DisasterType;
  severity: SeverityLevel;
  status: DisasterStatus;
  locationName: string;
  lat: number;
  lng: number;
  radiusKm: number;
  affectedPopulation: number;
  weatherSummary?: string;
  description?: string;
  isDemo: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SupplyRequirement {
  itemName: string;
  category: InventoryCategory;
  quantity: number;
}

export interface EmergencyRequest {
  id: string;
  disasterId: string;
  requesterName: string;
  organization: string;
  locationName: string;
  lat: number;
  lng: number;
  emergencyType: string;
  affectedPeople: number;
  requiredSupplies: SupplyRequirement[];
  severity: SeverityLevel;
  priorityScore: number;
  aiPriorityReason?: string;
  overriddenPriority?: 'None' | SeverityLevel;
  status: RequestStatus;
  assignedMissionId?: string;
  isDemo: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Warehouse {
  id: string;
  name: string;
  code: string;
  locationName: string;
  lat: number;
  lng: number;
  capacityUnits: number;
  status: 'Operational' | 'Near Capacity' | 'Offline';
  managerName?: string;
  isDemo: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: InventoryCategory;
  availableQty: number;
  reservedQty: number;
  unit: string;
  warehouseId: string;
  warehouseName: string;
  minThreshold: number;
  expiryDate?: string;
  isDemo: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Vehicle {
  id: string;
  callsign: string;
  vehicleType: VehicleType;
  driverName: string;
  currentLocationName: string;
  lat: number;
  lng: number;
  capacityKg: number;
  fuelPercent: number;
  status: VehicleStatus;
  assignedMissionId?: string;
  destinationName?: string;
  destinationLat?: number;
  destinationLng?: number;
  isDemo: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AllocatedSupply {
  inventoryItemId: string;
  itemName: string;
  category: InventoryCategory;
  quantity: number;
  unit: string;
}

export interface Mission {
  id: string;
  requestId: string;
  disasterId: string;
  vehicleId?: string;
  vehicleCallsign?: string;
  driverName?: string;
  originWarehouseId: string;
  originWarehouseName: string;
  originLat: number;
  originLng: number;
  destinationName: string;
  destinationLat: number;
  destinationLng: number;
  allocatedSupplies: AllocatedSupply[];
  routeSummary?: string;
  routeDistanceKm?: number;
  estimatedMinutes?: number;
  routeVerifiedNote?: string;
  priority: SeverityLevel;
  status: MissionStatus;
  approvedBy?: string;
  aiPlanSummary?: string;
  isDemo: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AgentLog {
  id: string;
  orchestrationId: string;
  disasterId: string;
  agentName: AgentName;
  status: 'Completed' | 'Warning' | 'Error';
  reasoningSummary: string;
  outputSummary: string;
  executionTimeMs: number;
  createdBy: string;
  createdAt?: unknown;
}

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  severity: 'Critical' | 'High' | 'Medium' | 'Info';
  read: boolean;
  relatedEntityId?: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetCollection: string;
  targetId?: string;
  details: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface OrganizationSetting {
  orgName: string;
  regionLabel: string;
  demoModeEnabled: boolean;
  alertThresholdPct: number;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface MapFacility {
  id: string;
  name: string;
  kind: 'Hospital' | 'Shelter' | 'Distribution Center' | 'Hazard Segment';
  lat: number;
  lng: number;
  details: string;
  isDemo: boolean;
  severity?: SeverityLevel;
  endLat?: number;
  endLng?: number;
}

export interface WeatherResult {
  source: 'google-weather-api' | 'simulated-demo';
  label: string;
  temperatureC: number;
  condition: string;
  windKph: number;
  precipitationMm: number;
  humidityPct: number;
  alerts: string[];
  fetchedAt: string;
}

export interface AgentRunResult {
  agentName: AgentName;
  status: 'Completed' | 'Warning' | 'Error';
  reasoningSummary: string;
  outputSummary: string;
  executionTimeMs: number;
  structuredData: unknown;
}

export interface RecommendedMissionPlan {
  requestId: string;
  requestLocationName: string;
  priority: SeverityLevel;
  originWarehouseId: string;
  originWarehouseName: string;
  vehicleId: string;
  vehicleCallsign: string;
  driverName: string;
  allocatedSupplies: AllocatedSupply[];
  routeSummary: string;
  routeDistanceKm: number;
  estimatedMinutes: number;
  routeVerifiedNote: string;
  rationale: string;
}

export interface OrchestrationResponse {
  orchestrationId: string;
  disasterId: string;
  totalExecutionMs: number;
  agents: AgentRunResult[];
  priorityUpdates: Array<{
    requestId: string;
    priorityScore: number;
    recommendedSeverity: SeverityLevel;
    reason: string;
  }>;
  recommendedMissions: RecommendedMissionPlan[];
  responsePlanSummary: string;
  conflictsDetected: string[];
  shortageWarnings: string[];
}
