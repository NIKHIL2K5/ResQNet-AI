import { describe, it, expect, vi, beforeEach } from 'vitest';
import { IncidentStatus, OrderStatus, ReservationStatus, SeverityLevel, SupplyCategory, VehicleStatus } from '@prisma/client';
import { incidentsService } from '../src/modules/incidents/incidents.service';
import { incidentsRepository } from '../src/modules/incidents/incidents.repository';
import { inventoryRepository } from '../src/modules/inventory/inventory.repository';
import { inventoryService } from '../src/modules/inventory/inventory.service';
import { reliefOrdersService } from '../src/modules/relief-orders/relief-orders.service';
import { reliefOrdersRepository } from '../src/modules/relief-orders/relief-orders.repository';
import { assessmentsService } from '../src/modules/assessments/assessments.service';
import { assessmentsRepository } from '../src/modules/assessments/assessments.repository';
import { ragService } from '../src/modules/rag/rag.service';
import { auditLogsService } from '../src/modules/audit-logs/audit-logs.service';
import { prisma } from '../src/config/prisma';
import * as externalApis from '../src/integrations/external-apis';

describe('Incident, Weather & Inventory Production Edge Cases', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(auditLogsService, 'record').mockResolvedValue({} as any);
  });

  it('prevents duplicate incidents via idempotencyKey and proximity+title match', async () => {
    vi.spyOn(incidentsRepository, 'findByIdempotencyKey').mockResolvedValue({
      id: 'inc-existing',
      code: 'INC-1',
    } as any);

    const idemResult = await incidentsService.create(
      {
        title: 'Flood in Uppal',
        description: 'Waterlogging reported',
        disasterType: 'URBAN_FLOOD',
        severity: SeverityLevel.HIGH,
        latitude: 17.4,
        longitude: 78.56,
        totalAffectedPopulation: 300,
        idempotencyKey: 'idem-key-123456',
      },
      { userId: 'u1', role: 'EMERGENCY_COORDINATOR' }
    );
    expect(idemResult.id).toBe('inc-existing');

    vi.spyOn(incidentsRepository, 'findByIdempotencyKey').mockResolvedValue(null);
    vi.spyOn(incidentsRepository, 'findPossibleDuplicate').mockResolvedValue({
      id: 'inc-dup',
      code: 'INC-DUP-001',
    } as any);

    await expect(
      incidentsService.create(
        {
          title: 'Flood in Uppal',
          description: 'Duplicate emergency report',
          disasterType: 'URBAN_FLOOD',
          severity: SeverityLevel.HIGH,
          latitude: 17.4,
          longitude: 78.56,
          totalAffectedPopulation: 300,
        },
        { userId: 'u1', role: 'EMERGENCY_COORDINATOR' }
      )
    ).rejects.toThrow(/already exists/i);
  });

  it('handles Open-Meteo failure gracefully during assessment without crashing', async () => {
    vi.spyOn(prisma.incident, 'findUnique').mockResolvedValue({
      id: 'inc-1',
      title: 'Test Flood',
      severity: SeverityLevel.HIGH,
      latitude: 17.4,
      longitude: 78.5,
      totalAffectedPopulation: 0,
      isSimulated: true,
      affectedZones: [{ id: 'z1', affectedPopulation: 250 }],
      weatherObservations: [],
    } as any);
    vi.spyOn(externalApis, 'fetchOpenMeteoWeather').mockResolvedValue({
      ok: false,
      error: 'Open-Meteo HTTP 503',
    });
    vi.spyOn(ragService, 'retrieveChunks').mockResolvedValue({
      citations: [],
      evidenceFound: false,
      missingInformation: [],
      uncertainty: '',
    } as any);
    const createAssess = vi.spyOn(assessmentsRepository, 'createAssessment').mockResolvedValue({
      id: 'ass-1',
      severity: SeverityLevel.HIGH,
      estimatedAffectedPopulation: 250,
    } as any);

    const result = await assessmentsService.runDeterministicAssessment(
      { incidentId: 'inc-1', fetchLiveWeather: true, planningPeriodDays: 3 },
      { userId: 'u1', role: 'EMERGENCY_COORDINATOR' }
    );

    expect(result.weatherObservation).toBeNull();
    expect(createAssess).toHaveBeenCalled();
    const callArg = createAssess.mock.calls[0][0];
    expect(callArg.evidence.some((e: string) => e.includes('Open-Meteo unavailable'))).toBe(true);
  });

  it('prevents concurrent inventory overselling via optimistic version check', async () => {
    const future = new Date(Date.now() + 86400_000 * 10);
    const mockTx = {
      inventoryReservation: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn(),
      },
      inventoryItem: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'item-1',
          sku: 'WTR-1',
          name: 'Drinking Water',
          quantityOnHand: 100,
          quantityReserved: 50,
          version: 3,
          isExpired: false,
          expiresAt: future,
          warehouse: { id: 'wh-1', name: 'East Depot', isAvailable: true },
        }),
        // Simulate concurrent writer incremented version before our updateMany ran
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
    } as any;

    await expect(
      inventoryRepository.reserveBatchTransactional(mockTx, {
        reliefPlanId: 'plan-1',
        items: [{ inventoryItemId: 'item-1', quantity: 20 }],
        idempotencyPrefix: 'res-plan-1',
        expiresAt: future,
      })
    ).rejects.toThrow(/Concurrent inventory modification/i);
  });

  it('rejects reservation of expired supplies, unavailable warehouses, and insufficient stock', async () => {
    const future = new Date(Date.now() + 86400_000);
    const past = new Date(Date.now() - 86400_000);

    // 1. Expired supply
    const txExpired = {
      inventoryReservation: { findUnique: vi.fn().mockResolvedValue(null) },
      inventoryItem: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'item-exp',
          sku: 'FOOD-OLD',
          batchNumber: 'B-OLD',
          quantityOnHand: 500,
          quantityReserved: 0,
          isExpired: false,
          expiresAt: past,
          warehouse: { name: 'East', isAvailable: true },
        }),
      },
    } as any;
    await expect(
      inventoryRepository.reserveBatchTransactional(txExpired, {
        reliefPlanId: 'p1',
        items: [{ inventoryItemId: 'item-exp', quantity: 10 }],
        idempotencyPrefix: 'k1',
        expiresAt: future,
      })
    ).rejects.toThrow(/expired/i);

    // 2. Unavailable warehouse
    const txWhDown = {
      inventoryReservation: { findUnique: vi.fn().mockResolvedValue(null) },
      inventoryItem: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'item-wh',
          sku: 'WTR',
          quantityOnHand: 500,
          quantityReserved: 0,
          isExpired: false,
          expiresAt: future,
          warehouse: { name: 'Closed Depot', isAvailable: false },
        }),
      },
    } as any;
    await expect(
      inventoryRepository.reserveBatchTransactional(txWhDown, {
        reliefPlanId: 'p1',
        items: [{ inventoryItemId: 'item-wh', quantity: 10 }],
        idempotencyPrefix: 'k2',
        expiresAt: future,
      })
    ).rejects.toThrow(/unavailable/i);

    // 3. Zero/insufficient stock
    const txNoStock = {
      inventoryReservation: { findUnique: vi.fn().mockResolvedValue(null) },
      inventoryItem: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'item-empty',
          sku: 'MED',
          name: 'Medical Kit',
          quantityOnHand: 10,
          quantityReserved: 10,
          isExpired: false,
          expiresAt: future,
          warehouse: { name: 'East', isAvailable: true },
        }),
      },
    } as any;
    await expect(
      inventoryRepository.reserveBatchTransactional(txNoStock, {
        reliefPlanId: 'p1',
        items: [{ inventoryItemId: 'item-empty', quantity: 1 }],
        idempotencyPrefix: 'k3',
        expiresAt: future,
      })
    ).rejects.toThrow(/Insufficient stock/i);
  });

  it('prevents reducing stock below currently reserved quantity', async () => {
    vi.spyOn(inventoryRepository, 'findById').mockResolvedValue({
      id: 'item-1',
      quantityOnHand: 100,
      quantityReserved: 80,
    } as any);

    await expect(
      inventoryService.adjustStock('item-1', -30, 'Audit', { userId: 'u1', role: 'WAREHOUSE_MANAGER' })
    ).rejects.toThrow(/reserved/i);
  });

  it('releases reserved stock and frees vehicles when an order is cancelled', async () => {
    vi.spyOn(reliefOrdersRepository, 'findById').mockResolvedValue({
      id: 'ord-1',
      reliefPlanId: 'plan-1',
      status: OrderStatus.APPROVED,
      items: [{ inventoryItemId: 'inv-1', quantity: 50 }],
      deliveries: [{ id: 'del-1', vehicleId: 'veh-1' }],
    } as any);

    const txMock = {
      reliefOrder: { update: vi.fn().mockResolvedValue({ id: 'ord-1', status: OrderStatus.CANCELLED }) },
      inventoryReservation: {
        findMany: vi.fn().mockResolvedValue([{ id: 'res-1', inventoryItemId: 'inv-1', quantity: 50 }]),
        update: vi.fn().mockResolvedValue({}),
      },
      inventoryItem: { update: vi.fn().mockResolvedValue({}) },
      delivery: { update: vi.fn().mockResolvedValue({}) },
      vehicle: { update: vi.fn().mockResolvedValue({}) },
    };
    vi.spyOn(prisma, '$transaction').mockImplementation((fn: any) => fn(txMock));

    const cancelled = await reliefOrdersService.cancel('ord-1', 'Zone evacuated', {
      userId: 'u1',
      role: 'LOGISTICS_MANAGER',
    });
    expect(cancelled.status).toBe(OrderStatus.CANCELLED);
    expect(txMock.inventoryItem.update).toHaveBeenCalledWith({
      where: { id: 'inv-1' },
      data: { quantityReserved: { decrement: 50 } },
    });
    expect(txMock.vehicle.update).toHaveBeenCalledWith({
      where: { id: 'veh-1' },
      data: { status: VehicleStatus.AVAILABLE },
    });
  });

  it('prevents cancelling an already fulfilled order', async () => {
    vi.spyOn(reliefOrdersRepository, 'findById').mockResolvedValue({
      id: 'ord-done',
      status: OrderStatus.FULFILLED,
    } as any);

    await expect(
      reliefOrdersService.cancel('ord-done', 'Late cancel', { userId: 'u1', role: 'LOGISTICS_MANAGER' })
    ).rejects.toThrow(/cannot be cancelled/i);
  });
});
