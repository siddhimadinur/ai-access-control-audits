"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Play, ShieldCheck } from "lucide-react";
import Link from "next/link";

const AUDIT_TYPES = [
  { key: "ROLE_APPROPRIATENESS", label: "Role Appropriateness", ai: true },
  { key: "TICKET_JUSTIFICATION", label: "Ticket Justification", ai: true },
  { key: "ACCESS_MATCHES_REQUEST", label: "Access Matches Request", ai: true },
  { key: "SEGREGATION_OF_DUTIES", label: "Segregation of Duties", ai: false },
  { key: "TIMELY_OFFBOARDING", label: "Timely Offboarding", ai: false },
];

interface AuditRunSummary {
  id: string;
  status: string;
  startedAt: string;
  completedAt: string | null;
  totalFindings: number;
  severityCounts: Record<string, number>;
}

export default function AuditsPage() {
  const [runs, setRuns] = useState<AuditRunSummary[]>([]);
  const [selected, setSelected] = useState<Set<string>>(
    new Set(AUDIT_TYPES.map((t) => t.key))
  );
  const [running, setRunning] = useState(false);

  const fetchRuns = useCallback(async () => {
    const res = await fetch("/api/audits");
    if (res.ok) setRuns(await res.json());
  }, []);

  useEffect(() => {
    fetchRuns();
  }, [fetchRuns]);

  async function handleRun() {
    setRunning(true);
    const res = await fetch("/api/audits", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ auditTypes: Array.from(selected) }),
    });

    if (res.ok) {
      await fetchRuns();
    } else {
      const data = await res.json();
      alert(data.error || "Audit failed");
    }
    setRunning(false);
  }

  function toggleType(key: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Audits</h1>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Play className="h-5 w-5" />
            Run New Audit
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
            {AUDIT_TYPES.map((type) => (
              <label
                key={type.key}
                className={`flex items-center gap-2 rounded-lg border p-3 cursor-pointer transition-colors ${
                  selected.has(type.key)
                    ? "border-primary bg-primary/5"
                    : "border-muted"
                }`}
              >
                <input
                  type="checkbox"
                  checked={selected.has(type.key)}
                  onChange={() => toggleType(type.key)}
                  className="rounded"
                />
                <span className="text-sm font-medium">{type.label}</span>
                {type.ai && (
                  <Badge variant="secondary" className="text-xs ml-auto">
                    AI
                  </Badge>
                )}
              </label>
            ))}
          </div>
          <Button
            onClick={handleRun}
            disabled={running || selected.size === 0}
          >
            {running ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Running Audits...
              </>
            ) : (
              <>
                <ShieldCheck className="mr-2 h-4 w-4" />
                Run Selected Audits
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Past Audit Runs</CardTitle>
        </CardHeader>
        <CardContent>
          {runs.length === 0 ? (
            <p className="text-muted-foreground">No audit runs yet.</p>
          ) : (
            <div className="space-y-2">
              {runs.map((run) => (
                <Link
                  key={run.id}
                  href={`/audits/${run.id}`}
                  className="flex items-center justify-between rounded-lg border p-3 hover:bg-muted/50"
                >
                  <div className="space-y-1">
                    <p className="font-medium">
                      {new Date(run.startedAt).toLocaleString()}
                    </p>
                    <div className="flex gap-2">
                      <Badge
                        variant={
                          run.status === "COMPLETED"
                            ? "default"
                            : run.status === "FAILED"
                            ? "destructive"
                            : "secondary"
                        }
                      >
                        {run.status}
                      </Badge>
                    </div>
                  </div>
                  <div className="flex gap-2 items-center">
                    {run.severityCounts.HIGH > 0 && (
                      <Badge variant="destructive">
                        {run.severityCounts.HIGH} HIGH
                      </Badge>
                    )}
                    {run.severityCounts.MEDIUM > 0 && (
                      <Badge className="bg-yellow-100 text-yellow-800">
                        {run.severityCounts.MEDIUM} MED
                      </Badge>
                    )}
                    <span className="text-sm text-muted-foreground">
                      {run.totalFindings} total
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
