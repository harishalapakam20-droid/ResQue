import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import { ScenarioKey, buildDemoSeedData } from '../data/demoScenario';
import {
  AgentLog,
  AllocatedSupply,
  AppNotification,
  AuditLog,
  Disaster,
  EmergencyRequest,
  InventoryItem,
  Mission,
  MissionStatus,
  NotificationType,
  OrganizationSetting,
  Vehicle,
  Warehouse,
} from '../types';
import { useAuth } from './AuthContext';

interface OperationsContextValue {
  disasters: Disaster[];
  requests: EmergencyRequest[];
  warehouses: Warehouse[];
  inventory: InventoryItem[];
  vehicles: Vehicle[];
  missions: Mission[];
  agentLogs: AgentLog[];
  notifications: AppNotification[];
  auditLogs: AuditLog[];
  orgSettings: OrganizationSetting;
  loadingData: boolean;
  syncError: string | null;
  demoResetting: boolean;

  resetDemoData: (scenario?: ScenarioKey) => Promise<void>;
  logAudit: (action: string, targetCollection: string, details: string, targetId?: string) => Promise<void>;
  pushNotification: (
    type: NotificationType,
    title: string,
    message: string,
    severity: 'Critical' | 'High' | 'Medium' | 'Info',
    relatedEntityId?: string
  ) => Promise<void>;
  markNotificationRead: (notifId: string) => Promise<void>;

