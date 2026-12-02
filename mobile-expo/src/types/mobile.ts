export type StructureType =
  | 'PME'
  | 'Grande entreprise'
  | 'Startup'
  | 'Établissement public'
  | 'ONG'
  | 'Association'
  | 'Indépendant';

export interface OrgMember {
  id: string;
  fullName: string;
  email: string;
  roleId: string;
  department: string;
  status: 'active' | 'invited' | 'suspended';
  joinedAt: string;
  employeeId?: string;
}

export interface OrgRoleDefinition {
  id: string;
  name: string;
  description: string;
  permissions: Record<string, Record<string, boolean>>;
}

export interface EmployeeRecord {
  id: string;
  matricule: string;
  fullName: string;
  department: string;
  jobTitle: string;
  contractType: string;
  grossSalaryMga: number;
  dependents: number;
  cnapsNumber: string;
  ostieNumber: string;
  hireDate: string;
  status: 'active' | 'on_leave' | 'inactive';
  memberId?: string;
}

export interface PayrollEntry {
  employeeId: string;
  matricule: string;
  fullName: string;
  department: string;
  breakdown: {
    grossSalaryMga: number;
    cnapsEmployeeMga: number;
    ostieEmployeeMga: number;
    irsaNetMga: number;
    netPayableMga: number;
  };
}

export interface LeaveRequestItem {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  daysCount: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  interimName?: string;
  createdAt?: string;
}

export interface AttendanceEventItem {
  id: string;
  employeeId: string;
  employeeMatricule: string;
  employeeName: string;
  eventType: 'entry' | 'exit';
  date: string;
  time: string;
  recordedBy: string;
  source: string;
}

export interface AttendanceRecordItem {
  id: string;
  employeeId: string;
  employeeMatricule: string;
  employeeName: string;
  date: string;
  firstEntry: string | null;
  lastExit: string | null;
  workedMinutes: number;
  lateMinutes: number;
  status: string;
  statusLabel: string;
}

export interface DocumentItem {
  id: string;
  reference: string;
  title: string;
  category: string;
  targetType: string;
  counterparty: string;
  summaryContent: string;
  fileName: string;
  status: string;
  createdAt: string;
  employeeId?: string;
  employeeMatricule?: string;
  employeeName?: string;
  requiresEmployeeSignature?: boolean;
  employeeSignedAt?: string;
  signedAt?: string;
  stampApplied?: boolean;
  isPeerExchange?: boolean;
  senderMemberId?: string;
  senderName?: string;
  recipientMemberId?: string;
  recipientName?: string;
  peerNote?: string;
  peerAcknowledgedAt?: string;
}

export interface MeetingItem {
  id: string;
  reference: string;
  title: string;
  category: 'Direction' | 'Équipe RH' | 'Terrain MEAL' | 'Service Public' | 'Point Client';
  date: string;
  startTime: string;
  endTime: string;
  mode: 'Présentiel' | 'Visioconférence' | 'Hybride';
  locationOrLink: string;
  organizerName: string;
  agenda: string;
  pvSummary?: string;
  status: 'Planifiée' | 'En cours' | 'Terminée';
  rsvps: Array<{
    memberId: string;
    memberName: string;
    response: 'Présent' | 'En ligne' | 'Excusé';
    respondedAt: string;
  }>;
}

export interface MobileNotificationItem {
  id: string;
  title: string;
  body: string;
  category: 'conge' | 'badge' | 'document' | 'reunion' | 'rh' | 'client';
  recipientMemberId?: string;
  recipientRoleIds?: string[];
  readByMemberIds: string[];
  actionTarget?: string;
  resourceRef?: string;
  createdAt: string;
}

export interface MobileErpState {
  id: string;
  slug: string;
  name: string;
  structureType: StructureType;
  city: string;
  nif: string;
  stat: string;
  enabledModules: string[];
  roles: OrgRoleDefinition[];
  members: OrgMember[];
  employees: EmployeeRecord[];
  leaves: LeaveRequestItem[];
  attendanceEvents?: AttendanceEventItem[];
  attendanceRecords?: AttendanceRecordItem[];
  hrContracts?: Array<{
    id: string;
    reference: string;
    employeeId: string;
    employeeName: string;
    contractType: string;
    publicEquivalentGrade?: string;
    startDate: string;
    endDate?: string;
    status: string;
  }>;
  serviceAssets?: Array<{
    id: string;
    assetCode: string;
    name: string;
    category: string;
    assignedEmployeeId?: string;
    status: string;
    condition: string;
  }>;
  documents: DocumentItem[];
  meetings?: MeetingItem[];
  notifications?: MobileNotificationItem[];
  payrollByEmployee: PayrollEntry[];
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    clientName: string;
    totalTtcMga: number;
    status: string;
    issuedAt: string;
  }>;
  mealProjects?: Array<{
    id: string;
    code: string;
    title: string;
    zone: string;
    status: string;
  }>;
  trainings: Array<{
    id: string;
    title: string;
    sessionDate: string;
    location: string;
    trainer: string;
  }>;
}

export interface QrPassPayload {
  qrPayload: string;
  identifier: string;
  employeeId: string | null;
  matricule: string;
  fullName: string;
  department: string;
  jobTitle: string;
  organizationName: string;
  structureType: StructureType;
  validDate: string;
}
