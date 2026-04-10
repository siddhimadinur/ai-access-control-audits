import { prisma } from "@/lib/db";
import { differenceInCalendarDays, isWeekend, addDays } from "date-fns";
import type { AuditFunction, FindingInput } from "./types";

function countBusinessDays(start: Date, end: Date): number {
  let count = 0;
  let current = addDays(start, 1);
  while (current <= end) {
    if (!isWeekend(current)) {
      count++;
    }
    current = addDays(current, 1);
  }
  return count;
}

export const timelyOffboarding: AuditFunction = {
  type: "TIMELY_OFFBOARDING",

  async run(auditRunId: string): Promise<FindingInput[]> {
    const findings: FindingInput[] = [];

    const terminatedPersons = await prisma.person.findMany({
      where: {
        terminationDate: { not: null },
      },
      include: {
        roleAssignments: true,
      },
    });

    for (const person of terminatedPersons) {
      const termDate = person.terminationDate!;

      for (const role of person.roleAssignments) {
        if (!role.removedDate) {
          // Access was never removed
          const daysSinceTermination = differenceInCalendarDays(
            new Date(),
            termDate
          );
          findings.push({
            auditRunId,
            auditType: "TIMELY_OFFBOARDING",
            severity: "HIGH",
            personId: person.id,
            roleAssignmentId: role.id,
            summary: `Access never removed: ${person.name} terminated ${daysSinceTermination} days ago, still has "${role.roleName}"`,
            detail: `${person.name} was terminated on ${termDate.toISOString().split("T")[0]} but their "${role.roleName}" role has never been removed. Access must be removed within 5 business days of termination.`,
          });
        } else {
          // Check if removed within 5 business days
          const businessDays = countBusinessDays(termDate, role.removedDate);
          if (businessDays > 5) {
            findings.push({
              auditRunId,
              auditType: "TIMELY_OFFBOARDING",
              severity: "MEDIUM",
              personId: person.id,
              roleAssignmentId: role.id,
              summary: `Late removal: ${person.name}'s "${role.roleName}" removed ${businessDays} business days after termination`,
              detail: `${person.name} was terminated on ${termDate.toISOString().split("T")[0]}. Their "${role.roleName}" role was removed on ${role.removedDate.toISOString().split("T")[0]}, which is ${businessDays} business days later. Access must be removed within 5 business days.`,
            });
          }
        }
      }
    }

    return findings;
  },
};
