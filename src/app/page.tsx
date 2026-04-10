"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ShieldAlert,
  AlertTriangle,
  Info,
  Users,
  KeyRound,
  Ticket,
} from "lucide-react";
import Link from "next/link";

interface DashboardData {
  totalFindings: number;
  severityCounts: Record<string, number>;
  typeCounts: Record<string, number>;
  recentRuns: {
    id: string;
    status: string;
    startedAt: string;
    completedAt: string | null;
    findingCount: number;
  }[];
  topPeople: {
    personId: string;
    name: string;
    jobTitle: string;
    findingCount: number;
  }[];
  stats: {
    totalPeople: number;
    totalRoles: number;
    totalTickets: number;
  };
}

const AUDIT_TYPE_LABELS: Record<string, string> = {
  ROLE_APPROPRIATENESS: "Role Appropriateness",
  TICKET_JUSTIFICATION: "Ticket Justification",
  ACCESS_MATCHES_REQUEST: "Access Matches Request",
  SEGREGATION_OF_DUTIES: "Segregation of Duties",
  TIMELY_OFFBOARDING: "Timely Offboarding",
};

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);

  const fetchData = useCallback(async () => {
    const res = await fetch("/api/dashboard");
    if (res.ok) setData(await res.json());
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (!data) {
    return (
      <div>
        <h1 className="text-2xl font-bold mb-6">Dashboard</h1>
        <p className="text-muted-foreground">Loading...</p>
      </div>
    );
  }

  const hasData =
    data.stats.totalPeople > 0 ||
    data.stats.totalRoles > 0 ||
    data.stats.totalTickets > 0;

  if (!hasData) {
    return (
      <div>
        <h1 className="text-2xl font-bold mb-6">Dashboard</h1>
        <Card>
          <CardContent className="py-12 text-center">
            <ShieldAlert className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
            <h2 className="text-lg font-semibold mb-2">No data yet</h2>
            <p className="text-muted-foreground mb-4">
              Import your role and ticket data to get started.
            </p>
            <Link
              href="/import"
              className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Go to Import
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Dashboard</h1>

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">People</p>
            </div>
            <p className="text-2xl font-bold">{data.stats.totalPeople}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Role Assignments</p>
            </div>
            <p className="text-2xl font-bold">{data.stats.totalRoles}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2">
              <Ticket className="h-4 w-4 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Tickets</p>
            </div>
            <p className="text-2xl font-bold">{data.stats.totalTickets}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Open Findings</p>
            </div>
            <p className="text-2xl font-bold">{data.totalFindings}</p>
          </CardContent>
        </Card>
      </div>

      {/* Severity breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Findings by Severity</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {[
                { key: "HIGH", color: "bg-red-500", icon: ShieldAlert },
                { key: "MEDIUM", color: "bg-yellow-500", icon: AlertTriangle },
                { key: "LOW", color: "bg-blue-500", icon: Info },
                { key: "INFO", color: "bg-gray-400", icon: Info },
              ].map(({ key, color, icon: Icon }) => {
                const count = data.severityCounts[key] || 0;
                const pct =
                  data.totalFindings > 0
                    ? (count / data.totalFindings) * 100
                    : 0;
                return (
                  <div key={key} className="flex items-center gap-3">
                    <Icon className="h-4 w-4 text-muted-foreground" />
                    <span className="w-16 text-sm font-medium">{key}</span>
                    <div className="flex-1 h-4 bg-muted rounded-full overflow-hidden">
                      <div
                        className={`h-full ${color} rounded-full transition-all`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-8 text-sm text-right">{count}</span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Findings by Audit Type</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {Object.entries(AUDIT_TYPE_LABELS).map(([key, label]) => (
                <div
                  key={key}
                  className="flex items-center justify-between rounded-lg border p-2"
                >
                  <span className="text-sm">{label}</span>
                  <Badge variant="secondary">
                    {data.typeCounts[key] || 0}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent runs and top people */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Recent Audit Runs</CardTitle>
          </CardHeader>
          <CardContent>
            {data.recentRuns.length === 0 ? (
              <p className="text-muted-foreground text-sm">No audit runs yet.</p>
            ) : (
              <div className="space-y-2">
                {data.recentRuns.map((run) => (
                  <Link
                    key={run.id}
                    href={`/audits/${run.id}`}
                    className="flex items-center justify-between rounded-lg border p-2 hover:bg-muted/50"
                  >
                    <div>
                      <p className="text-sm font-medium">
                        {new Date(run.startedAt).toLocaleString()}
                      </p>
                      <Badge
                        variant={
                          run.status === "COMPLETED"
                            ? "default"
                            : run.status === "FAILED"
                            ? "destructive"
                            : "secondary"
                        }
                        className="text-xs"
                      >
                        {run.status}
                      </Badge>
                    </div>
                    <span className="text-sm font-medium">
                      {run.findingCount} findings
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top Flagged People</CardTitle>
          </CardHeader>
          <CardContent>
            {data.topPeople.length === 0 ? (
              <p className="text-muted-foreground text-sm">No findings yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Title</TableHead>
                    <TableHead className="text-right">Findings</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.topPeople.map((person) => (
                    <TableRow key={person.personId}>
                      <TableCell className="font-medium">
                        {person.name}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {person.jobTitle || "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Badge variant="destructive">
                          {person.findingCount}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
