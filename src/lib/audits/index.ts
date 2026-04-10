import type { AuditFunction, AuditType } from "./types";
import { roleAppropriateness } from "./role-appropriateness";
import { ticketJustification } from "./ticket-justification";
import { accessMatchesRequest } from "./access-matches-request";
import { segregationOfDuties } from "./segregation-of-duties";
import { timelyOffboarding } from "./timely-offboarding";

export const auditFunctions: Record<AuditType, AuditFunction> = {
  ROLE_APPROPRIATENESS: roleAppropriateness,
  TICKET_JUSTIFICATION: ticketJustification,
  ACCESS_MATCHES_REQUEST: accessMatchesRequest,
  SEGREGATION_OF_DUTIES: segregationOfDuties,
  TIMELY_OFFBOARDING: timelyOffboarding,
};

export const ALL_AUDIT_TYPES: AuditType[] = Object.keys(auditFunctions) as AuditType[];

export const AUDIT_TYPE_LABELS: Record<AuditType, string> = {
  ROLE_APPROPRIATENESS: "Role Appropriateness",
  TICKET_JUSTIFICATION: "Ticket Justification",
  ACCESS_MATCHES_REQUEST: "Access Matches Request",
  SEGREGATION_OF_DUTIES: "Segregation of Duties",
  TIMELY_OFFBOARDING: "Timely Offboarding",
};

export type { AuditType, AuditFunction, FindingInput, Severity } from "./types";
