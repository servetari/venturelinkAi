/**
 * Backend DTO ile aynalı tipler.
 * apps/api/src/modules altındaki *.dto.ts dosyaları ve prisma/schema.prisma
 * ile uyumlu olmalı.
 */

export type Role = 'STARTUP' | 'INVESTOR' | 'ADMIN';

export interface User {
  id: string;
  email?: string;
  role: Role;
  status?: 'ACTIVE' | 'PENDING' | 'SUSPENDED';
  companyName?: string | null;
  createdAt?: string;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt?: string;
}

export interface AuthResponse {
  user: User;
  tokens: Tokens;
}

export interface ApiErrorBody {
  message: string;
  statusCode?: number;
  error?: string;
  errors?: Record<string, string[]>;
}

// -------- Profile --------

export type ProfileState =
  | 'INTERVIEW'
  | 'GENERATING'
  | 'INCOMPLETE'
  | 'DRAFT'
  | 'PUBLISHED'
  | 'NEGOTIATION'
  | 'CLOSED'
  | 'DELETED';

export interface StartupProfile {
  id: string;
  ownerId: string;
  state: ProfileState;
  problem?: string | null;
  solution?: string | null;
  market?: string | null;
  traction?: string | null;
  ask?: string | null;
  sector?: string | null;
  stage?: string | null;
  meta?: Record<string, unknown>;
  createdAt: string;
  publishedAt?: string | null;
}

export interface PatchProfilePayload {
  problem?: string | null;
  solution?: string | null;
  market?: string | null;
  traction?: string | null;
  ask?: string | null;
  sector?: string | null;
  stage?: string | null;
}

// -------- Documents / KnownFacts --------

export type DocumentStatus = 'UPLOADED' | 'PARSING' | 'PARSED' | 'INDEXED' | 'FAILED';

export interface FounderDocument {
  id: string;
  profileId: string;
  name: string;
  mime: string;
  // BigInt geliyor; JSON tarafında string veya number olabilir, UI'da guvenli yorumla.
  sizeBytes: number | string;
  status: DocumentStatus;
  error?: string | null;
  pages?: number | null;
  uploadedAt: string;
  parsedAt?: string | null;
  indexedAt?: string | null;
}

export interface KnownFactsRecord {
  profileId: string;
  // Worker tarafindan cikarilan ham veri.
  facts: Record<string, KnownFact>;
  // Founder tarafindan accept edilmis key/value haritasi.
  accepted: Record<string, unknown>;
  updatedAt: string;
}

export interface KnownFact {
  value: string;
  confidence?: number;
  sourceDocId?: string;
  page?: number;
}

// -------- Chat --------

export type ChatRole = 'USER' | 'ASSISTANT' | 'SYSTEM';

export interface ChatMessage {
  role: ChatRole;
  content: string;
  ts: string;
}

export interface ChatPipelineOutput {
  assistant: string;
  ended: boolean;
}

export type ChatSessionStatus = 'OPEN' | 'CONCLUDED' | 'ABORTED';

export interface ChatSessionSummary {
  id: string;
  status: ChatSessionStatus;
  startedAt: string;
  endedAt: string | null;
  summary: string | null;
  preview: string;
  messageCount: number;
}

// -------- Docs (RAG) --------

export interface DocSearchHit {
  documentId: string;
  documentName?: string;
  chunkIndex?: number;
  page?: number;
  content: string;
  score?: number;
}

export interface DocsAskResult {
  answer: string;
  citations: Array<{
    documentId: string;
    documentName?: string;
    page?: number;
    chunkIndex?: number;
  }>;
}

// -------- Analytics --------

export interface ProfileStats {
  totalViews: number;
  // Backend privacy gate: under five unique investors, value is the string literal less-than-5.
  uniqueInvestors: number | string;
}

// -------- Investor / Matchmaking --------

export interface MatchListing {
  profileId: string;
  score: number;
  problem?: string | null;
  solution?: string | null;
  sector?: string | null;
  stage?: string | null;
}

export interface SemanticHit {
  profileId: string;
  score: number;
}

// -------- Widgets --------

export interface InvestorWidget {
  id: string;
  keyId: string;
  originAllowlist: string[];
  createdAt: string;
  rotatedAt?: string | null;
}

export interface CreateWidgetResult {
  widget: InvestorWidget;
  secret: string;
}

/** Public metadata for the embedded intake form at /w/:keyId. */
export interface WidgetIntakeInfo {
  keyId: string;
  investorCompany: string;
}

/** A pitch submitted by a founder through an embedded intake widget. */
export interface WidgetLead {
  id: string;
  widgetId: string;
  founderName: string;
  email: string;
  company?: string | null;
  pitch: string;
  createdAt: string;
  widget?: { keyId: string };
}

// -------- DM / Data Room --------

export interface DmMessage {
  id: string;
  threadId: string;
  senderId: string;
  body: string;
  sentAt: string;
}

export type DmThreadStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CLOSED';

export interface DataRoomFile {
  id: string;
  threadId: string;
  name: string;
  sizeBytes: number | string;
  uploadedAt: string;
}

/** A founder onboarding document surfaced inside an accepted data room. */
export interface DmFounderDoc {
  id: string;
  name: string;
  mime: string;
  sizeBytes: number | string;
  status: string;
  uploadedAt: string;
}

export interface DmThreadSummary {
  id: string;
  profileId: string;
  investorId: string;
  status: DmThreadStatus;
  ndaSigned: boolean;
  ndaSignedAt?: string | null;
  createdAt: string;
  profile: { id: string; sector?: string | null; stage?: string | null; problem?: string | null };
  investor: { id: string; companyName?: string | null };
  lastMessage?: DmMessage | null;
}

export interface DmThreadFull {
  id: string;
  profileId: string;
  investorId: string;
  status: DmThreadStatus;
  ndaSigned: boolean;
  ndaSignedAt?: string | null;
  founderConfirmed: boolean;
  investorConfirmed: boolean;
  createdAt: string;
  profile: {
    id: string;
    sector?: string | null;
    stage?: string | null;
    problem?: string | null;
    ownerId: string;
  };
  investor: { id: string; companyName?: string | null; userId: string };
  files: DataRoomFile[];
  founderDocs: DmFounderDoc[];
}

// -------- Notifications --------

export type NotificationType =
  | 'dm.request'
  | 'dm.message'
  | 'dm.accepted'
  | 'dm.rejected'
  | 'dm.closed'
  | 'dm.dealRequest'
  | 'dm.dealConfirmed'
  | 'dm.dealDeclined'
  | 'dm.relistPrompt'
  | 'widget.lead';

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body?: string | null;
  link?: string | null;
  threadId?: string | null;
  readAt?: string | null;
  createdAt: string;
}
