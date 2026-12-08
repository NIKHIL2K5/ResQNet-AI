import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ApprovalStatus, ReliefPlanStatus } from '@prisma/client';
import { approvalsService } from '../src/modules/approvals/approvals.service';
import { approvalsRepository } from '../src/modules/approvals/approvals.repository';
import { prisma } from '../src/config/prisma';

describe('Approval Safety & Stale/Concurrent Guards', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects stale/expired plan approval and marks records EXPIRED', async () => {
    const expiredDate = new Date(Date.now() - 60_000);
    vi.spyOn(approvalsRepository, 'findById').mockResolvedValue({
      id: 'apr-1',
      incidentId: 'inc-1',
      reliefPlanId: 'plan-1',
      status: ApprovalStatus.PENDING,
      planVersion: 1,
      expiresAt: expiredDate,
      incident: { id: 'inc-1', isSimulated: true },
      reliefPlan: {
        id: 'plan-1',
        incidentId: 'inc-1',
        status: ReliefPlanStatus.PENDING_APPROVAL,
        expiresAt: expiredDate,
        allocatedResources: [],
        vehicleAssignments: [],
      },
    } as any);

    const updateApr = vi.spyOn(prisma.approval, 'update').mockResolvedValue({} as any);
    const updatePlan = vi.spyOn(prisma.reliefPlan, 'update').mockResolvedValue({} as any);

    await expect(
      approvalsService.decide(
        'apr-1',
        { decision: 'APPROVE', confirmedExecution: true },
        { userId: 'u1', role: 'EMERGENCY_COORDINATOR' }
      )
    ).rejects.toThrow(/expired/i);

    expect(updateApr).toHaveBeenCalledWith({
      where: { id: 'apr-1' },
      data: { status: ApprovalStatus.EXPIRED },
    });
    expect(updatePlan).toHaveBeenCalledWith({
      where: { id: 'plan-1' },
      data: { status: ReliefPlanStatus.EXPIRED },
    });
  });

  it('rejects duplicate approval attempts when status is no longer PENDING', async () => {
    const future = new Date(Date.now() + 3600_000);
    vi.spyOn(approvalsRepository, 'findById').mockResolvedValue({
      id: 'apr-2',
      incidentId: 'inc-1',
      reliefPlanId: 'plan-1',
      status: ApprovalStatus.APPROVED,
      planVersion: 1,
      expiresAt: future,
      incident: { id: 'inc-1', isSimulated: true },
      reliefPlan: {
        id: 'plan-1',
        incidentId: 'inc-1',
        status: ReliefPlanStatus.APPROVED,
        expiresAt: future,
      },
    } as any);

    await expect(
      approvalsService.decide(
        'apr-2',
        { decision: 'APPROVE', confirmedExecution: true },
        { userId: 'u1', role: 'EMERGENCY_COORDINATOR' }
      )
    ).rejects.toThrow(/already processed/i);
  });

  it('rejects approval if reliefPlan.incidentId mismatches approval.incidentId', async () => {
    const future = new Date(Date.now() + 3600_000);
    vi.spyOn(approvalsRepository, 'findById').mockResolvedValue({
      id: 'apr-3',
      incidentId: 'inc-1',
      reliefPlanId: 'plan-1',
      status: ApprovalStatus.PENDING,
      planVersion: 1,
      expiresAt: future,
      incident: { id: 'inc-1', isSimulated: true },
      reliefPlan: {
        id: 'plan-1',
        incidentId: 'inc-OTHER',
        status: ReliefPlanStatus.PENDING_APPROVAL,
        expiresAt: future,
      },
    } as any);

    await expect(
      approvalsService.decide(
        'apr-3',
        { decision: 'APPROVE', confirmedExecution: true },
        { userId: 'u1', role: 'EMERGENCY_COORDINATOR' }
      )
    ).rejects.toThrow(/mismatch/i);
  });
});
