import { z } from "zod";
import { prisma } from "@/lib/db";
import { generateAuditAssessment, batchItems } from "@/lib/ai";
import type { AuditFunction, FindingInput } from "./types";

const assessmentSchema = z.object({
  assessments: z.array(
    z.object({
      index: z.number(),
      appropriate: z.boolean(),
      confidence: z.enum(["high", "medium", "low"]),
      reasoning: z.string(),
    })
  ),
});

const SYSTEM_PROMPT = `You are an IT access control auditor. For each person-role pair, assess whether the NetSuite role is appropriate for their job function. Consider:
- Does the role align with their job title and department?
- Would someone in this position typically need this access?
- Is the access level proportionate to their responsibilities?

Return your assessment for each item as a JSON array.`;

export const roleAppropriateness: AuditFunction = {
  type: "ROLE_APPROPRIATENESS",

  async run(auditRunId: string): Promise<FindingInput[]> {
    const findings: FindingInput[] = [];

    const assignments = await prisma.roleAssignment.findMany({
      where: { removedDate: null },
      include: { person: true },
    });

    if (assignments.length === 0) return findings;

    const batches = batchItems(assignments, 15);

    for (const batch of batches) {
      const items = batch.map((a, i) => ({
        index: i,
        personName: a.person.name,
        jobTitle: a.person.jobTitle || "Unknown",
        department: a.person.department || "Unknown",
        jobDescription: a.person.jobDescription || "N/A",
        roleName: a.roleName,
        roleLevel: a.roleLevel || "N/A",
      }));

      const userPrompt = `Assess the following person-role pairs:\n${JSON.stringify(items, null, 2)}`;

      try {
        const result = await generateAuditAssessment(
          SYSTEM_PROMPT,
          userPrompt,
          assessmentSchema,
          "RoleAssessments"
        );

        for (const assessment of result.assessments) {
          if (!assessment.appropriate && batch[assessment.index]) {
            const assignment = batch[assessment.index];
            findings.push({
              auditRunId,
              auditType: "ROLE_APPROPRIATENESS",
              severity: assessment.confidence === "high" ? "HIGH" : "MEDIUM",
              personId: assignment.personId,
              roleAssignmentId: assignment.id,
              summary: `Inappropriate role: ${assignment.person.name} (${assignment.person.jobTitle || "Unknown"}) has "${assignment.roleName}"`,
              detail: `${assessment.reasoning}\n\nPerson: ${assignment.person.name}\nJob Title: ${assignment.person.jobTitle || "Unknown"}\nDepartment: ${assignment.person.department || "Unknown"}\nRole: ${assignment.roleName}\nConfidence: ${assessment.confidence}`,
            });
          }
        }
      } catch (error) {
        console.error("Role appropriateness LLM error:", error);
      }
    }

    return findings;
  },
};
