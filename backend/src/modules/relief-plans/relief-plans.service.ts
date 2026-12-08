import {
  AgentExecutionStatus,
  ApprovalStatus,
  DataSourceType,
  IncidentStatus,
  NotificationChannel,
  Prisma,
  ReliefPlanStatus,
  RoleName,
  WorkflowState,
} from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { SOCKET_EVENTS } from '@resqnet/shared-contracts';
import { ForbiddenError, NotFoundError, ValidationError } from '../../common/errors';
import { prisma } from '../../config/prisma';
import { aiServiceClient } from '../../integrations/ai-client';
import { emitPersistedEvent } from '../../realtime/socket';
import { auditLogsService } from '../audit-logs/audit-logs.service';
import {
  DEFAULT_PLANNING_CONFIG,
  runDeterministicAllocation,
} from '../optimization/deterministic-optimizer';
import { ragService } from '../rag/rag.service';
import { approvalsService } from '../approvals/approvals.service';
import { AutonomyMode, evaluateAutonomy } from '../autonomy/autonomy-governor';
import { reliefPlansRepository } from './relief-plans.repository';
import { GenerateReliefPlanInput } from './relief-plans.types';

export const reliefPlansService = {
  async list(incidentId?: string) {
    return reliefPlansRepository.findAll(incidentId);
  },

  async getById(id: string) {
    const plan = await reliefPlansRepository.findById(id);
    if (!plan) throw new NotFoundError('ReliefPlan');
    return plan;
  },

  async generatePlan(
    input: GenerateReliefPlanInput,
    actor: { userId: string; role: string; correlationId?: string }
  ) {
    const autonomyMode = input.autonomyMode ?? 'HUMAN_IN_THE_LOOP';
    if (
      autonomyMode === 'BOUNDED_AUTONOMY' &&
      actor.role !== RoleName.SUPER_ADMIN && actor.role !== RoleName.EMERGENCY_COORDINATOR
    ) {
      throw new ForbiddenError('Bounded autonomy can only be launched by an Emergency Coordinator or Super Admin.');
    }

    if (input.idempotencyKey) {
      const existing = await reliefPlansRepository.findByIdempotencyKey(input.idempotencyKey);
      if (existing) return reliefPlansRepository.findById(existing.id);
    }

    const incident = await prisma.incident.findUnique({
      where: { id: input.incidentId },
      include: {
        affectedZones: { orderBy: { priorityScore: 'desc' } },
        weatherObservations: { orderBy: { observedAt: 'desc' }, take: 5 },
      },
    });
    if (!incident) throw new NotFoundError('Incident');
    if (incident.affectedZones.length === 0) {
      throw new ValidationError('Cannot generate relief plan without at least one affected zone');
    }

    const [warehouses, inventoryItems, suppliers, vehicles, drivers, roadSegments] = await Promise.all([
      prisma.warehouse.findMany({ where: { deletedAt: null } }),
      prisma.inventoryItem.findMany({ include: { warehouse: true } }),
      prisma.supplier.findMany({ where: { isActive: true } }),
      prisma.vehicle.findMany(),
      prisma.driver.findMany(),
      prisma.roadSegment.findMany(),
    ]);

    const workflowId = uuidv4();
    const wfIdemKey = input.idempotencyKey ? `wf-${input.idempotencyKey}` : `wf-${workflowId}`;

    // Persist workflow start BEFORE emitting Socket.IO event
    await prisma.agentWorkflow.create({
      data: {
        id: workflowId,
        incidentId: incident.id,
        currentState: WorkflowState.INCIDENT_VALIDATED,
        idempotencyKey: wfIdemKey,
        stepCount: 1,
      },
    });

    emitPersistedEvent(
      SOCKET_EVENTS.WORKFLOW_UPDATED,
      { workflowId, incidentId: incident.id, state: WorkflowState.ASSESSMENT_STARTED },
      { incidentId: incident.id, correlationId: actor.correlationId, isSimulated: incident.isSimulated }
    );

    const planningConfig = {
      ...DEFAULT_PLANNING_CONFIG,
      planningPeriodDays: input.planningPeriodDays ?? 3,
    };

    // Always run deterministic allocation as authoritative baseline & constraints engine
    const deterministicResult = runDeterministicAllocation({
      zones: incident.affectedZones.map((z) => ({
        id: z.id,
        name: z.name,
        latitude: z.latitude,
        longitude: z.longitude,
        affectedPopulation: z.affectedPopulation,
        severity: z.severity as unknown as import('@resqnet/shared-contracts').SeverityLevel,
        urgencyScore: z.urgencyScore,
        accessVulnerability: z.accessVulnerability,
      })),
      inventory: inventoryItems.map((i) => ({
        id: i.id,
        warehouseId: i.warehouseId,
        warehouseName: i.warehouse.name,
        warehouseLat: i.warehouse.latitude,
        warehouseLng: i.warehouse.longitude,
        warehouseAvailable: i.warehouse.isAvailable,
        sku: i.sku,
        name: i.name,
        category: i.category as unknown as import('@resqnet/shared-contracts').SupplyCategory,
        unit: i.unit,
        unitWeightKg: i.unitWeightKg,
        quantityOnHand: i.quantityOnHand,
        quantityReserved: i.quantityReserved,
        expiresAt: i.expiresAt,
        isExpired: i.isExpired,
      })),
      vehicles: vehicles.map((v) => ({
        id: v.id,
        registrationNo: v.registrationNo,
        name: v.name,
        maxWeightKg: v.maxWeightKg,
        warehouseId: v.warehouseId,
        driverId: v.assignedDriverId,
        status: v.status,
        waterFordingCapable: v.waterFordingCapable,
      })),
      roadSegments: roadSegments as unknown as Parameters<typeof runDeterministicAllocation>[0]['roadSegments'],
      config: planningConfig,
    });

    // Retrieve centralized RAG SOP context scoped across all 8 ResQNet agents
    const ragBundle = await ragService
      .retrieveForAllAgents({
        incidentId: incident.id,
        disasterType: incident.disasterType,
        title: incident.title,
        description: incident.description,
        actor: {
          userId: actor.userId,
          role: actor.role as RoleName,
          correlationId: actor.correlationId,
        },
      })
      .catch(() => ({ ragContextByAgent: {}, citations: [] }));

    // Call Python AI Multi-Agent Orchestrator
    const aiRes = await aiServiceClient.executeWorkflow(
      {
        workflowId,
        idempotencyKey: wfIdemKey,
        incidentId: incident.id,
        incidentPayload: {
          id: incident.id,
          code: incident.code,
          title: incident.title,
          description: incident.description,
          disasterType: incident.disasterType,
          severity: incident.severity,
          latitude: incident.latitude,
          longitude: incident.longitude,
          totalAffectedPopulation: incident.totalAffectedPopulation,
          isSimulated: incident.isSimulated,
        },
        affectedZones: incident.affectedZones as unknown as Array<Record<string, unknown>>,
        warehouses: warehouses as unknown as Array<Record<string, unknown>>,
        inventoryItems: inventoryItems as unknown as Array<Record<string, unknown>>,
        suppliers: suppliers as unknown as Array<Record<string, unknown>>,
        vehicles: vehicles as unknown as Array<Record<string, unknown>>,
        drivers: drivers as unknown as Array<Record<string, unknown>>,
        roadSegments: roadSegments as unknown as Array<Record<string, unknown>>,
        weatherObservations: incident.weatherObservations as unknown as Array<Record<string, unknown>>,
        ragContextByAgent: ragBundle.ragContextByAgent,
        planningConfig: {
          ...planningConfig,
          preferredProvider: input.preferredProvider,
          fallbackEnabled: input.fallbackEnabled ?? true,
          maxWorkflowSeconds: 45,
        },
      },
      actor.correlationId
    );

    const aiUnavailable = !aiRes.ok || aiRes.data.aiUnavailable;
    const executionsToPersist = aiRes.ok
      ? aiRes.data.executions
      : [
          {
            executionId: uuidv4(),
            workflowId,
            agentName: 'supervisor_agent',
            status: AgentExecutionStatus.FALLBACK_DETERMINISTIC,
            provider: null,
            model: null,
            fallbackUsed: true,
            fallbackReason: aiRes.error,
            latencyMs: 0,
            retryCount: 0,
            errorCategory: 'AI_SERVICE_UNREACHABLE',
            errorMessage: aiRes.error,
            outputSummary: {
              mode: 'DETERMINISTIC_FALLBACK',
              optimizationStatus: deterministicResult.optimizationStatus,
            },
            startedAt: new Date().toISOString(),
            completedAt: new Date().toISOString(),
          },
        ];

    // Persist all AgentExecutions before broadcasting
    for (const exec of executionsToPersist) {
      await prisma.agentExecution.create({
        data: {
          id: exec.executionId,
          workflowId,
          agentName: exec.agentName,
          status: exec.status as AgentExecutionStatus,
          providerUsed: exec.provider ?? null,
          modelUsed: exec.model ?? null,
          fallbackUsed: exec.fallbackUsed,
          fallbackReason: exec.fallbackReason ?? null,
          latencyMs: exec.latencyMs,
          retryCount: exec.retryCount,
          errorCategory: exec.errorCategory ?? null,
          errorMessage: exec.errorMessage ?? null,
          outputSummary: exec.outputSummary as Prisma.InputJsonValue,
          startedAt: new Date(exec.startedAt),
          completedAt: exec.completedAt ? new Date(exec.completedAt) : new Date(),
        },
      });

      emitPersistedEvent(
        exec.status === 'FAILED' ? SOCKET_EVENTS.AGENT_FAILED : SOCKET_EVENTS.AGENT_COMPLETED,
        exec,
        { incidentId: incident.id, correlationId: actor.correlationId, isSimulated: incident.isSimulated }
      );
    }

    const aiExplanation =
      aiRes.ok && aiRes.data.proposedPlan && typeof aiRes.data.proposedPlan.explanation === 'string'
        ? aiRes.data.proposedPlan.explanation
        : `Deterministic priority-based relief plan (${deterministicResult.optimizationStatus}). ${deterministicResult.allocationExplanations.slice(0, 3).join(' ')}`;

    const supervisorSummary =
      aiRes.ok && aiRes.data.supervisorReview
        ? aiRes.data.supervisorReview
        : {
            recommendation:
              deterministicResult.allocatedResources.length > 0 ? 'RECOMMEND_HUMAN_REVIEW' : 'INSUFFICIENT_RESOURCES',
            policyPassed: deterministicResult.allocatedResources.length > 0,
            aiUnavailable,
            note: 'Deterministic policy validation passed; human coordinator approval required before stock reservation or dispatch.',
          };

    await reliefPlansRepository.supersedeOldDrafts(incident.id);
    const planCode = `PLAN-${Date.now().toString(36).toUpperCase()}`;
    const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000);
    const autonomyDecision = evaluateAutonomy({
      isSimulatedIncident: incident.isSimulated,
      planExpiresAt: expiresAt,
      allocatedResources: deterministicResult.allocatedResources.map(({ category, quantity }) => ({ category, quantity })),
      unmetDemand: deterministicResult.unmetDemand.map(({ category, requestedQuantity, unmetQuantity }) => ({
        category,
        requestedQuantity,
        unmetQuantity,
      })),
      vehicleAssignments: deterministicResult.vehicleAssignments.map(({ assignedWeightKg, maxWeightKg }) => ({
        assignedWeightKg,
        maxWeightKg,
      })),
      routeCandidates: deterministicResult.routeCandidates.map(({ isFeasible }) => ({ isFeasible })),
    }, autonomyMode as AutonomyMode);

    const plan = await prisma.$transaction(async (tx) => {
      const createdPlan = await tx.reliefPlan.create({
        data: {
          code: planCode,
          incidentId: incident.id,
          workflowId,
          status: ReliefPlanStatus.PENDING_APPROVAL,
          optimizationStatus: deterministicResult.optimizationStatus,
          planningAssumptions: deterministicResult.planningAssumptions as Prisma.InputJsonValue,
          resourceDemand: deterministicResult.resourceDemand as Prisma.InputJsonValue,
          allocatedResources: deterministicResult.allocatedResources as Prisma.InputJsonValue,
          unmetDemand: deterministicResult.unmetDemand as Prisma.InputJsonValue,
          vehicleAssignments: deterministicResult.vehicleAssignments as Prisma.InputJsonValue,
          routeCandidates: deterministicResult.routeCandidates as Prisma.InputJsonValue,
          excludedRoads: deterministicResult.excludedRoads as Prisma.InputJsonValue,
          allocationExplanations: deterministicResult.allocationExplanations as Prisma.InputJsonValue,
          aiExplanation,
          supervisorSummary: {
            ...(supervisorSummary as Record<string, unknown>),
            ragCitationCount: ragBundle.citations.length,
            autonomyDecision,
          } as unknown as Prisma.InputJsonValue,
          ragCitations: (
            aiRes.ok && Array.isArray(aiRes.data.ragCitations) && aiRes.data.ragCitations.length > 0
              ? aiRes.data.ragCitations
              : ragBundle.citations
          ) as unknown as Prisma.InputJsonValue,
          idempotencyKey: input.idempotencyKey,
          expiresAt,
        },
      });

      await tx.approval.create({
        data: {
          incidentId: incident.id,
          reliefPlanId: createdPlan.id,
          status: ApprovalStatus.PENDING,
          planVersion: createdPlan.version,
          aiRecommendation: String(
            (supervisorSummary as Record<string, unknown>).recommendation ?? 'HUMAN_APPROVAL_REQUIRED'
          ),
          policyChecks: {
            ...(supervisorSummary as Record<string, unknown>),
            autonomyDecision,
          } as unknown as Prisma.InputJsonValue,
          expiresAt,
        },
      });

      await tx.agentWorkflow.update({
        where: { id: workflowId },
        data: {
          currentState: WorkflowState.HUMAN_APPROVAL_PENDING,
          stepCount: executionsToPersist.length + 1,
          aiUnavailable,
          completedAt: new Date(),
        },
      });

      await tx.incident.update({
        where: { id: incident.id },
        data: { status: IncidentStatus.AWAITING_APPROVAL },
      });

      await tx.notification.create({
        data: {
          incidentId: incident.id,
          channel: NotificationChannel.OPERATIONAL_ALERT,
          title: autonomyDecision.autoExecute ? `Bounded Autonomy: ${createdPlan.code}` : `Human Approval Required: ${createdPlan.code}`,
          message: autonomyDecision.autoExecute
            ? `All autonomy checks passed for simulated incident ${incident.title}. An atomic reservation and dispatch-record transaction will run next; a failed commit leaves the plan queued for coordinator review.`
            : `Relief plan ${createdPlan.code} generated for ${incident.title}. Review allocations, excluded roads, and unmet demand before dispatch. ${autonomyDecision.summary}`,
          severity: incident.severity,
          isDraft: false,
          metadata: { reliefPlanId: createdPlan.id, aiUnavailable },
        },
      });

      return createdPlan;
    }, { maxWait: 10_000, timeout: 30_000 });

    await auditLogsService.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'RELIEF_PLAN_GENERATED',
      resourceType: 'ReliefPlan',
      resourceId: plan.id,
      correlationId: actor.correlationId,
      afterState: {
        planCode: plan.code,
        optimizationStatus: plan.optimizationStatus,
        aiUnavailable,
        allocatedItems: deterministicResult.allocatedResources.length,
        unmetItems: deterministicResult.unmetDemand.length,
      },
    });

    emitPersistedEvent(SOCKET_EVENTS.PLAN_GENERATED, plan, {
      incidentId: incident.id,
      correlationId: actor.correlationId,
      isSimulated: incident.isSimulated,
    });

    let autoExecutionCompleted = false;
    let finalAutonomyDecision = autonomyDecision;
    if (autonomyDecision.autoExecute) {
      try {
        const approval = await prisma.approval.findFirst({
          where: { reliefPlanId: plan.id, status: ApprovalStatus.PENDING },
          orderBy: { createdAt: 'desc' },
        });
        if (!approval) throw new Error('Pending approval record was not created.');
        await approvalsService.decide(
          approval.id,
          {
            decision: 'APPROVE',
            notes: 'Bounded autonomy execution: every guardrail passed for this simulated incident.',
            idempotencyKey: `autonomy-${plan.id}`,
            confirmedExecution: true,
          },
          { ...actor, autonomous: true }
        );
        autoExecutionCompleted = true;
      } catch {
        finalAutonomyDecision = {
          ...autonomyDecision,
          autoExecute: false,
          summary: 'Guardrails passed, but the atomic execution did not commit. The plan remains pending for human review.',
          checks: [
            ...autonomyDecision.checks,
            {
              id: 'execution-commit',
              label: 'Inventory and dispatch transaction committed',
              passed: false,
              detail: 'No inventory reservation or delivery was committed; coordinator review is required.',
            },
          ],
        };
        await prisma.reliefPlan.update({
          where: { id: plan.id },
          data: {
            supervisorSummary: {
              ...(supervisorSummary as Record<string, unknown>),
              ragCitationCount: ragBundle.citations.length,
              autonomyDecision: finalAutonomyDecision,
            } as unknown as Prisma.InputJsonValue,
          },
        });
        await auditLogsService.record({
          actorId: actor.userId,
          actorRole: actor.role,
          action: 'BOUNDED_AUTONOMY_ESCALATED_TO_HUMAN',
          resourceType: 'ReliefPlan',
          resourceId: plan.id,
          correlationId: actor.correlationId,
          afterState: { reason: finalAutonomyDecision.summary },
        });
      }
    }

    if (!autoExecutionCompleted) {
      emitPersistedEvent(
        SOCKET_EVENTS.APPROVAL_REQUIRED,
        { reliefPlanId: plan.id, planCode: plan.code, incidentId: incident.id, autonomyDecision: finalAutonomyDecision },
        { incidentId: incident.id, correlationId: actor.correlationId, isSimulated: incident.isSimulated }
      );
    }
    emitPersistedEvent(
      SOCKET_EVENTS.WORKFLOW_UPDATED,
      {
        workflowId,
        incidentId: incident.id,
        state: autoExecutionCompleted ? WorkflowState.DELIVERY_CREATED : WorkflowState.HUMAN_APPROVAL_PENDING,
        aiUnavailable,
        autonomyDecision: finalAutonomyDecision,
      },
      { incidentId: incident.id, correlationId: actor.correlationId, isSimulated: incident.isSimulated }
    );

    return reliefPlansRepository.findById(plan.id);
  },
};
