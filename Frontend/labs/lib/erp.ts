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

// ---- Phase 2: Timesheets, Capacity & Leave, Executive Overview ------------------------------

export type TimeApproval = "pending" | "approved" | "declined";
export type LeaveKind = "annual" | "sick" | "unpaid" | "public";
export type LeaveStatus = "waiting" | "approved" | "declined";
export type CapacityState = "balanced" | "overloaded" | "bench" | "off";

export const LEAVE_KINDS: { value: LeaveKind; label: string }[] = [
  { value: "annual", label: "Annual leave" },
  { value: "sick", label: "Sick leave" },
  { value: "unpaid", label: "Unpaid leave" },
  { value: "public", label: "Public holiday" },
];

export function leaveKindLabel(k: LeaveKind): string {
  return LEAVE_KINDS.find((x) => x.value === k)?.label ?? k;
}

export function formatHours(h: number): string {
  if (!Number.isFinite(h)) return "0h";
  const rounded = Math.round(h * 100) / 100;
  return `${rounded}h`;
}

export function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function formatWeekdayLabel(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function shiftIsoDate(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export type TimeEntryRow = {
  id: string;
  memberId: string;
  memberName: string;
  projectId: string;
  projectName: string;
  taskId: string | null;
  taskTitle: string | null;
  milestoneId: string | null;
  milestoneTitle: string | null;
  workDate: string;
  hours: number;
  billable: boolean;
  note: string;
  approval: TimeApproval;
  approvedByName: string | null;
  approvedAt: string | null;
  decisionNote: string | null;
  isMine: boolean;
  canEdit: boolean;
  canDecide: boolean;
};

export type TimesheetsResponse = {
  weekStart: string;
  weekEnd: string;
  days: string[];
  isLead: boolean;
  canManage: boolean;
  meId: string;
  entries: TimeEntryRow[];
  pendingQueue: TimeEntryRow[];
  summary: {
    totalHours: number;
    billableHours: number;
    nonBillableHours: number;
    billablePct: number;
    pendingCount: number;
    pendingApprovals: number;
    dailyTotals: Record<string, number>;
  };
  projects: { id: string; name: string }[];
  members: { id: string; name: string }[];
};

export type AllocationItem = {
  id: string;
  projectId: string;
  projectName: string;
  plannedHours: number;
  note: string;
};

export type CapacityWeekCell = {
  weekStart: string;
  plannedHours: number;
  actualHours: number;
  leaveDays: number;
  availableHours: number;
  utilizationPct: number;
  state: CapacityState;
  items: AllocationItem[];
};

export type CapacityRow = {
  memberId: string;
  name: string;
  role: string;
  isYou: boolean;
  weeks: CapacityWeekCell[];
};

export type LeaveRequestRow = {
  id: string;
  memberId: string;
  memberName: string;
  kind: LeaveKind;
  startDate: string;
  endDate: string;
  weekdays: number;
  reason: string;
  status: LeaveStatus;
  decidedByName: string | null;
  decisionNote: string | null;
  isMine: boolean;
  canDecide: boolean;
  canCancel: boolean;
};

export type CapacityResponse = {
  startWeek: string;
  weeks: string[];
  canManage: boolean;
  isLead: boolean;
  meId: string;
  rows: CapacityRow[];
  projects: { id: string; name: string }[];
  leaveRequests: LeaveRequestRow[];
  summary: {
    teamCount: number;
    avgUtilizationPct: number;
    overloadedSlots: number;
    benchSlots: number;
    waitingLeave: number;
  };
};

export type ErpOverviewResponse = {
  canManage: boolean;
  canFinance?: boolean;
  isLead: boolean;
  expiringAssets?: number;
  weekStart: string;
  myWeek: {
    loggedHours: number;
    billableHours: number;
    pendingCount: number;
    plannedHours: number;
    upcomingLeave: {
      kind: LeaveKind;
      startDate: string;
      endDate: string;
      status: LeaveStatus;
    } | null;
  };
  myTasks: {
    openCount: number;
    overdueCount: number;
    dueTodayCount: number;
    items: {
      id: string;
      title: string;
      priority: string;
      status: string;
      finishDate: string | null;
      projectId: string | null;
    }[];
  };
  projects: {
    id: string;
    name: string;
    stage: string | null;
    clientId: string | null;
    clientName: string | null;
    targetLaunchDate: string | null;
    healthyEnvs: number;
    totalEnvs: number;
    openTasks: number;
    nextMilestone: { title: string; dueDate: string | null; status: string } | null;
  }[];
  approvals: {
    pendingTimesheets: number;
    pendingLeave: number;
    pendingAccessRequests: number;
    pendingTasks: number;
    total: number;
  };
  commercial: {
    totalClients: number;
    activeClients: number;
    openDealsCount: number;
    openPipelineByCurrency: Record<string, number>;
    weightedPipelineByCurrency: Record<string, number>;
    activeContracts: number;
    upcomingMilestones: {
      id: string;
      projectId: string;
      projectName: string;
      title: string;
      dueDate: string | null;
      amountMinor: number;
      currency: CurrencyCode;
      status: MilestoneStatus;
    }[];
  } | null;
  capacity: {
    teamCount: number;
    avgUtilizationPct: number;
    overloadedCount: number;
    benchCount: number;
    onLeaveThisWeek: string[];
    teamLoggedWeek: number;
    teamBillableWeek: number;
  } | null;
  finance?: {
    overdueInvoices: number;
    outstandingByCurrency: Record<string, number>;
    collectedByCurrency: Record<string, number>;
  } | null;
};

// ---- Phase 3: Invoices, Expenses, Rate Cards & Project P&L ----------------------------------

export type InvoiceStatus = "draft" | "sent" | "part_paid" | "paid" | "overdue" | "void";
export type PaymentMethod = "bank_transfer" | "paystack" | "stripe" | "card" | "cash" | "other";
export type ExpenseCategory =
  | "cloud_hosting"
  | "database"
  | "ai_api"
  | "domain_ssl"
  | "contractor"
  | "software_seat"
  | "hardware"
  | "other";

export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "paystack", label: "Paystack" },
  { value: "stripe", label: "Stripe" },
  { value: "card", label: "Card" },
  { value: "cash", label: "Cash" },
  { value: "other", label: "Other" },
];

