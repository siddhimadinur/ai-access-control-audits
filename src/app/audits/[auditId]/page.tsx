"use client";

import { useState, useEffect, useCallback, use, Fragment } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ChevronDown, ChevronRight } from "lucide-react";

const AUDIT_TYPE_LABELS: Record<string, string> = {
  ROLE_APPROPRIATENESS: "Role Appropriateness",
  TICKET_JUSTIFICATION: "Ticket Justification",
  ACCESS_MATCHES_REQUEST: "Access Matches Request",
  SEGREGATION_OF_DUTIES: "Segregation of Duties",
  TIMELY_OFFBOARDING: "Timely Offboarding",
};

const SEVERITY_COLORS: Record<string, string> = {
  HIGH: "bg-red-100 text-red-800",
  MEDIUM: "bg-yellow-100 text-yellow-800",
  LOW: "bg-blue-100 text-blue-800",
  INFO: "bg-gray-100 text-gray-800",
};

const STATUS_OPTIONS = ["OPEN", "ACKNOWLEDGED", "RESOLVED", "FALSE_POSITIVE"];

interface Finding {
  id: string;
  auditType: string;
  severity: string;
  summary: string;
  detail: string;
  status: string;
  person: { id: string; name: string; jobTitle: string | null } | null;
  roleAssignment: { id: string; roleName: string; roleLevel: string | null } | null;
  ticket: { id: string; ticketId: string } | null;
}

interface AuditRunData {
  id: string;
  status: string;
  startedAt: string;
  completedAt: string | null;
  findings: Finding[];
}

export default function AuditDetailPage({
  params,
}: {
  params: Promise<{ auditId: string }>;
}) {
  const { auditId } = use(params);
  const [data, setData] = useState<AuditRunData | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const fetchData = useCallback(async () => {
    const res = await fetch(`/api/audits/${auditId}`);
    if (res.ok) setData(await res.json());
  }, [auditId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  async function updateStatus(findingId: string, newStatus: string) {
    await fetch(`/api/audits/${auditId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ findingId, status: newStatus }),
    });
    await fetchData();
  }

  function toggleExpanded(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  if (!data) {
    return <p className="text-muted-foreground">Loading...</p>;
  }

  const auditTypes = [...new Set(data.findings.map((f) => f.auditType))];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Audit Run</h1>
        <p className="text-muted-foreground">
          {new Date(data.startedAt).toLocaleString()} &middot;{" "}
          <Badge
            variant={
              data.status === "COMPLETED"
                ? "default"
                : data.status === "FAILED"
                ? "destructive"
                : "secondary"
            }
          >
            {data.status}
          </Badge>{" "}
          &middot; {data.findings.length} findings
        </p>
      </div>

      <Tabs defaultValue="all">
        <TabsList>
          <TabsTrigger value="all">
            All ({data.findings.length})
          </TabsTrigger>
          {auditTypes.map((type) => (
            <TabsTrigger key={type} value={type}>
              {AUDIT_TYPE_LABELS[type] || type} (
              {data.findings.filter((f) => f.auditType === type).length})
            </TabsTrigger>
          ))}
        </TabsList>

        {["all", ...auditTypes].map((tab) => {
          const findings =
            tab === "all"
              ? data.findings
              : data.findings.filter((f) => f.auditType === tab);

          return (
            <TabsContent key={tab} value={tab}>
              <Card>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-8" />
                        <TableHead>Severity</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Person</TableHead>
                        <TableHead className="max-w-md">Summary</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {findings.map((finding) => (
                        <Fragment key={finding.id}>
                          <TableRow
                            className="cursor-pointer"
                            onClick={() => toggleExpanded(finding.id)}
                          >
                            <TableCell>
                              {expanded.has(finding.id) ? (
                                <ChevronDown className="h-4 w-4" />
                              ) : (
                                <ChevronRight className="h-4 w-4" />
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge
                                className={
                                  SEVERITY_COLORS[finding.severity] || ""
                                }
                              >
                                {finding.severity}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-sm">
                              {AUDIT_TYPE_LABELS[finding.auditType] ||
                                finding.auditType}
                            </TableCell>
                            <TableCell className="text-sm">
                              {finding.person?.name || "—"}
                            </TableCell>
                            <TableCell className="text-sm max-w-md truncate">
                              {finding.summary}
                            </TableCell>
                            <TableCell onClick={(e) => e.stopPropagation()}>
                              <Select
                                value={finding.status}
                                onValueChange={(v) => {
                                  if (v) updateStatus(finding.id, v);
                                }}
                              >
                                <SelectTrigger className="w-36 h-8 text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {STATUS_OPTIONS.map((s) => (
                                    <SelectItem key={s} value={s}>
                                      {s.replace("_", " ")}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </TableCell>
                          </TableRow>
                          {expanded.has(finding.id) && (
                            <TableRow>
                              <TableCell colSpan={6} className="bg-muted/30">
                                <div className="p-4 space-y-2 text-sm">
                                  <p className="whitespace-pre-wrap">
                                    {finding.detail}
                                  </p>
                                  <div className="flex gap-4 text-muted-foreground text-xs">
                                    {finding.roleAssignment && (
                                      <span>
                                        Role: {finding.roleAssignment.roleName}
                                        {finding.roleAssignment.roleLevel &&
                                          ` (${finding.roleAssignment.roleLevel})`}
                                      </span>
                                    )}
                                    {finding.ticket && (
                                      <span>
                                        Ticket: {finding.ticket.ticketId}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </TableCell>
                            </TableRow>
                          )}
                        </Fragment>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>
          );
        })}
      </Tabs>
    </div>
  );
}
