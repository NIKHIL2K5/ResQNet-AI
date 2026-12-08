import { PrismaClient, RoleName, SupplyCategory, RoadHazardStatus, SeverityLevel, VehicleStatus, DriverStatus, IncidentStatus, DataSourceType, KnowledgeCategory, IngestionStatus } from '@prisma/client';
import { createHash } from 'crypto';
import * as argon2 from 'argon2';
import { v4 as uuidv4 } from 'uuid';
import { aiServiceClient } from '../../integrations/ai-client';

export const DEMO_USERS = [
  {
    email: 'admin@resqnet.demo',
    fullName: 'Aarav Sharma (Super Admin)',
    role: RoleName.SUPER_ADMIN,
    phone: '+91-40-5550-0101',
  },
  {
    email: 'coordinator@resqnet.demo',
    fullName: 'Meera Reddy (Emergency Coordinator)',
    role: RoleName.EMERGENCY_COORDINATOR,
    phone: '+91-40-5550-0102',
  },
  {
    email: 'logistics@resqnet.demo',
    fullName: 'Vikram Rao (Logistics Manager)',
    role: RoleName.LOGISTICS_MANAGER,
    phone: '+91-40-5550-0103',
  },
  {
    email: 'warehouse@resqnet.demo',
    fullName: 'Priya Nair (Warehouse Manager)',
    role: RoleName.WAREHOUSE_MANAGER,
    phone: '+91-40-5550-0104',
  },
  {
    email: 'field@resqnet.demo',
    fullName: 'Karthik Varma (Field Operator)',
    role: RoleName.FIELD_OPERATOR,
    phone: '+91-40-5550-0105',
  },
  {
    email: 'viewer@resqnet.demo',
    fullName: 'Ananya Verma (Observer / Viewer)',
    role: RoleName.VIEWER,
    phone: '+91-40-5550-0106',
  },
];

export const ROLE_PERMISSIONS: Record<RoleName, string[]> = {
  [RoleName.SUPER_ADMIN]: ['*'],
  [RoleName.EMERGENCY_COORDINATOR]: [
    'incidents:read', 'incidents:write', 'assessments:run', 'workflows:run',
    'approvals:decide', 'plans:read', 'plans:write', 'routes:read',
    'deliveries:read', 'notifications:read', 'audit:read', 'demo:reset',
  ],
  [RoleName.LOGISTICS_MANAGER]: [
    'incidents:read', 'fleet:read', 'fleet:write', 'routes:read', 'routes:write',
    'plans:read', 'orders:read', 'orders:write', 'deliveries:read', 'deliveries:write',
    'warehouses:read', 'suppliers:read', 'suppliers:write', 'approvals:decide',
  ],
  [RoleName.WAREHOUSE_MANAGER]: [
    'incidents:read', 'warehouses:read', 'warehouses:write', 'inventory:read',
    'inventory:write', 'orders:read', 'suppliers:read',
  ],
  [RoleName.FIELD_OPERATOR]: [
    'incidents:read', 'incidents:write', 'deliveries:read', 'deliveries:write',
    'routes:read', 'fleet:read', 'road-hazards:write',
  ],
  [RoleName.VIEWER]: [
    'incidents:read', 'dashboard:read', 'plans:read', 'deliveries:read',
    'warehouses:read', 'fleet:read', 'routes:read', 'analytics:read',
  ],
};

/** Clearly labeled synthetic activity for a populated, repeatable demo workspace. */
const ADDITIONAL_DEMO_INCIDENTS = [
  {
    code: 'INC-SIM-HYD-2026-002', title: '[SIMULATED] Nampally transit waterlogging', disasterType: 'URBAN_FLOOD',
    status: IncidentStatus.ASSESSING, severity: SeverityLevel.HIGH, latitude: 17.385, longitude: 78.474,
    population: 460, observedHoursAgo: 0.3, weather: [28.1, 18.6, 22.4, 61],
    description: 'Synthetic operations exercise: temporary waterlogging near a major transit corridor. Field access and shelter capacity are being assessed.',
    zones: [{ code: 'ZONE-NAMPALLY', name: 'Nampally Transit Zone', latitude: 17.385, longitude: 78.474, population: 460, vulnerable: 92, severity: SeverityLevel.HIGH, urgency: 0.76, access: 0.58 }],
  },
  {
    code: 'INC-SIM-HYD-2026-003', title: '[SIMULATED] Secunderabad heat-health support', disasterType: 'HEATWAVE',
    status: IncidentStatus.ACTIVE_RESPONSE, severity: SeverityLevel.MODERATE, latitude: 17.4399, longitude: 78.4983,
    population: 720, observedHoursAgo: 1.1, weather: [39.2, 0, 13.8, 0],
    description: 'Synthetic heat-response exercise focused on hydration points, cooling access, and welfare checks for older residents.',
    zones: [{ code: 'ZONE-SECBAD', name: 'Secunderabad Central', latitude: 17.4399, longitude: 78.4983, population: 720, vulnerable: 180, severity: SeverityLevel.MODERATE, urgency: 0.63, access: 0.42 }],
  },
  {
    code: 'INC-SIM-HYD-2026-004', title: '[SIMULATED] Kukatpally apartment fire support', disasterType: 'URBAN_FIRE',
    status: IncidentStatus.CONFIRMED, severity: SeverityLevel.CRITICAL, latitude: 17.4933, longitude: 78.3996,
    population: 185, observedHoursAgo: 0.6, weather: [31.4, 0, 16.2, 0],
    description: 'Synthetic multi-agency exercise: temporary evacuation support and first-aid staging following a residential fire report.',
    zones: [{ code: 'ZONE-KUKATPALLY', name: 'Kukatpally Residential Block', latitude: 17.4933, longitude: 78.3996, population: 185, vulnerable: 47, severity: SeverityLevel.CRITICAL, urgency: 0.91, access: 0.34 }],
  },
  {
    code: 'INC-SIM-HYD-2026-005', title: '[SIMULATED] Musi south-bank access disruption', disasterType: 'URBAN_FLOOD',
    status: IncidentStatus.PLANNING, severity: SeverityLevel.HIGH, latitude: 17.366, longitude: 78.489,
    population: 540, observedHoursAgo: 1.8, weather: [27.6, 12.2, 19.1, 61],
    description: 'Synthetic flood exercise: restricted access along a low-lying south-bank road; alternate approach and supply staging are under review.',
    zones: [{ code: 'ZONE-MUSI-SOUTH', name: 'Musi South Bank', latitude: 17.366, longitude: 78.489, population: 540, vulnerable: 135, severity: SeverityLevel.HIGH, urgency: 0.82, access: 0.73 }],
  },
  {
    code: 'INC-SIM-HYD-2026-006', title: '[SIMULATED] Gachibowli storm shelter check', disasterType: 'SEVERE_STORM',
    status: IncidentStatus.REPORTED, severity: SeverityLevel.MODERATE, latitude: 17.4401, longitude: 78.3489,
    population: 310, observedHoursAgo: 0.1, weather: [27.9, 8.4, 31.5, 80],
    description: 'Synthetic severe-weather exercise: shelter readiness and debris access checks requested after a localized storm report.',
    zones: [{ code: 'ZONE-GACHIBOWLI', name: 'Gachibowli Low-Lying Blocks', latitude: 17.4401, longitude: 78.3489, population: 310, vulnerable: 62, severity: SeverityLevel.MODERATE, urgency: 0.57, access: 0.49 }],
  },
  {
    code: 'INC-SIM-HYD-2026-007', title: '[SIMULATED] Malkajgiri water supply interruption', disasterType: 'UTILITY_DISRUPTION',
    status: IncidentStatus.CONFIRMED, severity: SeverityLevel.HIGH, latitude: 17.4474, longitude: 78.5268,
    population: 980, observedHoursAgo: 2.4, weather: [29.3, 0, 11.4, 2],
    description: 'Synthetic utility-continuity exercise: temporary potable-water interruption with priority support for clinics and vulnerable households.',
    zones: [{ code: 'ZONE-MALKAJGIRI', name: 'Malkajgiri Service Area', latitude: 17.4474, longitude: 78.5268, population: 980, vulnerable: 225, severity: SeverityLevel.HIGH, urgency: 0.79, access: 0.38 }],
  },
] as const;