export const EXPENSE_CATEGORIES: { value: ExpenseCategory; label: string }[] = [
  { value: "cloud_hosting", label: "Cloud hosting" },
  { value: "database", label: "Database" },
  { value: "ai_api", label: "AI APIs" },
  { value: "domain_ssl", label: "Domains & SSL" },
  { value: "contractor", label: "Contractors" },
  { value: "software_seat", label: "Software seats" },
  { value: "hardware", label: "Hardware" },
  { value: "other", label: "Other" },
];

export function invoiceStatusLabel(s: InvoiceStatus): string {
  switch (s) {
    case "draft":
      return "Draft";
    case "sent":
      return "Sent";
    case "part_paid":
      return "Part-paid";
    case "paid":
      return "Paid";
    case "overdue":
      return "Overdue";
    case "void":
      return "Void";
  }
}

export function expenseCategoryLabel(c: ExpenseCategory): string {
  return EXPENSE_CATEGORIES.find((x) => x.value === c)?.label ?? c;
}

export function paymentMethodLabel(m: PaymentMethod): string {
  return PAYMENT_METHODS.find((x) => x.value === m)?.label ?? m;
}

export type InvoiceLineRow = {
  id: string;
  description: string;
  quantity: number;
  unitPriceMinor: number;
  amountMinor: number;
  milestoneId: string | null;
};

export type PaymentRow = {
  id: string;
  amountMinor: number;
  paidAt: string;
  method: PaymentMethod;
  reference: string;
  note: string;
  recordedByName: string;
};

export type InvoiceRow = {
  id: string;
  invoiceNumber: string;
  clientId: string;
  clientName: string;
  clientBillingEmail: string | null;
  clientBillingAddress: string;
  clientTaxId: string | null;
  projectId: string | null;
  projectName: string | null;
  contractId: string | null;
  currency: CurrencyCode;
  issueDate: string;
  dueDate: string;
  subtotalMinor: number;
  taxRateBps: number;
  taxMinor: number;
  totalMinor: number;
  paidMinor: number;
  balanceMinor: number;
  status: InvoiceStatus;
  rawStatus: InvoiceStatus;
  notes: string;
  createdByName: string;
  lines: InvoiceLineRow[];
  payments: PaymentRow[];
};

