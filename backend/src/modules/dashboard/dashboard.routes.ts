import { Router, Request, Response, NextFunction } from 'express';
import { ApprovalStatus, DeliveryStatus, IncidentStatus, SeverityLevel, VehicleStatus } from '@prisma/client';
import { authenticate } from '../../middleware/auth';
import { prisma } from '../../config/prisma';
import { sendSuccess } from '../../common/response';

const router = Router();
router.use(authenticate);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const [
      activeIncidents,
      criticalEmergencies,
      incidentsList,
      inventoryItems,
      vehiclesAvailable,
      totalVehicles,
      pendingApprovals,
      activeDeliveries,
      recentAuditLogs,
      recentExecutions,
      deliveriesAll,
    ] = await Promise.all([
      prisma.incident.count({
        where: { deletedAt: null, status: { notIn: [IncidentStatus.RESOLVED, IncidentStatus.CANCELLED] } },
      }),
      prisma.incident.count({
        where: {
          deletedAt: null,
          severity: SeverityLevel.CRITICAL,
          status: { notIn: [IncidentStatus.RESOLVED, IncidentStatus.CANCELLED] },
        },
      }),
      prisma.incident.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 8,
        include: { affectedZones: true },
      }),
      prisma.inventoryItem.findMany({
        where: { isExpired: false },
        include: { warehouse: { select: { name: true, isAvailable: true } } },
      }),
      prisma.vehicle.count({ where: { status: VehicleStatus.AVAILABLE } }),
      prisma.vehicle.count(),
      prisma.approval.count({ where: { status: ApprovalStatus.PENDING } }),
      prisma.delivery.count({
        where: { status: { in: [DeliveryStatus.PENDING_DISPATCH, DeliveryStatus.DISPATCHED, DeliveryStatus.IN_TRANSIT, DeliveryStatus.ARRIVED] } },
      }),
      prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: { actor: { select: { fullName: true, email: true } } },
      }),
      prisma.agentExecution.findMany({
        orderBy: { startedAt: 'desc' },
        take: 16,
      }),
      prisma.delivery.findMany({ select: { status: true } }),
    ]);

    const totalAffectedPopulation = incidentsList
      .filter((i) => i.status !== IncidentStatus.RESOLVED && i.status !== IncidentStatus.CANCELLED)
      .reduce((sum, i) => sum + i.totalAffectedPopulation, 0);

    const availableSupplies = inventoryItems.reduce(
      (sum, item) => sum + Math.max(0, item.quantityOnHand - item.quantityReserved),
      0
    );

    const resourceShortages = inventoryItems.filter(
      (item) => item.quantityOnHand - item.quantityReserved <= item.minThreshold
    ).length;

    const categoryTotals: Record<string, { onHand: number; reserved: number; available: number }> = {};
    for (const item of inventoryItems) {
      const cat = item.category;
      if (!categoryTotals[cat]) categoryTotals[cat] = { onHand: 0, reserved: 0, available: 0 };
      categoryTotals[cat].onHand += item.quantityOnHand;
      categoryTotals[cat].reserved += item.quantityReserved;
      categoryTotals[cat].available += Math.max(0, item.quantityOnHand - item.quantityReserved);
    }

    const deliveryStatusCounts: Record<string, number> = {};
    for (const d of deliveriesAll) {
      deliveryStatusCounts[d.status] = (deliveryStatusCounts[d.status] ?? 0) + 1;
    }

    sendSuccess(req, res, {
      kpis: {
        activeIncidents,
        totalAffectedPopulation,
        criticalEmergencies,
        availableSupplies,
        vehiclesAvailable,
        totalVehicles,
        pendingApprovals,
        activeDeliveries,
        resourceShortages,
      },
      resourceUtilization: Object.entries(categoryTotals).map(([category, vals]) => ({
        category,
        ...vals,
      })),
      deliveryProgress: Object.entries(deliveryStatusCounts).map(([status, count]) => ({
        status,
        count,
      })),
      recentIncidents: incidentsList,
      recentExecutions,
      recentAuditLogs,
    });
  } catch (err) {
    next(err);
  }
});

export const dashboardRoutes = router;
