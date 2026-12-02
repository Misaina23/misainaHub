import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Bell,
  Briefcase,
  Building2,
  CalendarClock,
  CalendarDays,
  Camera,
  Check,
  CheckCheck,
  CheckCircle2,
  Compass,
  Copy,
  Download,
  ExternalLink,
  FileBadge2,
  FileText,
  Globe2,
  Landmark,
  Laptop,
  LogOut,
  Moon,
  PenTool,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  ScanLine,
  Search,
  Send,
  ShieldCheck,
  Sun,
  UserCheck,
  UserPlus,
  Users,
  Video,
  Wallet,
  X,
} from 'lucide-react';
import { DevMisainaLogo, MhubLogo } from './BrandLogos';
import type { ErpModuleKey, ErpStatePayload } from '../types/erp';
import { formatMga } from '../utils/madagascarTax';
import { apiUrl } from '../api';

type MobileTab = 'pass' | 'hr' | 'docs' | 'meetings' | 'space';

interface QrPassData {
  qrPayload: string;
  identifier: string;
  employeeId: string | null;
  matricule: string;
  fullName: string;
  department: string;
  jobTitle: string;
  organizationName: string;
  structureType: string;
  validDate: string;
}

interface MobileAppViewProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onReplayIntro: () => void;
  isAuthenticated: boolean;
  authToken: string | null;
  erpState: ErpStatePayload | null;
  realMemberId: string;
  activeMemberId: string;
  onChangeMemberId: (id: string) => void;
  authError: string | null;
  onClearAuthError: () => void;
  onLogin: (payload: { email: string; password: string }) => Promise<void>;
  onCreateWorkspace: (payload: {
    companyName: string;
    ownerName: string;
    ownerEmail: string;
    ownerPassword: string;
    structureType:
      | 'PME'
      | 'Grande entreprise'
      | 'Startup'
      | 'Établissement public'
      | 'ONG'
      | 'Association'
      | 'Indépendant';
    city: string;
    enabledModules: ErpModuleKey[];
  }) => Promise<void>;
  onLogout: () => void;
  onApiMutate: (url: string, method: 'POST' | 'PATCH' | 'DELETE', body: Record<string, unknown>) => Promise<void>;
  apiError: string | null;
}

const LEAVE_TYPES = [
  'Congé annuel payé',
  'Permission exceptionnelle',
  'Congé maladie',
  'Congé maternité / paternité',
  'Absence sans solde',
];

const MOBILE_ADMIN_FORMS = [
  {
    code: 'FORM-RH-01',
    title: 'Demande de Congé / Permission',
    category: 'RH & Congés',
    hint: 'À remplir, télécharger ou soumettre signé aux RH.',
    defaultDetails: 'Congé annuel payé · Du ____ au ____ · Intérim assuré par ____.',
  },
  {
    code: 'FORM-ATT-02',
    title: 'Demande d’Attestation de Travail',
    category: 'Attestations',
    hint: 'Pour dossier bancaire, visa ou démarche administrative.',
    defaultDetails: 'Attestation employeur certifiée demandée pour dossier bancaire / administratif.',
  },
  {
    code: 'FORM-PAIE-03',
    title: 'Demande d’Avance sur Salaire',
    category: 'Paie & Finance',
    hint: 'Acompte de quinzaine ou avance remboursable sur bulletin.',
    defaultDetails: 'Montant souhaité : ______ MGA · Versement MVola / Virement.',
  },
  {
    code: 'FORM-MIS-04',
    title: 'Ordre de Mission Terrain',
    category: 'Missions',
    hint: 'Déplacement province / zone projet avec per diem et transport.',
    defaultDetails: 'Destination : ______ · Mission : ______ · Dates : ____ au ____.',
  },
  {
    code: 'FORM-FIN-05',
    title: 'Note de Frais & Remboursement',
    category: 'Paie & Finance',
    hint: 'Transport, hébergement et achats terrain avancés.',
    defaultDetails: 'Total engagé : ______ MGA · Justificatifs joints.',
  },
];

