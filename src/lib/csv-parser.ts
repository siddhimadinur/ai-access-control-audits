import Papa from "papaparse";

export interface ParsedCSV {
  headers: string[];
  rows: Record<string, string>[];
}

export function parseCSV(content: string): ParsedCSV {
  const result = Papa.parse<Record<string, string>>(content, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header) => header.trim(),
  });
  return {
    headers: result.meta.fields ?? [],
    rows: result.data,
  };
}

type ImportType = "ROLES" | "TICKETS" | "TERMINATIONS";

interface MappingSuggestion {
  sourceColumn: string;
  targetField: string;
  confidence: number;
}

const CANONICAL_FIELDS: Record<ImportType, string[]> = {
  ROLES: [
    "employeeId",
    "employeeName",
    "email",
    "department",
    "jobTitle",
    "jobDescription",
    "roleName",
    "roleLevel",
    "assignedDate",
    "removedDate",
    "terminationDate",
  ],
  TICKETS: [
    "ticketId",
    "requesterId",
    "requesterName",
    "approverId",
    "approverName",
    "beneficiaryId",
    "beneficiaryName",
    "requestedRole",
    "requestedAccess",
    "justification",
    "status",
    "createdDate",
    "resolvedDate",
  ],
  TERMINATIONS: ["employeeId", "employeeName", "terminationDate"],
};

const REQUIRED_FIELDS: Record<ImportType, string[]> = {
  ROLES: ["employeeName", "roleName"],
  TICKETS: ["ticketId"],
  TERMINATIONS: ["employeeName", "terminationDate"],
};

// Fuzzy matching patterns: canonical field -> possible column header variations
const FIELD_PATTERNS: Record<string, RegExp[]> = {
  employeeId: [/employee.?id/i, /emp.?id/i, /staff.?id/i, /worker.?id/i, /^id$/i],
  employeeName: [/employee.?name/i, /emp.?name/i, /full.?name/i, /^name$/i, /staff.?name/i, /worker.?name/i],
  email: [/e.?mail/i, /email.?address/i],
  department: [/department/i, /dept/i, /division/i, /group/i, /team/i],
  jobTitle: [/job.?title/i, /title/i, /position/i, /role.?title/i],
  jobDescription: [/job.?desc/i, /description/i, /duties/i, /responsibilities/i],
  roleName: [/role.?name/i, /^role$/i, /netsuite.?role/i, /access.?role/i, /permission/i],
  roleLevel: [/role.?level/i, /level/i, /access.?level/i, /permission.?level/i],
  assignedDate: [/assign.?date/i, /granted.?date/i, /start.?date/i, /effective.?date/i, /date.?assign/i],
  removedDate: [/remove.?date/i, /revoke.?date/i, /end.?date/i, /date.?remove/i, /deactivat/i],
  terminationDate: [/terminat/i, /term.?date/i, /end.?date/i, /leave.?date/i, /departure/i, /exit.?date/i, /last.?day/i],
  ticketId: [/ticket.?id/i, /ticket.?#/i, /ticket.?num/i, /request.?id/i, /^id$/i, /case.?id/i, /incident/i],
  requesterId: [/requester.?id/i, /requested.?by.?id/i],
  requesterName: [/requester/i, /requested.?by/i, /submitter/i, /requestor/i],
  approverId: [/approver.?id/i, /approved.?by.?id/i, /authoriz/i],
  approverName: [/approver/i, /approved.?by/i, /authoriz/i, /manager/i],
  beneficiaryId: [/beneficiary.?id/i, /user.?id/i, /for.?id/i],
  beneficiaryName: [/beneficiary/i, /for.?user/i, /for.?employee/i, /access.?for/i],
  requestedRole: [/requested.?role/i, /role.?requested/i, /access.?requested/i],
  requestedAccess: [/requested.?access/i, /access.?request/i, /access.?desc/i],
  justification: [/justification/i, /reason/i, /business.?reason/i, /purpose/i, /rationale/i],
  status: [/^status$/i, /ticket.?status/i, /state/i, /approval.?status/i],
  createdDate: [/created/i, /create.?date/i, /submit.?date/i, /open.?date/i],
  resolvedDate: [/resolved/i, /resolve.?date/i, /close.?date/i, /completion/i],
};

export function autoDetectMappings(
  headers: string[],
  importType: ImportType
): MappingSuggestion[] {
  const canonicalFields = CANONICAL_FIELDS[importType];
  const suggestions: MappingSuggestion[] = [];
  const usedFields = new Set<string>();

  for (const header of headers) {
    let bestMatch: { field: string; confidence: number } | null = null;

    for (const field of canonicalFields) {
      if (usedFields.has(field)) continue;

      const patterns = FIELD_PATTERNS[field];
      if (!patterns) continue;

      for (const pattern of patterns) {
        if (pattern.test(header)) {
          const confidence = header.toLowerCase().replace(/[^a-z]/g, "").includes(field.toLowerCase())
            ? 0.95
            : 0.75;

          if (!bestMatch || confidence > bestMatch.confidence) {
            bestMatch = { field, confidence };
          }
          break;
        }
      }
    }

    if (bestMatch) {
      suggestions.push({
        sourceColumn: header,
        targetField: bestMatch.field,
        confidence: bestMatch.confidence,
      });
      usedFields.add(bestMatch.field);
    }
  }

  return suggestions;
}

export function getCanonicalFields(importType: ImportType) {
  return CANONICAL_FIELDS[importType];
}

export function getRequiredFields(importType: ImportType) {
  return REQUIRED_FIELDS[importType];
}

export function detectImportType(headers: string[]): ImportType | null {
  const lower = headers.map((h) => h.toLowerCase().replace(/[^a-z]/g, ""));

  // Check for terminations first (most specific — fewest columns, has termination date)
  const hasTermination = lower.some(
    (h) =>
      h.includes("terminat") ||
      h.includes("lastday") ||
      h.includes("exitdate") ||
      h.includes("departure")
  );
  const hasRole = lower.some(
    (h) =>
      h.includes("rolename") ||
      h.includes("netsuiterole") ||
      h.includes("accessrole") ||
      (h === "role")
  );
  const hasTicket = lower.some(
    (h) =>
      h.includes("ticket") ||
      h.includes("requestid") ||
      h.includes("caseid") ||
      h.includes("incidentid")
  );
  const hasApprover = lower.some(
    (h) => h.includes("approver") || h.includes("approvedby")
  );
  const hasJustification = lower.some(
    (h) => h.includes("justification") || h.includes("businessreason")
  );

  // Tickets: has ticket ID + approver/justification fields
  if (hasTicket && (hasApprover || hasJustification)) {
    return "TICKETS";
  }

  // Roles: has role column + no ticket ID
  if (hasRole && !hasTicket) {
    return "ROLES";
  }

  // Terminations: has termination date + no role + no ticket
  if (hasTermination && !hasRole && !hasTicket) {
    return "TERMINATIONS";
  }

  // If has role, default to ROLES
  if (hasRole) return "ROLES";
  // If has termination, default to TERMINATIONS
  if (hasTermination) return "TERMINATIONS";

  return null;
}
