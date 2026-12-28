// ERP Phase 1 shared types, currency formatting, and labels (Clients, Deals, Contracts, Milestones, Change Requests).

export type CurrencyCode = "NGN" | "USD" | "GBP" | "EUR";
export type BillingModel = "fixed" | "tm" | "retainer" | "saas";
export type ClientStatus = "lead" | "active" | "retainer" | "paused" | "churned";
export type DealStage = "lead" | "discovery" | "proposal" | "negotiation" | "won" | "lost";
export type ContractStatus = "draft" | "active" | "completed" | "cancelled";
export type MilestoneStatus = "planned" | "in_progress" | "client_review" | "approved" | "invoiced";
export type ChangeRequestStatus = "draft" | "sent" | "approved" | "declined";

export const CURRENCIES: CurrencyCode[] = ["NGN", "USD", "GBP", "EUR"];

export const BILLING_MODELS: { value: BillingModel; label: string }[] = [
  { value: "fixed", label: "Fixed-price milestones" },
  { value: "tm", label: "Time & materials" },
  { value: "retainer", label: "Monthly retainer" },
  { value: "saas", label: "SaaS / license" },
];

export const CLIENT_STATUSES: { value: ClientStatus; label: string }[] = [
  { value: "lead", label: "Lead" },
  { value: "active", label: "Active" },
  { value: "retainer", label: "Retainer" },
  { value: "paused", label: "Paused" },
  { value: "churned", label: "Churned" },
];

export const DEAL_STAGES: { value: DealStage; label: string; defaultProb: number }[] = [
  { value: "lead", label: "Lead", defaultProb: 15 },
  { value: "discovery", label: "Discovery", defaultProb: 30 },
  { value: "proposal", label: "Proposal", defaultProb: 55 },
  { value: "negotiation", label: "Negotiation", defaultProb: 80 },
  { value: "won", label: "Won", defaultProb: 100 },
  { value: "lost", label: "Lost", defaultProb: 0 },
];

