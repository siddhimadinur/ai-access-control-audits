import { prisma } from "@/lib/db";
import type { AuditFunction, FindingInput } from "./types";

export const segregationOfDuties: AuditFunction = {
  type: "SEGREGATION_OF_DUTIES",

  async run(auditRunId: string): Promise<FindingInput[]> {
    const findings: FindingInput[] = [];

    const tickets = await prisma.ticket.findMany({
      include: {
        requester: true,
        approver: true,
        beneficiary: true,
      },
    });

    for (const ticket of tickets) {
      // Check: approver !== requester
      if (ticket.requesterId && ticket.approverId) {
        if (ticket.requesterId === ticket.approverId) {
          findings.push({
            auditRunId,
            auditType: "SEGREGATION_OF_DUTIES",
            severity: "HIGH",
            personId: ticket.requesterId,
            ticketId: ticket.id,
            summary: `Self-approved ticket: ${ticket.requester?.name || "Unknown"} approved their own request (${ticket.ticketId})`,
            detail: `Ticket ${ticket.ticketId}: ${ticket.requester?.name || "Unknown"} is both the requester and approver. The approver of permissions must be different from the person requesting them.`,
          });
        }
      }

      // Check: approver !== beneficiary
      if (ticket.approverId && ticket.beneficiaryId) {
        if (ticket.approverId === ticket.beneficiaryId) {
          findings.push({
            auditRunId,
            auditType: "SEGREGATION_OF_DUTIES",
            severity: "MEDIUM",
            personId: ticket.beneficiaryId,
            ticketId: ticket.id,
            summary: `Approver is beneficiary: ${ticket.approver?.name || "Unknown"} approved access for themselves (${ticket.ticketId})`,
            detail: `Ticket ${ticket.ticketId}: ${ticket.approver?.name || "Unknown"} approved a ticket that grants access to themselves. The approver should not be the person receiving the access.`,
          });
        }
      }

      // Also check by name if IDs aren't linked but names match
      if (!ticket.requesterId && !ticket.approverId) {
        // Can't check without person links
        continue;
      }
    }

    return findings;
  },
};
