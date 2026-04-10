import { z } from "zod";
import { prisma } from "@/lib/db";
import { generateAuditAssessment, batchItems } from "@/lib/ai";
import type { AuditFunction, FindingInput } from "./types";

const justificationSchema = z.object({
  assessments: z.array(
    z.object({
      index: z.number(),
      adequate: z.boolean(),
      reasoning: z.string(),
    })
  ),
});

const SYSTEM_PROMPT = `You are an IT access control auditor. For each access request ticket, evaluate whether the justification adequately explains why the person needs this access. Consider:
- Is the justification specific enough?
- Does it relate to the person's job function?
- Is it a legitimate business reason?

Return your assessment for each item.`;

export const ticketJustification: AuditFunction = {
  type: "TICKET_JUSTIFICATION",

  async run(auditRunId: string): Promise<FindingInput[]> {
    const findings: FindingInput[] = [];

    // Phase 1: Coverage check - role assignments without tickets
    const assignments = await prisma.roleAssignment.findMany({
      where: { removedDate: null },
      include: { person: true },
    });

    const tickets = await prisma.ticket.findMany({
      include: { beneficiary: true, requester: true },
    });

    // Build lookup: personId+roleName -> ticket
    const ticketLookup = new Map<string, typeof tickets[0]>();
    for (const ticket of tickets) {
      if (ticket.beneficiaryId && ticket.requestedRole) {
        const key = `${ticket.beneficiaryId}:${ticket.requestedRole.toLowerCase()}`;
        ticketLookup.set(key, ticket);
      }
    }

    const unmatched: typeof assignments = [];
    const matched: { assignment: typeof assignments[0]; ticket: typeof tickets[0] }[] = [];

    for (const assignment of assignments) {
      const key = `${assignment.personId}:${assignment.roleName.toLowerCase()}`;
      const ticket = ticketLookup.get(key);

      if (!ticket) {
        // Try fuzzy: just by personId
        const personTickets = tickets.filter(
          (t) => t.beneficiaryId === assignment.personId
        );
        const fuzzyMatch = personTickets.find((t) =>
          t.requestedRole?.toLowerCase().includes(assignment.roleName.toLowerCase()) ||
          assignment.roleName.toLowerCase().includes(t.requestedRole?.toLowerCase() || "___")
        );

        if (fuzzyMatch) {
          matched.push({ assignment, ticket: fuzzyMatch });
        } else {
          unmatched.push(assignment);
        }
      } else {
        matched.push({ assignment, ticket });
      }
    }

    // Create findings for unmatched assignments
    for (const assignment of unmatched) {
      findings.push({
        auditRunId,
        auditType: "TICKET_JUSTIFICATION",
        severity: "HIGH",
        personId: assignment.personId,
        roleAssignmentId: assignment.id,
        summary: `No ticket found for ${assignment.person.name}'s "${assignment.roleName}" role`,
        detail: `${assignment.person.name} has the "${assignment.roleName}" role but no corresponding access request ticket was found. Every permission must have an approved ticket.`,
      });
    }

    // Phase 2: Justification quality check for matched pairs
    const pairsWithJustification = matched.filter(
      (m) => m.ticket.justification
    );

    if (pairsWithJustification.length > 0) {
      const batches = batchItems(pairsWithJustification, 15);

      for (const batch of batches) {
        const items = batch.map((m, i) => ({
          index: i,
          personName: m.assignment.person.name,
          jobTitle: m.assignment.person.jobTitle || "Unknown",
          department: m.assignment.person.department || "Unknown",
          roleName: m.assignment.roleName,
          justification: m.ticket.justification,
        }));

        try {
          const result = await generateAuditAssessment(
            SYSTEM_PROMPT,
            `Evaluate these justifications:\n${JSON.stringify(items, null, 2)}`,
            justificationSchema,
            "JustificationAssessments"
          );

          for (const assessment of result.assessments) {
            if (!assessment.adequate && batch[assessment.index]) {
              const { assignment, ticket } = batch[assessment.index];
              findings.push({
                auditRunId,
                auditType: "TICKET_JUSTIFICATION",
                severity: "MEDIUM",
                personId: assignment.personId,
                roleAssignmentId: assignment.id,
                ticketId: ticket.id,
                summary: `Inadequate justification for ${assignment.person.name}'s "${assignment.roleName}" (ticket ${ticket.ticketId})`,
                detail: `${assessment.reasoning}\n\nJustification provided: "${ticket.justification}"`,
              });
            }
          }
        } catch (error) {
          console.error("Ticket justification LLM error:", error);
        }
      }
    }

    return findings;
  },
};