export const CONTRACT_STATUSES: { value: ContractStatus; label: string }[] = [
  { value: "draft", label: "Draft" },
  { value: "active", label: "Active" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

export const MILESTONE_STATUSES: { value: MilestoneStatus; label: string }[] = [
  { value: "planned", label: "Planned" },
  { value: "in_progress", label: "In progress" },
  { value: "client_review", label: "Client review" },
  { value: "approved", label: "Approved" },
  { value: "invoiced", label: "Invoiced" },
];

export const CR_STATUSES: { value: ChangeRequestStatus; label: string }[] = [
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Sent to client" },
  { value: "approved", label: "Approved" },
  { value: "declined", label: "Declined" },
];

const CURRENCY_SYMBOL: Record<CurrencyCode, string> = {
  NGN: "₦",
  USD: "$",
  GBP: "£",
  EUR: "€",
};

export function formatMoneyMinor(minor: number | null | undefined, currency: string | null | undefined = "NGN"): string {
  if (minor === null || minor === undefined) return "—";
  const cur = (currency as CurrencyCode) || "NGN";
  const sym = CURRENCY_SYMBOL[cur] ?? `${cur} `;
  const major = minor / 100;
  return `${sym}${major.toLocaleString("en-US", { minimumFractionDigits: major % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
}

export function formatCurrencyTotals(byCurrency: Record<string, number>): string {
  const entries = Object.entries(byCurrency).filter(([, v]) => v > 0);
  if (entries.length === 0) return "₦0";
  return entries.map(([cur, amt]) => formatMoneyMinor(amt, cur)).join(" · ");
}

export function majorToMinor(raw: string): number {
  const cleaned = raw.replace(/,/g, "").trim();
  if (!cleaned) return 0;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100);
}

export function minorToMajorInput(minor: number | null | undefined): string {
  if (!minor) return "";
  return String(minor / 100);
}

export function billingLabel(m: BillingModel): string {
  return BILLING_MODELS.find((x) => x.value === m)?.label ?? m;
}

export function clientStatusLabel(s: ClientStatus): string {
  return CLIENT_STATUSES.find((x) => x.value === s)?.label ?? s;
}

export function dealStageLabel(s: DealStage): string {
  return DEAL_STAGES.find((x) => x.value === s)?.label ?? s;
}

export function milestoneStatusLabel(s: MilestoneStatus): string {
  return MILESTONE_STATUSES.find((x) => x.value === s)?.label ?? s;
}

export function crStatusLabel(s: ChangeRequestStatus): string {
  return CR_STATUSES.find((x) => x.value === s)?.label ?? s;
}

export type ClientSummaryRow = {
  id: string;
  name: string;
  slug: string;
  status: ClientStatus;
  currency: CurrencyCode;
  billingEmail: string | null;
  accountOwnerId: string | null;
  accountOwnerName: string | null;
  projectCount: number;
  dealCount: number;
  activeContracts: number;
  contractedByCurrency: Record<string, number>;
  createdAt: string;
};

export type ClientsListResponse = {
  clients: ClientSummaryRow[];
  summary: {
    total: number;
    active: number;
    retainers: number;
    leads: number;
    contractedByCurrency: Record<string, number>;
  };
  members: { id: string; name: string }[];
  isOwner: boolean;
};

export type ClientDetailResponse = {
  client: {
    id: string;
    name: string;
    slug: string;
    status: ClientStatus;
    currency: CurrencyCode;
    billingEmail: string | null;
    taxId: string | null;
    billingAddress: string;
    notes: string;
    accountOwnerId: string | null;
    accountOwnerName: string | null;
    createdAt: string;
  };
  contacts: {
    id: string;
    name: string;
    email: string;
    phone: string;
    roleTitle: string;
    isPrimary: boolean;
    isBilling: boolean;
  }[];
  projects: {
    id: string;
    name: string;
    stage: string | null;
    targetLaunchDate: string | null;
  }[];
  deals: {
    id: string;
    title: string;
    stage: DealStage;
    billingModel: BillingModel;
    currency: CurrencyCode;
    estimatedValueMinor: number;
    probability: number;
    convertedProjectId: string | null;
  }[];
  contracts: {
    id: string;
    projectId: string;
    projectName: string;
    title: string;
    billingModel: BillingModel;
    status: ContractStatus;
    currency: CurrencyCode;
    totalValueMinor: number;
    monthlyRetainerMinor: number | null;
    startDate: string | null;
    endDate: string | null;
    renewalDate: string | null;
    documentUrl: string | null;
  }[];
  members: { id: string; name: string }[];
  isOwner: boolean;
};

export type DealRow = {
  id: string;
  clientId: string;
  clientName: string;
  title: string;
  stage: DealStage;
  billingModel: BillingModel;
  currency: CurrencyCode;
  estimatedValueMinor: number;
  probability: number;
  expectedStart: string | null;
  notes: string;
  ownerId: string | null;
  ownerName: string | null;
  convertedProjectId: string | null;
  convertedProjectName: string | null;
  updatedAt: string;
};

export type DealsListResponse = {
  deals: DealRow[];
  summary: {
    total: number;
    openCount: number;
    wonCount: number;
    openByCurrency: Record<string, number>;
    weightedByCurrency: Record<string, number>;
    wonByCurrency: Record<string, number>;
  };
  clients: { id: string; name: string; currency: CurrencyCode }[];
  members: { id: string; name: string }[];
};

export type ProjectCommercialResponse = {
  canManage: boolean;
  isOwner: boolean;
  client: {
    id: string;
    name: string;
    status: ClientStatus;
    currency: CurrencyCode;
  } | null;
  targetLaunchDate: string | null;
  contracts: {
    id: string;
    clientId: string;
    clientName: string;
    title: string;
    billingModel: BillingModel;
    status: ContractStatus;
    currency: CurrencyCode;
    totalValueMinor: number;
    monthlyRetainerMinor: number | null;
    includedHoursMonthly: number | null;
    startDate: string | null;
    endDate: string | null;
    renewalDate: string | null;
    documentUrl: string | null;
    notes: string;
  }[];
  milestones: {
    id: string;
    contractId: string | null;
    title: string;
    description: string;
    dueDate: string | null;
    amountMinor: number | null;
    currency: CurrencyCode | null;
    status: MilestoneStatus;
    approvedByName: string | null;
    approvedAt: string | null;
    tasksTotal: number;
    tasksDone: number;
  }[];
  changeRequests: {
    id: string;
    contractId: string | null;
    sourceChannelId: string | null;
    title: string;
    scopeSummary: string;
    extraHours: number;
    amountMinor: number;
    currency: CurrencyCode;
    timelineDaysDelta: number;
    status: ChangeRequestStatus;
    decidedByName: string | null;
    decidedAt: string | null;
    createdByName: string;
    createdAt: string;
  }[];
  clients: { id: string; name: string; currency: CurrencyCode }[];
};
