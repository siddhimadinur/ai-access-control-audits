"use client";

import { useState, useEffect, useCallback, Fragment } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ChevronDown, ChevronRight, Search } from "lucide-react";

interface Person {
  id: string;
  employeeId: string;
  name: string;
  email: string | null;
  department: string | null;
  jobTitle: string | null;
  terminationDate: string | null;
  _count: {
    roleAssignments: number;
    findings: number;
  };
  roleAssignments: {
    id: string;
    roleName: string;
    roleLevel: string | null;
    assignedDate: string | null;
    removedDate: string | null;
  }[];
}

export default function PeoplePage() {
  const [people, setPeople] = useState<Person[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const fetchPeople = useCallback(async () => {
    const res = await fetch("/api/people");
    if (res.ok) setPeople(await res.json());
  }, []);

  useEffect(() => {
    fetchPeople();
  }, [fetchPeople]);

  const filtered = people.filter((p) => {
    const matchesSearch =
      !search ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.employeeId.toLowerCase().includes(search.toLowerCase()) ||
      p.department?.toLowerCase().includes(search.toLowerCase()) ||
      p.jobTitle?.toLowerCase().includes(search.toLowerCase());

    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "active" && !p.terminationDate) ||
      (statusFilter === "terminated" && p.terminationDate) ||
      (statusFilter === "has-findings" && p._count.findings > 0);

    return matchesSearch && matchesStatus;
  });

  function toggleExpanded(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">People</h1>

      <div className="flex gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name, ID, department, or title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={statusFilter} onValueChange={(v) => { if (v) setStatusFilter(v); }}>
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All People</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="terminated">Terminated</SelectItem>
            <SelectItem value="has-findings">Has Findings</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8" />
                <TableHead>Name</TableHead>
                <TableHead>Employee ID</TableHead>
                <TableHead>Job Title</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Roles</TableHead>
                <TableHead className="text-right">Findings</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="text-center text-muted-foreground py-8"
                  >
                    {people.length === 0
                      ? "No people imported yet."
                      : "No matches found."}
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((person) => (
                  <Fragment key={person.id}>
                    <TableRow
                      className="cursor-pointer"
                      onClick={() => toggleExpanded(person.id)}
                    >
                      <TableCell>
                        {expanded.has(person.id) ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </TableCell>
                      <TableCell className="font-medium">
                        {person.name}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {person.employeeId}
                      </TableCell>
                      <TableCell className="text-sm">
                        {person.jobTitle || "—"}
                      </TableCell>
                      <TableCell className="text-sm">
                        {person.department || "—"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            person.terminationDate ? "destructive" : "default"
                          }
                        >
                          {person.terminationDate ? "Terminated" : "Active"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {person._count.roleAssignments}
                      </TableCell>
                      <TableCell className="text-right">
                        {person._count.findings > 0 ? (
                          <Badge variant="destructive">
                            {person._count.findings}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">0</span>
                        )}
                      </TableCell>
                    </TableRow>
                    {expanded.has(person.id) && (
                      <TableRow>
                        <TableCell colSpan={8} className="bg-muted/30">
                          <div className="p-4">
                            <h4 className="font-medium mb-2">
                              Role Assignments
                            </h4>
                            {person.roleAssignments.length === 0 ? (
                              <p className="text-sm text-muted-foreground">
                                No roles assigned.
                              </p>
                            ) : (
                              <div className="space-y-1">
                                {person.roleAssignments.map((role) => (
                                  <div
                                    key={role.id}
                                    className="flex items-center gap-2 text-sm"
                                  >
                                    <Badge variant="outline">
                                      {role.roleName}
                                    </Badge>
                                    {role.roleLevel && (
                                      <span className="text-muted-foreground">
                                        ({role.roleLevel})
                                      </span>
                                    )}
                                    {role.removedDate && (
                                      <Badge
                                        variant="secondary"
                                        className="text-xs"
                                      >
                                        Removed{" "}
                                        {new Date(
                                          role.removedDate
                                        ).toLocaleDateString()}
                                      </Badge>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                            {person.terminationDate && (
                              <p className="text-sm text-muted-foreground mt-2">
                                Terminated:{" "}
                                {new Date(
                                  person.terminationDate
                                ).toLocaleDateString()}
                              </p>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