export type InvoicesListResponse = {
  isOwner: boolean;
  invoices: InvoiceRow[];
  summary: {
    totalCount: number;
    overdueCount: number;
    outstandingByCurrency: Record<string, number>;
    collectedByCurrency: Record<string, number>;
    readyMilestonesCount: number;
    unbilledHours: number;
  };
  readyMilestones: {
    id: string;
    title: string;
    projectId: string;
    projectName: string;
    clientId: string | null;
    clientName: string | null;
    amountMinor: number;
    currency: CurrencyCode;
    dueDate: string | null;
  }[];
  unbilledTime: {
    id: string;
    memberName: string;
    projectId: string;
    projectName: string;
    clientId: string | null;
    workDate: string;
    hours: number;
    note: string;
  }[];
  clients: { id: string; name: string; currency: CurrencyCode }[];
  projects: { id: string; name: string; clientId: string | null }[];
};

export type InvoiceDetailResponse = {
  isOwner: boolean;
  invoice: InvoiceRow;
};

export type ExpenseRow = {
  id: string;
  projectId: string | null;
  projectName: string;
  category: ExpenseCategory;
  vendor: string;
  description: string;
  currency: CurrencyCode;
  amountMinor: number;
  incurredOn: string;
  recurringMonthly: boolean;
  billableToClient: boolean;
  recordedByName: string;
};

export type ExpensesListResponse = {
  canDelete: boolean;
  expenses: ExpenseRow[];
  summary: {
    count: number;
    totalByCurrency: Record<string, number>;
    recurringMonthlyByCurrency: Record<string, number>;
    billableByCurrency: Record<string, number>;
    byCategoryCount: Record<string, number>;
  };
  projects: { id: string; name: string }[];
};

export type RateCardRow = {
  id: string;
  memberId: string | null;
  memberName: string | null;
  roleLabel: string;
  currency: CurrencyCode;
  internalCostHourlyMinor: number;
  defaultBillableHourlyMinor: number;
  effectiveFrom: string;
};

export type ProjectPnlRow = {
  projectId: string;
  projectName: string;
  clientId: string | null;
  clientName: string;
  currency: CurrencyCode;
  contractedMinor: number;
  invoicedMinor: number;
  collectedMinor: number;
  approvedHours: number;
  billableHours: number;
  laborCostMinor: number;
  directExpensesMinor: number;
  totalCostMinor: number;
  grossProfitMinor: number;
  marginPct: number | null;
  budgetBurnPct: number | null;
};

export type FinancePnlResponse = {
  rows: ProjectPnlRow[];
  summary: {
    invoicedByCurrency: Record<string, number>;
    collectedByCurrency: Record<string, number>;
    deliveryCostByCurrency: Record<string, number>;
    overheadByCurrency: Record<string, number>;
    totalApprovedHours: number;
  };
  rateCards: RateCardRow[];
  members: { id: string; name: string; role: string }[];
};

// ---- Phase 4: Assets, SLA Policies, Offboarding & Isolated Client Portal --------------------

export type AssetKind = "hardware" | "software_seat" | "domain" | "ssl_cert" | "api_key";
export type BillingCycle = "one_time" | "monthly" | "annual";
export type AssetStatus = "active" | "reclaimed" | "retired";
export type SlaPriority = "urgent" | "high" | "normal" | "low";

export const ASSET_KINDS: { value: AssetKind; label: string }[] = [
  { value: "hardware", label: "Hardware" },
  { value: "software_seat", label: "Software seat" },
  { value: "domain", label: "Domain" },
  { value: "ssl_cert", label: "SSL certificate" },
  { value: "api_key", label: "API key" },
];

export const BILLING_CYCLES: { value: BillingCycle; label: string }[] = [
  { value: "monthly", label: "Monthly" },
  { value: "annual", label: "Annual" },
  { value: "one_time", label: "One-time" },
];

