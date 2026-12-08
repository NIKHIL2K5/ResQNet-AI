-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "RoleName" AS ENUM ('SUPER_ADMIN', 'EMERGENCY_COORDINATOR', 'LOGISTICS_MANAGER', 'WAREHOUSE_MANAGER', 'FIELD_OPERATOR', 'VIEWER');

-- CreateEnum
CREATE TYPE "DataSourceType" AS ENUM ('SIMULATED', 'LIVE_EXTERNAL', 'MANUAL_VERIFIED');

-- CreateEnum
CREATE TYPE "IncidentStatus" AS ENUM ('REPORTED', 'CONFIRMED', 'ASSESSING', 'PLANNING', 'AWAITING_APPROVAL', 'ACTIVE_RESPONSE', 'RESOLVED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SeverityLevel" AS ENUM ('LOW', 'MODERATE', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "WorkflowState" AS ENUM ('INCIDENT_RECEIVED', 'INCIDENT_VALIDATED', 'ASSESSMENT_STARTED', 'ASSESSMENT_COMPLETED', 'RESOURCE_AND_FLEET_DISCOVERY', 'ROUTE_VALIDATION', 'PLAN_GENERATION', 'POLICY_VALIDATION', 'HUMAN_APPROVAL_PENDING', 'APPROVED', 'INVENTORY_RESERVED', 'DELIVERY_CREATED', 'DELIVERY_IN_PROGRESS', 'DELIVERED', 'REJECTED', 'CANCELLED', 'FAILED', 'REPLANNING_REQUIRED', 'ROUTE_UNAVAILABLE', 'AI_UNAVAILABLE', 'EXPIRED');

-- CreateEnum
CREATE TYPE "SupplyCategory" AS ENUM ('DRINKING_WATER', 'FOOD_PACKETS', 'MEDICAL_KITS', 'FIRST_AID', 'EMERGENCY_KITS');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('RESERVED', 'COMMITTED', 'RELEASED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "VehicleStatus" AS ENUM ('AVAILABLE', 'ASSIGNED', 'IN_TRANSIT', 'MAINTENANCE', 'OUT_OF_SERVICE');

-- CreateEnum
CREATE TYPE "DriverStatus" AS ENUM ('AVAILABLE', 'ON_DUTY', 'OFF_DUTY');

-- CreateEnum
CREATE TYPE "RoadHazardStatus" AS ENUM ('BLOCKED', 'FLOODED', 'RESTRICTED', 'UNKNOWN', 'VERIFIED_OPEN');

-- CreateEnum
CREATE TYPE "ReliefPlanStatus" AS ENUM ('DRAFT', 'POLICY_VALIDATED', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'MODIFICATION_REQUESTED', 'EXECUTING', 'COMPLETED', 'EXPIRED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('CREATED', 'APPROVED', 'DISPATCHED', 'IN_TRANSIT', 'FULFILLED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('PENDING_DISPATCH', 'DISPATCHED', 'IN_TRANSIT', 'ARRIVED', 'DELIVERED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'MODIFICATION_REQUESTED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "AgentExecutionStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'FALLBACK_DETERMINISTIC', 'TIMED_OUT');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP', 'EMAIL_DRAFT', 'SMS_DRAFT', 'OPERATIONAL_ALERT');

-- CreateTable
CREATE TABLE "Role" (
    "id" TEXT NOT NULL,
    "name" "RoleName" NOT NULL,
    "description" TEXT NOT NULL,
    "permissions" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "phone" TEXT,
    "roleId" TEXT NOT NULL,
    "avatarCloudinaryUrl" TEXT,
    "avatarPublicId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMPTZ(6),
    "lastLoginAt" TIMESTAMPTZ(6),
    "deletedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Incident" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "disasterType" TEXT NOT NULL,
    "status" "IncidentStatus" NOT NULL DEFAULT 'REPORTED',
    "severity" "SeverityLevel" NOT NULL DEFAULT 'MODERATE',
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "geoJson" JSONB,
    "totalAffectedPopulation" INTEGER NOT NULL DEFAULT 0,
    "dataSource" "DataSourceType" NOT NULL DEFAULT 'MANUAL_VERIFIED',
    "isSimulated" BOOLEAN NOT NULL DEFAULT false,
    "confirmedAt" TIMESTAMPTZ(6),
    "idempotencyKey" TEXT,
    "evidenceImageUrl" TEXT,
    "evidenceImagePublicId" TEXT,
    "reportedById" TEXT,
    "deletedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Incident_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AffectedZone" (
    "id" TEXT NOT NULL,
    "incidentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "radiusKm" DOUBLE PRECISION NOT NULL DEFAULT 2.5,
    "geoJson" JSONB,
    "affectedPopulation" INTEGER NOT NULL DEFAULT 0,
    "vulnerableCount" INTEGER NOT NULL DEFAULT 0,
    "severity" "SeverityLevel" NOT NULL DEFAULT 'MODERATE',
    "urgencyScore" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "accessVulnerability" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "priorityScore" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "dataSource" "DataSourceType" NOT NULL DEFAULT 'MANUAL_VERIFIED',
    "isSimulated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "AffectedZone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Assessment" (
    "id" TEXT NOT NULL,
    "incidentId" TEXT NOT NULL,
    "severity" "SeverityLevel" NOT NULL,
    "urgencyScore" DOUBLE PRECISION NOT NULL,
    "estimatedAffectedPopulation" INTEGER NOT NULL,
    "estimatedResourceRequirements" JSONB NOT NULL,
    "evidence" JSONB NOT NULL DEFAULT '[]',
    "confidenceScore" DOUBLE PRECISION NOT NULL,
    "uncertaintyNotes" TEXT NOT NULL,
    "recommendations" JSONB NOT NULL DEFAULT '[]',
    "generatedBy" TEXT NOT NULL DEFAULT 'assessment_agent',
    "providerUsed" TEXT,
    "modelUsed" TEXT,
    "isDeterministicFallback" BOOLEAN NOT NULL DEFAULT false,
    "dataSource" "DataSourceType" NOT NULL DEFAULT 'MANUAL_VERIFIED',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Assessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeatherObservation" (
    "id" TEXT NOT NULL,
    "incidentId" TEXT,
    "locationName" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "temperatureC" DOUBLE PRECISION,
    "precipitationMm" DOUBLE PRECISION,
    "windSpeedKmh" DOUBLE PRECISION,
    "weatherCode" INTEGER,
    "forecastSummary" JSONB,
    "observedAt" TIMESTAMPTZ(6) NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "isStale" BOOLEAN NOT NULL DEFAULT false,
    "source" TEXT NOT NULL DEFAULT 'open-meteo',
    "dataSource" "DataSourceType" NOT NULL DEFAULT 'LIVE_EXTERNAL',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WeatherObservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Warehouse" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "capacityKg" DOUBLE PRECISION NOT NULL,
    "imageUrl" TEXT,
    "imagePublicId" TEXT,
    "dataSource" "DataSourceType" NOT NULL DEFAULT 'MANUAL_VERIFIED',
    "isSimulated" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Warehouse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryItem" (
    "id" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "SupplyCategory" NOT NULL,
    "unit" TEXT NOT NULL,
    "unitWeightKg" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "quantityOnHand" INTEGER NOT NULL,
    "quantityReserved" INTEGER NOT NULL DEFAULT 0,
    "minThreshold" INTEGER NOT NULL DEFAULT 50,
    "expiresAt" TIMESTAMPTZ(6),
    "batchNumber" TEXT,
    "isExpired" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "InventoryItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryReservation" (
    "id" TEXT NOT NULL,
    "inventoryItemId" TEXT NOT NULL,
    "reliefPlanId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'RESERVED',
    "idempotencyKey" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "releasedAt" TIMESTAMPTZ(6),
    "committedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "InventoryReservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Supplier" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "contactPhone" TEXT NOT NULL,
    "contactEmail" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "categories" JSONB NOT NULL DEFAULT '[]',
    "leadTimeHours" INTEGER NOT NULL DEFAULT 12,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isSimulated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Driver" (
    "id" TEXT NOT NULL,
    "employeeCode" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "licenseNumber" TEXT NOT NULL,
    "status" "DriverStatus" NOT NULL DEFAULT 'AVAILABLE',
    "isSimulated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Driver_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Vehicle" (
    "id" TEXT NOT NULL,
    "registrationNo" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "vehicleType" TEXT NOT NULL,
    "maxWeightKg" DOUBLE PRECISION NOT NULL,
    "maxVolumeM3" DOUBLE PRECISION NOT NULL,
    "warehouseId" TEXT,
    "assignedDriverId" TEXT,
    "status" "VehicleStatus" NOT NULL DEFAULT 'AVAILABLE',
    "currentLatitude" DOUBLE PRECISION,
    "currentLongitude" DOUBLE PRECISION,
    "lastGpsUpdateAt" TIMESTAMPTZ(6),
    "waterFordingCapable" BOOLEAN NOT NULL DEFAULT false,
    "imageUrl" TEXT,
    "imagePublicId" TEXT,
    "isSimulated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Vehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoadSegment" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "hazardStatus" "RoadHazardStatus" NOT NULL DEFAULT 'UNKNOWN',
    "severity" "SeverityLevel" NOT NULL DEFAULT 'LOW',
    "startLatitude" DOUBLE PRECISION NOT NULL,
    "startLongitude" DOUBLE PRECISION NOT NULL,
    "endLatitude" DOUBLE PRECISION NOT NULL,
    "endLongitude" DOUBLE PRECISION NOT NULL,
    "geometryGeoJson" JSONB NOT NULL,
    "source" TEXT NOT NULL,
    "verificationStatus" TEXT NOT NULL DEFAULT 'UNVERIFIED',
    "observedAt" TIMESTAMPTZ(6) NOT NULL,
    "expiresAt" TIMESTAMPTZ(6),
    "notes" TEXT,
    "isSimulated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "RoadSegment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Route" (
    "id" TEXT NOT NULL,
    "reliefPlanId" TEXT,
    "warehouseId" TEXT NOT NULL,
    "affectedZoneId" TEXT NOT NULL,
    "vehicleId" TEXT,
    "distanceKm" DOUBLE PRECISION NOT NULL,
    "estimatedMinutes" DOUBLE PRECISION NOT NULL,
    "geometryGeoJson" JSONB NOT NULL,
    "excludedRoadIds" JSONB NOT NULL DEFAULT '[]',
    "hazardWarnings" JSONB NOT NULL DEFAULT '[]',
    "isFeasible" BOOLEAN NOT NULL DEFAULT true,
    "isPrimary" BOOLEAN NOT NULL DEFAULT true,
    "providerSource" TEXT NOT NULL DEFAULT 'osrm+hazard-filter',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Route_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReliefPlan" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "incidentId" TEXT NOT NULL,
    "workflowId" TEXT,
    "status" "ReliefPlanStatus" NOT NULL DEFAULT 'DRAFT',
    "optimizationStatus" TEXT NOT NULL DEFAULT 'OPTIMAL',
    "planningAssumptions" JSONB NOT NULL,
    "resourceDemand" JSONB NOT NULL,
    "allocatedResources" JSONB NOT NULL,
    "unmetDemand" JSONB NOT NULL,
    "vehicleAssignments" JSONB NOT NULL,
    "routeCandidates" JSONB NOT NULL,
    "excludedRoads" JSONB NOT NULL DEFAULT '[]',
    "allocationExplanations" JSONB NOT NULL DEFAULT '[]',
    "aiExplanation" TEXT,
    "supervisorSummary" JSONB,
    "version" INTEGER NOT NULL DEFAULT 1,
    "idempotencyKey" TEXT,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ReliefPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Approval" (
    "id" TEXT NOT NULL,
    "incidentId" TEXT NOT NULL,
    "reliefPlanId" TEXT NOT NULL,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "planVersion" INTEGER NOT NULL,
    "aiRecommendation" TEXT,
    "policyChecks" JSONB NOT NULL DEFAULT '{}',
    "reviewerId" TEXT,
    "decisionNotes" TEXT,
    "idempotencyKey" TEXT,
    "decidedAt" TIMESTAMPTZ(6),
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Approval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReliefOrder" (
    "id" TEXT NOT NULL,
    "orderCode" TEXT NOT NULL,
    "incidentId" TEXT NOT NULL,
    "reliefPlanId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "affectedZoneId" TEXT NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'CREATED',
    "totalWeightKg" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ReliefOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderItem" (
    "id" TEXT NOT NULL,
    "reliefOrderId" TEXT NOT NULL,
    "inventoryItemId" TEXT NOT NULL,
    "category" "SupplyCategory" NOT NULL,
    "itemName" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit" TEXT NOT NULL,
    "weightKg" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Delivery" (
    "id" TEXT NOT NULL,
    "trackingCode" TEXT NOT NULL,
    "reliefOrderId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "driverId" TEXT,
    "routeId" TEXT,
    "status" "DeliveryStatus" NOT NULL DEFAULT 'PENDING_DISPATCH',
    "currentLatitude" DOUBLE PRECISION,
    "currentLongitude" DOUBLE PRECISION,
    "etaMinutes" INTEGER,
    "proofImageUrl" TEXT,
    "proofImagePublicId" TEXT,
    "dispatchedAt" TIMESTAMPTZ(6),
    "deliveredAt" TIMESTAMPTZ(6),
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Delivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryEvent" (
    "id" TEXT NOT NULL,
    "deliveryId" TEXT NOT NULL,
    "status" "DeliveryStatus" NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "notes" TEXT,
    "recordedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliveryEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentWorkflow" (
    "id" TEXT NOT NULL,
    "incidentId" TEXT NOT NULL,
    "currentState" "WorkflowState" NOT NULL DEFAULT 'INCIDENT_RECEIVED',
    "idempotencyKey" TEXT NOT NULL,
    "stepCount" INTEGER NOT NULL DEFAULT 0,
    "maxSteps" INTEGER NOT NULL DEFAULT 20,
    "aiUnavailable" BOOLEAN NOT NULL DEFAULT false,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMPTZ(6),
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "AgentWorkflow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentExecution" (
    "id" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "agentName" TEXT NOT NULL,
    "status" "AgentExecutionStatus" NOT NULL DEFAULT 'PENDING',
    "providerUsed" TEXT,
    "modelUsed" TEXT,
    "fallbackUsed" BOOLEAN NOT NULL DEFAULT false,
    "fallbackReason" TEXT,
    "latencyMs" INTEGER NOT NULL DEFAULT 0,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "tokenUsage" JSONB,
    "errorCategory" TEXT,
    "errorMessage" TEXT,
    "inputSummary" JSONB NOT NULL DEFAULT '{}',
    "outputSummary" JSONB NOT NULL DEFAULT '{}',
    "startedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMPTZ(6),

    CONSTRAINT "AgentExecution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "recipientId" TEXT,
    "incidentId" TEXT,
    "channel" "NotificationChannel" NOT NULL DEFAULT 'IN_APP',
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "severity" "SeverityLevel" NOT NULL DEFAULT 'MODERATE',
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "isDraft" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "actorRole" TEXT,
    "action" TEXT NOT NULL,
    "resourceType" TEXT NOT NULL,
    "resourceId" TEXT,
    "correlationId" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "beforeState" JSONB,
    "afterState" JSONB,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Role_name_key" ON "Role"("name");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_email_idx" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_roleId_idx" ON "User"("roleId");

-- CreateIndex
CREATE UNIQUE INDEX "Incident_code_key" ON "Incident"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Incident_idempotencyKey_key" ON "Incident"("idempotencyKey");

-- CreateIndex
CREATE INDEX "Incident_status_severity_idx" ON "Incident"("status", "severity");

-- CreateIndex
CREATE INDEX "Incident_latitude_longitude_idx" ON "Incident"("latitude", "longitude");

-- CreateIndex
CREATE INDEX "Incident_isSimulated_idx" ON "Incident"("isSimulated");

-- CreateIndex
CREATE INDEX "Incident_createdAt_idx" ON "Incident"("createdAt");

-- CreateIndex
CREATE INDEX "AffectedZone_incidentId_idx" ON "AffectedZone"("incidentId");

-- CreateIndex
CREATE INDEX "AffectedZone_priorityScore_idx" ON "AffectedZone"("priorityScore");

-- CreateIndex
CREATE UNIQUE INDEX "AffectedZone_incidentId_code_key" ON "AffectedZone"("incidentId", "code");

-- CreateIndex
CREATE INDEX "Assessment_incidentId_createdAt_idx" ON "Assessment"("incidentId", "createdAt");

-- CreateIndex
CREATE INDEX "WeatherObservation_latitude_longitude_observedAt_idx" ON "WeatherObservation"("latitude", "longitude", "observedAt");

-- CreateIndex
CREATE INDEX "WeatherObservation_incidentId_idx" ON "WeatherObservation"("incidentId");

-- CreateIndex
CREATE UNIQUE INDEX "Warehouse_code_key" ON "Warehouse"("code");

-- CreateIndex
CREATE INDEX "Warehouse_isAvailable_latitude_longitude_idx" ON "Warehouse"("isAvailable", "latitude", "longitude");

-- CreateIndex
CREATE INDEX "InventoryItem_warehouseId_category_idx" ON "InventoryItem"("warehouseId", "category");

-- CreateIndex
CREATE INDEX "InventoryItem_expiresAt_idx" ON "InventoryItem"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryItem_warehouseId_sku_batchNumber_key" ON "InventoryItem"("warehouseId", "sku", "batchNumber");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryReservation_idempotencyKey_key" ON "InventoryReservation"("idempotencyKey");

-- CreateIndex
CREATE INDEX "InventoryReservation_reliefPlanId_status_idx" ON "InventoryReservation"("reliefPlanId", "status");

-- CreateIndex
CREATE INDEX "InventoryReservation_inventoryItemId_status_idx" ON "InventoryReservation"("inventoryItemId", "status");

-- CreateIndex
CREATE INDEX "InventoryReservation_expiresAt_idx" ON "InventoryReservation"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Supplier_code_key" ON "Supplier"("code");

-- CreateIndex
CREATE INDEX "Supplier_isActive_idx" ON "Supplier"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "Driver_employeeCode_key" ON "Driver"("employeeCode");

-- CreateIndex
CREATE UNIQUE INDEX "Driver_licenseNumber_key" ON "Driver"("licenseNumber");

-- CreateIndex
CREATE INDEX "Driver_status_idx" ON "Driver"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Vehicle_registrationNo_key" ON "Vehicle"("registrationNo");

-- CreateIndex
CREATE INDEX "Vehicle_status_idx" ON "Vehicle"("status");

-- CreateIndex
CREATE INDEX "Vehicle_warehouseId_idx" ON "Vehicle"("warehouseId");

-- CreateIndex
CREATE UNIQUE INDEX "RoadSegment_code_key" ON "RoadSegment"("code");

-- CreateIndex
CREATE INDEX "RoadSegment_hazardStatus_idx" ON "RoadSegment"("hazardStatus");

-- CreateIndex
CREATE INDEX "RoadSegment_expiresAt_idx" ON "RoadSegment"("expiresAt");

-- CreateIndex
CREATE INDEX "Route_reliefPlanId_idx" ON "Route"("reliefPlanId");

-- CreateIndex
CREATE INDEX "Route_warehouseId_affectedZoneId_idx" ON "Route"("warehouseId", "affectedZoneId");

-- CreateIndex
CREATE UNIQUE INDEX "ReliefPlan_code_key" ON "ReliefPlan"("code");

-- CreateIndex
CREATE UNIQUE INDEX "ReliefPlan_idempotencyKey_key" ON "ReliefPlan"("idempotencyKey");

-- CreateIndex
CREATE INDEX "ReliefPlan_incidentId_status_idx" ON "ReliefPlan"("incidentId", "status");

-- CreateIndex
CREATE INDEX "ReliefPlan_expiresAt_idx" ON "ReliefPlan"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Approval_idempotencyKey_key" ON "Approval"("idempotencyKey");

-- CreateIndex
CREATE INDEX "Approval_status_incidentId_idx" ON "Approval"("status", "incidentId");

-- CreateIndex
CREATE INDEX "Approval_reliefPlanId_idx" ON "Approval"("reliefPlanId");

-- CreateIndex
CREATE UNIQUE INDEX "ReliefOrder_orderCode_key" ON "ReliefOrder"("orderCode");

-- CreateIndex
CREATE UNIQUE INDEX "ReliefOrder_idempotencyKey_key" ON "ReliefOrder"("idempotencyKey");

-- CreateIndex
CREATE INDEX "ReliefOrder_incidentId_status_idx" ON "ReliefOrder"("incidentId", "status");

-- CreateIndex
CREATE INDEX "ReliefOrder_reliefPlanId_idx" ON "ReliefOrder"("reliefPlanId");

-- CreateIndex
CREATE INDEX "OrderItem_reliefOrderId_idx" ON "OrderItem"("reliefOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "Delivery_trackingCode_key" ON "Delivery"("trackingCode");

-- CreateIndex
CREATE UNIQUE INDEX "Delivery_idempotencyKey_key" ON "Delivery"("idempotencyKey");

-- CreateIndex
CREATE INDEX "Delivery_status_idx" ON "Delivery"("status");

-- CreateIndex
CREATE INDEX "Delivery_vehicleId_idx" ON "Delivery"("vehicleId");

-- CreateIndex
CREATE INDEX "DeliveryEvent_deliveryId_recordedAt_idx" ON "DeliveryEvent"("deliveryId", "recordedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AgentWorkflow_idempotencyKey_key" ON "AgentWorkflow"("idempotencyKey");

-- CreateIndex
CREATE INDEX "AgentWorkflow_incidentId_currentState_idx" ON "AgentWorkflow"("incidentId", "currentState");

-- CreateIndex
CREATE INDEX "AgentExecution_workflowId_startedAt_idx" ON "AgentExecution"("workflowId", "startedAt");

-- CreateIndex
CREATE INDEX "AgentExecution_agentName_status_idx" ON "AgentExecution"("agentName", "status");

-- CreateIndex
CREATE INDEX "Notification_recipientId_isRead_idx" ON "Notification"("recipientId", "isRead");

-- CreateIndex
CREATE INDEX "Notification_incidentId_idx" ON "Notification"("incidentId");

-- CreateIndex
CREATE INDEX "AuditLog_resourceType_resourceId_idx" ON "AuditLog"("resourceType", "resourceId");

-- CreateIndex
CREATE INDEX "AuditLog_actorId_createdAt_idx" ON "AuditLog"("actorId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_reportedById_fkey" FOREIGN KEY ("reportedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AffectedZone" ADD CONSTRAINT "AffectedZone_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeatherObservation" ADD CONSTRAINT "WeatherObservation_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryReservation" ADD CONSTRAINT "InventoryReservation_inventoryItemId_fkey" FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryReservation" ADD CONSTRAINT "InventoryReservation_reliefPlanId_fkey" FOREIGN KEY ("reliefPlanId") REFERENCES "ReliefPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_assignedDriverId_fkey" FOREIGN KEY ("assignedDriverId") REFERENCES "Driver"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Route" ADD CONSTRAINT "Route_reliefPlanId_fkey" FOREIGN KEY ("reliefPlanId") REFERENCES "ReliefPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Route" ADD CONSTRAINT "Route_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Route" ADD CONSTRAINT "Route_affectedZoneId_fkey" FOREIGN KEY ("affectedZoneId") REFERENCES "AffectedZone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Route" ADD CONSTRAINT "Route_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReliefPlan" ADD CONSTRAINT "ReliefPlan_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Approval" ADD CONSTRAINT "Approval_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Approval" ADD CONSTRAINT "Approval_reliefPlanId_fkey" FOREIGN KEY ("reliefPlanId") REFERENCES "ReliefPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Approval" ADD CONSTRAINT "Approval_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReliefOrder" ADD CONSTRAINT "ReliefOrder_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReliefOrder" ADD CONSTRAINT "ReliefOrder_reliefPlanId_fkey" FOREIGN KEY ("reliefPlanId") REFERENCES "ReliefPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReliefOrder" ADD CONSTRAINT "ReliefOrder_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReliefOrder" ADD CONSTRAINT "ReliefOrder_affectedZoneId_fkey" FOREIGN KEY ("affectedZoneId") REFERENCES "AffectedZone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_reliefOrderId_fkey" FOREIGN KEY ("reliefOrderId") REFERENCES "ReliefOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_inventoryItemId_fkey" FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Delivery" ADD CONSTRAINT "Delivery_reliefOrderId_fkey" FOREIGN KEY ("reliefOrderId") REFERENCES "ReliefOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Delivery" ADD CONSTRAINT "Delivery_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Delivery" ADD CONSTRAINT "Delivery_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Delivery" ADD CONSTRAINT "Delivery_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "Route"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryEvent" ADD CONSTRAINT "DeliveryEvent_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "Delivery"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentWorkflow" ADD CONSTRAINT "AgentWorkflow_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentExecution" ADD CONSTRAINT "AgentExecution_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "AgentWorkflow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

