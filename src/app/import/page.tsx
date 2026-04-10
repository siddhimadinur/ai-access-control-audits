"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Upload,
  FileUp,
  Loader2,
  Globe,
  CheckCircle,
  X,
  FileSpreadsheet,
  Users,
  Ticket,
  UserX,
  ArrowRight,
  Trash2,
} from "lucide-react";

interface ImportRecord {
  id: string;
  name: string;
  source: string;
  type: string;
  rawFileName: string | null;
  status: string;
  createdAt: string;
  _count: { rawRows: number };
}

const IMPORT_TYPES = [
  {
    key: "ROLES",
    label: "Roles",
    description: "Employee roles from NetSuite (who has what access)",
    icon: Users,
    color: "bg-blue-50 border-blue-200 text-blue-700",
    activeColor: "bg-blue-100 border-blue-400 ring-2 ring-blue-400",
  },
  {
    key: "TICKETS",
    label: "Tickets",
    description: "Access request tickets (who asked for what and who approved)",
    icon: Ticket,
    color: "bg-purple-50 border-purple-200 text-purple-700",
    activeColor: "bg-purple-100 border-purple-400 ring-2 ring-purple-400",
  },
  {
    key: "TERMINATIONS",
    label: "Terminations",
    description: "Employees who have left the company",
    icon: UserX,
    color: "bg-orange-50 border-orange-200 text-orange-700",
    activeColor: "bg-orange-100 border-orange-400 ring-2 ring-orange-400",
  },
];

const REQUIRED_FIELDS: Record<string, string[]> = {
  ROLES: ["employeeName", "roleName"],
  TICKETS: ["ticketId"],
  TERMINATIONS: ["employeeName", "terminationDate"],
};

