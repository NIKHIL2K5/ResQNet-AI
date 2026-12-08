export interface DecideApprovalInput {
  decision: 'APPROVE' | 'REJECT' | 'REQUEST_MODIFICATION';
  notes?: string;
  idempotencyKey?: string;
  confirmedExecution: boolean;
}
