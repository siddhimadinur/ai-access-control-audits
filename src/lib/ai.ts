import { generateObject } from "ai";
import { gateway } from "@ai-sdk/gateway";
import { ZodSchema } from "zod";
import { createHash } from "crypto";
import { prisma } from "@/lib/db";

function getModel() {
  const model = process.env.AI_MODEL || "anthropic/claude-sonnet-4-20250514";
  return gateway(model);
}

export async function generateAuditAssessment<T>(
  systemPrompt: string,
  userPrompt: string,
  schema: ZodSchema<T>,
  schemaName: string
): Promise<T> {
  // Check cache
  const promptHash = createHash("sha256")
    .update(systemPrompt + userPrompt)
    .digest("hex");

  const cached = await prisma.llmCache.findUnique({
    where: { promptHash },
  });

  if (cached) {
    return schema.parse(JSON.parse(cached.response));
  }

  const result = await generateObject({
    model: getModel(),
    system: systemPrompt,
    prompt: userPrompt,
    schema,
    schemaName,
  });

  // Cache the result
  await prisma.llmCache.create({
    data: {
      promptHash,
      response: JSON.stringify(result.object),
      tokens: result.usage?.totalTokens ?? null,
    },
  });

  return result.object;
}

export function batchItems<T>(items: T[], batchSize: number = 15): T[][] {
  const batches: T[][] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    batches.push(items.slice(i, i + batchSize));
  }
  return batches;
}
