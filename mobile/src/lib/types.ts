export type Account = {
  id: string; name: string; type: string; icon: string; color: string;
  initialBalance: number; income: number; expense: number; balance: number; archived: boolean;
};
export type Category = { id: string; name: string; kind: "income" | "expense"; icon: string; color: string };
export type Ref = { name: string; icon: string; color: string } | null;
export type Tag = { id: string; name: string; color: string; count?: number };
export type Transaction = {
  revision?: string;
  id: string; type: "income" | "expense"; amount: number; date: string; note: string;
  accountId: string | null; categoryId: string | null; account: Ref; category: Ref;
  createdByName: string | null; tags: Tag[];
};
export type Transfer = { id: string; amount: number; date: string; note: string; fromAccountId: string; toAccountId: string };
export type Settings = { currencyCode: string; currency: string; locale: string; country?: string | null; chosenCountry?: string | null; timezone?: string | null };
export type Budget = { categoryId: string; name: string; icon: string; color: string; budget: number; spent: number };
export type NetWorthPoint = { key: string; value: number };
export type Workspace = { id: string; name: string; role: string; ownerId: string };
export type Member = { id: string; email: string; name: string; role: string };
export type SplitBalance = { userId: string; name: string; net: number };
export type SplitItem = { id: string; note: string; creditorId: string; debtorId: string; amount: number };
export type SplitData = { meId: string; otherMembers: { id: string; name: string }[]; balances: SplitBalance[]; splits: SplitItem[] };
export type Goal = { id: string; name: string; targetAmount: number; savedAmount: number; deadline: string | null; color: string };
/** Whether goals will be reached in time, and pay waiting to be set aside. Worked out by the server. */
export type GoalPlan = {
  paces: { goal: string; gap: number; monthly: number | null; status: "done" | "late" | "undated" | "unknown" | "on" | "short"; short: number }[];
  steps: { pay: string; account: string; accountName: string; date: string; received: number; goal: string; goalName: string; suggested: number; free: number }[];
  basis: { pay: number; spending: number; spare: number; from: "limits" | "average" } | null;
  accounts: { id: string; name: string; free: number; reserved: number }[];
  held: { goal: string; account: string; amount: number }[];
  canEdit: boolean;
};
export type GoalsData = { goals: Goal[]; plan: GoalPlan | null };
export type ForecastView = import("../../../src/lib/planning-contract").ForecastView;
export type MonthPlan = import("../../../src/lib/planning-contract").MonthPlan;
export type MonthReview = import("../../../src/lib/planning-contract").MoneyDate;
export type EmiPlan = import("../../../src/lib/emi").EmiPlan;
export type Recurring = {
  id: string;
  type: "income" | "expense";
  amount: number;
  note: string;
  accountId: string | null;
  categoryId: string | null;
  frequency: string;
  nextDate: string;
  /** The real due day while a shorter month moves the next date. */
  dueDay?: number | null;
  endDate: string | null;
  maxOccurrences: number | null;
  occurrenceCount: number;
  alertsEnabled: boolean;
  remindDaysBefore: number;
  commitmentType: string;
  autoPost: boolean;
  totalAmount: number | null;
  principal?: number | null;
  interestRate?: number | null;
  /** How far an instalment plan is, worked out by the server. */
  plan?: EmiPlan | null;
  tags: Tag[];
};

export type CardLook = ReturnType<typeof import("../../../src/lib/card-look").cardLook> & { example?: string };
/** A credit card as the server sends it: its details, what it works out, and how to draw it. */
export type Card = import("../../../src/lib/cards").CardRow & {
  status: ReturnType<typeof import("../../../src/lib/cards").cardStatus>;
  look: CardLook;
};

export type Bootstrap = {
  summary?: import("../../../src/lib/mobile-contract").LedgerTotals;
  finance?: import("../../../src/lib/mobile-contract").MobilePosition | null;
  /** What is left to spend before the next payday, worked out by the server. Null without an everyday account. */
  safe?: import("../../../src/lib/safe-to-spend").SafeToSpend | null;
  user: { id: string; email: string; name: string };
  workspaces: Workspace[];
  activeWorkspaceId: string | null;
  settings: Settings;
  range: { type: string; anchor: string; start: string; end: string };
  accounts: Account[];
  categories: Category[];
  tags: Tag[];
  transactions: Transaction[];
  transfers: Transfer[];
};
