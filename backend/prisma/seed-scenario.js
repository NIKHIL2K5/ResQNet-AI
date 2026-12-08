"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.ROLE_PERMISSIONS = exports.DEMO_USERS = void 0;
exports.seedDatabase = seedDatabase;
const client_1 = require("@prisma/client");
const argon2 = __importStar(require("argon2"));
exports.DEMO_USERS = [
    {
        email: 'admin@resqnet.demo',
        fullName: 'Aarav Sharma (Super Admin)',
        role: client_1.RoleName.SUPER_ADMIN,
        phone: '+91-40-5550-0101',
    },
    {
        email: 'coordinator@resqnet.demo',
        fullName: 'Meera Reddy (Emergency Coordinator)',
        role: client_1.RoleName.EMERGENCY_COORDINATOR,
        phone: '+91-40-5550-0102',
    },
    {
        email: 'logistics@resqnet.demo',
        fullName: 'Vikram Rao (Logistics Manager)',
        role: client_1.RoleName.LOGISTICS_MANAGER,
        phone: '+91-40-5550-0103',
    },
    {
        email: 'warehouse@resqnet.demo',
        fullName: 'Priya Nair (Warehouse Manager)',
        role: client_1.RoleName.WAREHOUSE_MANAGER,
        phone: '+91-40-5550-0104',
    },
    {
        email: 'field@resqnet.demo',
        fullName: 'Karthik Varma (Field Operator)',
        role: client_1.RoleName.FIELD_OPERATOR,
        phone: '+91-40-5550-0105',
    },
    {
        email: 'viewer@resqnet.demo',
        fullName: 'Ananya Verma (Observer / Viewer)',
        role: client_1.RoleName.VIEWER,
        phone: '+91-40-5550-0106',
    },
];
exports.ROLE_PERMISSIONS = {
    [client_1.RoleName.SUPER_ADMIN]: ['*'],
    [client_1.RoleName.EMERGENCY_COORDINATOR]: [
        'incidents:read', 'incidents:write', 'assessments:run', 'workflows:run',
        'approvals:decide', 'plans:read', 'plans:write', 'routes:read',
        'deliveries:read', 'notifications:read', 'audit:read', 'demo:reset',
    ],
    [client_1.RoleName.LOGISTICS_MANAGER]: [
        'incidents:read', 'fleet:read', 'fleet:write', 'routes:read', 'routes:write',
        'plans:read', 'orders:read', 'orders:write', 'deliveries:read', 'deliveries:write',
        'warehouses:read', 'suppliers:read', 'suppliers:write', 'approvals:decide',
    ],
    [client_1.RoleName.WAREHOUSE_MANAGER]: [
        'incidents:read', 'warehouses:read', 'warehouses:write', 'inventory:read',
        'inventory:write', 'orders:read', 'suppliers:read',
    ],
    [client_1.RoleName.FIELD_OPERATOR]: [
        'incidents:read', 'incidents:write', 'deliveries:read', 'deliveries:write',
        'routes:read', 'fleet:read', 'road-hazards:write',
    ],
    [client_1.RoleName.VIEWER]: [
        'incidents:read', 'dashboard:read', 'plans:read', 'deliveries:read',
        'warehouses:read', 'fleet:read', 'routes:read', 'analytics:read',
    ],
};
async function seedDatabase(prisma, options) {
    // 1. Seed Roles idempotently
    for (const roleName of Object.values(client_1.RoleName)) {
        await prisma.role.upsert({
            where: { name: roleName },
            update: { permissions: exports.ROLE_PERMISSIONS[roleName] },
            create: {
                name: roleName,
                description: `${roleName.replace(/_/g, ' ')} operational role`,
                permissions: exports.ROLE_PERMISSIONS[roleName],
            },
        });
    }
    // 2. Seed Demo Users idempotently (password: ResQNet@Demo2026!)
    const demoPasswordHash = await argon2.hash('ResQNet@Demo2026!', {
        type: argon2.argon2id,
        memoryCost: 19456,
        timeCost: 2,
        parallelism: 1,
    });
    const roles = await prisma.role.findMany();
    const roleMap = new Map(roles.map((r) => [r.name, r.id]));
    for (const user of exports.DEMO_USERS) {
        const roleId = roleMap.get(user.role);
        if (!roleId)
            continue;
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
        await prisma.weatherObservation.deleteMany({ where: { dataSource: client_1.DataSourceType.SIMULATED } });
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
            dataSource: client_1.DataSourceType.SIMULATED,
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
            dataSource: client_1.DataSourceType.SIMULATED,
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
            dataSource: client_1.DataSourceType.SIMULATED,
            isSimulated: true,
        },
    ];
    const warehouses = {};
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
        { warehouseCode: 'WH-HYD-EAST', sku: 'WTR-20L', name: 'Potable Drinking Water (1L Bottles)', category: client_1.SupplyCategory.DRINKING_WATER, unit: 'liters', unitWeightKg: 1.0, quantityOnHand: 4500, minThreshold: 500, expiresAt: futureExpiry, batchNumber: 'B-E-001', isExpired: false },
        { warehouseCode: 'WH-HYD-EAST', sku: 'FOOD-PKT', name: 'Ready-to-Eat Relief Food Packets', category: client_1.SupplyCategory.FOOD_PACKETS, unit: 'packets', unitWeightKg: 0.8, quantityOnHand: 2800, minThreshold: 300, expiresAt: nearExpiry, batchNumber: 'B-E-002', isExpired: false },
        { warehouseCode: 'WH-HYD-EAST', sku: 'MED-KIT', name: 'Trauma & Waterborne Medical Kits', category: client_1.SupplyCategory.MEDICAL_KITS, unit: 'kits', unitWeightKg: 2.5, quantityOnHand: 350, minThreshold: 50, expiresAt: futureExpiry, batchNumber: 'B-E-003', isExpired: false },
        { warehouseCode: 'WH-HYD-EAST', sku: 'FA-BOX', name: 'Standard First-Aid Supplies', category: client_1.SupplyCategory.FIRST_AID, unit: 'boxes', unitWeightKg: 1.2, quantityOnHand: 520, minThreshold: 80, expiresAt: futureExpiry, batchNumber: 'B-E-004', isExpired: false },
        { warehouseCode: 'WH-HYD-EAST', sku: 'EMG-KIT', name: 'Emergency Shelter & Torch Kits', category: client_1.SupplyCategory.EMERGENCY_KITS, unit: 'kits', unitWeightKg: 3.5, quantityOnHand: 400, minThreshold: 50, expiresAt: null, batchNumber: 'B-E-005', isExpired: false },
        // Expired batch (must be excluded by deterministic allocation engine!)
        { warehouseCode: 'WH-HYD-EAST', sku: 'FOOD-PKT', name: 'Expired Legacy Food Ration Batch', category: client_1.SupplyCategory.FOOD_PACKETS, unit: 'packets', unitWeightKg: 0.8, quantityOnHand: 500, minThreshold: 0, expiresAt: expiredDate, batchNumber: 'B-E-EXP', isExpired: true },
        // WH-HYD-SOUTH
        { warehouseCode: 'WH-HYD-SOUTH', sku: 'WTR-20L', name: 'Potable Drinking Water (1L Bottles)', category: client_1.SupplyCategory.DRINKING_WATER, unit: 'liters', unitWeightKg: 1.0, quantityOnHand: 6000, minThreshold: 500, expiresAt: futureExpiry, batchNumber: 'B-S-001', isExpired: false },
        { warehouseCode: 'WH-HYD-SOUTH', sku: 'FOOD-PKT', name: 'Ready-to-Eat Relief Food Packets', category: client_1.SupplyCategory.FOOD_PACKETS, unit: 'packets', unitWeightKg: 0.8, quantityOnHand: 3200, minThreshold: 300, expiresAt: futureExpiry, batchNumber: 'B-S-002', isExpired: false },
        { warehouseCode: 'WH-HYD-SOUTH', sku: 'MED-KIT', name: 'Trauma & Waterborne Medical Kits', category: client_1.SupplyCategory.MEDICAL_KITS, unit: 'kits', unitWeightKg: 2.5, quantityOnHand: 420, minThreshold: 50, expiresAt: futureExpiry, batchNumber: 'B-S-003', isExpired: false },
        { warehouseCode: 'WH-HYD-SOUTH', sku: 'FA-BOX', name: 'Standard First-Aid Supplies', category: client_1.SupplyCategory.FIRST_AID, unit: 'boxes', unitWeightKg: 1.2, quantityOnHand: 600, minThreshold: 80, expiresAt: futureExpiry, batchNumber: 'B-S-004', isExpired: false },
        { warehouseCode: 'WH-HYD-SOUTH', sku: 'EMG-KIT', name: 'Emergency Shelter & Torch Kits', category: client_1.SupplyCategory.EMERGENCY_KITS, unit: 'kits', unitWeightKg: 3.5, quantityOnHand: 550, minThreshold: 50, expiresAt: null, batchNumber: 'B-S-005', isExpired: false },
        // WH-HYD-WEST
        { warehouseCode: 'WH-HYD-WEST', sku: 'WTR-20L', name: 'Potable Drinking Water (1L Bottles)', category: client_1.SupplyCategory.DRINKING_WATER, unit: 'liters', unitWeightKg: 1.0, quantityOnHand: 2500, minThreshold: 500, expiresAt: futureExpiry, batchNumber: 'B-W-001', isExpired: false },
        { warehouseCode: 'WH-HYD-WEST', sku: 'FOOD-PKT', name: 'Ready-to-Eat Relief Food Packets', category: client_1.SupplyCategory.FOOD_PACKETS, unit: 'packets', unitWeightKg: 0.8, quantityOnHand: 1800, minThreshold: 300, expiresAt: futureExpiry, batchNumber: 'B-W-002', isExpired: false },
        { warehouseCode: 'WH-HYD-WEST', sku: 'MED-KIT', name: 'Trauma & Waterborne Medical Kits', category: client_1.SupplyCategory.MEDICAL_KITS, unit: 'kits', unitWeightKg: 2.5, quantityOnHand: 180, minThreshold: 50, expiresAt: futureExpiry, batchNumber: 'B-W-003', isExpired: false },
        { warehouseCode: 'WH-HYD-WEST', sku: 'FA-BOX', name: 'Standard First-Aid Supplies', category: client_1.SupplyCategory.FIRST_AID, unit: 'boxes', unitWeightKg: 1.2, quantityOnHand: 300, minThreshold: 80, expiresAt: futureExpiry, batchNumber: 'B-W-004', isExpired: false },
        { warehouseCode: 'WH-HYD-WEST', sku: 'EMG-KIT', name: 'Emergency Shelter & Torch Kits', category: client_1.SupplyCategory.EMERGENCY_KITS, unit: 'kits', unitWeightKg: 3.5, quantityOnHand: 220, minThreshold: 50, expiresAt: null, batchNumber: 'B-W-005', isExpired: false },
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
            categories: [client_1.SupplyCategory.DRINKING_WATER],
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
            categories: [client_1.SupplyCategory.MEDICAL_KITS, client_1.SupplyCategory.FIRST_AID],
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
            categories: [client_1.SupplyCategory.FOOD_PACKETS, client_1.SupplyCategory.EMERGENCY_KITS],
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
        { employeeCode: 'DRV-101', fullName: 'Raju Goud', phone: '+91-90000-00101', licenseNumber: 'TS09-DEMO-101', status: client_1.DriverStatus.AVAILABLE, isSimulated: true },
        { employeeCode: 'DRV-102', fullName: 'Imran Khan', phone: '+91-90000-00102', licenseNumber: 'TS09-DEMO-102', status: client_1.DriverStatus.AVAILABLE, isSimulated: true },
        { employeeCode: 'DRV-103', fullName: 'Venkatesh Reddy', phone: '+91-90000-00103', licenseNumber: 'TS09-DEMO-103', status: client_1.DriverStatus.AVAILABLE, isSimulated: true },
        { employeeCode: 'DRV-104', fullName: 'Srinivas Chary', phone: '+91-90000-00104', licenseNumber: 'TS09-DEMO-104', status: client_1.DriverStatus.AVAILABLE, isSimulated: true },
        { employeeCode: 'DRV-105', fullName: 'Prakash Naik', phone: '+91-90000-00105', licenseNumber: 'TS09-DEMO-105', status: client_1.DriverStatus.AVAILABLE, isSimulated: true },
    ];
    const driversMap = {};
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
            status: client_1.VehicleStatus.AVAILABLE,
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
            status: client_1.VehicleStatus.AVAILABLE,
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
            status: client_1.VehicleStatus.AVAILABLE,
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
            status: client_1.VehicleStatus.AVAILABLE,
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
            status: client_1.VehicleStatus.AVAILABLE,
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
            hazardStatus: client_1.RoadHazardStatus.FLOODED,
            severity: client_1.SeverityLevel.CRITICAL,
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
            hazardStatus: client_1.RoadHazardStatus.BLOCKED,
            severity: client_1.SeverityLevel.HIGH,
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
            hazardStatus: client_1.RoadHazardStatus.RESTRICTED,
            severity: client_1.SeverityLevel.MODERATE,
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
            hazardStatus: client_1.RoadHazardStatus.VERIFIED_OPEN,
            severity: client_1.SeverityLevel.LOW,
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
            status: client_1.IncidentStatus.CONFIRMED,
            severity: client_1.SeverityLevel.CRITICAL,
            totalAffectedPopulation: 2000,
        },
        create: {
            code: 'INC-SIM-HYD-2026-001',
            title: '[SIMULATED] Hyderabad Urban Flash Flood & Supply Disruption Scenario',
            description: 'SIMULATED DEMONSTRATION SCENARIO (Not verified real-world disaster data): Intense synthetic monsoon runoff affecting low-lying corridors across Uppal, LB Nagar, and Musheerabad (2,000 synthetic affected residents).',
            disasterType: 'URBAN_FLOOD',
            status: client_1.IncidentStatus.CONFIRMED,
            severity: client_1.SeverityLevel.CRITICAL,
            latitude: 17.385,
            longitude: 78.528,
            geoJson: {
                type: 'Point',
                coordinates: [78.528, 17.385],
            },
            totalAffectedPopulation: 2000,
            dataSource: client_1.DataSourceType.SIMULATED,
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
            severity: client_1.SeverityLevel.CRITICAL,
            urgencyScore: 0.92,
            accessVulnerability: 0.85,
            priorityScore: 0.89,
            dataSource: client_1.DataSourceType.SIMULATED,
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
            severity: client_1.SeverityLevel.HIGH,
            urgencyScore: 0.80,
            accessVulnerability: 0.70,
            priorityScore: 0.76,
            dataSource: client_1.DataSourceType.SIMULATED,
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
            severity: client_1.SeverityLevel.MODERATE,
            urgencyScore: 0.68,
            accessVulnerability: 0.62,
            priorityScore: 0.65,
            dataSource: client_1.DataSourceType.SIMULATED,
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
            dataSource: client_1.DataSourceType.SIMULATED,
        },
    });
    await prisma.auditLog.create({
        data: {
            actorId: coordinator?.id,
            actorRole: client_1.RoleName.EMERGENCY_COORDINATOR,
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
    return {
        incidentId: incident.id,
        incidentCode: incident.code,
        zonesCount: zonesSeed.length,
        warehousesCount: warehousesData.length,
        vehiclesCount: vehiclesSeed.length,
        roadSegmentsCount: roadSegmentsSeed.length,
    };
}
//# sourceMappingURL=seed-scenario.js.map