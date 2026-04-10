"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Loader2, ArrowRight, Check } from "lucide-react";

interface ImportData {
  id: string;
  name: string;
  type: string;
  status: string;
}

interface RawRowData {
  data: string;
  rowIndex: number;
}

interface Suggestion {
  sourceColumn: string;
  targetField: string;
  confidence: number;
}

const CANONICAL_FIELDS: Record<string, string[]> = {
  ROLES: [
    "employeeId", "employeeName", "email", "department", "jobTitle",
    "jobDescription", "roleName", "roleLevel", "assignedDate",
    "removedDate", "terminationDate",
  ],
  TICKETS: [
    "ticketId", "requesterId", "requesterName", "approverId",
    "approverName", "beneficiaryId", "beneficiaryName", "requestedRole",
    "requestedAccess", "justification", "status", "createdDate", "resolvedDate",
  ],
  TERMINATIONS: ["employeeId", "employeeName", "terminationDate"],
};

const REQUIRED_FIELDS: Record<string, string[]> = {
  ROLES: ["employeeName", "roleName"],
  TICKETS: ["ticketId"],
  TERMINATIONS: ["employeeName", "terminationDate"],
};

function MappingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const importId = searchParams.get("importId");

  const [importData, setImportData] = useState<ImportData | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [sampleRows, setSampleRows] = useState<Record<string, string>[]>([]);
  const [mappings, setMappings] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    if (!importId) return;

    // Fetch import details and raw rows
    const [importRes, rowsRes] = await Promise.all([
      fetch(`/api/imports`),
      fetch(`/api/mapping?importId=${importId}`),
    ]);

    if (importRes.ok) {
      const allImports = await importRes.json();
      const imp = allImports.find((i: ImportData) => i.id === importId);
      if (imp) setImportData(imp);
    }

    if (rowsRes.ok) {
      const data = await rowsRes.json();
      setHeaders(data.headers);
      setSampleRows(data.sampleRows);

      // Apply auto-detected suggestions
      const autoMappings: Record<string, string> = {};
      for (const s of data.suggestions as Suggestion[]) {
        autoMappings[s.sourceColumn] = s.targetField;
      }
      setMappings(autoMappings);
    }

    setLoading(false);
  }, [importId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  async function handleSave() {
    if (!importId) return;
    setSaving(true);

    const mappingEntries = Object.entries(mappings)
      .filter(([, target]) => target && target !== "_skip")
      .map(([source, target]) => ({ sourceColumn: source, targetField: target }));

    const res = await fetch("/api/mapping", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ importId, mappings: mappingEntries }),
    });

    if (res.ok) {
      router.push("/import");
    } else {
      const data = await res.json();
      alert(data.error || "Failed to save mappings");
    }
    setSaving(false);
  }

  if (!importId) {
    return <p>No import ID provided.</p>;
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const canonicalFields = importData
    ? CANONICAL_FIELDS[importData.type] || []
    : [];
  const requiredFields = importData
    ? REQUIRED_FIELDS[importData.type] || []
    : [];
  const usedTargets = new Set(Object.values(mappings).filter(Boolean));
  const missingRequired = requiredFields.filter(
    (f) => !usedTargets.has(f)
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Manual Column Mapping</h1>
        {importData && (
          <p className="text-muted-foreground">
            {importData.name} &middot; {importData.type}
          </p>
        )}
        <div className="mt-2 rounded-lg bg-yellow-50 border border-yellow-200 p-3 text-sm text-yellow-800">
          Some columns in your CSV couldn&apos;t be automatically matched. Please map
          the required fields (marked with <span className="font-bold">*</span>) below,
          then click <span className="font-semibold">Save &amp; Process</span>.
        </div>
      </div>

      {/* Sample data preview */}
      {sampleRows.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Data Preview (first 3 rows)</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {headers.map((h) => (
                    <TableHead key={h}>{h}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {sampleRows.slice(0, 3).map((row, i) => (
                  <TableRow key={i}>
                    {headers.map((h) => (
                      <TableCell key={h} className="max-w-[200px] truncate">
                        {row[h]}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Column mapping */}
      <Card>
        <CardHeader>
          <CardTitle>Column Mappings</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {headers.map((header) => (
            <div
              key={header}
              className="flex items-center gap-4 rounded-lg border p-3"
            >
              <div className="min-w-[200px]">
                <p className="font-medium">{header}</p>
                <p className="text-xs text-muted-foreground truncate max-w-[200px]">
                  e.g. {sampleRows[0]?.[header] || "—"}
                </p>
              </div>

              <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />

              <Select
                value={mappings[header] || "_skip"}
                onValueChange={(value) => {
                  if (value !== null)
                    setMappings((prev) => ({ ...prev, [header]: value }));
                }}
              >
                <SelectTrigger className="w-64">
                  <SelectValue placeholder="Skip this column" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_skip">Skip this column</SelectItem>
                  {canonicalFields.map((field) => (
                    <SelectItem
                      key={field}
                      value={field}
                      disabled={
                        usedTargets.has(field) &&
                        mappings[header] !== field
                      }
                    >
                      {field}
                      {requiredFields.includes(field) ? " *" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {mappings[header] &&
                mappings[header] !== "_skip" && (
                  <Check className="h-4 w-4 text-green-600 shrink-0" />
                )}
            </div>
          ))}

          {missingRequired.length > 0 && (
            <div className="flex gap-2 items-center text-sm text-red-600">
              <span>Missing required fields:</span>
              {missingRequired.map((f) => (
                <Badge key={f} variant="destructive">
                  {f}
                </Badge>
              ))}
            </div>
          )}

          <Button
            onClick={handleSave}
            disabled={saving || missingRequired.length > 0}
            className="mt-4"
          >
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save & Process
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

export default function MappingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <MappingContent />
    </Suspense>
  );
}