export async function seedAdditionalDemoIncidents(prisma: PrismaClient, coordinatorId?: string) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Synthetic demo data cannot be seeded into a production runtime');
  }
  const now = new Date();
  for (const item of ADDITIONAL_DEMO_INCIDENTS) {
    const createdAt = new Date(now.getTime() - item.observedHoursAgo * 60 * 60 * 1000);
    const incident = await prisma.incident.upsert({
      where: { code: item.code },
      update: {
        title: item.title, description: item.description, disasterType: item.disasterType,
        status: item.status, severity: item.severity, latitude: item.latitude, longitude: item.longitude,
        totalAffectedPopulation: item.population, dataSource: DataSourceType.SIMULATED,
        isSimulated: true, confirmedAt: item.status === IncidentStatus.REPORTED ? null : createdAt,
      },
      create: {
        code: item.code, title: item.title, description: item.description, disasterType: item.disasterType,
        status: item.status, severity: item.severity, latitude: item.latitude, longitude: item.longitude,
        geoJson: { type: 'Point', coordinates: [item.longitude, item.latitude] },
        totalAffectedPopulation: item.population, dataSource: DataSourceType.SIMULATED,
        isSimulated: true, confirmedAt: item.status === IncidentStatus.REPORTED ? null : createdAt,
        idempotencyKey: `seed-${item.code.toLowerCase()}`, reportedById: coordinatorId,
        createdAt,
      },
    });

    for (const zone of item.zones) {
      await prisma.affectedZone.upsert({
        where: { incidentId_code: { incidentId: incident.id, code: zone.code } },
        update: {
          name: zone.name, latitude: zone.latitude, longitude: zone.longitude,
          affectedPopulation: zone.population, vulnerableCount: zone.vulnerable,
          severity: zone.severity, urgencyScore: zone.urgency, accessVulnerability: zone.access,
          priorityScore: Math.min(0.99, (zone.urgency + zone.access) / 2 + (zone.severity === SeverityLevel.CRITICAL ? 0.1 : 0)),
          dataSource: DataSourceType.SIMULATED, isSimulated: true,
        },
        create: {
          incidentId: incident.id, code: zone.code, name: zone.name,
          latitude: zone.latitude, longitude: zone.longitude, radiusKm: 1.8,
          geoJson: { type: 'Circle', center: [zone.longitude, zone.latitude], radiusKm: 1.8 },
          affectedPopulation: zone.population, vulnerableCount: zone.vulnerable,
          severity: zone.severity, urgencyScore: zone.urgency, accessVulnerability: zone.access,
          priorityScore: Math.min(0.99, (zone.urgency + zone.access) / 2 + (zone.severity === SeverityLevel.CRITICAL ? 0.1 : 0)),
          dataSource: DataSourceType.SIMULATED, isSimulated: true,
        },
      });
    }

    // Keep one current synthetic observation per demo incident on repeatable seed runs.
    const existingWeather = await prisma.weatherObservation.findFirst({
      where: { incidentId: incident.id, source: 'demo-synthetic-weather', dataSource: DataSourceType.SIMULATED },
      select: { id: true },
    });
    const [temperatureC, precipitationMm, windSpeedKmh, weatherCode] = item.weather;
    const weatherData = {
      locationName: `${item.zones[0].name} (SIMULATED)`, latitude: item.latitude, longitude: item.longitude,
      temperatureC, precipitationMm, windSpeedKmh, weatherCode,
      forecastSummary: { note: 'Synthetic demonstration observation; not a live weather feed.', exercise: true },
      observedAt: createdAt, expiresAt: new Date(now.getTime() + 4 * 60 * 60 * 1000),
      isStale: false, source: 'demo-synthetic-weather', dataSource: DataSourceType.SIMULATED,
    };
    if (existingWeather) {
      await prisma.weatherObservation.update({ where: { id: existingWeather.id }, data: weatherData });
    } else {
      await prisma.weatherObservation.create({ data: { ...weatherData, incidentId: incident.id } });
    }
  }
  return { additionalIncidents: ADDITIONAL_DEMO_INCIDENTS.length };
}

export async function seedRoles(prisma: PrismaClient) {
  for (const roleName of Object.values(RoleName)) {
    await prisma.role.upsert({
      where: { name: roleName },
      update: { permissions: ROLE_PERMISSIONS[roleName] },
      create: {
        name: roleName,
        description: `${roleName.replace(/_/g, ' ')} operational role`,
        permissions: ROLE_PERMISSIONS[roleName],
      },
    });
  }
}

