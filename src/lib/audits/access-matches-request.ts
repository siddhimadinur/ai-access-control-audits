import { z } from "zod";
import { prisma } from "@/lib/db";
import { generateAuditAssessment, batchItems } from "@/lib/ai";
import type { AuditFunction, FindingInput } from "./types";

const matchSchema = z.object({
  assessments: z.array(
    z.object({
      index: z.number(),
      matches: z.boolean(),
      scopeExceeded: z.boolean(),
      reasoning: z.string(),
    })
  ),
});

const SYSTEM_PROMPT = `You are an IT access control auditor. For each pair of requested access and granted access, determine:
1. Whether the granted role/access matches what was requested (they may have different names but refer to the same thing)
2. Whether the granted access exceeds what was requested (e.g., requested "View" but got "Full Access")

Return your assessment for each item.`;

export const accessMatchesRequest: AuditFunction = {
  type: "ACCESS_MATCHES_REQUEST",

  async run(auditRunId: string): Promise<FindingInput[]> {
    const findings: FindingInput[] = [];

    const tickets = await prisma.ticket.findMany({
      where: {
        requestedRole: { not: null },
        beneficiaryId: { not: null },
      },
      include: {
        beneficiary: {
          include: { roleAssignments: true },
        },
      },
    });

    const toCheck: {
      ticket: typeof tickets[0];
      assignment: NonNullable<typeof tickets[0]["beneficiary"]>["roleAssignments"][0];
    }[] = [];

    for (const ticket of tickets) {
      if (!ticket.beneficiary) continue;

      for (const assignment of ticket.beneficiary.roleAssignments) {
        // Exact match - skip
        if (
          assignment.roleName.toLowerCase() ===
          ticket.requestedRole!.toLowerCase()
        ) {
          continue;
        }

        toCheck.push({ ticket, assignment });
      }
    }

    if (toCheck.length === 0) return findings;

    const batches = batchItems(toCheck, 15);

    for (const batch of batches) {
      const items = batch.map((item, i) => ({
        index: i,
        personName: item.ticket.beneficiary!.name,
        requestedRole: item.ticket.requestedRole,
        requestedAccess: item.ticket.requestedAccess || "N/A",
        grantedRole: item.assignment.roleName,
        grantedLevel: item.assignment.roleLevel || "N/A",
      }));

      try {
        const result = await generateAuditAssessment(
          SYSTEM_PROMPT,
          `Check these requested vs granted access pairs:\n${JSON.stringify(items, null, 2)}`,
          matchSchema,
          "AccessMatchAssessments"
        );

        for (const assessment of result.assessments) {
          const item = batch[assessment.index];
          if (!item) continue;

          if (!assessment.matches) {
            findings.push({
              auditRunId,
              auditType: "ACCESS_MATCHES_REQUEST",
              severity: "HIGH",
              personId: item.ticket.beneficiaryId!,
              roleAssignmentId: item.assignment.id,
              ticketId: item.ticket.id,
              summary: `Access mismatch: ${item.ticket.beneficiary!.name} requested "${item.ticket.requestedRole}" but has "${item.assignment.roleName}"`,
              detail: `${assessment.reasoning}\n\nRequested: ${item.ticket.requestedRole}\nGranted: ${item.assignment.roleName}`,
            });
          } else if (assessment.scopeExceeded) {
            findings.push({
              auditRunId,
              auditType: "ACCESS_MATCHES_REQUEST",
              severity: "MEDIUM",
              personId: item.ticket.beneficiaryId!,
              roleAssignmentId: item.assignment.id,
              ticketId: item.ticket.id,
              summary: `Scope exceeded: ${item.ticket.beneficiary!.name} has broader access than requested (${item.ticket.requestedRole} vs ${item.assignment.roleName})`,
              detail: `${assessment.reasoning}\n\nRequested: ${item.ticket.requestedRole}\nGranted: ${item.assignment.roleName} (${item.assignment.roleLevel || "N/A"})`,
            });
          }
        }
      } catch (error) {
        console.error("Access matches request LLM error:", error);
      }
    }

    return findings;
  },
};
