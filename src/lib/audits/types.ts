export type AuditType =
  | "ROLE_APPROPRIATENESS"
  | "TICKET_JUSTIFICATION"
  | "ACCESS_MATCHES_REQUEST"
  | "SEGREGATION_OF_DUTIES"
  | "TIMELY_OFFBOARDING";

export type Severity = "HIGH" | "MEDIUM" | "LOW" | "INFO";

export interface FindingInput {
  auditRunId: string;
  auditType: AuditType;
  severity: Severity;
  personId?: string;
  roleAssignmentId?: string;
  ticketId?: string;
  summary: string;
  detail: string;
}

export interface AuditFunction {
  type: AuditType;
  run(auditRunId: string): Promise<FindingInput[]>;
}