export default function ImportPage() {
  const router = useRouter();
  const [imports, setImports] = useState<ImportRecord[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [importType, setImportType] = useState<string>("ROLES");
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [abBaseUrl, setAbBaseUrl] = useState("");
  const [abApiKey, setAbApiKey] = useState("");
  const [abLoading, setAbLoading] = useState(false);
  const [showAuditBoard, setShowAuditBoard] = useState(false);
  const [resetting, setResetting] = useState(false);

  const fetchImports = useCallback(async () => {
    const res = await fetch("/api/imports");
    if (res.ok) setImports(await res.json());
  }, []);

  useEffect(() => {
    fetchImports();
  }, [fetchImports]);

  async function handleUpload() {
    if (!file) return;
    setUploading(true);
    setUploadStatus("Uploading...");

    const formData = new FormData();
    formData.append("file", file);
    formData.append("type", importType);
    formData.append("name", file.name);

    try {
      const res = await fetch("/api/import/csv", { method: "POST", body: formData });
      const data = await res.json();

      if (!res.ok) {
        alert(data.error || "Upload failed");
        setUploadStatus(null);
        return;
      }

      // Use the server-detected type (auto-detected from headers)
      const actualType = data.importType || importType;
      if (data.detectedType && data.detectedType !== importType) {
        setImportType(data.detectedType);
      }

      const requiredFields = REQUIRED_FIELDS[actualType] || [];
      const suggestedTargets = new Set(
        (data.suggestions || []).map((s: { targetField: string }) => s.targetField)
      );
      const allRequiredMapped = requiredFields.every((f: string) =>
        suggestedTargets.has(f)
      );

      if (allRequiredMapped && data.suggestions.length > 0) {
        const typeLabel = actualType.charAt(0) + actualType.slice(1).toLowerCase();
        setUploadStatus(`Auto-mapping ${typeLabel} columns...`);
        const mappings = data.suggestions.map(
          (s: { sourceColumn: string; targetField: string }) => ({
            sourceColumn: s.sourceColumn,
            targetField: s.targetField,
          })
        );

        const mapRes = await fetch("/api/mapping", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ importId: data.importId, mappings }),
        });

        if (mapRes.ok) {
          const typeLabel = actualType.charAt(0) + actualType.slice(1).toLowerCase();
          setUploadStatus(`Imported ${data.totalRows} ${typeLabel.toLowerCase()} rows successfully!`);
          setFile(null);
          await fetchImports();
          setTimeout(() => setUploadStatus(null), 4000);
        } else {
          setUploadStatus(null);
          router.push(`/mapping?importId=${data.importId}`);
        }
      } else {
        // Tell user which fields couldn't be auto-detected
        const missingFields = requiredFields.filter(
          (f: string) => !suggestedTargets.has(f)
        );
        setUploadStatus(null);
        setFile(null);
        alert(
          `Couldn't auto-detect these required columns: ${missingFields.join(", ")}.\n\nYou'll need to map them manually.`
        );
        router.push(`/mapping?importId=${data.importId}`);
      }
    } catch {
      alert("Upload failed");
      setUploadStatus(null);
    } finally {
      setUploading(false);
    }
  }

  async function handleAuditBoardImport() {
    if (!abBaseUrl || !abApiKey) return;
    setAbLoading(true);

    try {
      const res = await fetch("/api/import/auditboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseUrl: abBaseUrl, apiKey: abApiKey }),
      });
      const data = await res.json();

      if (res.ok) {
        setAbBaseUrl("");
        setAbApiKey("");
        setShowAuditBoard(false);
        await fetchImports();
        alert(`Successfully imported ${data.totalTickets} tickets from AuditBoard.`);
      } else {
        alert(data.error || "AuditBoard import failed");
      }
    } catch {
      alert("AuditBoard import failed");
    } finally {
      setAbLoading(false);
    }
  }

  async function handleReset() {
    if (!confirm("This will delete all imported data, people, roles, tickets, and audit results. Are you sure?")) {
      return;
    }
    setResetting(true);
    try {
      const res = await fetch("/api/reset", { method: "POST" });
      if (res.ok) {
        await fetchImports();
      } else {
        alert("Failed to reset");
      }
    } catch {
      alert("Failed to reset");
    } finally {
      setResetting(false);
    }
  }

  const statusColor: Record<string, string> = {
    PENDING_MAPPING: "bg-yellow-100 text-yellow-800",
    MAPPED: "bg-green-100 text-green-800",
    ERROR: "bg-red-100 text-red-800",
  };

  const typeIcons: Record<string, typeof Users> = {
    ROLES: Users,
    TICKETS: Ticket,
    TERMINATIONS: UserX,
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Import Data</h1>
        <p className="text-muted-foreground mt-1">
          Upload your CSV files to get started. Import them in order: Roles first, then Tickets, then Terminations.
        </p>
      </div>

      {/* Step-by-step guide */}
      <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted/50 rounded-lg p-3">
        <span className="flex items-center gap-1.5 font-medium text-blue-700 bg-blue-100 rounded px-2 py-0.5">
          <Users className="h-3.5 w-3.5" /> 1. Roles
        </span>
        <ArrowRight className="h-3.5 w-3.5" />
        <span className="flex items-center gap-1.5 font-medium text-purple-700 bg-purple-100 rounded px-2 py-0.5">
          <Ticket className="h-3.5 w-3.5" /> 2. Tickets
        </span>
        <ArrowRight className="h-3.5 w-3.5" />
        <span className="flex items-center gap-1.5 font-medium text-orange-700 bg-orange-100 rounded px-2 py-0.5">
          <UserX className="h-3.5 w-3.5" /> 3. Terminations
        </span>
        <ArrowRight className="h-3.5 w-3.5" />
        <span className="font-medium text-foreground">Run Audits</span>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Upload CSV File</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Type selection as cards */}
          <div>
            <label className="text-sm font-medium mb-2 block">
              What type of data is this?
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {IMPORT_TYPES.map((type) => {
                const Icon = type.icon;
                const isActive = importType === type.key;
                return (
                  <button
                    key={type.key}
                    onClick={() => setImportType(type.key)}
                    className={`flex flex-col items-start gap-1.5 rounded-lg border p-3 text-left transition-all ${
                      isActive ? type.activeColor : type.color
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4" />
                      <span className="font-semibold text-sm">{type.label}</span>
                    </div>
                    <span className="text-xs opacity-80">{type.description}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Drop zone */}
          <div>
            <label className="text-sm font-medium mb-2 block">
              Choose your file
            </label>
            <div
              className={`border-2 border-dashed rounded-lg p-6 text-center transition-all cursor-pointer ${
                dragOver
                  ? "border-primary bg-primary/5 scale-[1.01]"
                  : file
                  ? "border-green-300 bg-green-50"
                  : "border-muted-foreground/25 hover:border-muted-foreground/50 hover:bg-muted/30"
              }`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const droppedFile = e.dataTransfer.files[0];
                if (droppedFile?.name.endsWith(".csv")) {
                  setFile(droppedFile);
                }
              }}
              onClick={() => {
                if (!file) {
                  document.getElementById("csv-file-input")?.click();
                }
              }}
            >
              {file ? (
                <div className="flex items-center justify-center gap-3">
                  <FileSpreadsheet className="h-5 w-5 text-green-600" />
                  <span className="font-medium text-green-800">{file.name}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setFile(null);
                    }}
                    className="rounded-full p-1 hover:bg-green-200 transition-colors"
                  >
                    <X className="h-4 w-4 text-green-600" />
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <Upload className="mx-auto h-8 w-8 text-muted-foreground" />
                  <p className="font-medium">Drop your CSV file here</p>
                  <p className="text-sm text-muted-foreground">
                    or click to browse your files
                  </p>
                </div>
              )}
              <input
                id="csv-file-input"
                type="file"
                accept=".csv"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </div>
          </div>

          {/* Upload button + status */}
          <div className="flex items-center gap-3">
            <Button
              onClick={handleUpload}
              disabled={!file || uploading}
              size="lg"
              className="px-6"
            >
              {uploading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {uploadStatus || "Uploading..."}
                </>
              ) : (
                <>
                  <Upload className="mr-2 h-4 w-4" />
                  Upload & Import
                </>
              )}
            </Button>
            {uploadStatus && !uploading && (
              <span className="flex items-center gap-1.5 text-sm font-medium text-green-600 bg-green-50 rounded-full px-3 py-1">
                <CheckCircle className="h-4 w-4" />
                {uploadStatus}
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      {/* AuditBoard - collapsible */}
      <Card>
        <CardHeader
          className="cursor-pointer"
          onClick={() => setShowAuditBoard(!showAuditBoard)}
        >
          <CardTitle className="flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Globe className="h-5 w-5" />
              Import from AuditBoard
            </span>
            <Badge variant="secondary" className="text-xs">
              Optional
            </Badge>
          </CardTitle>
        </CardHeader>
        {showAuditBoard && (
          <CardContent className="space-y-4 pt-0">
            <p className="text-sm text-muted-foreground">
              Pull tickets directly from AuditBoard — columns are mapped automatically.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium mb-1 block">AuditBoard URL</label>
                <Input
                  placeholder="https://your-company.auditboardapp.com"
                  value={abBaseUrl}
                  onChange={(e) => setAbBaseUrl(e.target.value)}
                />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">API Key</label>
                <Input
                  type="password"
                  placeholder="Your AuditBoard API key"
                  value={abApiKey}
                  onChange={(e) => setAbApiKey(e.target.value)}
                />
              </div>
            </div>
            <Button
              onClick={handleAuditBoardImport}
              disabled={!abBaseUrl || !abApiKey || abLoading}
            >
              {abLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Import Tickets
            </Button>
          </CardContent>
        )}
      </Card>

      {/* Past imports */}
      {imports.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Import History</CardTitle>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleReset}
              disabled={resetting}
            >
              {resetting ? (
                <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="mr-2 h-3.5 w-3.5" />
              )}
              Clear All Data
            </Button>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {imports.map((imp) => {
                const Icon = typeIcons[imp.type] || FileUp;
                return (
                  <div
                    key={imp.id}
                    className={`flex items-center justify-between rounded-lg border p-3 transition-colors ${
                      imp.status === "PENDING_MAPPING"
                        ? "hover:bg-yellow-50 cursor-pointer border-yellow-200"
                        : "hover:bg-muted/50"
                    }`}
                    onClick={() => {
                      if (imp.status === "PENDING_MAPPING") {
                        router.push(`/mapping?importId=${imp.id}`);
                      }
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <p className="font-medium text-sm">{imp.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {imp.type} &middot; {imp._count.rawRows} rows &middot;{" "}
                          {new Date(imp.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                    <Badge className={statusColor[imp.status] || ""}>
                      {imp.status === "PENDING_MAPPING"
                        ? "Needs Mapping"
                        : imp.status === "MAPPED"
                        ? "Done"
                        : imp.status}
                    </Badge>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
