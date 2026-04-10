export interface AuditBoardConfig {
  baseUrl: string;
  apiKey: string;
}

export interface AuditBoardTicket {
  id: string;
  requester_name?: string;
  requester_id?: string;
  approver_name?: string;
  approver_id?: string;
  beneficiary_name?: string;
  beneficiary_id?: string;
  requested_role?: string;
  requested_access?: string;
  justification?: string;
  status?: string;
  created_date?: string;
  resolved_date?: string;
  [key: string]: unknown;
}

interface AuditBoardResponse {
  data: AuditBoardTicket[];
  meta?: {
    total: number;
    page: number;
    per_page: number;
  };
}

export class AuditBoardClient {
  private baseUrl: string;
  private apiKey: string;

  constructor(config: AuditBoardConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, "");
    this.apiKey = config.apiKey;
  }

  private async request<T>(path: string, params?: Record<string, string>): Promise<T> {
    const url = new URL(`${this.baseUrl}${path}`);
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        url.searchParams.set(key, value);
      }
    }

    const res = await fetch(url.toString(), {
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(
        `AuditBoard API error (${res.status}): ${text.slice(0, 200)}`
      );
    }

    return res.json();
  }

  async fetchTickets(page = 1, perPage = 100): Promise<AuditBoardResponse> {
    return this.request<AuditBoardResponse>("/api/v1/access_requests", {
      page: String(page),
      per_page: String(perPage),
    });
  }

  async fetchAllTickets(): Promise<AuditBoardTicket[]> {
    const allTickets: AuditBoardTicket[] = [];
    let page = 1;
    const perPage = 100;

    while (true) {
      const response = await this.fetchTickets(page, perPage);
      allTickets.push(...response.data);

      if (
        !response.meta ||
        response.data.length < perPage ||
        allTickets.length >= (response.meta.total ?? allTickets.length)
      ) {
        break;
      }

      page++;
    }

    return allTickets;
  }

  async testConnection(): Promise<boolean> {
    try {
      await this.fetchTickets(1, 1);
      return true;
    } catch {
      return false;
    }
  }
}

// Maps AuditBoard ticket fields to our canonical ticket fields
export function mapAuditBoardTicket(
  ticket: AuditBoardTicket
): Record<string, string> {
  return {
    ticketId: String(ticket.id),
    requesterName: ticket.requester_name || "",
    requesterId: ticket.requester_id || "",
    approverName: ticket.approver_name || "",
    approverId: ticket.approver_id || "",
    beneficiaryName: ticket.beneficiary_name || "",
    beneficiaryId: ticket.beneficiary_id || "",
    requestedRole: ticket.requested_role || "",
    requestedAccess: ticket.requested_access || "",
    justification: ticket.justification || "",
    status: ticket.status || "",
    createdDate: ticket.created_date || "",
    resolvedDate: ticket.resolved_date || "",
  };
}