export const SLA_PRIORITIES: { value: SlaPriority; label: string }[] = [
  { value: "urgent", label: "P1 Urgent" },
  { value: "high", label: "P2 High" },
  { value: "normal", label: "P3 Normal" },
  { value: "low", label: "P4 Low" },
];

export function assetKindLabel(k: AssetKind): string {
  return ASSET_KINDS.find((x) => x.value === k)?.label ?? k;
}

export type AssetRow = {
  id: string;
  kind: AssetKind;
  name: string;
  vendor: string;
  identifier: string;
  assignedMemberId: string | null;
  assignedMemberName: string | null;
  projectId: string | null;
  projectName: string | null;
  currency: CurrencyCode;
  costMinor: number;
  billingCycle: BillingCycle;
  renewalDate: string | null;
  daysUntilRenewal: number | null;
  renewalState: "none" | "ok" | "soon" | "expired";
  status: AssetStatus;
  notes: string;
};

export type AssetsListResponse = {
  canDelete: boolean;
  assets: AssetRow[];
  summary: {
    total: number;
    active: number;
    expiringSoon: number;
    expired: number;
    monthlyEquivalentByCurrency: Record<string, number>;
  };
  members: { id: string; name: string }[];
  projects: { id: string; name: string }[];
};

export type SlaSummary = {
  windowDays: number;
  uptimePct: number | null;
  targetPct: number;
  verdict: "passing" | "breached" | "no_data";
  checksCount: number;
  environments: {
    id: string;
    name: string;
    kind: string;
    healthy: boolean;
    siteUp: boolean | null;
    uptimePct: number | null;
    checksCount: number;
  }[];
  incidents: { id: number; kind: string; title: string; at: string }[];
  policies: {
    id: string;
    priority: SlaPriority;
    firstResponseMinutes: number;
    resolutionMinutes: number;
    uptimeTargetBps: number;
  }[];
};

export type ProjectSlaResponse = SlaSummary & {
  projectId: string;
  projectName: string;
};

export type OffboardingMemberRow = {
  id: string;
  name: string;
  role: string;
  isYou: boolean;
  canOffboard: boolean;
  activeSessions: number;
  deviceTokens: number;
  openTasks: number;
  projectCount: number;
  activeAssets: { id: string; name: string; kind: AssetKind; vendor: string }[];
};

export type OffboardingResponse = {
  members: OffboardingMemberRow[];
};

export type ClientPortalLinksResponse = {
  slug: string;
  links: {
    id: string;
    label: string;
    expiresAt: string | null;
    lastAccessedAt: string | null;
    revokedAt: string | null;
    createdByName: string;
    createdAt: string;
    active: boolean;
  }[];
};

export type ClientPortalData = {
  portalLabel: string;
  client: {
    name: string;
    slug: string;
    status: ClientStatus;
    currency: CurrencyCode;
  };
  projects: {
    id: string;
    name: string;
    summary: string;
    stage: string | null;
    targetLaunchDate: string | null;
    sla: SlaSummary | null;
  }[];
  milestones: {
    id: string;
    projectId: string;
    projectName: string;
    title: string;
    description: string;
    dueDate: string | null;
    status: MilestoneStatus;
    approvedByName: string | null;
    approvedAt: string | null;
    canSignOff: boolean;
  }[];
  changeRequests: {
    id: string;
    projectId: string;
    projectName: string;
    title: string;
    scopeSummary: string;
    extraHours: number;
    amountMinor: number;
    currency: CurrencyCode;
    timelineDaysDelta: number;
    status: ChangeRequestStatus;
    decidedByName: string | null;
    decidedAt: string | null;
    canDecide: boolean;
  }[];
  invoices: {
    id: string;
    invoiceNumber: string;
    projectName: string | null;
    currency: CurrencyCode;
    issueDate: string;
    dueDate: string;
    totalMinor: number;
    paidMinor: number;
    balanceMinor: number;
    status: InvoiceStatus;
    notes: string;
    lines: { description: string; quantity: number; amountMinor: number }[];
  }[];
};