export async function seedDatabase(prisma: PrismaClient, options?: { resetDemoOnly?: boolean }) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Demo accounts and scenarios cannot be seeded into a production runtime');
  }
  // Demo data remains development-only; role setup is separately available to production bootstrap.
  await seedRoles(prisma);

  // 2. Seed Demo Users idempotently (password: ResQNet@Demo2026!)
  const demoPasswordHash = await argon2.hash('ResQNet@Demo2026!', {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  const roles = await prisma.role.findMany();
  const roleMap = new Map(roles.map((r) => [r.name, r.id]));

  for (const user of DEMO_USERS) {
    const roleId = roleMap.get(user.role);
    if (!roleId) continue;
    await prisma.user.upsert({
      where: { email: user.email },
      update: { fullName: user.fullName, roleId, isActive: true },
      create: {
        email: user.email,
        fullName: user.fullName,
        passwordHash: demoPasswordHash,
        phone: user.phone,
        roleId,
        isActive: true,
      },
    });
  }

  const coordinator = await prisma.user.findUnique({ where: { email: 'coordinator@resqnet.demo' } });

  // If resetting demo scenario, remove previous simulated transactional records cleanly
  if (options?.resetDemoOnly) {
    await prisma.deliveryEvent.deleteMany({});
    await prisma.delivery.deleteMany({});
    await prisma.orderItem.deleteMany({});
    await prisma.reliefOrder.deleteMany({});
    await prisma.inventoryReservation.deleteMany({});
    await prisma.approval.deleteMany({});
    await prisma.route.deleteMany({});
    await prisma.reliefPlan.deleteMany({});
    await prisma.agentExecution.deleteMany({});
    await prisma.agentWorkflow.deleteMany({});
    await prisma.assessment.deleteMany({});
    await prisma.weatherObservation.deleteMany({ where: { dataSource: DataSourceType.SIMULATED } });
    await prisma.affectedZone.deleteMany({ where: { isSimulated: true } });
    await prisma.incident.deleteMany({ where: { isSimulated: true } });
    await prisma.vehicle.deleteMany({ where: { isSimulated: true } });
    await prisma.driver.deleteMany({ where: { isSimulated: true } });
    await prisma.roadSegment.deleteMany({ where: { isSimulated: true } });
    await prisma.inventoryItem.deleteMany({});
    await prisma.warehouse.deleteMany({ where: { isSimulated: true } });
    await prisma.supplier.deleteMany({ where: { isSimulated: true } });
    await prisma.notification.deleteMany({});
  }

  // 3. Seed 3 Regional Warehouses in Hyderabad (Synthetic Demo Data)
  const warehousesData = [
    {
      code: 'WH-HYD-EAST',
      name: 'Nacharam Central Relief Depot (SIMULATED)',
      address: 'IDA Nacharam Industrial Corridor, Hyderabad',
      city: 'Hyderabad',
      latitude: 17.4326,
      longitude: 78.5542,
      isAvailable: true,
      capacityKg: 80000,
      dataSource: DataSourceType.SIMULATED,
      isSimulated: true,
    },
    {
      code: 'WH-HYD-SOUTH',
      name: 'Shamshabad Logistics Hub (SIMULATED)',
      address: 'Outer Ring Road Exit 14, Shamshabad, Hyderabad',
      city: 'Hyderabad',
      latitude: 17.2584,
      longitude: 78.4294,
      isAvailable: true,
      capacityKg: 120000,
      dataSource: DataSourceType.SIMULATED,
      isSimulated: true,
    },
    {
      code: 'WH-HYD-WEST',
      name: 'Balanagar Emergency Supply Store (SIMULATED)',
      address: 'Sanath Nagar - Balanagar Supply Zone, Hyderabad',
      city: 'Hyderabad',
      latitude: 17.4682,
      longitude: 78.4451,
      isAvailable: true,
      capacityKg: 65000,
      dataSource: DataSourceType.SIMULATED,
      isSimulated: true,
    },
  ];

  const warehouses: Record<string, string> = {};
  for (const wh of warehousesData) {
    const record = await prisma.warehouse.upsert({
      where: { code: wh.code },
      update: wh,
      create: wh,
    });
    warehouses[wh.code] = record.id;
  }

  // 4. Seed Synthetic Inventory across the 3 Warehouses
  const futureExpiry = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000);
  const nearExpiry = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const expiredDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);

  const inventorySeed = [
    // WH-HYD-EAST
    { warehouseCode: 'WH-HYD-EAST', sku: 'WTR-20L', name: 'Potable Drinking Water (1L Bottles)', category: SupplyCategory.DRINKING_WATER, unit: 'liters', unitWeightKg: 1.0, quantityOnHand: 4500, minThreshold: 500, expiresAt: futureExpiry, batchNumber: 'B-E-001', isExpired: false },
    { warehouseCode: 'WH-HYD-EAST', sku: 'FOOD-PKT', name: 'Ready-to-Eat Relief Food Packets', category: SupplyCategory.FOOD_PACKETS, unit: 'packets', unitWeightKg: 0.8, quantityOnHand: 2800, minThreshold: 300, expiresAt: nearExpiry, batchNumber: 'B-E-002', isExpired: false },
    { warehouseCode: 'WH-HYD-EAST', sku: 'MED-KIT', name: 'Trauma & Waterborne Medical Kits', category: SupplyCategory.MEDICAL_KITS, unit: 'kits', unitWeightKg: 2.5, quantityOnHand: 350, minThreshold: 50, expiresAt: futureExpiry, batchNumber: 'B-E-003', isExpired: false },
    { warehouseCode: 'WH-HYD-EAST', sku: 'FA-BOX', name: 'Standard First-Aid Supplies', category: SupplyCategory.FIRST_AID, unit: 'boxes', unitWeightKg: 1.2, quantityOnHand: 520, minThreshold: 80, expiresAt: futureExpiry, batchNumber: 'B-E-004', isExpired: false },
    { warehouseCode: 'WH-HYD-EAST', sku: 'EMG-KIT', name: 'Emergency Shelter & Torch Kits', category: SupplyCategory.EMERGENCY_KITS, unit: 'kits', unitWeightKg: 3.5, quantityOnHand: 400, minThreshold: 50, expiresAt: null, batchNumber: 'B-E-005', isExpired: false },
    // Expired batch (must be excluded by deterministic allocation engine!)
    { warehouseCode: 'WH-HYD-EAST', sku: 'FOOD-PKT', name: 'Expired Legacy Food Ration Batch', category: SupplyCategory.FOOD_PACKETS, unit: 'packets', unitWeightKg: 0.8, quantityOnHand: 500, minThreshold: 0, expiresAt: expiredDate, batchNumber: 'B-E-EXP', isExpired: true },

    // WH-HYD-SOUTH
    { warehouseCode: 'WH-HYD-SOUTH', sku: 'WTR-20L', name: 'Potable Drinking Water (1L Bottles)', category: SupplyCategory.DRINKING_WATER, unit: 'liters', unitWeightKg: 1.0, quantityOnHand: 6000, minThreshold: 500, expiresAt: futureExpiry, batchNumber: 'B-S-001', isExpired: false },
    { warehouseCode: 'WH-HYD-SOUTH', sku: 'FOOD-PKT', name: 'Ready-to-Eat Relief Food Packets', category: SupplyCategory.FOOD_PACKETS, unit: 'packets', unitWeightKg: 0.8, quantityOnHand: 3200, minThreshold: 300, expiresAt: futureExpiry, batchNumber: 'B-S-002', isExpired: false },
    { warehouseCode: 'WH-HYD-SOUTH', sku: 'MED-KIT', name: 'Trauma & Waterborne Medical Kits', category: SupplyCategory.MEDICAL_KITS, unit: 'kits', unitWeightKg: 2.5, quantityOnHand: 420, minThreshold: 50, expiresAt: futureExpiry, batchNumber: 'B-S-003', isExpired: false },
    { warehouseCode: 'WH-HYD-SOUTH', sku: 'FA-BOX', name: 'Standard First-Aid Supplies', category: SupplyCategory.FIRST_AID, unit: 'boxes', unitWeightKg: 1.2, quantityOnHand: 600, minThreshold: 80, expiresAt: futureExpiry, batchNumber: 'B-S-004', isExpired: false },
    { warehouseCode: 'WH-HYD-SOUTH', sku: 'EMG-KIT', name: 'Emergency Shelter & Torch Kits', category: SupplyCategory.EMERGENCY_KITS, unit: 'kits', unitWeightKg: 3.5, quantityOnHand: 550, minThreshold: 50, expiresAt: null, batchNumber: 'B-S-005', isExpired: false },

    // WH-HYD-WEST
    { warehouseCode: 'WH-HYD-WEST', sku: 'WTR-20L', name: 'Potable Drinking Water (1L Bottles)', category: SupplyCategory.DRINKING_WATER, unit: 'liters', unitWeightKg: 1.0, quantityOnHand: 2500, minThreshold: 500, expiresAt: futureExpiry, batchNumber: 'B-W-001', isExpired: false },
    { warehouseCode: 'WH-HYD-WEST', sku: 'FOOD-PKT', name: 'Ready-to-Eat Relief Food Packets', category: SupplyCategory.FOOD_PACKETS, unit: 'packets', unitWeightKg: 0.8, quantityOnHand: 1800, minThreshold: 300, expiresAt: futureExpiry, batchNumber: 'B-W-002', isExpired: false },
    { warehouseCode: 'WH-HYD-WEST', sku: 'MED-KIT', name: 'Trauma & Waterborne Medical Kits', category: SupplyCategory.MEDICAL_KITS, unit: 'kits', unitWeightKg: 2.5, quantityOnHand: 180, minThreshold: 50, expiresAt: futureExpiry, batchNumber: 'B-W-003', isExpired: false },
    { warehouseCode: 'WH-HYD-WEST', sku: 'FA-BOX', name: 'Standard First-Aid Supplies', category: SupplyCategory.FIRST_AID, unit: 'boxes', unitWeightKg: 1.2, quantityOnHand: 300, minThreshold: 80, expiresAt: futureExpiry, batchNumber: 'B-W-004', isExpired: false },
    { warehouseCode: 'WH-HYD-WEST', sku: 'EMG-KIT', name: 'Emergency Shelter & Torch Kits', category: SupplyCategory.EMERGENCY_KITS, unit: 'kits', unitWeightKg: 3.5, quantityOnHand: 220, minThreshold: 50, expiresAt: null, batchNumber: 'B-W-005', isExpired: false },
  ];

  for (const item of inventorySeed) {
    const warehouseId = warehouses[item.warehouseCode];
    await prisma.inventoryItem.upsert({
      where: {
        warehouseId_sku_batchNumber: {
          warehouseId,
          sku: item.sku,
          batchNumber: item.batchNumber,
        },
      },
      update: {
        quantityOnHand: item.quantityOnHand,
        quantityReserved: 0,
        isExpired: item.isExpired,
        expiresAt: item.expiresAt,
      },
      create: {
        warehouseId,
        sku: item.sku,
        name: item.name,
        category: item.category,
        unit: item.unit,
        unitWeightKg: item.unitWeightKg,
        quantityOnHand: item.quantityOnHand,
        quantityReserved: 0,
        minThreshold: item.minThreshold,
        expiresAt: item.expiresAt,
        batchNumber: item.batchNumber,
        isExpired: item.isExpired,
      },
    });
  }

  // 5. Seed Suppliers
  const suppliersSeed = [
    {
      code: 'SUP-HYD-01',
      name: 'Deccan Aqua & Hydration Relief Corp (SIMULATED)',
      contactName: 'Ramesh Babu',
      contactPhone: '+91-40-5551-1001',
      contactEmail: 'dispatch@deccanaqua.demo',
      latitude: 17.4065,
      longitude: 78.4772,
      categories: [SupplyCategory.DRINKING_WATER],
      leadTimeHours: 4,
      isSimulated: true,
    },
    {
      code: 'SUP-HYD-02',
      name: 'Telangana MedSupply Consortium (SIMULATED)',
      contactName: 'Dr. Kavitha Rao',
      contactPhone: '+91-40-5551-1002',
      contactEmail: 'emergency@tsmed.demo',
      latitude: 17.385,
      longitude: 78.4867,
      categories: [SupplyCategory.MEDICAL_KITS, SupplyCategory.FIRST_AID],
      leadTimeHours: 6,
      isSimulated: true,
    },
    {
      code: 'SUP-HYD-03',
      name: 'South India Dry Rations & Shelter Co (SIMULATED)',
      contactName: 'Suresh Menon',
      contactPhone: '+91-40-5551-1003',
      contactEmail: 'logistics@sidryrations.demo',
      latitude: 17.3616,
      longitude: 78.5245,
      categories: [SupplyCategory.FOOD_PACKETS, SupplyCategory.EMERGENCY_KITS],
      leadTimeHours: 8,
      isSimulated: true,
    },
  ];

  for (const sup of suppliersSeed) {
    await prisma.supplier.upsert({
      where: { code: sup.code },
      update: sup,
      create: sup,
    });
  }

  // 6. Seed 5 Drivers & 5 Vehicles
  const driversSeed = [
    { employeeCode: 'DRV-101', fullName: 'Raju Goud', phone: '+91-90000-00101', licenseNumber: 'TS09-DEMO-101', status: DriverStatus.AVAILABLE, isSimulated: true },
    { employeeCode: 'DRV-102', fullName: 'Imran Khan', phone: '+91-90000-00102', licenseNumber: 'TS09-DEMO-102', status: DriverStatus.AVAILABLE, isSimulated: true },
    { employeeCode: 'DRV-103', fullName: 'Venkatesh Reddy', phone: '+91-90000-00103', licenseNumber: 'TS09-DEMO-103', status: DriverStatus.AVAILABLE, isSimulated: true },
    { employeeCode: 'DRV-104', fullName: 'Srinivas Chary', phone: '+91-90000-00104', licenseNumber: 'TS09-DEMO-104', status: DriverStatus.AVAILABLE, isSimulated: true },
    { employeeCode: 'DRV-105', fullName: 'Prakash Naik', phone: '+91-90000-00105', licenseNumber: 'TS09-DEMO-105', status: DriverStatus.AVAILABLE, isSimulated: true },
  ];

  const driversMap: Record<string, string> = {};
  for (const drv of driversSeed) {
    const rec = await prisma.driver.upsert({
      where: { employeeCode: drv.employeeCode },
      update: drv,
      create: drv,
    });
    driversMap[drv.employeeCode] = rec.id;
  }

  const vehiclesSeed = [
    {
      registrationNo: 'TS-09-RESQ-01',
      name: 'High-Clearance Flood Truck Alpha (SIMULATED)',
      vehicleType: 'HEAVY_TRUCK_4X4',
      maxWeightKg: 6000,
      maxVolumeM3: 28,
      warehouseId: warehouses['WH-HYD-EAST'],
      assignedDriverId: driversMap['DRV-101'],
      status: VehicleStatus.AVAILABLE,
      currentLatitude: 17.4326,
      currentLongitude: 78.5542,
      lastGpsUpdateAt: new Date(),
      waterFordingCapable: true,
      isSimulated: true,
    },
    {
      registrationNo: 'TS-09-RESQ-02',
      name: 'Medium Relief Carrier Bravo (SIMULATED)',
      vehicleType: 'MEDIUM_BOX_TRUCK',
      maxWeightKg: 4000,
      maxVolumeM3: 18,
      warehouseId: warehouses['WH-HYD-EAST'],
      assignedDriverId: driversMap['DRV-102'],
      status: VehicleStatus.AVAILABLE,
      currentLatitude: 17.4331,
      currentLongitude: 78.5535,
      lastGpsUpdateAt: new Date(),
      waterFordingCapable: false,
      isSimulated: true,
    },
    {
      registrationNo: 'TS-09-RESQ-03',
      name: 'Heavy Logistics Carrier Charlie (SIMULATED)',
      vehicleType: 'HEAVY_TRUCK_4X4',
      maxWeightKg: 7500,
      maxVolumeM3: 32,
      warehouseId: warehouses['WH-HYD-SOUTH'],
      assignedDriverId: driversMap['DRV-103'],
      status: VehicleStatus.AVAILABLE,
      currentLatitude: 17.2584,
      currentLongitude: 78.4294,
      lastGpsUpdateAt: new Date(),
      waterFordingCapable: true,
      isSimulated: true,
    },
    {
      registrationNo: 'TS-09-RESQ-04',
      name: 'Rapid Medical Van Delta (SIMULATED)',
      vehicleType: 'MEDICAL_VAN',
      maxWeightKg: 2000,
      maxVolumeM3: 10,
      warehouseId: warehouses['WH-HYD-SOUTH'],
      assignedDriverId: driversMap['DRV-104'],
      status: VehicleStatus.AVAILABLE,
      currentLatitude: 17.2591,
      currentLongitude: 78.4301,
      lastGpsUpdateAt: new Date(),
      waterFordingCapable: false,
      isSimulated: true,
    },
    {
      registrationNo: 'TS-09-RESQ-05',
      name: 'Utility Supply Pickup Echo (SIMULATED)',
      vehicleType: 'UTILITY_4X4',
      maxWeightKg: 2500,
      maxVolumeM3: 12,
      warehouseId: warehouses['WH-HYD-WEST'],
      assignedDriverId: driversMap['DRV-105'],
      status: VehicleStatus.AVAILABLE,
      currentLatitude: 17.4682,
      currentLongitude: 78.4451,
      lastGpsUpdateAt: new Date(),
      waterFordingCapable: true,
      isSimulated: true,
    },
  ];

  for (const veh of vehiclesSeed) {
    await prisma.vehicle.upsert({
      where: { registrationNo: veh.registrationNo },
      update: veh,
      create: veh,
    });
  }

  // 7. Seed Synthetic Road Hazards in Hyderabad
  const now = new Date();
  const sixHoursLater = new Date(now.getTime() + 6 * 60 * 60 * 1000);
  const roadSegmentsSeed = [
    {
      code: 'RD-HYD-MOOSI-BRG',
      name: 'Moosi River Crossing - Amberpet Causeway (SIMULATED HAZARD)',
      hazardStatus: RoadHazardStatus.FLOODED,
      severity: SeverityLevel.CRITICAL,
      startLatitude: 17.3912,
      startLongitude: 78.5186,
      endLatitude: 17.3965,
      endLongitude: 78.5262,
      geometryGeoJson: {
        type: 'LineString',
        coordinates: [
          [78.5186, 17.3912],
          [78.5224, 17.3939],
          [78.5262, 17.3965],
        ],
      },
      source: 'SIMULATED_FIELD_REPORT',
      verificationStatus: 'VERIFIED_SIMULATED',
      observedAt: now,
      expiresAt: sixHoursLater,
      notes: 'Synthetic floodwater submergence (>1.2m). Blocked for standard & non-wading vehicles.',
      isSimulated: true,
    },
    {
      code: 'RD-HYD-UPPAL-SUB',
      name: 'Uppal Ring Road Underpass (SIMULATED HAZARD)',
      hazardStatus: RoadHazardStatus.BLOCKED,
      severity: SeverityLevel.HIGH,
      startLatitude: 17.4021,
      startLongitude: 78.5568,
      endLatitude: 17.4058,
      endLongitude: 78.5609,
      geometryGeoJson: {
        type: 'LineString',
        coordinates: [
          [78.5568, 17.4021],
          [78.5609, 17.4058],
        ],
      },
      source: 'SIMULATED_TRAFFIC_FEED',
      verificationStatus: 'VERIFIED_SIMULATED',
      observedAt: now,
      expiresAt: sixHoursLater,
      notes: 'Synthetic waterlogging & fallen tree debris blocking underpass.',
      isSimulated: true,
    },
    {
      code: 'RD-HYD-LBN-DIV',
      name: 'LB Nagar - Dilsukhnagar Flyover Approach (SIMULATED HAZARD)',
      hazardStatus: RoadHazardStatus.RESTRICTED,
      severity: SeverityLevel.MODERATE,
      startLatitude: 17.3562,
      startLongitude: 78.5441,
      endLatitude: 17.3628,
      endLongitude: 78.5324,
      geometryGeoJson: {
        type: 'LineString',
        coordinates: [
          [78.5441, 17.3562],
          [78.5324, 17.3628],
        ],
      },
      source: 'SIMULATED_TRAFFIC_FEED',
      verificationStatus: 'VERIFIED_SIMULATED',
      observedAt: now,
      expiresAt: sixHoursLater,
      notes: 'Single-lane emergency restriction; heavy trucks proceed with caution.',
      isSimulated: true,
    },
    {
      code: 'RD-HYD-ORR-BYPASS',
      name: 'Outer Ring Road Corridor (Uppal-LB Nagar Bypass) (SIMULATED)',
      hazardStatus: RoadHazardStatus.VERIFIED_OPEN,
      severity: SeverityLevel.LOW,
      startLatitude: 17.3457,
      startLongitude: 78.5522,
      endLatitude: 17.4062,
      endLongitude: 78.5891,
      geometryGeoJson: {
        type: 'LineString',
        coordinates: [
          [78.5522, 17.3457],
          [78.5850, 17.3750],
          [78.5891, 17.4062],
        ],
      },
      source: 'SIMULATED_HIGHWAY_PATROL',
      verificationStatus: 'VERIFIED_SIMULATED',
      observedAt: now,
      expiresAt: sixHoursLater,
      notes: 'Elevated corridor clear for emergency relief convoys.',
      isSimulated: true,
    },
  ];

  for (const seg of roadSegmentsSeed) {
    await prisma.roadSegment.upsert({
      where: { code: seg.code },
      update: seg,
      create: seg,
    });
  }

  // 8. Seed Simulated Hyderabad Flood Incident + 3 Affected Zones (2,000 total affected people)
  const incident = await prisma.incident.upsert({
    where: { code: 'INC-SIM-HYD-2026-001' },
    update: {
      status: IncidentStatus.CONFIRMED,
      severity: SeverityLevel.CRITICAL,
      totalAffectedPopulation: 2000,
    },
    create: {
      code: 'INC-SIM-HYD-2026-001',
      title: '[SIMULATED] Hyderabad Urban Flash Flood & Supply Disruption Scenario',
      description:
        'SIMULATED DEMONSTRATION SCENARIO (Not verified real-world disaster data): Intense synthetic monsoon runoff affecting low-lying corridors across Uppal, LB Nagar, and Musheerabad (2,000 synthetic affected residents).',
      disasterType: 'URBAN_FLOOD',
      status: IncidentStatus.CONFIRMED,
      severity: SeverityLevel.CRITICAL,
      latitude: 17.385,
      longitude: 78.528,
      geoJson: {
        type: 'Point',
        coordinates: [78.528, 17.385],
      },
      totalAffectedPopulation: 2000,
      dataSource: DataSourceType.SIMULATED,
      isSimulated: true,
      confirmedAt: now,
      idempotencyKey: 'seed-incident-hyd-2026-001',
      reportedById: coordinator?.id,
    },
  });

  const zonesSeed = [
    {
      code: 'ZONE-UPPAL',
      name: 'Uppal (SIMULATED)',
      latitude: 17.4018,
      longitude: 78.5602,
      radiusKm: 2.8,
      affectedPopulation: 850,
      vulnerableCount: 210,
      severity: SeverityLevel.CRITICAL,
      urgencyScore: 0.92,
      accessVulnerability: 0.85,
      priorityScore: 0.89,
      dataSource: DataSourceType.SIMULATED,
      isSimulated: true,
    },
    {
      code: 'ZONE-LB-NAGAR',
      name: 'LB Nagar (SIMULATED)',
      latitude: 17.3457,
      longitude: 78.5522,
      radiusKm: 2.5,
      affectedPopulation: 700,
      vulnerableCount: 165,
      severity: SeverityLevel.HIGH,
      urgencyScore: 0.80,
      accessVulnerability: 0.70,
      priorityScore: 0.76,
      dataSource: DataSourceType.SIMULATED,
      isSimulated: true,
    },
    {
      code: 'ZONE-MUSHEERABAD',
      name: 'Musheerabad (SIMULATED)',
      latitude: 17.4192,
      longitude: 78.5015,
      radiusKm: 2.2,
      affectedPopulation: 450,
      vulnerableCount: 120,
      severity: SeverityLevel.MODERATE,
      urgencyScore: 0.68,
      accessVulnerability: 0.62,
      priorityScore: 0.65,
      dataSource: DataSourceType.SIMULATED,
      isSimulated: true,
    },
  ];

  for (const z of zonesSeed) {
    await prisma.affectedZone.upsert({
      where: { incidentId_code: { incidentId: incident.id, code: z.code } },
      update: z,
      create: {
        ...z,
        incidentId: incident.id,
        geoJson: {
          type: 'Circle',
          center: [z.longitude, z.latitude],
          radiusKm: z.radiusKm,
        },
      },
    });
  }

  // 9. Seed Initial Synthetic Weather Observation (distinct from live Open-Meteo)
  await prisma.weatherObservation.create({
    data: {
      incidentId: incident.id,
      locationName: 'Hyderabad East Basin (SIMULATED)',
      latitude: 17.385,
      longitude: 78.528,
      temperatureC: 26.4,
      precipitationMm: 48.2,
      windSpeedKmh: 34.5,
      weatherCode: 95,
      forecastSummary: {
        note: 'SIMULATED weather feed for demonstrator scenario only',
        rainfallAlert: 'HEAVY_SIMULATED_RAIN',
      },
      observedAt: now,
      expiresAt: sixHoursLater,
      isStale: false,
      source: 'simulated-weather-generator',
      dataSource: DataSourceType.SIMULATED,
    },
  });

  const additionalDemoData = await seedAdditionalDemoIncidents(prisma, coordinator?.id);

  await prisma.auditLog.create({
    data: {
      actorId: coordinator?.id,
      actorRole: RoleName.EMERGENCY_COORDINATOR,
      action: 'DEMO_SCENARIO_SEEDED',
      resourceType: 'Incident',
      resourceId: incident.id,
      afterState: {
        incidentCode: incident.code,
        zones: ['Uppal', 'LB Nagar', 'Musheerabad'],
        totalAffectedPopulation: 2000,
        isSimulated: true,
      },
      metadata: {
        disclaimer: 'Synthetic Hyderabad flood scenario for demonstrator evaluation only',
      },
    },
  });

  // 10. Seed Starter Knowledge Base SOP Documents (idempotent, real embeddings when AI service reachable)
  const starterDocs = [
    {
      code: 'NDMA-FLD-SOP-01',
      title: 'Urban Flood Response & Shelter Triage Manual (Hyderabad Basin)',
      fileName: 'urban-flood-response-sop.txt',
      source: 'NDMA Urban Flood Management Guidelines',
      category: KnowledgeCategory.FLOOD_RESPONSE,
      disasterType: 'FLOOD',
      geographicRegion: 'Hyderabad',
      accessScope: [
        RoleName.SUPER_ADMIN,
        RoleName.EMERGENCY_COORDINATOR,
        RoleName.LOGISTICS_MANAGER,
        RoleName.WAREHOUSE_MANAGER,
        RoleName.FIELD_OPERATOR,
        RoleName.VIEWER,
      ],
      content: `Section 1: Urban Flood Thresholds and Immediate Incident Verification
When hourly precipitation exceeds 35 mm/hr or cumulative 6-hour rainfall surpasses 60 mm in low-lying riverine corridors such as the Musi River Basin (Amberpet, Uppal, LB Nagar, Musheerabad), emergency coordinators must verify ground waterlogging reports before elevating severity to CRITICAL. Meteorological rainfall forecasts alone must never replace verified field depth telemetry.

Section 2: Priority Population & Vulnerable Group Triage
Evacuation and relief staging must prioritize high-access-vulnerability zones containing elderly care centers, infants, dialysis patients, and ground-floor informal settlements. Relief camps require elevated dry flooring above 1.2 meters from local flood crest and minimum 3.5 square meters covered shelter space per person.

Section 3: Multi-Agency Human-in-the-Loop Governance
AI-assisted relief plans are advisory only. Every allocation, warehouse stock reservation, and convoy dispatch requires explicit human approval by an authorized Emergency Coordinator after checking current non-expired inventory and live road hazard closures.`,
    },
    {
      code: 'SPHERE-FW-SOP-02',
      title: 'Sphere Humanitarian Food, Potable Water & Medical Allocation SOP',
      fileName: 'sphere-food-water-medical-sop.txt',
      source: 'Sphere Handbook & Emergency Relief Standards',
      category: KnowledgeCategory.FOOD_WATER_DISTRIBUTION,
      disasterType: 'GENERAL',
      geographicRegion: 'ALL',
      accessScope: [
        RoleName.SUPER_ADMIN,
        RoleName.EMERGENCY_COORDINATOR,
        RoleName.LOGISTICS_MANAGER,
        RoleName.WAREHOUSE_MANAGER,
        RoleName.FIELD_OPERATOR,
        RoleName.VIEWER,
      ],
      content: `Section 1: Minimum Potable Water Standards
Survival minimum drinking water allocation is 3 liters per person per day, expanding to 15 liters per person per day when basic hygiene and cooking needs are included. Chlorinated water pouches or ORS-paired safe containers must be dispatched first during flood contamination events where municipal pipelines face sewage ingress.

Section 2: Emergency Food Rations & Medical Kits
Standard 72-hour emergency dry ration kits provide 2,100 kcal per person per day with ready-to-eat staples requiring zero cooking fuel. Trauma, waterborne illness (ORS + broad-spectrum oral rehydration), and Chronic Disease Continuity Packs (insulin, antihypertensives) require 15% surge buffer on top of baseline demographic headcount.

Section 3: Evidence & Uncertainty Disclosure
If field headcounts or demographic splits are unverified, resource planners must flag explicit assumptions, keep safety margins transparent, and avoid fabricating exact trauma counts not recorded in the operational incident database.`,
    },
    {
      code: 'RESQ-WH-SOP-03',
      title: 'Humanitarian Warehouse FEFO Inventory, Expiry & Reservation SOP',
      fileName: 'warehouse-fefo-logistics-sop.txt',
      source: 'ResQNet Central Logistics & Warehouse Operations',
      category: KnowledgeCategory.WAREHOUSE_LOGISTICS,
      disasterType: 'GENERAL',
      geographicRegion: 'ALL',
      accessScope: [
        RoleName.SUPER_ADMIN,
        RoleName.EMERGENCY_COORDINATOR,
        RoleName.LOGISTICS_MANAGER,
        RoleName.WAREHOUSE_MANAGER,
      ],
      content: `Section 1: Strictly Exclude Expired Stock and Compute Net Available Stock
Warehouse systems must exclude any batch marked expired or whose expiration timestamp has passed prior to dispatch calculation. Allocatable stock is strictly quantityOnHand minus quantityReserved from live PostgreSQL records.

Section 2: FEFO Dispatch Discipline & Cold-Chain Handling
First-Expired, First-Out (FEFO) batch selection governs potable water, ORS, medical kits, and ready-to-eat rations. Medical temperature-sensitive packs must be loaded last into insulated medical vans and kept under 8 degrees Celsius with transit duration under 4 hours.

Section 3: Pre-Dispatch Reservation Locks
Inventory reservations take effect only after an Emergency Coordinator or authorized officer approves a Relief Plan. Draft or AI-generated plans must never decrement warehouse balances prematurely.`,
    },
    {
      code: 'RESQ-RD-SOP-04',
      title: 'Emergency Convoy Routing, Flooded Causeway & Fleet Safety SOP',
      fileName: 'road-hazard-convoy-safety-sop.txt',
      source: 'National Disaster Transport & Convoy Safety Protocol',
      category: KnowledgeCategory.ROAD_SAFETY,
      disasterType: 'FLOOD',
      geographicRegion: 'ALL',
      accessScope: [
        RoleName.SUPER_ADMIN,
        RoleName.EMERGENCY_COORDINATOR,
        RoleName.LOGISTICS_MANAGER,
        RoleName.FIELD_OPERATOR,
      ],
      content: `Section 1: Flooded Causeways & Bridge Restrictions
Any road segment or low-level causeway marked BLOCKED or UNSAFE must be excluded from all emergency convoy routing. Segments flagged FLOODED may only be traversed after field verification confirms standing water below 35 cm and ONLY by water-fording-capable 4x4 heavy trucks; standard medical vans and box trucks must take dry detours.

Section 2: Vehicle Payload & Staged Delivery Prioritization
Gross cargo payload must not exceed 90% of vehicle rated maxWeightKg on rain-slicked detours. Critical medical and potable water convoys hold highest dispatch precedence when arterial choke points force convoy windowing.`,
    },
    {
      code: 'RESQ-INCIDENT-TRIAGE-05',
      title: 'ResQNet Incident Intake, Verification & Escalation SOP',
      fileName: 'incident-intake-verification-sop.txt',
      source: 'ResQNet Operations Demonstrator',
      category: KnowledgeCategory.EMERGENCY_SOP,
      disasterType: 'GENERAL',
      geographicRegion: 'ALL',
      accessScope: [RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR, RoleName.LOGISTICS_MANAGER, RoleName.FIELD_OPERATOR, RoleName.VIEWER],
      content: `Section 1: Incident Intake and Source Verification
Record report source, observation time, location, affected population estimate, and confidence. Keep reported facts separate from estimates and AI summaries. Flag conflicting, stale, or unverified reports for human review before changing severity.

Section 2: Triage and Escalation
Prioritize immediate threats to life, access constraints, vulnerable groups, and time-sensitive needs. Escalate rapidly changing conditions to the authorized Emergency Coordinator. Assessments are advisory and do not replace incident command.

Section 3: Audit Trail
Record material status changes, the operator responsible, evidence reviewed, and unresolved information. Preserve updates so responders can distinguish current facts from earlier estimates.`,
    },
    {
      code: 'RESQ-CYCLONE-READINESS-06',
      title: 'ResQNet Severe Weather & Cyclone Readiness SOP',
      fileName: 'severe-weather-cyclone-readiness-sop.txt',
      source: 'ResQNet Operations Demonstrator',
      category: KnowledgeCategory.CYCLONE_RESPONSE,
      disasterType: 'CYCLONE',
      geographicRegion: 'ALL',
      accessScope: [RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR, RoleName.LOGISTICS_MANAGER, RoleName.FIELD_OPERATOR, RoleName.VIEWER],
      content: `Section 1: Monitor and Verify Warnings
Use current bulletins from responsible meteorological and disaster management authorities. Record source, issue time, affected area, and update time. Do not infer evacuation orders from a forecast; follow local authority direction.

Section 2: Readiness Actions
Confirm contact lists, shelter status, accessible transport, backup communications, medical continuity needs, and safe warehouse access. Keep routes and staging locations subject to current wind, flood, and debris assessments.

Section 3: Response and Re-entry
Account for deployed personnel and report access failures. Do not direct teams into damaged structures, floodwater, or unsafe roads. Re-entry requires clearance from the competent authority and a documented field safety check.`,
    },
    {
      code: 'RESQ-EARTHQUAKE-SAFETY-07',
      title: 'ResQNet Earthquake Safety, Search & Relief Coordination SOP',
      fileName: 'earthquake-safety-coordination-sop.txt',
      source: 'ResQNet Operations Demonstrator',
      category: KnowledgeCategory.EARTHQUAKE_RESPONSE,
      disasterType: 'EARTHQUAKE',
      geographicRegion: 'ALL',
      accessScope: [RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR, RoleName.LOGISTICS_MANAGER, RoleName.FIELD_OPERATOR, RoleName.VIEWER],
      content: `Section 1: Immediate Safety
Move away from visibly damaged structures and hazards when safe. Report fires, gas leaks, downed power lines, blocked roads, and suspected structural damage to incident command. Only trained and authorized responders should enter hazardous areas.

Section 2: Rescue and Medical Coordination
Coordinate rescue, medical care, and accessible transport through incident command. Capture location, time, source, urgency, and status. Do not publish unverified casualty counts or send untrained personnel into collapse zones.

Section 3: Relief Distribution
Use verified needs and safe access information to stage supplies. Record deliveries and unmet needs. All plans remain advisory until approved by an authorized human coordinator.`,
    },
    {
      code: 'RESQ-COMMS-GOVERNANCE-08',
      title: 'ResQNet Emergency Communications & Public Warning SOP',
      fileName: 'emergency-communications-governance-sop.txt',
      source: 'ResQNet Operations Demonstrator',
      category: KnowledgeCategory.DISASTER_GUIDELINE,
      disasterType: 'GENERAL',
      geographicRegion: 'ALL',
      accessScope: [RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR, RoleName.LOGISTICS_MANAGER, RoleName.FIELD_OPERATOR, RoleName.VIEWER],
      content: `Section 1: Approved Messages
Only designated officials may issue public warnings or evacuation instructions. Messages must identify the issuing authority, affected location, issue time, protective action, and update channel. AI-generated text is a draft and requires human approval before distribution.

Section 2: Accuracy and Accessibility
Use plain language and accessible formats. Distinguish confirmed information from reports, estimates, and unknowns. Do not disclose personal information or circulate unverified casualty details. Correct material errors through the original channels.

Section 3: Coordination and Records
Coordinate with incident command and relevant agencies. Preserve approved text, approver, timestamp, channels, and corrections in the audit trail.`,
    },
    {
      code: 'RESQ-MEDICAL-COLDCHAIN-09',
      title: 'ResQNet Medical Supply Handling & Cold-Chain SOP',
      fileName: 'medical-supply-cold-chain-sop.txt',
      source: 'ResQNet Operations Demonstrator',
      category: KnowledgeCategory.MEDICAL_SUPPLY,
      disasterType: 'GENERAL',
      geographicRegion: 'ALL',
      accessScope: [RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR, RoleName.LOGISTICS_MANAGER, RoleName.WAREHOUSE_MANAGER, RoleName.FIELD_OPERATOR],
      content: `Section 1: Stock Eligibility and Traceability
Check item identity, packaging, expiry, lot details, and storage requirements before allocation. Exclude expired, damaged, recalled, or temperature-excursion stock pending review by an authorized officer. Record the source and disposition.

Section 2: Temperature-Sensitive Items
Follow product labels and applicable health authority requirements. Use qualified monitoring equipment and record handoff temperatures where required. Quarantine unexplained temperature excursions; do not assume affected stock remains usable.

Section 3: Dispatch and Receipt
Prioritize requests using verified needs and qualified human review. Maintain chain-of-custody records through receipt. This SOP does not replace product instructions or clinical judgment.`,
    },
  ];

  let indexedKnowledgeCount = 0;
  for (const docSpec of starterDocs) {
    const existingDoc = await prisma.knowledgeDocument.findUnique({ where: { code: docSpec.code } });
    if (existingDoc && existingDoc.ingestionStatus === IngestionStatus.INDEXED) {
      indexedKnowledgeCount += 1;
      continue;
    }

    const buf = Buffer.from(docSpec.content, 'utf8');
    const checksumSha256 = createHash('sha256').update(buf).digest('hex');
    const docRecord =
      existingDoc ??
      (await prisma.knowledgeDocument.create({
        data: {
          code: docSpec.code,
          title: docSpec.title,
          fileName: docSpec.fileName,
          mimeType: 'text/plain',
          fileSizeBytes: buf.byteLength,
          checksumSha256,
          source: docSpec.source,
          category: docSpec.category,
          disasterType: docSpec.disasterType,
          geographicRegion: docSpec.geographicRegion,
          accessScope: docSpec.accessScope,
          ingestionStatus: IngestionStatus.PENDING,
          uploadedById: coordinator?.id ?? null,
          metadata: { starterSop: true },
        },
      }));

    const aiProcess = await aiServiceClient.processRagDocument({
      fileName: docSpec.fileName,
      mimeType: 'text/plain',
      contentBase64: buf.toString('base64'),
    });

    if (aiProcess.ok && aiProcess.data.success && aiProcess.data.chunks.length > 0) {
      await prisma.$transaction(async (tx) => {
        await tx.knowledgeChunk.deleteMany({ where: { documentId: docRecord.id } });
        for (const ch of aiProcess.data.chunks) {
          const chunkId = uuidv4();
          const vecLiteral = `[${ch.embedding.join(',')}]`;
          await tx.$executeRaw`
            INSERT INTO "KnowledgeChunk" (
              "id", "documentId", "documentName", "documentType", "source",
              "category", "disasterType", "geographicRegion", "pageNumber",
              "sectionTitle", "chunkIndex", "content", "tokenEstimate",
              "accessScope", "version", "embeddingModel", "embedding"
            ) VALUES (
              ${chunkId}, ${docRecord.id}, ${docSpec.title}, ${'TXT'}, ${docSpec.source},
              ${docSpec.category}::"KnowledgeCategory", ${docSpec.disasterType}, ${docSpec.geographicRegion}, ${ch.pageNumber},
              ${ch.sectionTitle}, ${ch.chunkIndex}, ${ch.content}, ${ch.tokenEstimate},
              ${docSpec.accessScope}::"RoleName"[], ${docRecord.version}, ${aiProcess.data.model ?? 'gemini-embedding-001'}, ${vecLiteral}::vector
            )
          `;
        }
        await tx.knowledgeDocument.update({
          where: { id: docRecord.id },
          data: {
            ingestionStatus: IngestionStatus.INDEXED,
            embeddingModel: aiProcess.data.model ?? 'gemini-embedding-001',
            embeddingDimensions: aiProcess.data.dimensions ?? 768,
            chunkCount: aiProcess.data.chunks.length,
            errorMessage: null,
          },
        });
      });
      indexedKnowledgeCount += 1;
    } else {
      // Keep the bundled starter SOPs searchable through PostgreSQL full-text
      // search when embedding providers are unconfigured or temporarily down.
      const textChunks = docSpec.content.split(/\n\s*\n/).map((text, chunkIndex) => {
        const trimmed = text.trim();
        const heading = trimmed.match(/^(Section\s+\d+:[^\n]+)/i)?.[1] ?? null;
        return { content: trimmed, sectionTitle: heading, chunkIndex };
      }).filter((chunk) => chunk.content.length > 0);

      await prisma.$transaction(async (tx) => {
        await tx.knowledgeChunk.deleteMany({ where: { documentId: docRecord.id } });
        for (const chunk of textChunks) {
          await tx.$executeRaw`
            INSERT INTO "KnowledgeChunk" (
              "id", "documentId", "documentName", "documentType", "source",
              "category", "disasterType", "geographicRegion", "pageNumber",
              "sectionTitle", "chunkIndex", "content", "tokenEstimate",
              "accessScope", "version", "embeddingModel"
            ) VALUES (
              ${uuidv4()}, ${docRecord.id}, ${docSpec.title}, ${'TXT'}, ${docSpec.source},
              ${docSpec.category}::"KnowledgeCategory", ${docSpec.disasterType}, ${docSpec.geographicRegion}, 1,
              ${chunk.sectionTitle}, ${chunk.chunkIndex}, ${chunk.content}, ${Math.ceil(chunk.content.length / 4)},
              ${docSpec.accessScope}::"RoleName"[], ${docRecord.version}, ${'postgresql-fts-only'}
            )
          `;
        }
        await tx.knowledgeDocument.update({
          where: { id: docRecord.id },
          data: {
            ingestionStatus: IngestionStatus.INDEXED,
            embeddingModel: 'postgresql-fts-only',
            embeddingDimensions: null,
            chunkCount: textChunks.length,
            errorMessage: 'Indexed with PostgreSQL full-text search; vector embeddings are currently unavailable.',
          },
        });
      });
      indexedKnowledgeCount += 1;
    }
  }

  return {
    incidentId: incident.id,
    incidentCode: incident.code,
    zonesCount: zonesSeed.length,
    warehousesCount: warehousesData.length,
    vehiclesCount: vehiclesSeed.length,
    roadSegmentsCount: roadSegmentsSeed.length,
    ...additionalDemoData,
    knowledgeDocsIndexed: indexedKnowledgeCount,
  };
}