  createDisaster: (data: Omit<Disaster, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateDisaster: (id: string, updates: Partial<Disaster>) => Promise<void>;

  createRequest: (data: Omit<EmergencyRequest, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateRequest: (id: string, updates: Partial<EmergencyRequest>) => Promise<void>;
  deleteRequest: (id: string) => Promise<void>;

  createWarehouse: (data: Omit<Warehouse, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  createInventoryItem: (data: Omit<InventoryItem, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateInventoryItem: (id: string, updates: Partial<InventoryItem>) => Promise<void>;
  deleteInventoryItem: (id: string) => Promise<void>;

  createVehicle: (data: Omit<Vehicle, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateVehicle: (id: string, updates: Partial<Vehicle>) => Promise<void>;
  deleteVehicle: (id: string) => Promise<void>;
  simulateVehicleStep: () => Promise<void>;

  createMission: (data: Omit<Mission, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  approveAndReserveMission: (missionId: string) => Promise<void>;
  updateMissionStatus: (missionId: string, nextStatus: MissionStatus) => Promise<void>;
  saveAgentLogs: (logs: Array<Omit<AgentLog, 'createdBy' | 'createdAt'>>) => Promise<void>;
  updateOrgSettings: (updates: Partial<OrganizationSetting>) => Promise<void>;
}

const DEFAULT_ORG_SETTINGS: OrganizationSetting = {
  orgName: 'RESQ AI National Emergency Operations',
  regionLabel: 'India National Disaster Response Command (Chennai / Bengaluru / Mumbai)',
  demoModeEnabled: true,
  alertThresholdPct: 25,
  updatedBy: 'system',
};

const OperationsContext = createContext<OperationsContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function OperationsProvider({ children }: { children: React.ReactNode }) {
  const { user, profile, authReady, profileReady } = useAuth();

  const [disasters, setDisasters] = useState<Disaster[]>([]);
  const [requests, setRequests] = useState<EmergencyRequest[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [agentLogs, setAgentLogs] = useState<AgentLog[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [orgSettings, setOrgSettings] = useState<OrganizationSetting>(DEFAULT_ORG_SETTINGS);
  const [loadingData, setLoadingData] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [demoResetting, setDemoResetting] = useState(false);

  // Real-time bounded Firestore listeners gated on auth + profile readiness
  useEffect(() => {
    if (!authReady || !user || !profileReady || !profile) {
      setLoadingData(false);
      return;
    }

    setLoadingData(true);
    setSyncError(null);

    const unsubscribers: Array<() => void> = [];

    const subscribeCol = <T,>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      maxDocs = 100
    ) => {
      const q = query(collection(db, colName), limit(maxDocs));
      const unsub = onSnapshot(
        q,
        (snapshot) => {
          setter(snapshot.docs.map((d) => d.data() as T));
          setLoadingData(false);
        },
        (error) => {
          setSyncError(`Firestore sync error on ${colName}`);
          handleFirestoreError(error, OperationType.LIST, colName);
        }
      );
      unsubscribers.push(unsub);
    };

    subscribeCol<Disaster>('disasters', setDisasters, 50);
    subscribeCol<EmergencyRequest>('emergency_requests', setRequests, 100);
    subscribeCol<Warehouse>('warehouses', setWarehouses, 40);
    subscribeCol<InventoryItem>('inventory', setInventory, 120);
    subscribeCol<Vehicle>('vehicles', setVehicles, 60);
    subscribeCol<Mission>('missions', setMissions, 80);
    subscribeCol<AgentLog>('agent_logs', setAgentLogs, 60);
    subscribeCol<AppNotification>('notifications', setNotifications, 50);
    subscribeCol<AuditLog>('audit_logs', setAuditLogs, 80);

    const settingsUnsub = onSnapshot(
      doc(db, 'settings', 'organization'),
      (snap) => {
        if (snap.exists()) {
          setOrgSettings(snap.data() as OrganizationSetting);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'settings/organization');
      }
    );
    unsubscribers.push(settingsUnsub);

    return () => {
      unsubscribers.forEach((u) => u());
    };
  }, [authReady, user, profileReady, profile]);

  const logAudit = useCallback(
    async (action: string, targetCollection: string, details: string, targetId?: string) => {
      if (!user || !profile) return;
      const id = makeId('aud');
      try {
        await setDoc(doc(db, 'audit_logs', id), {
          id,
          actorUid: user.uid,
          actorName: profile.displayName,
          actorRole: profile.role,
          action: action.slice(0, 120),
          targetCollection: targetCollection.slice(0, 60),
          ...(targetId ? { targetId: targetId.slice(0, 128) } : {}),
          details: details.slice(0, 500),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `audit_logs/${id}`);
      }
    },
    [user, profile]
  );

  const pushNotification = useCallback(
    async (
      type: NotificationType,
      title: string,
      message: string,
      severity: 'Critical' | 'High' | 'Medium' | 'Info',
      relatedEntityId?: string
    ) => {
      if (!user) return;
      const id = makeId('notif');
      try {
        await setDoc(doc(db, 'notifications', id), {
          id,
          type,
          title: title.slice(0, 160),
          message: message.slice(0, 500),
          severity,
          read: false,
          ...(relatedEntityId ? { relatedEntityId: relatedEntityId.slice(0, 128) } : {}),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `notifications/${id}`);
      }
    },
    [user]
  );

  const markNotificationRead = useCallback(async (notifId: string) => {
    try {
      await updateDoc(doc(db, 'notifications', notifId), { read: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `notifications/${notifId}`);
    }
  }, []);

  const resetDemoData = useCallback(async (scenario: ScenarioKey = 'india') => {
    if (!user || !profile) return;
    setDemoResetting(true);
    try {
      // Clear existing demo docs across collections
      const colsToClear = [
        'missions',
        'emergency_requests',
        'inventory',
        'vehicles',
        'warehouses',
        'disasters',
        'agent_logs',
        'notifications',
      ];
      for (const colName of colsToClear) {
        const snap = await getDocs(query(collection(db, colName), limit(150)));
        if (!snap.empty) {
          const delBatch = writeBatch(db);
          snap.docs.forEach((d) => delBatch.delete(d.ref));
          await delBatch.commit();
        }
      }

      const seed = buildDemoSeedData(user.uid, scenario);
      const batch = writeBatch(db);

      seed.disasters.forEach((item) => {
        batch.set(doc(db, 'disasters', item.id), {
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      seed.warehouses.forEach((item) => {
        batch.set(doc(db, 'warehouses', item.id), {
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      seed.inventory.forEach((item) => {
        batch.set(doc(db, 'inventory', item.id), {
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      seed.vehicles.forEach((item) => {
        batch.set(doc(db, 'vehicles', item.id), {
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      seed.requests.forEach((item) => {
        batch.set(doc(db, 'emergency_requests', item.id), {
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      seed.missions.forEach((item) => {
        batch.set(doc(db, 'missions', item.id), {
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      const isIndia = scenario === 'india';
      const notifId = makeId('notif');
      batch.set(doc(db, 'notifications', notifId), {
        id: notifId,
        type: 'Critical',
        title: isIndia
          ? 'India Startpoint Loaded: Coromandel Cyclone & Flood Response'
          : 'Demo Scenario Loaded: Solaris Basin Flood',
        message: isIndia
          ? '3 active India disaster zones, 8 requests, 3 India staging hubs (Chennai, Bengaluru, Mumbai), and 8 fleet units initialized.'
          : '3 active flood sectors, 10 requests, 2 warehouses, and 8 fleet units initialized for coordination.',
        severity: 'Critical',
        read: false,
        relatedEntityId: seed.disasters[0]?.id || 'dis_india_cyclone_01',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });

      const lowStockNotifId = makeId('notif');
      batch.set(doc(db, 'notifications', lowStockNotifId), {
        id: lowStockNotifId,
        type: 'Low Inventory',
        title: 'Low Stock Alert: Cold-Chain Medicines',
        message: isIndia
          ? 'Antibiotic & Insulin Cold-Chain Cases at WH-IN-MAA (90 cases) are below threshold (110).'
          : 'Antibiotic & Insulin Cold-Chain Cases at WH-01 (85 cases) are below threshold (100).',
        severity: 'High',
        read: false,
        relatedEntityId: isIndia ? 'inv_in_meds_wh1' : 'inv_meds_wh1',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });

      if (profile.role === 'Administrator') {
        batch.set(doc(db, 'settings', 'organization'), {
          ...DEFAULT_ORG_SETTINGS,
          regionLabel: isIndia
            ? 'India National Disaster Response Command (Chennai / Bengaluru / Mumbai)'
            : 'Solaris River Basin Command (Fictional Demo)',
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      await logAudit(
        'RESET_DEMO_DATA',
        'disasters',
        isIndia
          ? 'Loaded India Startpoint Coromandel Cyclone & Flood response scenario.'
          : 'Reset Solaris River Basin flood demonstration scenario.'
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'resetDemoData');
    } finally {
      setDemoResetting(false);
    }
  }, [user, profile, logAudit]);

  const createDisaster = useCallback(
    async (data: Omit<Disaster, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>) => {
      if (!user) throw new Error('Sign in required');
      const id = makeId('dis');
      const payload = {
        ...data,
        id,
        affectedPopulation: Math.max(0, Math.round(data.affectedPopulation)),
        radiusKm: Math.max(0.5, Number(data.radiusKm)),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(doc(db, 'disasters', id), payload);
        await logAudit('CREATE_DISASTER', 'disasters', `Created ${data.severity} ${data.type}: ${data.title}`, id);
        await pushNotification(
          data.severity === 'Critical' ? 'Critical' : 'Emergency',
          `New ${data.severity} Disaster: ${data.title}`,
          `${data.locationName} · Est. ${data.affectedPopulation.toLocaleString()} affected.`,
          data.severity === 'Critical' ? 'Critical' : 'High',
          id
        );
        return id;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `disasters/${id}`);
      }
    },
    [user, logAudit, pushNotification]
  );

  const updateDisaster = useCallback(
    async (id: string, updates: Partial<Disaster>) => {
      try {
        const sanitized: Record<string, unknown> = { ...updates, updatedAt: serverTimestamp() };
        if (typeof updates.affectedPopulation === 'number') {
          sanitized.affectedPopulation = Math.max(0, Math.round(updates.affectedPopulation));
        }
        await updateDoc(doc(db, 'disasters', id), sanitized);
        await logAudit('UPDATE_DISASTER', 'disasters', `Updated disaster ${id}`, id);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `disasters/${id}`);
      }
    },
    [logAudit]
  );

  const createRequest = useCallback(
    async (data: Omit<EmergencyRequest, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>) => {
      if (!user) throw new Error('Sign in required');
      const id = makeId('req');
      const payload = {
        ...data,
        id,
        affectedPeople: Math.max(1, Math.round(data.affectedPeople)),
        priorityScore: Math.max(0, Math.min(100, Math.round(data.priorityScore))),
        requiredSupplies: data.requiredSupplies.slice(0, 10),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(doc(db, 'emergency_requests', id), payload);
        await logAudit('CREATE_REQUEST', 'emergency_requests', `Created request ${id} for ${data.locationName}`, id);
        await pushNotification(
          data.severity === 'Critical' ? 'Critical' : 'Emergency',
          `New ${data.severity} Request (${data.locationName})`,
          `${data.emergencyType} affecting ${data.affectedPeople} people.`,
          data.severity === 'Critical' ? 'Critical' : 'High',
          id
        );
        return id;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `emergency_requests/${id}`);
      }
    },
    [user, logAudit, pushNotification]
  );

  const updateRequest = useCallback(
    async (id: string, updates: Partial<EmergencyRequest>) => {
      try {
        const sanitized: Record<string, unknown> = { ...updates, updatedAt: serverTimestamp() };
        if (typeof updates.affectedPeople === 'number') {
          sanitized.affectedPeople = Math.max(1, Math.round(updates.affectedPeople));
        }
        if (typeof updates.priorityScore === 'number') {
          sanitized.priorityScore = Math.max(0, Math.min(100, Math.round(updates.priorityScore)));
        }
        await updateDoc(doc(db, 'emergency_requests', id), sanitized);
        await logAudit('UPDATE_REQUEST', 'emergency_requests', `Updated request ${id}`, id);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `emergency_requests/${id}`);
      }
    },
    [logAudit]
  );

  const deleteRequest = useCallback(
    async (id: string) => {
      try {
        await deleteDoc(doc(db, 'emergency_requests', id));
        await logAudit('DELETE_REQUEST', 'emergency_requests', `Deleted emergency request ${id}`, id);
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `emergency_requests/${id}`);
      }
    },
    [logAudit]
  );

  const createWarehouse = useCallback(
    async (data: Omit<Warehouse, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>) => {
      if (!user) throw new Error('Sign in required');
      const id = makeId('wh');
      try {
        await setDoc(doc(db, 'warehouses', id), {
          ...data,
          id,
          capacityUnits: Math.max(0, Math.round(data.capacityUnits)),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logAudit('CREATE_WAREHOUSE', 'warehouses', `Registered warehouse ${data.name}`, id);
        return id;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `warehouses/${id}`);
      }
    },
    [user, logAudit]
  );

  const createInventoryItem = useCallback(
    async (data: Omit<InventoryItem, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>) => {
      if (!user) throw new Error('Sign in required');
      const id = makeId('inv');
      const avail = Math.max(0, Math.round(data.availableQty));
      const resv = Math.max(0, Math.round(data.reservedQty));
      const thresh = Math.max(0, Math.round(data.minThreshold));
      try {
        await setDoc(doc(db, 'inventory', id), {
          ...data,
          id,
          availableQty: avail,
          reservedQty: resv,
          minThreshold: thresh,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logAudit('CREATE_INVENTORY', 'inventory', `Added ${avail} ${data.unit} of ${data.name}`, id);
        if (avail <= thresh) {
          await pushNotification(
            'Low Inventory',
            `Low Stock: ${data.name}`,
            `Only ${avail} ${data.unit} available at ${data.warehouseName} (min ${thresh}).`,
            'High',
            id
          );
        }
        return id;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `inventory/${id}`);
      }
    },
    [user, logAudit, pushNotification]
  );

  const updateInventoryItem = useCallback(
    async (id: string, updates: Partial<InventoryItem>) => {
      const sanitized: Record<string, unknown> = { ...updates, updatedAt: serverTimestamp() };
      if (typeof updates.availableQty === 'number') {
        if (updates.availableQty < 0) throw new Error('Available stock cannot be negative.');
        sanitized.availableQty = Math.round(updates.availableQty);
      }
      if (typeof updates.reservedQty === 'number') {
        if (updates.reservedQty < 0) throw new Error('Reserved stock cannot be negative.');
        sanitized.reservedQty = Math.round(updates.reservedQty);
      }
      if (typeof updates.minThreshold === 'number') {
        sanitized.minThreshold = Math.max(0, Math.round(updates.minThreshold));
      }
      try {
        await updateDoc(doc(db, 'inventory', id), sanitized);
        await logAudit('UPDATE_INVENTORY', 'inventory', `Updated inventory item ${id}`, id);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `inventory/${id}`);
      }
    },
    [logAudit]
  );

  const deleteInventoryItem = useCallback(
    async (id: string) => {
      try {
        await deleteDoc(doc(db, 'inventory', id));
        await logAudit('DELETE_INVENTORY', 'inventory', `Removed inventory item ${id}`, id);
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `inventory/${id}`);
      }
    },
    [logAudit]
  );

  const createVehicle = useCallback(
    async (data: Omit<Vehicle, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>) => {
      if (!user) throw new Error('Sign in required');
      const id = makeId('veh');
      try {
        await setDoc(doc(db, 'vehicles', id), {
          ...data,
          id,
          capacityKg: Math.max(0, Math.round(data.capacityKg)),
          fuelPercent: Math.max(0, Math.min(100, Math.round(data.fuelPercent))),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logAudit('CREATE_VEHICLE', 'vehicles', `Registered vehicle ${data.callsign} (${data.vehicleType})`, id);
        return id;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `vehicles/${id}`);
      }
    },
    [user, logAudit]
  );

  const updateVehicle = useCallback(
    async (id: string, updates: Partial<Vehicle>) => {
      const sanitized: Record<string, unknown> = { ...updates, updatedAt: serverTimestamp() };
      if (typeof updates.capacityKg === 'number') sanitized.capacityKg = Math.max(0, Math.round(updates.capacityKg));
      if (typeof updates.fuelPercent === 'number') {
        sanitized.fuelPercent = Math.max(0, Math.min(100, Math.round(updates.fuelPercent)));
      }
      try {
        await updateDoc(doc(db, 'vehicles', id), sanitized);
        await logAudit('UPDATE_VEHICLE', 'vehicles', `Updated vehicle ${id}`, id);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `vehicles/${id}`);
      }
    },
    [logAudit]
  );

  const deleteVehicle = useCallback(
    async (id: string) => {
      try {
        await deleteDoc(doc(db, 'vehicles', id));
        await logAudit('DELETE_VEHICLE', 'vehicles', `Removed vehicle ${id}`, id);
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `vehicles/${id}`);
      }
    },
    [logAudit]
  );

  const simulateVehicleStep = useCallback(async () => {
    const activeVehicles = vehicles.filter(
      (v) => (v.status === 'En Route' || v.status === 'Returning') && typeof v.destinationLat === 'number' && typeof v.destinationLng === 'number'
    );
    if (activeVehicles.length === 0) return;
    const batch = writeBatch(db);
    activeVehicles.forEach((v) => {
      const targetLat = v.destinationLat!;
      const targetLng = v.destinationLng!;
      const nextLat = Number((v.lat + (targetLat - v.lat) * 0.35).toFixed(5));
      const nextLng = Number((v.lng + (targetLng - v.lng) * 0.35).toFixed(5));
      const nextFuel = Math.max(10, v.fuelPercent - 2);
      batch.update(doc(db, 'vehicles', v.id), {
        lat: nextLat,
        lng: nextLng,
        fuelPercent: nextFuel,
        updatedAt: serverTimestamp(),
      });
    });
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'vehicles/simulate');
    }
  }, [vehicles]);

  const createMission = useCallback(
    async (data: Omit<Mission, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>) => {
      if (!user) throw new Error('Sign in required');
      const id = makeId('mis');
      try {
        await setDoc(doc(db, 'missions', id), {
          ...data,
          id,
          allocatedSupplies: data.allocatedSupplies.slice(0, 10),
          estimatedMinutes: typeof data.estimatedMinutes === 'number' ? Math.max(0, Math.round(data.estimatedMinutes)) : 30,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logAudit('CREATE_MISSION', 'missions', `Created mission ${id} (${data.status}) -> ${data.destinationName}`, id);
        return id;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `missions/${id}`);
      }
    },
    [user, logAudit]
  );

  // Human Approval Gate: Reserves inventory (never negative) + marks request Assigned + assigns Vehicle
  const approveAndReserveMission = useCallback(
    async (missionId: string) => {
      if (!user || !profile) return;
      let mission = missions.find((m) => m.id === missionId);
      if (!mission) {
        const missionSnap = await getDoc(doc(db, 'missions', missionId));
        if (missionSnap.exists()) {
          mission = missionSnap.data() as Mission;
        }
      }
      if (!mission) throw new Error('Mission not found.');
      if (mission.status !== 'Created' && mission.status !== 'Awaiting Approval') {
        throw new Error(`Mission is already ${mission.status}.`);
      }

      // Verify stock availability against fresh Firestore docs first
      const invUpdates: Array<{ item: InventoryItem; qty: number }> = [];
      for (const alloc of mission.allocatedSupplies) {
        const invSnap = await getDoc(doc(db, 'inventory', alloc.inventoryItemId));
        const inv = invSnap.exists()
          ? (invSnap.data() as InventoryItem)
          : inventory.find((i) => i.id === alloc.inventoryItemId);
        if (!inv) {
          throw new Error(`Inventory item ${alloc.itemName} no longer exists.`);
        }
        if (inv.availableQty < alloc.quantity) {
          throw new Error(
            `Insufficient stock for ${inv.name}: requested ${alloc.quantity}, available ${inv.availableQty}.`
          );
        }
        invUpdates.push({ item: inv, qty: alloc.quantity });
      }

      const batch = writeBatch(db);
      invUpdates.forEach(({ item, qty }) => {
        const newAvail = item.availableQty - qty;
        const newResv = item.reservedQty + qty;
        batch.update(doc(db, 'inventory', item.id), {
          availableQty: newAvail,
          reservedQty: newResv,
          updatedAt: serverTimestamp(),
        });
      });

      batch.update(doc(db, 'missions', mission.id), {
        status: 'Approved',
        approvedBy: `${profile.displayName} (${profile.role})`,
        updatedAt: serverTimestamp(),
      });

      batch.update(doc(db, 'emergency_requests', mission.requestId), {
        status: 'Assigned',
        assignedMissionId: mission.id,
        updatedAt: serverTimestamp(),
      });

      if (mission.vehicleId) {
        batch.update(doc(db, 'vehicles', mission.vehicleId), {
          status: 'Assigned',
          assignedMissionId: mission.id,
          destinationName: mission.destinationName,
          destinationLat: mission.destinationLat,
          destinationLng: mission.destinationLng,
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
        await logAudit(
          'APPROVE_MISSION',
          'missions',
          `Human-approved mission ${mission.id}; reserved ${invUpdates.length} supply line(s).`,
          mission.id
        );
        // Check low-stock threshold alerts
        for (const { item, qty } of invUpdates) {
          if (item.availableQty - qty <= item.minThreshold) {
            await pushNotification(
              'Low Inventory',
              `Low Stock After Reservation: ${item.name}`,
              `${item.availableQty - qty} ${item.unit} remaining at ${item.warehouseName}.`,
              'High',
              item.id
            );
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `missions/${mission.id}`);
      }
    },
    [user, profile, missions, inventory, logAudit, pushNotification]
  );

  // Advance mission lifecycle & synchronize vehicle, request, and inventory deductions
  const updateMissionStatus = useCallback(
    async (missionId: string, nextStatus: MissionStatus) => {
      if (!user) return;
      const mission = missions.find((m) => m.id === missionId);
      if (!mission) throw new Error('Mission not found.');

      const batch = writeBatch(db);
      batch.update(doc(db, 'missions', missionId), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });

      if (nextStatus === 'Dispatched' || nextStatus === 'In Transit') {
        batch.update(doc(db, 'emergency_requests', mission.requestId), {
          status: 'In Transit',
          updatedAt: serverTimestamp(),
        });
        if (mission.vehicleId) {
          batch.update(doc(db, 'vehicles', mission.vehicleId), {
            status: 'En Route',
            currentLocationName: `En Route -> ${mission.destinationName}`,
            destinationName: mission.destinationName,
            destinationLat: mission.destinationLat,
            destinationLng: mission.destinationLng,
            updatedAt: serverTimestamp(),
          });
        }
      } else if (nextStatus === 'Delivered') {
        batch.update(doc(db, 'emergency_requests', mission.requestId), {
          status: 'Fulfilled',
          updatedAt: serverTimestamp(),
        });
        if (mission.vehicleId) {
          batch.update(doc(db, 'vehicles', mission.vehicleId), {
            status: 'Available',
            currentLocationName: mission.destinationName,
            lat: mission.destinationLat,
            lng: mission.destinationLng,
            assignedMissionId: '',
            destinationName: '',
            updatedAt: serverTimestamp(),
          });
        }
        // Deduct reserved supplies upon successful delivery
        mission.allocatedSupplies.forEach((alloc: AllocatedSupply) => {
          const inv = inventory.find((i) => i.id === alloc.inventoryItemId);
          if (inv) {
            batch.update(doc(db, 'inventory', inv.id), {
              reservedQty: Math.max(0, inv.reservedQty - alloc.quantity),
              updatedAt: serverTimestamp(),
            });
          }
        });
      } else if (nextStatus === 'Cancelled' || nextStatus === 'Failed') {
        // Restore reserved supplies back to available if mission was previously Approved/Dispatched/In Transit
        if (['Approved', 'Dispatched', 'In Transit', 'Requires Attention'].includes(mission.status)) {
          mission.allocatedSupplies.forEach((alloc: AllocatedSupply) => {
            const inv = inventory.find((i) => i.id === alloc.inventoryItemId);
            if (inv) {
              const restoreQty = Math.min(inv.reservedQty, alloc.quantity);
              batch.update(doc(db, 'inventory', inv.id), {
                availableQty: inv.availableQty + restoreQty,
                reservedQty: Math.max(0, inv.reservedQty - restoreQty),
                updatedAt: serverTimestamp(),
              });
            }
          });
        }
        if (mission.vehicleId) {
          batch.update(doc(db, 'vehicles', mission.vehicleId), {
            status: 'Available',
            assignedMissionId: '',
            destinationName: '',
            updatedAt: serverTimestamp(),
          });
        }
      }

      try {
        await batch.commit();
        await logAudit('UPDATE_MISSION_STATUS', 'missions', `Mission ${missionId} -> ${nextStatus}`, missionId);
        if (nextStatus === 'Delivered') {
          await pushNotification(
            'Delivery',
            `Mission Delivered: ${mission.destinationName}`,
            `${mission.vehicleCallsign || 'Relief convoy'} completed delivery of ${mission.allocatedSupplies.length} supply line(s).`,
            'Info',
            missionId
          );
        } else if (nextStatus === 'Requires Attention' || nextStatus === 'Failed') {
          await pushNotification(
            'Mission Delay',
            `Mission ${nextStatus}: ${mission.destinationName}`,
            `Operator intervention required on mission ${missionId}.`,
            'Critical',
            missionId
          );
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `missions/${missionId}`);
      }
    },
    [user, missions, inventory, logAudit, pushNotification]
  );

  const saveAgentLogs = useCallback(
    async (logs: Array<Omit<AgentLog, 'createdBy' | 'createdAt'>>) => {
      if (!user) return;
      const batch = writeBatch(db);
      logs.forEach((l) => {
        batch.set(doc(db, 'agent_logs', l.id), {
          ...l,
          executionTimeMs: Math.max(0, Math.round(l.executionTimeMs)),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
      });
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, 'agent_logs');
      }
    },
    [user]
  );

  const updateOrgSettings = useCallback(
    async (updates: Partial<OrganizationSetting>) => {
      if (!user) return;
      const merged: OrganizationSetting = {
        ...orgSettings,
        ...updates,
        alertThresholdPct: Math.max(1, Math.min(95, Math.round(updates.alertThresholdPct ?? orgSettings.alertThresholdPct))),
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(doc(db, 'settings', 'organization'), merged);
        setOrgSettings(merged);
        await logAudit('UPDATE_SETTINGS', 'settings', 'Updated organization settings');
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'settings/organization');
      }
    },
    [user, orgSettings, logAudit]
  );

  return (
    <OperationsContext.Provider
      value={{
        disasters,
        requests,
        warehouses,
        inventory,
        vehicles,
        missions,
        agentLogs,
        notifications,
        auditLogs,
        orgSettings,
        loadingData,
        syncError,
        demoResetting,
        resetDemoData,
        logAudit,
        pushNotification,
        markNotificationRead,
        createDisaster,
        updateDisaster,
        createRequest,
        updateRequest,
        deleteRequest,
        createWarehouse,
        createInventoryItem,
        updateInventoryItem,
        deleteInventoryItem,
        createVehicle,
        updateVehicle,
        deleteVehicle,
        simulateVehicleStep,
        createMission,
        approveAndReserveMission,
        updateMissionStatus,
        saveAgentLogs,
        updateOrgSettings,
      }}
    >
      {children}
    </OperationsContext.Provider>
  );
}

export function useOperations() {
  const ctx = useContext(OperationsContext);
  if (!ctx) throw new Error('useOperations must be used inside OperationsProvider');
  return ctx;
}