function triggerHtmlDocumentDownload(
  filename: string,
  orgName: string,
  structureType: string,
  city: string,
  title: string,
  reference: string,
  author: string,
  content: string
) {
  const safeContent = content
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br/>');
  const html = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <title>${title} - ${reference}</title>
  <style>
    body { font-family: Arial, sans-serif; padding: 36px; background: #fffcf1; color: #24180f; max-width: 760px; margin: 0 auto; }
    .hdr { border-bottom: 2px solid #c2400c; padding-bottom: 12px; margin-bottom: 20px; }
    .org { font-size: 20px; font-weight: 800; color: #c2400c; }
    .meta { font-size: 12px; color: #706052; margin-top: 4px; }
    .box { background: #ffffff; border: 1px solid #e9e2d4; border-radius: 10px; padding: 18px; line-height: 1.65; font-size: 14px; }
    .foot { margin-top: 28px; font-size: 12px; color: #706052; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="hdr">
    <div class="org">${orgName}</div>
    <div class="meta">${structureType} · ${city} · Document ${reference}</div>
  </div>
  <h2>${title}</h2>
  <p><strong>Collaborateur :</strong> ${author}</p>
  <div class="box">${safeContent}</div>
  <div class="foot">
    <span>Généré depuis MisainaHUB Mobile Employé</span>
    <span>Date : ${new Date().toISOString().slice(0, 10)}</span>
  </div>
</body>
</html>`;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.html') ? filename : `${filename}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const MobileAppView: React.FC<MobileAppViewProps> = ({
  theme,
  onToggleTheme,
  onReplayIntro,
  isAuthenticated,
  authToken,
  erpState,
  realMemberId,
  activeMemberId,
  onChangeMemberId,
  authError,
  onClearAuthError,
  onLogin,
  onCreateWorkspace,
  onLogout,
  onApiMutate,
  apiError,
}) => {
  // Auth screen state
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [regCompany, setRegCompany] = useState('');
  const [regOwnerName, setRegOwnerName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regStructure, setRegStructure] = useState<
    | 'PME'
    | 'Grande entreprise'
    | 'Startup'
    | 'Établissement public'
    | 'ONG'
    | 'Association'
    | 'Indépendant'
  >('PME');
  const [regCity, setRegCity] = useState('Antananarivo');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Main mobile tab
  const [activeTab, setActiveTab] = useState<MobileTab>('pass');
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // QR Pass & Security Scanner state
  const [passSubMode, setPassSubMode] = useState<'employee_qr' | 'security_scan'>('employee_qr');
  const [qrPass, setQrPass] = useState<QrPassData | null>(null);
  const [qrImageUrl, setQrImageUrl] = useState<string>('');
  const [qrLoading, setQrLoading] = useState(false);
  const [scanEventType, setScanEventType] = useState<'auto' | 'entry' | 'exit'>('auto');
  const [scanInput, setScanInput] = useState('');
  const [scanFeedback, setScanFeedback] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // HR & Leaves state
  const [hrSubTab, setHrSubTab] = useState<'leaves' | 'payroll' | 'profile'>('leaves');
  const [showLeaveForm, setShowLeaveForm] = useState(false);
  const [leaveType, setLeaveType] = useState(LEAVE_TYPES[0]);
  const [leaveStart, setLeaveStart] = useState(new Date().toISOString().slice(0, 10));
  const [leaveEnd, setLeaveEnd] = useState(
    new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10)
  );
  const [leaveDays, setLeaveDays] = useState('3');
  const [leaveInterim, setLeaveInterim] = useState('');
  const [leaveReason, setLeaveReason] = useState('');

  // Documents & Peer Exchange state
  const [docsSubTab, setDocsSubTab] = useState<'peer' | 'forms' | 'vault'>('peer');
  const [docSearch, setDocSearch] = useState('');
  const [peerRecipientId, setPeerRecipientId] = useState('');
  const [peerTitle, setPeerTitle] = useState('');
  const [peerNote, setPeerNote] = useState('');
  const [selectedFormCode, setSelectedFormCode] = useState(MOBILE_ADMIN_FORMS[0].code);
  const [formDetails, setFormDetails] = useState(MOBILE_ADMIN_FORMS[0].defaultDetails);

  // Meetings & Notifications state
  const [mtgSubTab, setMtgSubTab] = useState<'meetings' | 'notifications'>('meetings');
  const [showNewMeeting, setShowNewMeeting] = useState(false);
  const [mtgTitle, setMtgTitle] = useState('');
  const [mtgDate, setMtgDate] = useState(new Date().toISOString().slice(0, 10));
  const [mtgTime, setMtgTime] = useState('09:30');
  const [mtgMode, setMtgMode] = useState<'Présentiel' | 'Visioconférence' | 'Hybride'>('Hybride');
  const [mtgLocation, setMtgLocation] = useState('Salle Réunion / Visio MisainaHUB');
  const [mtgAgenda, setMtgAgenda] = useState('');

  // Adaptive Space & Quick Team Member state
  const [portalLens, setPortalLens] = useState<'auto' | 'ong' | 'public' | 'entreprise' | 'client'>(
    'auto'
  );
  const [showAddMember, setShowAddMember] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberPass, setNewMemberPass] = useState('123456');
  const [newMemberRole, setNewMemberRole] = useState<'role-employee' | 'role-security' | 'role-client'>(
    'role-employee'
  );
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const realMember = useMemo(() => {
    if (!erpState) return null;
    return erpState.members.find((m) => m.id === realMemberId) || erpState.members[0] || null;
  }, [erpState, realMemberId]);

  const realRole = useMemo(() => {
    if (!erpState || !realMember) return null;
    return erpState.roles.find((r) => r.id === realMember.roleId) || erpState.roles[0] || null;
  }, [erpState, realMember]);

  const canImpersonate = Boolean(realRole?.permissions?.permissions_admin?.update);

  const activeMember = useMemo(() => {
    if (!erpState) return null;
    if (canImpersonate) {
      return erpState.members.find((m) => m.id === activeMemberId) || realMember || null;
    }
    return realMember || null;
  }, [erpState, activeMemberId, canImpersonate, realMember]);

  const activeRole = useMemo(() => {
    if (!erpState || !activeMember) return null;
    return erpState.roles.find((r) => r.id === activeMember.roleId) || erpState.roles[0] || null;
  }, [erpState, activeMember]);

  const isSecurityUser =
    activeRole?.id === 'role-security' ||
    /sécurité|securite|accueil|vigile/i.test(activeRole?.name || '');
  const canApproveLeaves = Boolean(activeRole?.permissions?.conges?.approve);

  useEffect(() => {
    if (isSecurityUser) {
      setPassSubMode('security_scan');
    } else if (activeRole?.id === 'role-client') {
      setActiveTab('space');
    } else {
      setPassSubMode('employee_qr');
    }
  }, [activeRole?.id, isSecurityUser]);

  const fetchQrPass = useCallback(async () => {
    if (!authToken || !erpState) return;
    setQrLoading(true);
    try {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${authToken}`,
      };
      const res = await fetch(apiUrl('/api/v1/mobile/my-qr-pass'), { headers });
      if (!res.ok) return;
      const data = (await res.json()) as QrPassData;
      setQrPass(data);
      const dataUrl = await QRCode.toDataURL(data.qrPayload, {
        width: 240,
        margin: 1,
        color: {
          dark: '#24180f',
          light: '#ffffff',
        },
      });
      setQrImageUrl(dataUrl);
    } catch {
      // ignore QR fetch errors
    } finally {
      setQrLoading(false);
    }
  }, [authToken, erpState]);

  useEffect(() => {
    if (isAuthenticated && erpState) {
      void fetchQrPass();
    }
  }, [isAuthenticated, erpState, fetchQrPass]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const runMutation = async (
    key: string,
    url: string,
    method: 'POST' | 'PATCH' | 'DELETE',
    body: Record<string, unknown>,
    successText?: string
  ): Promise<boolean> => {
    setBusyKey(key);
    setActionMsg(null);
    try {
      await onApiMutate(url, method, body);
      if (successText) {
        setActionMsg(successText);
      }
      return true;
    } catch {
      // handleApiMutate already set apiError banner in App.tsx.
      return false;
    } finally {
      setBusyKey(null);
    }
  };

  const handleScanAttendance = useCallback(
    async (rawCode: string) => {
      const clean = rawCode.trim();
      if (!clean) return;
      setScanFeedback(null);
      setBusyKey('scan');
      try {
        await onApiMutate('/api/v1/hr/attendance/scan', 'POST', {
          qrPayload: clean.startsWith('MHQR:') ? clean : undefined,
          badgeOrMatricule: clean,
          eventType: scanEventType === 'auto' ? undefined : scanEventType,
        });
        setScanFeedback(`Pointage validé pour "${clean}"`);
        setScanInput('');
        stopCamera();
      } catch (err) {
        setScanFeedback(err instanceof Error ? err.message : 'Échec du scan.');
      } finally {
        setBusyKey(null);
      }
    },
    [onApiMutate, scanEventType, stopCamera]
  );

  const startCameraScanner = async () => {
    setCameraError(null);
    setScanFeedback(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Caméra non disponible dans ce navigateur. Utilisez la saisie ou les boutons rapides.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
      });

      const DetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts?: { formats?: string[] }) => {
            detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
          };
        }
      ).BarcodeDetector;

      if (DetectorCtor) {
        const detector = new DetectorCtor({ formats: ['qr_code', 'code_128', 'code_39'] });
        const poll = window.setInterval(async () => {
          if (!streamRef.current || !videoRef.current) {
            window.clearInterval(poll);
            return;
          }
          try {
            const barcodes = await detector.detect(videoRef.current);
            const found = barcodes.find((b) => b.rawValue)?.rawValue;
            if (found) {
              window.clearInterval(poll);
              await handleScanAttendance(found);
            }
          } catch {
            // keep scanning
          }
        }, 450);
      }
    } catch {
      setCameraError('Autorisation caméra refusée. Utilisez la saisie matricule / QR ci-dessous.');
    }
  };

  const unreadNotifsCount = useMemo(() => {
    if (!erpState || !activeMember) return 0;
    return (erpState.notifications || []).filter(
      (n) =>
        (!n.recipientMemberId || n.recipientMemberId === activeMember.id) &&
        !n.readByMemberIds.includes(activeMember.id)
    ).length;
  }, [erpState, activeMember]);

  const colleagues = useMemo(() => {
    if (!erpState || !activeMember) return [];
    return erpState.members.filter((m) => m.id !== activeMember.id);
  }, [erpState, activeMember]);

  const matchedEmployee = useMemo(() => {
    if (!erpState || !activeMember) return null;
    return (
      erpState.employees.find(
        (e) => e.fullName.toLowerCase() === activeMember.fullName.toLowerCase()
      ) || null
    );
  }, [erpState, activeMember]);

  const myPayroll = useMemo(() => {
    if (!erpState || !activeMember) return null;
    return (
      erpState.payrollByEmployee.find(
        (p) => p.fullName.toLowerCase() === activeMember.fullName.toLowerCase()
      ) ||
      erpState.payrollByEmployee[0] ||
      null
    );
  }, [erpState, activeMember]);

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayAttendanceEvents = useMemo(
    () => (erpState?.attendanceEvents || []).filter((e) => e.date === todayStr),
    [erpState, todayStr]
  );

  const peerDocs = useMemo(
    () => (erpState?.documents || []).filter((d) => d.isPeerExchange),
    [erpState]
  );

  const filteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    const list = erpState?.documents || [];
    if (!q) return list;
    return list.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.reference.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        (d.counterparty || '').toLowerCase().includes(q)
    );
  }, [erpState, docSearch]);

  const activeTemplate =
    MOBILE_ADMIN_FORMS.find((f) => f.code === selectedFormCode) || MOBILE_ADMIN_FORMS[0];

  const effectivePortal =
    portalLens !== 'auto'
      ? portalLens
      : activeRole?.id === 'role-client'
        ? 'client'
        : erpState?.structureType === 'ONG' || erpState?.structureType === 'Association'
          ? 'ong'
          : erpState?.structureType === 'Établissement public'
            ? 'public'
            : 'entreprise';

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail.trim() || !loginPassword || authSubmitting) return;
    setAuthSubmitting(true);
    try {
      await onLogin({ email: loginEmail.trim(), password: loginPassword });
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regCompany.trim() || !regOwnerName.trim() || !regEmail.trim() || regPassword.length < 6) {
      return;
    }
    setAuthSubmitting(true);
    try {
      await onCreateWorkspace({
        companyName: regCompany.trim(),
        ownerName: regOwnerName.trim(),
        ownerEmail: regEmail.trim(),
        ownerPassword: regPassword,
        structureType: regStructure,
        city: regCity.trim() || 'Antananarivo',
        enabledModules: ['hr', 'documents', 'projects', 'sales', 'entraide'],
      });
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAddQuickMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberName.trim() || !newMemberEmail.trim() || newMemberPass.length < 6) return;
    const dept =
      newMemberRole === 'role-security'
        ? 'Sécurité / Accueil'
        : newMemberRole === 'role-client'
          ? 'Client Externe'
          : 'Opérations Terrain';
    await runMutation(
      'add-member',
      '/api/v1/rbac/members',
      'POST',
      {
        fullName: newMemberName.trim(),
        email: newMemberEmail.trim(),
        password: newMemberPass,
        department: dept,
        roleId: newMemberRole,
      },
      `${newMemberName.trim()} ajouté dans votre espace mobile.`
    ).catch(() => undefined);
    if (newMemberRole === 'role-employee') {
      await onApiMutate('/api/v1/hr/employees', 'POST', {
        fullName: newMemberName.trim(),
        department: dept,
        jobTitle: 'Collaborateur Mobile',
        contractType: 'CDI',
        grossSalaryMga: 1200000,
        dependents: 0,
      }).catch(() => undefined);
    }
    setNewMemberName('');
    setNewMemberEmail('');
    setShowAddMember(false);
  };

  return (
    <div className="min-h-screen bg-[#f0eadc] dark:bg-[#090604] text-[#24180f] dark:text-[#f6f2e7] flex justify-center sm:py-4 sm:px-4">
      {/* Native Mobile Shell Viewport */}
      <div className="w-full max-w-[430px] min-h-screen sm:min-h-[calc(100vh-2rem)] sm:max-h-[900px] bg-[#fffcf1] dark:bg-[#140e0a] sm:rounded-[30px] sm:border sm:border-[#e9e2d4] dark:sm:border-white/15 sm:shadow-2xl flex flex-col overflow-hidden relative">
        {!isAuthenticated || !erpState ? (
          /* MOBILE LOGIN & WORKSPACE CREATION SCREEN */
          <div className="flex-1 overflow-y-auto px-5 pt-6 pb-8 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <MhubLogo size={30} />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onReplayIntro}
                  title="Rejouer l’animation MHUB"
                  className="min-h-[38px] px-2.5 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 text-[#c2400c] dark:text-[#ef6c22]" />
                  Intro
                </button>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label="Changer de thème"
                  className="min-w-[38px] min-h-[38px] rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] inline-flex items-center justify-center cursor-pointer"
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#124c2a] dark:text-[#4da46b]">
                MisainaHUB Mobile · APK Employé &amp; Sécurité
              </p>
              <h1 className="font-display text-2xl font-extrabold leading-tight">
                Votre quotidien RH &amp; terrain dans la poche.
              </h1>
              <p className="text-xs text-[#706052] dark:text-[#ada393] leading-relaxed">
                QR Pass oubli badge, scan caméra sécurité, congés, paie IRSA, échanges entre
                collègues, formulaires PDF et réunions.
              </p>
            </div>

            {/* Segmented Login / Register */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#f6f2e7] dark:bg-[#2a221d] border border-[#e9e2d4] dark:border-white/10">
              <button
                type="button"
                onClick={() => {
                  onClearAuthError();
                  setAuthMode('login');
                }}
                className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  authMode === 'login'
                    ? 'bg-white dark:bg-[#1e1712] text-[#24180f] dark:text-[#f6f2e7] shadow-xs'
                    : 'text-[#706052] dark:text-[#ada393]'
                }`}
              >
                Connexion Employé
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearAuthError();
                  setAuthMode('register');
                }}
                className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  authMode === 'register'
                    ? 'bg-white dark:bg-[#1e1712] text-[#24180f] dark:text-[#f6f2e7] shadow-xs'
                    : 'text-[#706052] dark:text-[#ada393]'
                }`}
              >
                Nouvel Espace Mobile
              </button>
            </div>

            {authError && (
              <div className="rounded-xl border border-[#c6001e]/40 bg-[#c6001e]/10 px-3.5 py-2.5 text-xs font-semibold text-[#c6001e]">
                {authError}
              </div>
            )}

            {authMode === 'login' ? (
              <form
                onSubmit={(e) => void handleLoginSubmit(e)}
                className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-3.5"
              >
                <div>
                  <label htmlFor="m-email" className="block text-xs font-bold mb-1">
                    E-mail professionnel
                  </label>
                  <input
                    id="m-email"
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="ex: rabe@organisation.mg"
                    className="w-full min-h-[44px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="m-pass" className="block text-xs font-bold mb-1">
                    Mot de passe
                  </label>
                  <input
                    id="m-pass"
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[44px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full min-h-[46px] rounded-xl bg-[#c2400c] dark:bg-[#ef6c22] text-[#fefcf4] dark:text-[#1a0b05] text-sm font-bold hover:opacity-95 transition-opacity cursor-pointer"
                >
                  {authSubmitting ? 'Connexion...' : 'Ouvrir mon espace mobile'}
                </button>
              </form>
            ) : (
              <form
                onSubmit={(e) => void handleRegisterSubmit(e)}
                className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-3"
              >
                <div>
                  <label htmlFor="reg-org" className="block text-xs font-bold mb-1">
                    Organisation / Entreprise
                  </label>
                  <input
                    id="reg-org"
                    type="text"
                    required
                    value={regCompany}
                    onChange={(e) => setRegCompany(e.target.value)}
                    placeholder="ex: Tsika Logistics Mada"
                    className="w-full min-h-[42px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="reg-type" className="block text-xs font-bold mb-1">
                      Type structure
                    </label>
                    <select
                      id="reg-type"
                      value={regStructure}
                      onChange={(e) => setRegStructure(e.target.value as typeof regStructure)}
                      className="w-full min-h-[42px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2.5 text-xs font-semibold"
                    >
                      <option value="PME">PME / Entreprise</option>
                      <option value="Startup">Startup</option>
                      <option value="ONG">ONG / Association</option>
                      <option value="Établissement public">Établissement public</option>
                      <option value="Grande entreprise">Grande entreprise</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="reg-city" className="block text-xs font-bold mb-1">
                      Ville
                    </label>
                    <input
                      id="reg-city"
                      type="text"
                      value={regCity}
                      onChange={(e) => setRegCity(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="reg-name" className="block text-xs font-bold mb-1">
                    Votre nom complet
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    value={regOwnerName}
                    onChange={(e) => setRegOwnerName(e.target.value)}
                    placeholder="ex: Rakoto Andriana"
                    className="w-full min-h-[42px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="reg-email" className="block text-xs font-bold mb-1">
                    E-mail
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="rabe@entreprise.mg"
                    className="w-full min-h-[42px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="reg-pw" className="block text-xs font-bold mb-1">
                    Mot de passe (min. 6 car.)
                  </label>
                  <input
                    id="reg-pw"
                    type="password"
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full min-h-[42px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full min-h-[46px] rounded-xl bg-[#c2400c] dark:bg-[#ef6c22] text-white dark:text-[#0b1f12] text-sm font-bold cursor-pointer"
                >
                  {authSubmitting ? 'Création...' : 'Créer & démarrer l’app mobile'}
                </button>
              </form>
            )}

            <div className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-[#f6f2e7] dark:bg-[#1e1712] p-3.5 space-y-1">
              <div className="text-xs font-bold">Application Mobile vs Plateforme Web</div>
              <p className="text-[11px] text-[#706052] dark:text-[#ada393] leading-relaxed">
                La plateforme web suit les financements, dépenses, stocks et indicateurs BI à partir
                des données saisies. Cette app mobile est dédiée au quotidien employé, au poste de
                sécurité et aux échanges rapides.
              </p>
            </div>

            <div className="flex items-center justify-center gap-2 pt-1">
              <DevMisainaLogo size={22} />
              <span className="text-xs font-semibold text-[#706052] dark:text-[#ada393]">
                MisainaHUB Mobile · Madagascar
              </span>
            </div>
          </div>
        ) : (
          /* AUTHENTICATED MOBILE WORKSPACE */
          <>
            {/* Compact Mobile Header */}
            <header className="h-14 shrink-0 border-b border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] px-3.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onReplayIntro}
                className="text-left cursor-pointer"
                title="Rejouer l’animation d’ouverture"
              >
                <MhubLogo size={26} />
              </button>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('meetings');
                    setMtgSubTab('notifications');
                  }}
                  aria-label="Notifications"
                  className="relative min-w-[40px] min-h-[40px] rounded-xl inline-flex items-center justify-center hover:bg-[#f6f2e7] dark:hover:bg-[#2a221d] cursor-pointer"
                >
                  <Bell
                    className={`w-5 h-5 ${
                      unreadNotifsCount > 0 ? 'text-[#c2400c] dark:text-[#ef6c22]' : ''
                    }`}
                  />
                  {unreadNotifsCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#c2400c] dark:bg-[#ef6c22] text-white text-[10px] font-extrabold flex items-center justify-center">
                      {unreadNotifsCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label="Basculer le thème"
                  className="min-w-[40px] min-h-[40px] rounded-xl inline-flex items-center justify-center hover:bg-[#f6f2e7] dark:hover:bg-[#2a221d] cursor-pointer"
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  aria-label="Déconnexion"
                  className="min-w-[40px] min-h-[40px] rounded-xl inline-flex items-center justify-center text-[#c6001e] hover:bg-[#c6001e]/10 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </header>

            {/* Active Member & Role Switcher Strip */}
            <div className="shrink-0 border-b border-[#e9e2d4] dark:border-white/10 bg-[#f6f2e7] dark:bg-[#2a221d] px-3.5 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                {canImpersonate && erpState.members.length > 1 ? (
                  <select
                    aria-label="Changer de profil actif"
                    value={activeMember?.id || ''}
                    onChange={(e) => onChangeMemberId(e.target.value)}
                    className="w-full bg-transparent text-xs font-bold truncate outline-none cursor-pointer"
                  >
                    {erpState.members.map((m) => {
                      const r = erpState.roles.find((rl) => rl.id === m.roleId);
                      return (
                        <option
                          key={m.id}
                          value={m.id}
                          className="bg-white dark:bg-[#1e1712] text-[#24180f] dark:text-[#f6f2e7]"
                        >
                          {m.fullName} — {r?.name || 'Membre'}
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <div className="text-xs font-bold truncate">
                    {activeMember?.fullName} · {activeRole?.name}
                  </div>
                )}
              </div>
              <span className="text-[11px] font-semibold text-[#706052] dark:text-[#ada393] shrink-0 truncate max-w-[140px]">
                {erpState.name}
              </span>
            </div>

            {(apiError || actionMsg) && (
              <div
                className={`mx-3.5 mt-2.5 rounded-xl px-3 py-2 text-xs font-semibold flex items-center justify-between gap-2 ${
                  apiError
                    ? 'border border-[#c6001e]/35 bg-[#c6001e]/10 text-[#c6001e]'
                    : 'border border-[#124c2a]/35 bg-[#124c2a]/10 text-[#124c2a] dark:text-[#4da46b]'
                }`}
              >
                <span className="truncate">{apiError || actionMsg}</span>
                <button
                  type="button"
                  onClick={() => setActionMsg(null)}
                  className="shrink-0 opacity-75 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Scrollable Screen Content */}
            <main className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
              {/* TAB 1: QR PASS & SECURITY SCAN */}
              {activeTab === 'pass' && (
                <>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#f6f2e7] dark:bg-[#2a221d] border border-[#e9e2d4] dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setPassSubMode('employee_qr')}
                      className={`min-h-[42px] rounded-lg px-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        passSubMode === 'employee_qr'
                          ? 'bg-white dark:bg-[#1e1712] text-[#24180f] dark:text-[#f6f2e7] shadow-xs'
                          : 'text-[#706052] dark:text-[#ada393]'
                      }`}
                    >
                      <UserCheck className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
                      Mon QR Pass
                    </button>
                    <button
                      type="button"
                      onClick={() => setPassSubMode('security_scan')}
                      className={`min-h-[42px] rounded-lg px-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        passSubMode === 'security_scan'
                          ? 'bg-white dark:bg-[#1e1712] text-[#24180f] dark:text-[#f6f2e7] shadow-xs'
                          : 'text-[#706052] dark:text-[#ada393]'
                      }`}
                    >
                      <ShieldCheck className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
                      Poste Sécurité
                    </button>
                  </div>

                  {passSubMode === 'employee_qr' ? (
                    <div className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-3 text-center">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#c2400c] dark:text-[#ef6c22]">
                        Badge Numérique de Secours · Oubli de Badge
                      </p>
                      <div>
                        <h2 className="font-display text-lg font-extrabold">
                          {qrPass?.fullName || activeMember?.fullName}
                        </h2>
                        <p className="text-xs text-[#706052] dark:text-[#ada393]">
                          {qrPass?.matricule || 'Collaborateur'} ·{' '}
                          {qrPass?.department || erpState.name}
                        </p>
                      </div>

                      <div className="inline-flex items-center justify-center bg-white p-4 rounded-2xl border border-[#e9e2d4] mx-auto">
                        {qrLoading ? (
                          <div className="w-48 h-48 flex items-center justify-center text-xs text-[#706052]">
                            Génération QR...
                          </div>
                        ) : qrImageUrl ? (
                          <img
                            src={qrImageUrl}
                            alt="QR Pass Employé MisainaHUB"
                            className="w-48 h-48"
                          />
                        ) : (
                          <div className="w-48 h-48 flex items-center justify-center text-xs text-[#706052]">
                            QR indisponible
                          </div>
                        )}
                      </div>

                      <p className="text-xs text-[#706052] dark:text-[#ada393] leading-relaxed">
                        Badge physique oublié ? Présentez ce QR Code à l’agent de sécurité pour
                        enregistrer votre arrivée ou votre sortie.
                      </p>

                      {qrPass?.qrPayload && (
                        <div className="rounded-xl bg-[#f6f2e7] dark:bg-[#2a221d] px-3 py-2 font-mono text-[10px] break-all text-[#706052] dark:text-[#ada393]">
                          {qrPass.qrPayload}
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => void fetchQrPass()}
                          className="min-h-[42px] rounded-xl border border-[#e9e2d4] dark:border-white/15 px-3 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5 text-[#c2400c] dark:text-[#ef6c22]" />
                          Actualiser
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (qrPass?.qrPayload) {
                              void navigator.clipboard?.writeText(qrPass.qrPayload);
                              setScanInput(qrPass.qrPayload);
                              setActionMsg('Code QR copié et prêt pour test au Poste Sécurité.');
                            }
                          }}
                          className="min-h-[42px] rounded-xl bg-[#c2400c] dark:bg-[#ef6c22] text-[#fefcf4] dark:text-[#1a0b05] px-3 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Copier code
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-3">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#124c2a] dark:text-[#4da46b]">
                          Espace Spécial Sécurité / Accueil
                        </p>
                        <h2 className="font-display text-lg font-extrabold">
                          Scanner un Badge ou QR Pass
                        </h2>
                        <p className="text-xs text-[#706052] dark:text-[#ada393]">
                          Validez les entrées et sorties par caméra QR, QR Pass de secours ou
                          matricule employé.
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        {(['auto', 'entry', 'exit'] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setScanEventType(t)}
                            className={`min-h-[40px] rounded-xl border text-xs font-bold cursor-pointer ${
                              scanEventType === t
                                ? 'border-[#c2400c] bg-[#c2400c]/12 text-[#c2400c] dark:text-[#ef6c22]'
                                : 'border-[#e9e2d4] dark:border-white/15 text-[#706052] dark:text-[#ada393]'
                            }`}
                          >
                            {t === 'auto' ? 'Auto (E/S)' : t === 'entry' ? 'Entrée' : 'Sortie'}
                          </button>
                        ))}
                      </div>

                      {cameraActive ? (
                        <div className="rounded-xl overflow-hidden border border-[#e9e2d4] dark:border-white/15 bg-black">
                          <video
                            ref={videoRef}
                            className="w-full h-52 object-cover"
                            muted
                            playsInline
                          />
                          <button
                            type="button"
                            onClick={stopCamera}
                            className="w-full py-2.5 bg-[#24180f] text-white text-xs font-bold cursor-pointer"
                          >
                            Fermer la caméra
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void startCameraScanner()}
                          className="w-full min-h-[46px] rounded-xl bg-[#c2400c] dark:bg-[#ef6c22] text-white dark:text-[#0b1f12] text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Camera className="w-4 h-4" />
                          Ouvrir le Scanner Caméra QR / Badge
                        </button>
                      )}

                      {cameraError && (
                        <div className="rounded-xl bg-[#f6f2e7] dark:bg-[#2a221d] p-2.5 text-xs text-[#c2400c] dark:text-[#ef6c22] font-medium">
                          {cameraError}
                        </div>
                      )}

                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={scanInput}
                          onChange={(e) => setScanInput(e.target.value)}
                          placeholder="Matricule (MH-001) ou MHQR:..."
                          className="flex-1 min-h-[44px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 text-xs"
                        />
                        <button
                          type="button"
                          disabled={!scanInput.trim() || busyKey === 'scan'}
                          onClick={() => void handleScanAttendance(scanInput)}
                          className="min-h-[44px] px-4 rounded-xl bg-[#c2400c] dark:bg-[#ef6c22] text-white dark:text-[#1a0b05] text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          Valider
                        </button>
                      </div>

                      {erpState.employees.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-bold text-[#706052] dark:text-[#ada393]">
                            Scan rapide collaborateurs :
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {erpState.employees.slice(0, 6).map((emp) => (
                              <button
                                key={emp.id}
                                type="button"
                                onClick={() => void handleScanAttendance(emp.matricule)}
                                className="min-h-[34px] px-2.5 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] text-[11px] font-semibold hover:border-[#c2400c] cursor-pointer"
                              >
                                {emp.matricule} · {emp.fullName.split(' ')[0]}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {scanFeedback && (
                        <div className="rounded-xl bg-[#f6f2e7] dark:bg-[#2a221d] p-2.5 text-xs font-semibold">
                          {scanFeedback}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Today's Passages */}
                  <div className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-2.5">
                    <h3 className="font-display text-sm font-extrabold">
                      Passages enregistrés aujourd’hui ({todayAttendanceEvents.length})
                    </h3>
                    {todayAttendanceEvents.length === 0 ? (
                      <p className="text-xs text-[#706052] dark:text-[#ada393]">
                        Aucun passage enregistré ce jour. Scannez un QR Pass ou un matricule pour
                        commencer.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#e9e2d4] dark:divide-white/10">
                        {todayAttendanceEvents.slice(0, 8).map((ev) => (
                          <div key={ev.id} className="py-2 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate">
                                {ev.employeeName} · {ev.employeeMatricule}
                              </div>
                              <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
                                {ev.source} · Par {ev.recordedBy}
                              </div>
                            </div>
                            <span
                              className={`text-[11px] font-extrabold shrink-0 ${
                                ev.eventType === 'entry'
                                  ? 'text-[#124c2a] dark:text-[#4da46b]'
                                  : 'text-[#c2400c] dark:text-[#ef6c22]'
                              }`}
                            >
                              {ev.eventType === 'entry' ? 'ENTRÉE' : 'SORTIE'} {ev.time}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* TAB 2: RH & CONGES */}
              {activeTab === 'hr' && (
                <>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#f6f2e7] dark:bg-[#2a221d] border border-[#e9e2d4] dark:border-white/10">
                    {(
                      [
                        { key: 'leaves', label: 'Congés' },
                        { key: 'payroll', label: 'Ma Paie' },
                        { key: 'profile', label: 'Contrats' },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        onClick={() => setHrSubTab(t.key)}
                        className={`min-h-[40px] rounded-lg text-xs font-bold cursor-pointer ${
                          hrSubTab === t.key
                            ? 'bg-white dark:bg-[#1e1712] text-[#24180f] dark:text-[#f6f2e7] shadow-xs'
                            : 'text-[#706052] dark:text-[#ada393]'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {hrSubTab === 'leaves' && (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h2 className="font-display text-base font-extrabold">
                            Mes Congés &amp; Absences
                          </h2>
                          <p className="text-xs text-[#706052] dark:text-[#ada393]">
                            Demandez un congé et suivez la décision RH.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowLeaveForm((v) => !v)}
                          className="min-h-[40px] px-3 rounded-xl bg-[#c2400c] dark:bg-[#ef6c22] text-white dark:text-[#1a0b05] text-xs font-bold shrink-0 cursor-pointer"
                        >
                          {showLeaveForm ? 'Fermer' : '+ Demander'}
                        </button>
                      </div>

                      {showLeaveForm && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void runMutation(
                              'leave',
                              '/api/v1/hr/leaves',
                              'POST',
                              {
                                employeeId: matchedEmployee?.id,
                                leaveType,
                                startDate: leaveStart,
                                endDate: leaveEnd,
                                daysCount: Number(leaveDays || 1),
                                interimName: leaveInterim.trim() || undefined,
                                reason: leaveReason.trim() || 'Demande depuis MisainaHUB Mobile',
                              },
                              'Demande de congé envoyée aux RH.'
                            ).then((ok) => {
                              if (!ok) return;
                              setShowLeaveForm(false);
                              setLeaveReason('');
                              setLeaveInterim('');
                            });
                          }}
                          className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-3"
                        >
                          <div>
                            <label className="block text-xs font-bold mb-1">Type de congé</label>
                            <select
                              value={leaveType}
                              onChange={(e) => setLeaveType(e.target.value)}
                              className="w-full min-h-[42px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 text-xs font-semibold"
                            >
                              {LEAVE_TYPES.map((lt) => (
                                <option key={lt} value={lt}>
                                  {lt}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-xs font-bold mb-1">Départ</label>
                              <input
                                type="date"
                                value={leaveStart}
                                onChange={(e) => setLeaveStart(e.target.value)}
                                className="w-full min-h-[40px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2.5 text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-bold mb-1">Reprise</label>
                              <input
                                type="date"
                                value={leaveEnd}
                                onChange={(e) => setLeaveEnd(e.target.value)}
                                className="w-full min-h-[40px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2.5 text-xs"
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            <div>
                              <label className="block text-xs font-bold mb-1">Jours</label>
                              <input
                                type="number"
                                min={1}
                                value={leaveDays}
                                onChange={(e) => setLeaveDays(e.target.value)}
                                className="w-full min-h-[40px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2.5 text-xs"
                              />
                            </div>
                            <div className="col-span-2">
                              <label className="block text-xs font-bold mb-1">
                                Intérim assuré par
                              </label>
                              <input
                                type="text"
                                value={leaveInterim}
                                onChange={(e) => setLeaveInterim(e.target.value)}
                                placeholder="Nom du collègue"
                                className="w-full min-h-[40px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 text-xs"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-bold mb-1">Motif</label>
                            <textarea
                              rows={2}
                              value={leaveReason}
                              onChange={(e) => setLeaveReason(e.target.value)}
                              placeholder="Précisions pour la DRH..."
                              className="w-full rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] p-2.5 text-xs"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={busyKey === 'leave'}
                            className="w-full min-h-[44px] rounded-xl bg-[#c2400c] dark:bg-[#ef6c22] text-white dark:text-[#0b1f12] text-xs font-bold cursor-pointer"
                          >
                            Envoyer la demande aux RH
                          </button>
                        </form>
                      )}

                      {erpState.leaves.length === 0 ? (
                        <div className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 text-xs text-[#706052] dark:text-[#ada393]">
                          Aucune demande de congé pour le moment. Appuyez sur « + Demander ».
                        </div>
                      ) : (
                        erpState.leaves.map((l) => (
                          <div
                            key={l.id}
                            className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-extrabold">{l.employeeName}</span>
                              <span
                                className={`text-[11px] font-extrabold ${
                                  l.status === 'approved'
                                    ? 'text-[#124c2a] dark:text-[#4da46b]'
                                    : l.status === 'rejected'
                                      ? 'text-[#c6001e]'
                                      : 'text-[#c2400c] dark:text-[#ef6c22]'
                                }`}
                              >
                                {l.status === 'approved'
                                  ? 'APPROUVÉ'
                                  : l.status === 'rejected'
                                    ? 'REFUSÉ'
                                    : 'EN ATTENTE'}
                              </span>
                            </div>
                            <div className="text-xs font-semibold">
                              {l.leaveType} · {l.daysCount} jour(s)
                            </div>
                            <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
                              Du {l.startDate} au {l.endDate} · {l.department}
                            </div>
                            {l.reason && (
                              <p className="text-[11px] text-[#706052] dark:text-[#ada393]">
                                {l.reason}
                              </p>
                            )}
                            {l.status === 'pending' && canApproveLeaves && (
                              <div className="grid grid-cols-2 gap-2 pt-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void runMutation(
                                      `lv-${l.id}`,
                                      `/api/v1/hr/leaves/${l.id}`,
                                      'PATCH',
                                      { status: 'approved' },
                                      'Congé validé.'
                                    )
                                  }
                                  className="min-h-[38px] rounded-xl bg-[#c2400c] dark:bg-[#ef6c22] text-white dark:text-[#0b1f12] text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  Valider
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void runMutation(
                                      `lv-${l.id}`,
                                      `/api/v1/hr/leaves/${l.id}`,
                                      'PATCH',
                                      { status: 'rejected' },
                                      'Congé refusé.'
                                    )
                                  }
                                  className="min-h-[38px] rounded-xl bg-[#c6001e] text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  Refuser
                                </button>
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </>
                  )}

                  {hrSubTab === 'payroll' && (
                    <div className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h2 className="font-display text-base font-extrabold">
                          Bulletin de Paie &amp; IRSA
                        </h2>
                        <Wallet className="w-5 h-5 text-[#c2400c] dark:text-[#ef6c22]" />
                      </div>
                      {myPayroll ? (
                        <div className="space-y-2 text-xs">
                          <div className="text-[#706052] dark:text-[#ada393]">
                            {myPayroll.fullName} · {myPayroll.matricule} · {myPayroll.department}
                          </div>
                          <div className="flex justify-between py-2 border-b border-[#e9e2d4] dark:border-white/10">
                            <span className="text-[#706052] dark:text-[#ada393]">Salaire Brut</span>
                            <span className="font-bold font-mono">
                              {formatMga(myPayroll.breakdown.grossSalaryMga)}
                            </span>
                          </div>
                          <div className="flex justify-between py-2 border-b border-[#e9e2d4] dark:border-white/10">
                            <span className="text-[#706052] dark:text-[#ada393]">
                              CNaPS Salarié (1%)
                            </span>
                            <span className="font-semibold font-mono">
                              -{formatMga(myPayroll.breakdown.cnapsEmployeeMga)}
                            </span>
                          </div>
                          <div className="flex justify-between py-2 border-b border-[#e9e2d4] dark:border-white/10">
                            <span className="text-[#706052] dark:text-[#ada393]">
                              OSTIE Salarié (1%)
                            </span>
                            <span className="font-semibold font-mono">
                              -{formatMga(myPayroll.breakdown.ostieEmployeeMga)}
                            </span>
                          </div>
                          <div className="flex justify-between py-2 border-b border-[#e9e2d4] dark:border-white/10">
                            <span className="text-[#706052] dark:text-[#ada393]">IRSA Net</span>
                            <span className="font-semibold font-mono">
                              -{formatMga(myPayroll.breakdown.irsaNetMga)}
                            </span>
                          </div>
                          <div className="flex justify-between items-center pt-2">
                            <span className="text-sm font-extrabold">Net à Payer</span>
                            <span className="text-base font-extrabold font-mono text-[#124c2a] dark:text-[#4da46b]">
                              {formatMga(myPayroll.breakdown.netPayableMga)}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-[#706052] dark:text-[#ada393]">
                          Aucune fiche de paie rattachée pour l’instant.
                        </p>
                      )}
                    </div>
                  )}

                  {hrSubTab === 'profile' && (
                    <div className="space-y-3">
                      <div className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-2">
                        <div className="flex items-center justify-between">
                          <h3 className="font-display text-sm font-extrabold">Mes Contrats RH</h3>
                          <FileBadge2 className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
                        </div>
                        {(erpState.hrContracts || []).length === 0 ? (
                          <p className="text-xs text-[#706052] dark:text-[#ada393]">
                            Aucun contrat RH enregistré.
                          </p>
                        ) : (
                          (erpState.hrContracts || []).slice(0, 5).map((c) => (
                            <div
                              key={c.id}
                              className="py-2 border-b last:border-b-0 border-[#e9e2d4] dark:border-white/10 flex items-center justify-between gap-2"
                            >
                              <div>
                                <div className="text-xs font-bold">
                                  {c.reference} · {c.contractType}
                                </div>
                                <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
                                  Début {c.startDate}
                                  {c.publicEquivalentGrade ? ` · ${c.publicEquivalentGrade}` : ''}
                                </div>
                              </div>
                              <span className="text-[11px] font-bold text-[#124c2a] dark:text-[#4da46b]">
                                {c.status}
                              </span>
                            </div>
                          ))
                        )}
                      </div>

                      <div className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-2">
                        <div className="flex items-center justify-between">
                          <h3 className="font-display text-sm font-extrabold">
                            Matériel de Service Attribué
                          </h3>
                          <Laptop className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
                        </div>
                        {(erpState.serviceAssets || []).length === 0 ? (
                          <p className="text-xs text-[#706052] dark:text-[#ada393]">
                            Aucun matériel attribué (PC, badge, téléphone, moto).
                          </p>
                        ) : (
                          (erpState.serviceAssets || []).slice(0, 5).map((a) => (
                            <div
                              key={a.id}
                              className="py-2 border-b last:border-b-0 border-[#e9e2d4] dark:border-white/10 flex items-center justify-between gap-2"
                            >
                              <div>
                                <div className="text-xs font-bold">
                                  {a.assetCode} · {a.name}
                                </div>
                                <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
                                  {a.category} · État {a.condition}
                                </div>
                              </div>
                              <span className="text-[11px] font-bold text-[#c2400c] dark:text-[#ef6c22]">
                                {a.status}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* TAB 3: DOCUMENTS, PEER EXCHANGE & FORMS */}
              {activeTab === 'docs' && (
                <>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#f6f2e7] dark:bg-[#2a221d] border border-[#e9e2d4] dark:border-white/10">
                    {(
                      [
                        { key: 'peer', label: 'Collègues' },
                        { key: 'forms', label: 'Télécharger' },
                        { key: 'vault', label: 'Coffre & Sign.' },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        onClick={() => setDocsSubTab(t.key)}
                        className={`min-h-[40px] rounded-lg text-[11px] font-bold cursor-pointer ${
                          docsSubTab === t.key
                            ? 'bg-white dark:bg-[#1e1712] text-[#24180f] dark:text-[#f6f2e7] shadow-xs'
                            : 'text-[#706052] dark:text-[#ada393]'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {docsSubTab === 'peer' && (
                    <>
                      <div className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <h2 className="font-display text-sm font-extrabold">
                            Échange Document entre Collègues
                          </h2>
                          <Users className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
                        </div>

                        {colleagues.length === 0 ? (
                          <div className="rounded-xl bg-[#f6f2e7] dark:bg-[#2a221d] p-3 text-xs space-y-2">
                            <p className="text-[#706052] dark:text-[#ada393]">
                              Ajoutez un collègue dans l’onglet Espace pour lui transmettre des
                              documents directement.
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTab('space');
                                setShowAddMember(true);
                              }}
                              className="min-h-[36px] px-3 rounded-lg bg-[#c2400c] text-white text-xs font-bold cursor-pointer"
                            >
                              + Ajouter un collègue
                            </button>
                          </div>
                        ) : (
                          <>
                            <div>
                              <label className="block text-xs font-bold mb-1">
                                Collègue destinataire
                              </label>
                              <select
                                value={peerRecipientId || colleagues[0]?.id || ''}
                                onChange={(e) => setPeerRecipientId(e.target.value)}
                                className="w-full min-h-[42px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 text-xs font-semibold"
                              >
                                {colleagues.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.fullName} ({c.department})
                                  </option>
                                ))}
                              </select>
                            </div>
                            <input
                              type="text"
                              value={peerTitle}
                              onChange={(e) => setPeerTitle(e.target.value)}
                              placeholder="Titre : ex. PV passation / Planning terrain"
                              className="w-full min-h-[42px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 text-xs"
                            />
                            <textarea
                              rows={2}
                              value={peerNote}
                              onChange={(e) => setPeerNote(e.target.value)}
                              placeholder="Message ou contenu du document..."
                              className="w-full rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] p-2.5 text-xs"
                            />
                            <button
                              type="button"
                              disabled={!peerTitle.trim() || busyKey === 'peer'}
                              onClick={() => {
                                const targetId = peerRecipientId || colleagues[0]?.id;
                                if (!targetId || !peerTitle.trim()) return;
                                void runMutation(
                                  'peer',
                                  '/api/v1/documents/peer-share',
                                  'POST',
                                  {
                                    recipientMemberId: targetId,
                                    title: peerTitle.trim(),
                                    category: 'Échange Collègue',
                                    summaryContent:
                                      peerNote.trim() || 'Document partagé depuis MisainaHUB Mobile.',
                                  },
                                  'Document transmis au collègue.'
                                ).then((ok) => {
                                  if (!ok) return;
                                  setPeerTitle('');
                                  setPeerNote('');
                                });
                              }}
                              className="w-full min-h-[44px] rounded-xl bg-[#c2400c] dark:bg-[#ef6c22] text-white dark:text-[#1a0b05] text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              Envoyer au collègue
                            </button>
                          </>
                        )}
                      </div>

                      {peerDocs.map((doc) => (
                        <div
                          key={doc.id}
                          className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-extrabold">{doc.title}</span>
                            <span className="font-mono text-[10px] text-[#706052] shrink-0">
                              {doc.reference}
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-[#c2400c] dark:text-[#ef6c22]">
                            {doc.senderName} → {doc.recipientName}
                          </div>
                          <p className="text-xs text-[#706052] dark:text-[#ada393]">
                            {doc.summaryContent}
                          </p>
                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                triggerHtmlDocumentDownload(
                                  doc.reference,
                                  erpState.name,
                                  erpState.structureType,
                                  erpState.city,
                                  doc.title,
                                  doc.reference,
                                  activeMember?.fullName || 'Collaborateur',
                                  doc.summaryContent
                                )
                              }
                              className="min-h-[36px] px-3 rounded-xl border border-[#e9e2d4] dark:border-white/15 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Télécharger
                            </button>
                            {doc.peerAcknowledgedAt ? (
                              <span className="min-h-[36px] px-3 rounded-xl border border-[#124c2a]/40 text-[#124c2a] dark:text-[#4da46b] text-[11px] font-bold inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Reçu ({doc.peerAcknowledgedAt})
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  void runMutation(
                                    `ack-${doc.id}`,
                                    `/api/v1/documents/${doc.id}/peer-ack`,
                                    'PATCH',
                                    {},
                                    'Accusé de réception confirmé.'
                                  )
                                }
                                className="min-h-[36px] px-3 rounded-xl bg-[#c2400c] dark:bg-[#ef6c22] text-white dark:text-[#0b1f12] text-xs font-bold cursor-pointer"
                              >
                                Accuser réception
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </>
                  )}

                  {docsSubTab === 'forms' && (
                    <div className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-3">
                      <h2 className="font-display text-sm font-extrabold">
                        Modèles Administratifs à Télécharger
                      </h2>
                      <p className="text-xs text-[#706052] dark:text-[#ada393]">
                        Remplissez un modèle (Congé, Attestation, Avance, Mission), téléchargez-le
                        ou signez et envoyez aux RH.
                      </p>

                      <div className="space-y-2">
                        {MOBILE_ADMIN_FORMS.map((tpl) => {
                          const selected = tpl.code === selectedFormCode;
                          return (
                            <button
                              key={tpl.code}
                              type="button"
                              onClick={() => {
                                setSelectedFormCode(tpl.code);
                                setFormDetails(tpl.defaultDetails);
                              }}
                              className={`w-full text-left p-3 rounded-xl border flex items-start gap-2.5 cursor-pointer ${
                                selected
                                  ? 'border-[#c2400c] bg-[#c2400c]/8'
                                  : 'border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a]'
                              }`}
                            >
                              <FileText
                                className={`w-4 h-4 mt-0.5 shrink-0 ${
                                  selected
                                    ? 'text-[#c2400c] dark:text-[#ef6c22]'
                                    : 'text-[#706052]'
                                }`}
                              />
                              <div>
                                <div className="text-xs font-bold">{tpl.title}</div>
                                <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
                                  {tpl.code} · {tpl.hint}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      <textarea
                        rows={3}
                        value={formDetails}
                        onChange={(e) => setFormDetails(e.target.value)}
                        className="w-full rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] p-2.5 text-xs"
                      />

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            triggerHtmlDocumentDownload(
                              activeTemplate.code,
                              erpState.name,
                              erpState.structureType,
                              erpState.city,
                              activeTemplate.title,
                              activeTemplate.code,
                              activeMember?.fullName || 'Collaborateur',
                              formDetails
                            )
                          }
                          className="min-h-[42px] rounded-xl border border-[#e9e2d4] dark:border-white/15 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                          Télécharger
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void runMutation(
                              'admin-form',
                              '/api/v1/documents/admin-request',
                              'POST',
                              {
                                title: `${activeTemplate.title} — ${activeMember?.fullName}`,
                                category: activeTemplate.category,
                                summaryContent: formDetails.trim(),
                                signAsEmployee: true,
                              },
                              'Formulaire signé et envoyé aux RH.'
                            )
                          }
                          className="min-h-[42px] rounded-xl bg-[#c2400c] dark:bg-[#ef6c22] text-white dark:text-[#0b1f12] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <PenTool className="w-4 h-4" />
                          Signer &amp; Envoyer
                        </button>
                      </div>
                    </div>
                  )}

                  {docsSubTab === 'vault' && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 min-h-[44px]">
                        <Search className="w-4 h-4 text-[#706052]" />
                        <input
                          type="text"
                          value={docSearch}
                          onChange={(e) => setDocSearch(e.target.value)}
                          placeholder="Rechercher document, contrat, réf..."
                          className="flex-1 bg-transparent text-xs outline-none"
                        />
                      </div>

                      {filteredDocs.length === 0 ? (
                        <div className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 text-xs text-[#706052]">
                          Aucun document trouvé.
                        </div>
                      ) : (
                        filteredDocs.map((doc) => (
                          <div
                            key={doc.id}
                            className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-sm font-extrabold">{doc.title}</span>
                              <span className="font-mono text-[10px] font-bold text-[#c2400c] dark:text-[#ef6c22]">
                                {doc.reference}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
                              {doc.category} · {doc.status}
                            </div>
                            <p className="text-xs text-[#706052] dark:text-[#ada393]">
                              {doc.summaryContent}
                            </p>
                            <div className="flex flex-wrap gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() =>
                                  triggerHtmlDocumentDownload(
                                    doc.reference,
                                    erpState.name,
                                    erpState.structureType,
                                    erpState.city,
                                    doc.title,
                                    doc.reference,
                                    activeMember?.fullName || 'Collaborateur',
                                    doc.summaryContent
                                  )
                                }
                                className="min-h-[36px] px-3 rounded-xl border border-[#e9e2d4] dark:border-white/15 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                Télécharger
                              </button>
                              {!doc.employeeSignedAt && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void runMutation(
                                      `sign-${doc.id}`,
                                      `/api/v1/documents/${doc.id}/employee-sign`,
                                      'POST',
                                      {},
                                      'Document signé.'
                                    )
                                  }
                                  className="min-h-[36px] px-3 rounded-xl bg-[#c2400c] dark:bg-[#ef6c22] text-white dark:text-[#1a0b05] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <PenTool className="w-3.5 h-3.5" />
                                  Signer (Employé)
                                </button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </>
              )}

              {/* TAB 4: REUNIONS & NOTIFICATIONS */}
              {activeTab === 'meetings' && (
                <>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#f6f2e7] dark:bg-[#2a221d] border border-[#e9e2d4] dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setMtgSubTab('meetings')}
                      className={`min-h-[40px] rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        mtgSubTab === 'meetings'
                          ? 'bg-white dark:bg-[#1e1712] text-[#24180f] dark:text-[#f6f2e7] shadow-xs'
                          : 'text-[#706052] dark:text-[#ada393]'
                      }`}
                    >
                      <CalendarClock className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
                      Réunions ({(erpState.meetings || []).length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMtgSubTab('notifications')}
                      className={`min-h-[40px] rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        mtgSubTab === 'notifications'
                          ? 'bg-white dark:bg-[#1e1712] text-[#24180f] dark:text-[#f6f2e7] shadow-xs'
                          : 'text-[#706052] dark:text-[#ada393]'
                      }`}
                    >
                      <Bell className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
                      Notifs ({unreadNotifsCount})
                    </button>
                  </div>

                  {mtgSubTab === 'meetings' ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h2 className="font-display text-base font-extrabold">
                            Réunions &amp; Convocations
                          </h2>
                          <p className="text-xs text-[#706052] dark:text-[#ada393]">
                            Confirmez votre présence ou planifiez une réunion.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowNewMeeting((v) => !v)}
                          className="min-h-[40px] px-3 rounded-xl bg-[#c2400c] dark:bg-[#ef6c22] text-white dark:text-[#1a0b05] text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Créer
                        </button>
                      </div>

                      {showNewMeeting && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (!mtgTitle.trim()) return;
                            void runMutation(
                              'add-mtg',
                              '/api/v1/meetings',
                              'POST',
                              {
                                title: mtgTitle.trim(),
                                category:
                                  erpState.structureType === 'ONG'
                                    ? 'Terrain MEAL'
                                    : erpState.structureType === 'Établissement public'
                                      ? 'Service Public'
                                      : 'Équipe RH',
                                date: mtgDate,
                                startTime: mtgTime,
                                mode: mtgMode,
                                locationOrLink: mtgLocation.trim(),
                                agenda: mtgAgenda.trim(),
                              },
                              'Convocation réunion envoyée.'
                            ).then((ok) => {
                              if (!ok) return;
                              setMtgTitle('');
                              setMtgAgenda('');
                              setShowNewMeeting(false);
                            });
                          }}
                          className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-2.5"
                        >
                          <input
                            type="text"
                            required
                            value={mtgTitle}
                            onChange={(e) => setMtgTitle(e.target.value)}
                            placeholder="Objet de la réunion"
                            className="w-full min-h-[42px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 text-xs"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="date"
                              value={mtgDate}
                              onChange={(e) => setMtgDate(e.target.value)}
                              className="min-h-[40px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2.5 text-xs"
                            />
                            <input
                              type="time"
                              value={mtgTime}
                              onChange={(e) => setMtgTime(e.target.value)}
                              className="min-h-[40px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2.5 text-xs"
                            />
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(['Présentiel', 'Visioconférence', 'Hybride'] as const).map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => setMtgMode(m)}
                                className={`min-h-[36px] rounded-lg border text-[11px] font-bold cursor-pointer ${
                                  mtgMode === m
                                    ? 'border-[#c2400c] bg-[#c2400c]/12 text-[#c2400c]'
                                    : 'border-[#e9e2d4] dark:border-white/15 text-[#706052]'
                                }`}
                              >
                                {m}
                              </button>
                            ))}
                          </div>
                          <input
                            type="text"
                            value={mtgLocation}
                            onChange={(e) => setMtgLocation(e.target.value)}
                            placeholder="Salle ou lien visio"
                            className="w-full min-h-[40px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 text-xs"
                          />
                          <textarea
                            rows={2}
                            value={mtgAgenda}
                            onChange={(e) => setMtgAgenda(e.target.value)}
                            placeholder="Ordre du jour..."
                            className="w-full rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] p-2.5 text-xs"
                          />
                          <button
                            type="submit"
                            className="w-full min-h-[42px] rounded-xl bg-[#c2400c] dark:bg-[#ef6c22] text-white dark:text-[#0b1f12] text-xs font-bold cursor-pointer"
                          >
                            Envoyer les convocations
                          </button>
                        </form>
                      )}

                      {(erpState.meetings || []).length === 0 ? (
                        <div className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-1.5 text-xs text-[#706052] dark:text-[#ada393]">
                          <Video className="w-5 h-5" />
                          <p>Aucune réunion planifiée. Appuyez sur « + Créer ».</p>
                        </div>
                      ) : (
                        (erpState.meetings || []).map((mtg) => {
                          const myRsvp = mtg.rsvps.find(
                            (r) => r.memberId === activeMember?.id
                          )?.response;
                          const isLink = mtg.locationOrLink.startsWith('http');
                          return (
                            <div
                              key={mtg.id}
                              className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-2"
                            >
                              <div className="flex items-center justify-between text-[11px] font-bold">
                                <span className="text-[#c2400c] dark:text-[#ef6c22]">
                                  {mtg.reference} · {mtg.category}
                                </span>
                                <span className="text-[#124c2a] dark:text-[#4da46b]">
                                  {mtg.date} {mtg.startTime}
                                </span>
                              </div>
                              <div className="text-sm font-extrabold">{mtg.title}</div>
                              <div className="text-xs text-[#706052] dark:text-[#ada393]">
                                {mtg.mode} · {mtg.locationOrLink}
                              </div>
                              <p className="text-xs">{mtg.agenda}</p>
                              {isLink && (
                                <a
                                  href={mtg.locationOrLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="min-h-[36px] rounded-xl border border-[#c2400c] text-[#c2400c] text-xs font-bold inline-flex items-center justify-center gap-1.5 px-3"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  Rejoindre la visio
                                </a>
                              )}
                              <div className="grid grid-cols-3 gap-1.5 pt-1">
                                {(['Présent', 'En ligne', 'Excusé'] as const).map((resp) => (
                                  <button
                                    key={resp}
                                    type="button"
                                    onClick={() =>
                                      void runMutation(
                                        `rsvp-${mtg.id}`,
                                        `/api/v1/meetings/${mtg.id}/rsvp`,
                                        'PATCH',
                                        { response: resp }
                                      )
                                    }
                                    className={`min-h-[36px] rounded-lg border text-[11px] font-bold cursor-pointer ${
                                      myRsvp === resp
                                        ? 'border-[#124c2a] bg-[#c2400c]/14 text-[#124c2a] dark:text-[#4da46b]'
                                        : 'border-[#e9e2d4] dark:border-white/15 text-[#706052]'
                                    }`}
                                  >
                                    {resp}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="font-display text-base font-extrabold">
                          Notifications Employé
                        </h2>
                        <button
                          type="button"
                          onClick={() =>
                            void runMutation(
                              'read-all',
                              '/api/v1/notifications/read-all',
                              'PATCH',
                              {}
                            )
                          }
                          className="min-h-[36px] px-3 rounded-xl border border-[#e9e2d4] dark:border-white/15 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCheck className="w-3.5 h-3.5 text-[#124c2a] dark:text-[#4da46b]" />
                          Tout lire
                        </button>
                      </div>

                      {(erpState.notifications || []).filter(
                        (n) => !n.recipientMemberId || n.recipientMemberId === activeMember?.id
                      ).length === 0 ? (
                        <div className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 text-xs text-[#706052]">
                          Aucune notification pour le moment.
                        </div>
                      ) : (
                        (erpState.notifications || [])
                          .filter(
                            (n) =>
                              !n.recipientMemberId || n.recipientMemberId === activeMember?.id
                          )
                          .map((n) => {
                            const isRead = activeMember
                              ? n.readByMemberIds.includes(activeMember.id)
                              : true;
                            return (
                              <button
                                key={n.id}
                                type="button"
                                onClick={() =>
                                  void runMutation(
                                    `notif-${n.id}`,
                                    `/api/v1/notifications/${n.id}/read`,
                                    'PATCH',
                                    {}
                                  )
                                }
                                className={`w-full text-left rounded-2xl border p-3.5 space-y-1 cursor-pointer ${
                                  isRead
                                    ? 'border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712]'
                                    : 'border-[#c2400c] bg-[#c2400c]/8'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-extrabold">{n.title}</span>
                                  <span className="text-[10px] text-[#706052] shrink-0">
                                    {n.createdAt}
                                  </span>
                                </div>
                                <p className="text-xs text-[#706052] dark:text-[#ada393]">
                                  {n.body}
                                </p>
                              </button>
                            );
                          })
                      )}
                    </>
                  )}
                </>
              )}

              {/* TAB 5: ADAPTIVE STRUCTURE SPACE & TEAM ROLES */}
              {activeTab === 'space' && (
                <>
                  <div className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#c2400c] dark:text-[#ef6c22]">
                      Espace Adaptatif · {erpState.structureType}
                    </p>
                    <h2 className="font-display text-base font-extrabold">
                      Portail Mobile — {erpState.name}
                    </h2>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { key: 'auto', label: 'Auto' },
                          { key: 'entreprise', label: 'Entreprise' },
                          { key: 'ong', label: 'ONG / Terrain' },
                          { key: 'public', label: 'Secteur Public' },
                          { key: 'client', label: 'Client' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setPortalLens(opt.key)}
                          className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                            portalLens === opt.key
                              ? 'border-[#c2400c] bg-[#c2400c]/12 text-[#c2400c] dark:text-[#ef6c22]'
                              : 'border-[#e9e2d4] dark:border-white/15 text-[#706052]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {effectivePortal === 'ong' && (
                    <div className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-2">
                      <div className="flex items-center gap-2">
                        <Globe2 className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
                        <h3 className="font-display text-sm font-extrabold">
                          Espace Terrain ONG &amp; MEAL
                        </h3>
                      </div>
                      <p className="text-xs text-[#706052] dark:text-[#ada393]">
                        {(erpState.mealProjects || []).length} projet(s) actif(s) ·{' '}
                        {erpState.trainings.length} formation(s) · Ordres de mission et feuilles de
                        présence terrain.
                      </p>
                      {(erpState.mealProjects || []).slice(0, 4).map((p) => (
                        <div
                          key={p.id}
                          className="py-2 border-b last:border-b-0 border-[#e9e2d4] dark:border-white/10 flex items-center justify-between text-xs"
                        >
                          <div>
                            <div className="font-bold">
                              {p.code} · {p.title}
                            </div>
                            <div className="text-[11px] text-[#706052]">Zone : {p.zone}</div>
                          </div>
                          <span className="font-bold text-[#124c2a] dark:text-[#4da46b]">
                            {p.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {effectivePortal === 'public' && (
                    <div className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-2">
                      <div className="flex items-center gap-2">
                        <Landmark className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
                        <h3 className="font-display text-sm font-extrabold">
                          Espace Agent Établissement Public
                        </h3>
                      </div>
                      <p className="text-xs text-[#706052] dark:text-[#ada393]">
                        Statut Fonctionnaire / ECD-EFA, arrêtés visés, registre de présence et
                        ordres de mission officiels.
                      </p>
                    </div>
                  )}

                  {effectivePortal === 'entreprise' && (
                    <div className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-2">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
                        <h3 className="font-display text-sm font-extrabold">
                          Espace Salarié Entreprise
                        </h3>
                      </div>
                      <p className="text-xs text-[#706052] dark:text-[#ada393]">
                        Pointage QR Pass / badge, congés, bulletin IRSA et partage interne —{' '}
                        {erpState.employees.length} salarié(s) enregistré(s).
                      </p>
                    </div>
                  )}

                  {effectivePortal === 'client' && (
                    <div className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-2">
                      <div className="flex items-center gap-2">
                        <Briefcase className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
                        <h3 className="font-display text-sm font-extrabold">
                          Espace Client &amp; Partenaire Externe
                        </h3>
                      </div>
                      <p className="text-xs text-[#706052] dark:text-[#ada393]">
                        Suivi simplifié de vos factures Ariary et rendez-vous avec{' '}
                        {erpState.name}.
                      </p>
                      {erpState.invoices.slice(0, 4).map((inv) => (
                        <div
                          key={inv.id}
                          className="py-2 border-b last:border-b-0 border-[#e9e2d4] dark:border-white/10 flex items-center justify-between text-xs"
                        >
                          <span>
                            {inv.invoiceNumber} · {inv.clientName}
                          </span>
                          <span className="font-mono font-bold">
                            {formatMga(inv.totalTtcMga)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Quick Add Mobile Profile (Employé / Sécurité / Client) */}
                  {canImpersonate && (
                    <div className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-white dark:bg-[#1e1712] p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="font-display text-sm font-extrabold">
                          Profils Mobile (Employé / Sécu / Client)
                        </h3>
                        <button
                          type="button"
                          onClick={() => setShowAddMember((v) => !v)}
                          className="min-h-[34px] px-2.5 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] text-white dark:text-[#1a0b05] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Ajouter
                        </button>
                      </div>

                      {showAddMember && (
                        <form
                          onSubmit={(e) => void handleAddQuickMember(e)}
                          className="space-y-2 pt-1"
                        >
                          <input
                            type="text"
                            required
                            value={newMemberName}
                            onChange={(e) => setNewMemberName(e.target.value)}
                            placeholder="Nom complet"
                            className="w-full min-h-[38px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 text-xs"
                          />
                          <input
                            type="email"
                            required
                            value={newMemberEmail}
                            onChange={(e) => setNewMemberEmail(e.target.value)}
                            placeholder="E-mail"
                            className="w-full min-h-[38px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 text-xs"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              value={newMemberRole}
                              onChange={(e) =>
                                setNewMemberRole(e.target.value as typeof newMemberRole)
                              }
                              className="min-h-[38px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-2 text-xs font-semibold"
                            >
                              <option value="role-employee">Employé</option>
                              <option value="role-security">Sécurité / Accueil</option>
                              <option value="role-client">Client / Partenaire</option>
                            </select>
                            <input
                              type="password"
                              minLength={6}
                              value={newMemberPass}
                              onChange={(e) => setNewMemberPass(e.target.value)}
                              placeholder="Mot de passe"
                              className="min-h-[38px] rounded-xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 text-xs"
                            />
                          </div>
                          <button
                            type="submit"
                            className="w-full min-h-[40px] rounded-xl bg-[#c2400c] dark:bg-[#ef6c22] text-white dark:text-[#0b1f12] text-xs font-bold cursor-pointer"
                          >
                            Créer ce profil mobile
                          </button>
                        </form>
                      )}
                    </div>
                  )}

                  <div className="rounded-2xl border border-[#e9e2d4] dark:border-white/12 bg-[#f6f2e7] dark:bg-[#1e1712] p-4 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Compass className="w-4 h-4 text-[#706052]" />
                      Projet React Native Expo APK (`mobile/`)
                    </div>
                    <p className="text-[11px] text-[#706052] dark:text-[#ada393] leading-relaxed">
                      Mêmes écrans et routes API prêts à compiler en APK Android via{' '}
                      <span className="font-mono font-semibold">eas build -p android --profile preview</span>.
                    </p>
                  </div>
                </>
              )}
            </main>

            {/* Fixed Bottom Thumb-Zone Navigation */}
            <nav
              aria-label="Navigation mobile"
              className="shrink-0 h-16 border-t border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] grid grid-cols-5"
            >
              {(
                [
                  {
                    key: 'pass',
                    label: isSecurityUser ? 'Scan Sécu' : 'QR / Sécu',
                    icon: isSecurityUser ? ScanLine : QrCode,
                  },
                  { key: 'hr', label: 'RH & Congés', icon: CalendarDays },
                  { key: 'docs', label: 'Documents', icon: FileText },
                  { key: 'meetings', label: 'Réunions', icon: Bell },
                  { key: 'space', label: 'Espace', icon: Compass },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`flex flex-col items-center justify-center gap-0.5 text-[10px] cursor-pointer ${
                      active
                        ? 'text-[#c2400c] dark:text-[#ef6c22] font-extrabold'
                        : 'text-[#706052] dark:text-[#ada393] font-semibold'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </>
        )}
      </div>
    </div>
  );
};
