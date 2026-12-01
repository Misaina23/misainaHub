import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Download,
  FileCheck2,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  ImagePlus,
  Lock,
  PenTool,
  Printer,
  Search,
  Send,
  Stamp,
  UserCheck,
  X,
} from 'lucide-react';
import type { DocumentExchangeItem, Employee, ErpStatePayload } from '../types/erp';

interface DocumentsSignatureModuleProps {
  erpState: ErpStatePayload;
  activeMemberName: string;
  canCreate: boolean;
  canUpdate: boolean;
  canApprove?: boolean;
  busyAction: string | null;
  onRunAction: (
    key: string,
    url: string,
    method: 'POST' | 'PATCH',
    body: Record<string, unknown>
  ) => Promise<void>;
}

type DocsSubTab = 'vault' | 'templates';

type AdminTemplateCategory =
  | 'RH & Congés'
  | 'Attestations'
  | 'Paie & Finance'
  | 'Missions & Matériel'
  | 'Administration';

interface AdminTemplateField {
  key: string;
  label: string;
  type: 'text' | 'date' | 'number' | 'select' | 'textarea';
  placeholder?: string;
  defaultValue?: string;
  options?: string[];
  required?: boolean;
}

interface AdminDocumentTemplate {
  id: string;
  code: string;
  title: string;
  category: AdminTemplateCategory;
  description: string;
  legalNote: string;
  fields: AdminTemplateField[];
}

const ADMIN_TEMPLATES: AdminDocumentTemplate[] = [
  {
    id: 'tpl-conge',
    code: 'FORM-RH-01',
    title: 'Demande de Congé / Autorisation d’Absence',
    category: 'RH & Congés',
    description:
      'Formulaire officiel de demande de congé annuel, permission exceptionnelle, maladie ou congé parental avec intérim.',
    legalNote: 'Code du Travail Malagasy · À viser par le responsable hiérarchique et la DRH.',
    fields: [
      {
        key: 'leaveType',
        label: 'Nature du congé / absence',
        type: 'select',
        options: [
          'Congé annuel payé',
          'Permission exceptionnelle (Événement familial)',
          'Congé maladie (avec justificatif)',
          'Congé maternité / paternité',
          'Absence sans solde',
        ],
        defaultValue: 'Congé annuel payé',
        required: true,
      },
      { key: 'startDate', label: 'Date de départ', type: 'date', required: true },
      { key: 'endDate', label: 'Date de reprise', type: 'date', required: true },
      { key: 'daysCount', label: 'Nombre de jours ouvrés', type: 'number', defaultValue: '5', required: true },
      {
        key: 'interimName',
        label: 'Collaborateur assurant l’intérim',
        type: 'text',
        placeholder: 'Nom & fonction du remplaçant',
      },
      {
        key: 'reason',
        label: 'Motif / Commentaire',
        type: 'textarea',
        placeholder: 'Précisez les dispositions prises pour la continuité de service...',
      },
    ],
  },
  {
    id: 'tpl-attestation-travail',
    code: 'FORM-ATT-02',
    title: 'Demande d’Attestation de Travail / Présence',
    category: 'Attestations',
    description:
      'Demande de délivrance d’une attestation employeur certifiée (dossier bancaire, visa, logement ou organisme public).',
    legalNote: 'Délivrée avec cachet officiel, NIF/STAT de l’organisation et signature RH.',
    fields: [
      {
        key: 'purpose',
        label: 'Motif de la demande',
        type: 'select',
        options: [
          'Dossier bancaire / Crédit',
          'Demande de Visa / Ambassade',
          'Dossier de location / Logement',
          'Démarche administrative / État civil',
          'Autre usage officiel',
        ],
        defaultValue: 'Dossier bancaire / Crédit',
        required: true,
      },
      {
        key: 'recipientOrg',
        label: 'Organisme destinataire',
        type: 'text',
        placeholder: 'ex: BNI Madagascar / Ambassade / Commune...',
        required: true,
      },
      {
        key: 'neededBy',
        label: 'Date souhaitée',
        type: 'date',
      },
      {
        key: 'details',
        label: 'Mentions particulières souhaitées',
        type: 'textarea',
        placeholder: 'ex: Préciser le salaire brut/net ou la date d’ancienneté...',
      },
    ],
  },
  {
    id: 'tpl-avance-salaire',
    code: 'FORM-PAIE-03',
    title: 'Demande d’Avance sur Salaire / Acompte',
    category: 'Paie & Finance',
    description:
      'Sollicitation d’acompte de quinzaine ou d’avance exceptionnelle avec échéancier de retenue sur bulletin de paie.',
    legalNote: 'Conforme à la réglementation salariale à Madagascar · Retenue directe sur paie.',
    fields: [
      {
        key: 'amountMga',
        label: 'Montant demandé (MGA)',
        type: 'number',
        defaultValue: '300000',
        required: true,
      },
      {
        key: 'paymentChannel',
        label: 'Mode de versement souhaité',
        type: 'select',
        options: ['MVola', 'Orange Money', 'Airtel Money', 'Virement bancaire', 'Espèces caisse'],
        defaultValue: 'MVola',
        required: true,
      },
      {
        key: 'repaymentPlan',
        label: 'Modalité de remboursement',
        type: 'select',
        options: [
          'Retenue intégrale sur le salaire du mois en cours',
          'Étalement sur 2 mois',
          'Étalement sur 3 mois',
        ],
        defaultValue: 'Retenue intégrale sur le salaire du mois en cours',
      },
      {
        key: 'justification',
        label: 'Motif de la demande',
        type: 'textarea',
        placeholder: 'Raison familiale, médicale, scolaire...',
      },
    ],
  },
  {
    id: 'tpl-ordre-mission',
    code: 'FORM-MIS-04',
    title: 'Ordre de Mission & Frais de Déplacement',
    category: 'Missions & Matériel',
    description:
      'Autorisation officielle de déplacement professionnel en province ou sur site terrain avec per diem et transport.',
    legalNote: 'Couvre l’agent durant la mission terrain et justifie l’avance de frais.',
    fields: [
      {
        key: 'missionObject',
        label: 'Objet de la mission / Projet',
        type: 'text',
        placeholder: 'ex: Supervision activités MEAL & formation bénéficiaires',
        required: true,
      },
      {
        key: 'destination',
        label: 'Destination (Ville / Région / Fokontany)',
        type: 'text',
        placeholder: 'ex: Toamasina / Antsirabe / Majunga',
        required: true,
      },
      { key: 'departDate', label: 'Date de départ', type: 'date', required: true },
      { key: 'returnDate', label: 'Date de retour', type: 'date', required: true },
      {
        key: 'transportMode',
        label: 'Moyen de transport',
        type: 'select',
        options: ['Véhicule de service', 'Taxi-brousse / Transport public', 'Vol intérieur', 'Véhicule personnel'],
        defaultValue: 'Véhicule de service',
      },
      {
        key: 'perDiemMga',
        label: 'Budget / Per diem estimé (MGA)',
        type: 'number',
        defaultValue: '250000',
      },
    ],
  },
  {
    id: 'tpl-note-frais',
    code: 'FORM-FIN-05',
    title: 'Note de Frais & Demande de Remboursement',
    category: 'Paie & Finance',
    description:
      'Relevé détaillé des dépenses avancées par le collaborateur (transport, hébergement, fournitures, Mobile Money).',
    legalNote: 'Joindre les reçus, factures ou captures de transaction Mobile Money.',
    fields: [
      {
        key: 'period',
        label: 'Période / Mission concernée',
        type: 'text',
        placeholder: 'ex: Mission Antsirabe — Mars 2026',
        required: true,
      },
      {
        key: 'expenseNature',
        label: 'Nature principale des dépenses',
        type: 'select',
        options: [
          'Transport & Carburant',
          'Hébergement & Restauration',
          'Fournitures & Achats terrain',
          'Communication & Mobile Money',
          'Frais mixtes de mission',
        ],
        defaultValue: 'Transport & Carburant',
      },
      {
        key: 'totalMga',
        label: 'Montant total à rembourser (MGA)',
        type: 'number',
        defaultValue: '120000',
        required: true,
      },
      {
        key: 'reimbursementChannel',
        label: 'Canal de remboursement',
        type: 'select',
        options: ['MVola', 'Orange Money', 'Airtel Money', 'Virement', 'Caisse'],
        defaultValue: 'MVola',
      },
      {
        key: 'receiptsDetail',
        label: 'Détail des lignes et numéros de reçus',
        type: 'textarea',
        placeholder: '1) Reçu n°... 2) Facture carburant...',
        required: true,
      },
    ],
  },
  {
    id: 'tpl-decharge-materiel',
    code: 'FORM-MAT-06',
    title: 'Décharge & PV de Matériel de Service',
    category: 'Missions & Matériel',
    description:
      'Procès-verbal de remise ou de restitution d’un équipement professionnel (PC, smartphone, véhicule, badge).',
    legalNote: 'Engage la responsabilité du détenteur jusqu’à la restitution ou passation RH.',
    fields: [
      {
        key: 'movementType',
        label: 'Type d’opération',
        type: 'select',
        options: ['Prise en charge (Attribution)', 'Restitution au parc RH', 'Passation entre collègues'],
        defaultValue: 'Prise en charge (Attribution)',
      },
      {
        key: 'assetLabel',
        label: 'Désignation du matériel',
        type: 'text',
        placeholder: 'ex: Laptop Dell Latitude + Chargeur',
        required: true,
      },
      {
        key: 'serialNumber',
        label: 'N° de série / Immatriculation',
        type: 'text',
        placeholder: 'ex: SN-98421-TNR',
      },
      {
        key: 'condition',
        label: 'État constaté',
        type: 'select',
        options: ['Neuf', 'Bon état', 'Usagé (fonctionnel)', 'À réparer / Anomalie constatée'],
        defaultValue: 'Bon état',
      },
      {
        key: 'remarks',
        label: 'Accessoires remis & observations',
        type: 'textarea',
        placeholder: 'Sacoche, souris, carte grise, clés...',
      },
    ],
  },
  {
    id: 'tpl-pieces-admin',
    code: 'FORM-ADM-07',
    title: 'Demande de Pièces RH / CNaPS / OSTIE',
    category: 'Administration',
    description:
      'Formulaire polyvalent pour demander duplicata de bulletins de paie, relevé CNaPS, attestation OSTIE ou contrat.',
    legalNote: 'Traité par le service RH & Paie sous 48h ouvrées.',
    fields: [
      {
        key: 'requestedDoc',
        label: 'Document administratif souhaité',
        type: 'select',
        options: [
          'Duplicata de bulletins de paie certifiés',
          'Attestation d’affiliation CNaPS',
          'Attestation médicale OSTIE / Organisme sanitaire',
          'Copie certifiée du contrat de travail / Arrêté',
          'Certificat de travail / Cessation de service',
        ],
        defaultValue: 'Duplicata de bulletins de paie certifiés',
        required: true,
      },
      {
        key: 'periodConcerned',
        label: 'Période ou année concernée',
        type: 'text',
        placeholder: 'ex: Janvier - Mars 2026',
      },
      {
        key: 'deliveryMode',
        label: 'Format souhaité',
        type: 'select',
        options: ['PDF signé numériquement (DocuSign)', 'Copie papier tamponnée', 'Les deux formats'],
        defaultValue: 'Les deux formats',
      },
      {
        key: 'notes',
        label: 'Précisions complémentaires',
        type: 'textarea',
        placeholder: 'Commentaires pour le service RH...',
      },
    ],
  },
  {
    id: 'tpl-passation-quitus',
    code: 'FORM-RH-08',
    title: 'Fiche de Passation de Service & Quitus',
    category: 'RH & Congés',
    description:
      'Document officiel de transfert de dossiers, responsabilités et quitus matériel avant départ, mutation ou fin de mission.',
    legalNote: 'Double signature requise (Collaborateur sortant + Direction / RH).',
    fields: [
      {
        key: 'handoverReason',
        label: 'Motif de la passation',
        type: 'select',
        options: ['Fin de contrat / CDD / Stage', 'Démission / Départ volontaire', 'Mutation interne', 'Congé de longue durée'],
        defaultValue: 'Fin de contrat / CDD / Stage',
      },
      { key: 'effectiveDate', label: 'Date d’effet de la passation', type: 'date', required: true },
      {
        key: 'successorName',
        label: 'Collaborateur reprenant les dossiers',
        type: 'text',
        placeholder: 'Nom complet & matricule',
        required: true,
      },
      {
        key: 'handoverScope',
        label: 'Liste des dossiers, accès & matériels transmis',
        type: 'textarea',
        placeholder: 'Dossiers projets en cours, clés, PC portable, accès outils...',
        required: true,
      },
    ],
  },
];

function buildAutoSignaturePath(firstName: string): string {
  const clean = firstName.trim() || 'Signataire';
  let seed = 0;
  for (let i = 0; i < clean.length; i++) {
    seed = (seed * 31 + clean.charCodeAt(i)) % 1000;
  }
  const wave1 = 16 + (seed % 14);
  const wave2 = 42 - (seed % 12);
  const loopY = 14 + ((seed >> 2) % 15);
  return `M 12 42 C 26 ${wave1}, 44 ${wave2}, 62 28 C 78 ${loopY}, 94 46, 118 26 C 138 14, 158 44, 184 24 M 24 49 Q 108 42, 198 46`;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeImageUrl(url?: string): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return null;
}

function sanitizeSvgPath(path?: string): string {
  if (!path || typeof path !== 'string') return '';
  return /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/.test(path) ? path : '';
}

function buildSignedDossierHtml(doc: DocumentExchangeItem, erpState: ErpStatePayload): string {
  const safeStampUrl = sanitizeImageUrl(doc.stampImageUrl || erpState.organizationStampUrl);
  const stampMarkup = doc.stampApplied
    ? safeStampUrl
      ? `<img src="${escapeHtml(safeStampUrl)}" alt="Tampon officiel" style="max-height:92px;max-width:160px;object-fit:contain;" />`
      : `<svg width="110" height="110" viewBox="0 0 110 110" xmlns="http://www.w3.org/2000/svg">
          <circle cx="55" cy="55" r="48" fill="none" stroke="#124c2a" stroke-width="2.5" stroke-dasharray="4 2"/>
          <circle cx="55" cy="55" r="36" fill="none" stroke="#124c2a" stroke-width="1.2"/>
          <text x="55" y="48" text-anchor="middle" font-size="9" font-family="sans-serif" font-weight="700" fill="#124c2a">${escapeHtml(erpState.name.slice(0, 18).toUpperCase())}</text>
          <text x="55" y="62" text-anchor="middle" font-size="8" font-family="monospace" fill="#124c2a">NIF ${escapeHtml(erpState.nif)}</text>
          <text x="55" y="74" text-anchor="middle" font-size="7" font-family="sans-serif" fill="#124c2a">VISA OFFICIEL</text>
        </svg>`
    : '<p style="font-size:12px;color:#706052;">Tampon non apposé</p>';

  const safeOrgSigPath = sanitizeSvgPath(doc.signatureSvgPath);
  const signatureMarkup = safeOrgSigPath
    ? `<svg width="220" height="62" viewBox="0 0 220 62" xmlns="http://www.w3.org/2000/svg">
        <path d="${safeOrgSigPath}" fill="none" stroke="#1e293b" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <div style="font-family:Georgia,serif;font-style:italic;font-size:18px;color:#24180f;margin-top:-6px;">${escapeHtml(doc.signedByFirstName || '')}</div>
      <div style="font-size:11px;color:#706052;margin-top:4px;">Signé par ${escapeHtml(doc.signedByFullName || '')} le ${escapeHtml(doc.signedAt || '')}</div>`
    : '<p style="font-size:12px;color:#706052;">En attente de visa organisation</p>';

  const safeEmpSigPath = sanitizeSvgPath(doc.employeeSignatureSvgPath);
  const needsEmpBlock =
    doc.requiresEmployeeSignature ||
    Boolean(doc.employeeSignedAt) ||
    doc.targetType === 'Employé / Personnel RH';

  const employeeSignatureMarkup = safeEmpSigPath
    ? `<svg width="220" height="62" viewBox="0 0 220 62" xmlns="http://www.w3.org/2000/svg">
        <path d="${safeEmpSigPath}" fill="none" stroke="#124c2a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <div style="font-family:Georgia,serif;font-style:italic;font-size:18px;color:#124c2a;margin-top:-6px;">${escapeHtml(doc.employeeSignedByFirstName || '')}</div>
      <div style="font-size:11px;color:#706052;margin-top:4px;">Contresigné par ${escapeHtml(doc.employeeSignedByFullName || '')}${doc.employeeMatricule ? ` (${escapeHtml(doc.employeeMatricule)})` : ''} le ${escapeHtml(doc.employeeSignedAt || '')}</div>
      <div style="font-family:monospace;font-size:10px;color:#706052;margin-top:2px;">Hash : ${escapeHtml(doc.employeeVerificationHash || '')}</div>`
    : '<p style="font-size:12px;color:#706052;">En attente de signature employé (DocuSign)</p>';

  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(doc.reference)} - ${escapeHtml(doc.title)}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #24180f; background: #fffcf1; margin: 40px auto; max-width: 820px; padding: 32px; border: 1px solid #e9e2d4; }
    .header { display: flex; justify-content: space-between; border-bottom: 2px solid #24180f; padding-bottom: 16px; margin-bottom: 24px; }
    .meta { font-size: 12px; color: #706052; line-height: 1.6; }
    .content { background: #ffffff; border: 1px solid #e9e2d4; padding: 20px; line-height: 1.7; font-size: 14px; margin: 20px 0; white-space: pre-line; }
    .visa-grid { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 16px; margin-top: 28px; padding-top: 20px; border-top: 1px solid #e9e2d4; }
    .box { flex: 1 1 220px; background: #ffffff; border: 1px solid #e9e2d4; padding: 16px; min-height: 120px; }
    .hash { margin-top: 24px; font-family: monospace; font-size: 11px; color: #706052; }
    @media print { body { background: #ffffff; border: none; margin: 0; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 style="margin:0;font-size:20px;">${escapeHtml(erpState.name)}</h1>
      <div class="meta">${escapeHtml(erpState.structureType)} · ${escapeHtml(erpState.city)} · NIF ${escapeHtml(erpState.nif)} · STAT ${escapeHtml(erpState.stat)}</div>
    </div>
    <div style="text-align:right;font-family:monospace;font-size:12px;">
      <div><strong>${escapeHtml(doc.reference)}</strong></div>
      <div>Émis le ${escapeHtml(doc.createdAt)}</div>
    </div>
  </div>
  <h2 style="margin:0 0 8px 0;font-size:18px;">${escapeHtml(doc.title)}</h2>
  <div class="meta">
    Destinataire : <strong>${escapeHtml(doc.counterparty)}</strong> (${escapeHtml(doc.targetType)}) · Catégorie : ${escapeHtml(doc.category)} · Statut : ${escapeHtml(doc.status)}
    ${doc.employeeName ? ` · Employé RH : <strong>${escapeHtml(doc.employeeName)}</strong> (${escapeHtml(doc.employeeMatricule || '')})` : ''}
  </div>
  <div class="content">${escapeHtml(doc.summaryContent)}</div>
  <div class="visa-grid">
    <div class="box">
      <div style="font-size:11px;text-transform:uppercase;color:#706052;margin-bottom:8px;">Visa Organisation MisainaHUB</div>
      ${signatureMarkup}
    </div>
    ${
      needsEmpBlock
        ? `<div class="box">
      <div style="font-size:11px;text-transform:uppercase;color:#124c2a;margin-bottom:8px;">Signature Employé (DocuSign RH)</div>
      ${employeeSignatureMarkup}
    </div>`
        : ''
    }
    <div class="box">
      <div style="font-size:11px;text-transform:uppercase;color:#706052;margin-bottom:8px;">Cachet / Tampon officiel</div>
      ${stampMarkup}
    </div>
  </div>
  <div class="hash">
    Empreinte Organisation : ${escapeHtml(doc.verificationHash || 'NON-SIGNÉ')}${
      doc.employeeVerificationHash ? ` · Empreinte Employé : ${escapeHtml(doc.employeeVerificationHash)}` : ''
    } · Document certifié via MisainaHUB
  </div>
</body>
</html>`;
}

function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function downloadSignedDossier(
  doc: DocumentExchangeItem,
  erpState: ErpStatePayload,
  format: 'html' | 'doc' = 'html'
): void {
  const html = buildSignedDossierHtml(doc, erpState);
  const baseName = doc.fileName.replace(/\.(html|doc|docx|pdf)$/i, '') || doc.reference;
  if (format === 'doc') {
    triggerFileDownload(html, `${baseName}.doc`, 'application/msword;charset=utf-8');
  } else {
    triggerFileDownload(html, `${baseName}.html`, 'text/html;charset=utf-8');
  }
}

function buildAdminFormHtml(args: {
  template: AdminDocumentTemplate;
  erpState: ErpStatePayload;
  applicantName: string;
  applicantMatricule: string;
  applicantDept: string;
  applicantTitle: string;
  issueDate: string;
  values: Record<string, string>;
  blankMode: boolean;
}): string {
  const {
    template,
    erpState,
    applicantName,
    applicantMatricule,
    applicantDept,
    applicantTitle,
    issueDate,
    values,
    blankMode,
  } = args;

  const rowsHtml = template.fields
    .map((field) => {
      const val = blankMode
        ? '................................................................................'
        : (values[field.key] || '').trim() || '—';
      return `
      <tr>
        <td style="width:36%;font-weight:600;background:#fcf7e8;padding:10px 12px;border:1px solid #d9d0c1;font-size:13px;">${escapeHtml(
          field.label
        )}</td>
        <td style="padding:10px 12px;border:1px solid #d9d0c1;font-size:13px;white-space:pre-line;">${escapeHtml(
          val
        )}</td>
      </tr>`;
    })
    .join('');

  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(template.code)} - ${escapeHtml(template.title)}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #24180f; background: #ffffff; margin: 32px auto; max-width: 820px; padding: 32px; border: 1px solid #e9e2d4; }
    .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #24180f; padding-bottom: 14px; margin-bottom: 20px; }
    .meta { font-size: 12px; color: #706052; line-height: 1.5; }
    h2 { font-size: 18px; margin: 0 0 6px 0; color: #124c2a; }
    table { width: 100%; border-collapse: collapse; margin: 16px 0; }
    .sigs { display: flex; justify-content: space-between; gap: 20px; margin-top: 32px; }
    .sig-box { flex: 1; border: 1px solid #d9d0c1; padding: 14px; min-height: 110px; font-size: 12px; }
    @media print { body { border: none; margin: 0; } }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <div style="font-size:18px;font-weight:700;">${escapeHtml(erpState.name)}</div>
      <div class="meta">${escapeHtml(erpState.structureType)} · ${escapeHtml(erpState.city)} · NIF ${escapeHtml(
        erpState.nif
      )} · STAT ${escapeHtml(erpState.stat)}</div>
    </div>
    <div style="text-align:right;font-family:monospace;font-size:12px;">
      <div><strong>${escapeHtml(template.code)}</strong></div>
      <div>${escapeHtml(template.category)}</div>
      <div>Date : ${blankMode ? '____ / ____ / 20__' : escapeHtml(issueDate)}</div>
    </div>
  </div>

  <h2>${escapeHtml(template.title)}</h2>
  <p class="meta">${escapeHtml(template.legalNote)}</p>

  <table>
    <tbody>
      <tr>
        <td style="width:36%;font-weight:600;background:#fcf7e8;padding:10px 12px;border:1px solid #d9d0c1;font-size:13px;">Nom &amp; Prénom(s) du collaborateur</td>
        <td style="padding:10px 12px;border:1px solid #d9d0c1;font-size:13px;">${
          blankMode ? '............................................................' : escapeHtml(applicantName)
        }</td>
      </tr>
      <tr>
        <td style="font-weight:600;background:#fcf7e8;padding:10px 12px;border:1px solid #d9d0c1;font-size:13px;">Matricule &amp; Département</td>
        <td style="padding:10px 12px;border:1px solid #d9d0c1;font-size:13px;">${
          blankMode
            ? 'Matricule : ...................... · Service : ......................'
            : `${escapeHtml(applicantMatricule || '—')} · ${escapeHtml(applicantDept || '—')}${
                applicantTitle ? ` (${escapeHtml(applicantTitle)})` : ''
              }`
        }</td>
      </tr>
      ${rowsHtml}
    </tbody>
  </table>

  <p style="font-size:12px;color:#3a2a1f;line-height:1.6;">
    Je certifie exactes les informations renseignées ci-dessus et sollicite l’examen / visa administratif de l’organisation <strong>${escapeHtml(
      erpState.name
    )}</strong>.
  </p>

  <div class="sigs">
    <div class="sig-box">
      <div style="font-weight:700;margin-bottom:6px;">Signature de l’Employé / Demandeur</div>
      <div class="meta">Fait à ${escapeHtml(erpState.city)}, le ${
        blankMode ? '____ / ____ / 20__' : escapeHtml(issueDate)
      }</div>
    </div>
    <div class="sig-box">
      <div style="font-weight:700;margin-bottom:6px;">Visa Supérieur Hiérarchique / RH</div>
      <div class="meta">Avis favorable / Défavorable · Date &amp; Signature :</div>
    </div>
    <div class="sig-box">
      <div style="font-weight:700;margin-bottom:6px;">Direction &amp; Cachet Officiel</div>
      <div class="meta">Approbation finale &amp; Tampon :</div>
    </div>
  </div>
</body>
</html>`;
}

export const DocumentsSignatureModule: React.FC<DocumentsSignatureModuleProps> = ({
  erpState,
  activeMemberName,
  canCreate,
  canUpdate,
  busyAction,
  onRunAction,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<DocsSubTab>('vault');

  // Vault Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [targetFilter, setTargetFilter] = useState<
    'Tous' | 'Client' | 'Établissement public' | 'Employé / Personnel RH' | 'Interne'
  >('Tous');
  const [employeeFilter, setEmployeeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [showNewDocForm, setShowNewDocForm] = useState(false);

  // Administrative Templates search & modal state
  const [templateSearch, setTemplateSearch] = useState('');
  const [templateCategoryFilter, setTemplateCategoryFilter] = useState<'Toutes' | AdminTemplateCategory>(
    'Toutes'
  );
  const [activeTemplate, setActiveTemplate] = useState<AdminDocumentTemplate | null>(null);
  const [tplEmployeeId, setTplEmployeeId] = useState<string>('');
  const [tplApplicantName, setTplApplicantName] = useState(activeMemberName);
  const [tplIssueDate, setTplIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [tplValues, setTplValues] = useState<Record<string, string>>({});
  const [tplAutoSignEmployee, setTplAutoSignEmployee] = useState(true);

  // Create doc form state
  const [title, setTitle] = useState('');
  const [targetType, setTargetType] = useState<
    'Client' | 'Établissement public' | 'Employé / Personnel RH' | 'Interne'
  >('Établissement public');
  const [category, setCategory] = useState('Dossier Administratif');
  const [counterparty, setCounterparty] = useState('');
  const [summaryContent, setSummaryContent] = useState('');
  const [fileName, setFileName] = useState('');
  const [linkedEmployeeId, setLinkedEmployeeId] = useState('');
  const [linkedContractId, setLinkedContractId] = useState('');
  const [linkedAssetId, setLinkedAssetId] = useState('');
  const [requiresEmployeeSignature, setRequiresEmployeeSignature] = useState(false);

  // Organization signing modal state
  const [signingDoc, setSigningDoc] = useState<DocumentExchangeItem | null>(null);
  const [signFirstName, setSignFirstName] = useState(activeMemberName.split(' ')[0] || '');
  const [signFullName, setSignFullName] = useState(activeMemberName);
  const [includeStamp, setIncludeStamp] = useState(true);
  const [draftStampUrl, setDraftStampUrl] = useState<string | undefined>(erpState.organizationStampUrl);

  // Employee DocuSign modal state
  const [empSigningDoc, setEmpSigningDoc] = useState<DocumentExchangeItem | null>(null);
  const [empSignEmployeeId, setEmpSignEmployeeId] = useState('');
  const [empSignFirstName, setEmpSignFirstName] = useState('');
  const [empSignFullName, setEmpSignFullName] = useState('');

  const employees = erpState.employees || [];
  const hrContracts = erpState.hrContracts || [];
  const serviceAssets = erpState.serviceAssets || [];

  const filteredContractsForEmployee = useMemo(
    () => (linkedEmployeeId ? hrContracts.filter((c) => c.employeeId === linkedEmployeeId) : []),
    [hrContracts, linkedEmployeeId]
  );

  const filteredAssetsForEmployee = useMemo(
    () => (linkedEmployeeId ? serviceAssets.filter((a) => a.assignedEmployeeId === linkedEmployeeId) : []),
    [serviceAssets, linkedEmployeeId]
  );

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (erpState.documents || []).filter((doc) => {
      if (targetFilter !== 'Tous' && doc.targetType !== targetFilter) return false;
      if (statusFilter !== 'ALL' && doc.status !== statusFilter) return false;
      if (employeeFilter === 'MINE') {
        const me = activeMemberName.trim().toLowerCase();
        const matchesMe =
          (doc.employeeName || '').toLowerCase().includes(me) ||
          doc.counterparty.toLowerCase().includes(me) ||
          (doc.employeeSignedByFullName || '').toLowerCase().includes(me) ||
          (doc.signedByFullName || '').toLowerCase().includes(me);
        if (!matchesMe) return false;
      } else if (employeeFilter !== 'ALL') {
        if (doc.employeeId !== employeeFilter) return false;
      }
      if (!q) return true;
      return (
        doc.reference.toLowerCase().includes(q) ||
        doc.title.toLowerCase().includes(q) ||
        doc.counterparty.toLowerCase().includes(q) ||
        doc.category.toLowerCase().includes(q) ||
        doc.summaryContent.toLowerCase().includes(q) ||
        doc.fileName.toLowerCase().includes(q) ||
        doc.status.toLowerCase().includes(q) ||
        (doc.employeeName || '').toLowerCase().includes(q) ||
        (doc.employeeMatricule || '').toLowerCase().includes(q) ||
        (doc.signedByFullName || '').toLowerCase().includes(q) ||
        (doc.employeeSignedByFullName || '').toLowerCase().includes(q)
      );
    });
  }, [erpState.documents, searchQuery, targetFilter, statusFilter, employeeFilter, activeMemberName]);

  const filteredTemplates = useMemo(() => {
    const q = templateSearch.trim().toLowerCase();
    return ADMIN_TEMPLATES.filter((tpl) => {
      if (templateCategoryFilter !== 'Toutes' && tpl.category !== templateCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        tpl.code.toLowerCase().includes(q) ||
        tpl.title.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q)
      );
    });
  }, [templateSearch, templateCategoryFilter]);

  const selectedTplEmployee: Employee | undefined = useMemo(
    () => (tplEmployeeId ? employees.find((e) => e.id === tplEmployeeId) : undefined),
    [employees, tplEmployeeId]
  );

  const signedCount = (erpState.documents || []).filter(
    (d) => d.status === 'Signé & Tamponné'
  ).length;

  const previewSvgPath = useMemo(() => buildAutoSignaturePath(signFirstName), [signFirstName]);
  const empPreviewSvgPath = useMemo(
    () => buildAutoSignaturePath(empSignFirstName),
    [empSignFirstName]
  );

  const handleStampFileChange = (e: React.ChangeEvent<HTMLInputElement>, persistImmediately: boolean) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraftStampUrl(reader.result);
        if (persistImmediately && canUpdate) {
          void onRunAction('save-stamp', '/api/v1/documents/stamp', 'PATCH', {
            stampImageUrl: reader.result,
          });
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDocumentFileAttach = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    }
  };

  const handleSelectLinkedEmployee = (empId: string) => {
    setLinkedEmployeeId(empId);
    setLinkedContractId('');
    setLinkedAssetId('');
    const found = employees.find((em) => em.id === empId);
    if (found) {
      setTargetType('Employé / Personnel RH');
      setRequiresEmployeeSignature(true);
      if (!counterparty.trim() || employees.some((e) => counterparty.includes(e.matricule))) {
        setCounterparty(`${found.fullName} (${found.matricule})`);
      }
      if (category === 'Dossier Administratif') {
        setCategory('Acte Personnel RH');
      }
    }
  };

  const openTemplateFiller = (tpl: AdminDocumentTemplate) => {
    setActiveTemplate(tpl);
    const matched = employees.find(
      (em) => em.fullName.toLowerCase() === activeMemberName.toLowerCase()
    );
    setTplEmployeeId(matched?.id || '');
    setTplApplicantName(matched?.fullName || activeMemberName);
    setTplIssueDate(new Date().toISOString().slice(0, 10));
    const defaults: Record<string, string> = {};
    for (const f of tpl.fields) {
      defaults[f.key] = f.defaultValue || '';
    }
    setTplValues(defaults);
    setTplAutoSignEmployee(true);
  };

  const handleDownloadTemplate = (
    tpl: AdminDocumentTemplate,
    format: 'html' | 'doc',
    blankMode: boolean
  ) => {
    const emp = blankMode ? undefined : selectedTplEmployee;
    const html = buildAdminFormHtml({
      template: tpl,
      erpState,
      applicantName: emp?.fullName || tplApplicantName || activeMemberName,
      applicantMatricule: emp?.matricule || '',
      applicantDept: emp?.department || '',
      applicantTitle: emp?.jobTitle || '',
      issueDate: tplIssueDate,
      values: tplValues,
      blankMode,
    });
    const suffix = blankMode ? 'vierge' : 'rempli';
    const baseName = `${tpl.code.toLowerCase()}-${suffix}`;
    if (format === 'doc') {
      triggerFileDownload(html, `${baseName}.doc`, 'application/msword;charset=utf-8');
    } else {
      triggerFileDownload(html, `${baseName}.html`, 'text/html;charset=utf-8');
    }
  };

  const handleSubmitFilledAdminDocToVault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTemplate) return;
    const emp = selectedTplEmployee;
    const applicant = emp?.fullName || tplApplicantName.trim() || activeMemberName;
    const lines = activeTemplate.fields
      .map((f) => `${f.label} : ${(tplValues[f.key] || '').trim() || '—'}`)
      .join('\n');
    const summary = `Demandeur : ${applicant}${emp ? ` (${emp.matricule} · ${emp.department})` : ''}\nDate : ${tplIssueDate}\n${lines}`;

    await onRunAction(`adm-req-${activeTemplate.id}`, '/api/v1/documents/admin-request', 'POST', {
      title: `${activeTemplate.title} — ${applicant}`,
      category: activeTemplate.category,
      summaryContent: summary,
      fileName: `${activeTemplate.code.toLowerCase()}-${applicant
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')}.html`,
      employeeId: emp?.id || undefined,
      signAsEmployee: tplAutoSignEmployee,
    });
    setActiveTemplate(null);
    setActiveSubTab('vault');
  };

  const handleCreateDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || (!counterparty.trim() && !linkedEmployeeId)) return;
    await onRunAction('add-doc', '/api/v1/documents', 'POST', {
      title: title.trim(),
      category: category.trim(),
      targetType,
      counterparty: counterparty.trim(),
      summaryContent: summaryContent.trim(),
      fileName: fileName.trim(),
      employeeId: linkedEmployeeId || undefined,
      hrContractId: linkedContractId || undefined,
      serviceAssetId: linkedAssetId || undefined,
      requiresEmployeeSignature,
    });
    setTitle('');
    setCounterparty('');
    setSummaryContent('');
    setFileName('');
    setLinkedEmployeeId('');
    setLinkedContractId('');
    setLinkedAssetId('');
    setRequiresEmployeeSignature(false);
    setShowNewDocForm(false);
  };

  const handleConfirmSignature = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signingDoc || !signFirstName.trim()) return;
    await onRunAction(`sign-${signingDoc.id}`, `/api/v1/documents/${signingDoc.id}/sign`, 'POST', {
      firstName: signFirstName.trim(),
      fullName: signFullName.trim() || signFirstName.trim(),
      includeStamp,
      stampImageUrl: draftStampUrl || erpState.organizationStampUrl,
    });
    setSigningDoc(null);
  };

  const handleConfirmEmployeeSignature = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empSigningDoc || !empSignFirstName.trim()) return;
    await onRunAction(
      `emp-sign-${empSigningDoc.id}`,
      `/api/v1/documents/${empSigningDoc.id}/employee-sign`,
      'POST',
      {
        employeeId: empSignEmployeeId || undefined,
        firstName: empSignFirstName.trim(),
        fullName: empSignFullName.trim() || empSignFirstName.trim(),
      }
    );
    setEmpSigningDoc(null);
  };

  const openSigningModal = (doc: DocumentExchangeItem) => {
    setSigningDoc(doc);
    setSignFirstName(activeMemberName.split(' ')[0] || '');
    setSignFullName(activeMemberName);
    setIncludeStamp(true);
    setDraftStampUrl(erpState.organizationStampUrl);
  };

  const openEmployeeSigningModal = (doc: DocumentExchangeItem) => {
    setEmpSigningDoc(doc);
    const linkedEmp = doc.employeeId
      ? employees.find((em) => em.id === doc.employeeId)
      : employees.find((em) => em.fullName.toLowerCase() === activeMemberName.toLowerCase());
    if (linkedEmp) {
      setEmpSignEmployeeId(linkedEmp.id);
      setEmpSignFullName(linkedEmp.fullName);
      setEmpSignFirstName(linkedEmp.fullName.split(' ')[0] || linkedEmp.fullName);
    } else {
      setEmpSignEmployeeId('');
      setEmpSignFullName(doc.employeeName || activeMemberName);
      setEmpSignFirstName((doc.employeeName || activeMemberName).split(' ')[0] || '');
    }
  };

  const activeStampPreview = draftStampUrl || erpState.organizationStampUrl;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold">
            Échange de Documents, Formulaires Administratifs &amp; Signature
          </h2>
          <p className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
            Recherchez vos documents, remplissez et téléchargez vos formulaires administratifs (Word / Imprimable) ou signez en ligne (DocuSign).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveSubTab('templates')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3.5 py-2 text-xs font-semibold hover:border-[#124c2a] cursor-pointer whitespace-nowrap"
          >
            <ClipboardList className="w-4 h-4 text-[#124c2a] dark:text-[#4da46b]" />
            Formulaires à remplir ({ADMIN_TEMPLATES.length})
          </button>
          {canCreate ? (
            <button
              type="button"
              onClick={() => {
                setActiveSubTab('vault');
                setShowNewDocForm((v) => !v);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-4 py-2 text-xs font-semibold text-[#fefcf4] dark:text-[#1a0b05] cursor-pointer whitespace-nowrap"
            >
              <FilePlus2 className="w-4 h-4" />
              Déposer un document
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs text-[#706052]">
              <Lock className="w-3.5 h-3.5" /> Signature &amp; formulaires ouverts
            </span>
          )}
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#e9e2d4] dark:border-white/10 pb-3">
        <button
          type="button"
          onClick={() => setActiveSubTab('vault')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            activeSubTab === 'vault'
              ? 'bg-[#24180f] text-[#fefcf4] dark:bg-[#ef6c22] dark:text-[#1a0b05]'
              : 'bg-[#fcf7e8] dark:bg-[#1e1712] text-[#706052] dark:text-[#ada393] border border-[#e9e2d4] dark:border-white/10'
          }`}
        >
          <Search className="w-3.5 h-3.5" />
          Coffre documentaire &amp; Recherche ({(erpState.documents || []).length})
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('templates')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            activeSubTab === 'templates'
              ? 'bg-[#24180f] text-[#fefcf4] dark:bg-[#ef6c22] dark:text-[#1a0b05]'
              : 'bg-[#fcf7e8] dark:bg-[#1e1712] text-[#706052] dark:text-[#ada393] border border-[#e9e2d4] dark:border-white/10'
          }`}
        >
          <ClipboardList className="w-3.5 h-3.5" />
          Documents Administratifs à remplir &amp; Télécharger ({ADMIN_TEMPLATES.length})
        </button>
      </div>

      {/* =================================================================== */}
      {/* TAB 1: DOCUMENT VAULT, SEARCH & DOCUSIGN                            */}
      {/* =================================================================== */}
      {activeSubTab === 'vault' && (
        <div className="space-y-6">
          {/* KPIs + Organization Online Stamp Strip */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
                <div className="text-xs text-[#706052] dark:text-[#ada393]">Documents archivés</div>
                <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
                  {(erpState.documents || []).length}
                </div>
                <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
                  Clients, RH &amp; secteur public
                </div>
              </div>

              <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
                <div className="text-xs text-[#706052] dark:text-[#ada393]">Signés &amp; Tamponnés</div>
                <div className="mt-2 font-mono text-2xl font-bold text-[#124c2a] dark:text-[#4da46b] tabular-nums">
                  {signedCount}
                </div>
                <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
                  Prêts au téléchargement
                </div>
              </div>

              <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
                <div className="text-xs text-[#706052] dark:text-[#ada393]">En attente de signature</div>
                <div className="mt-2 font-mono text-2xl font-bold text-[#c2400c] dark:text-[#ef6c22] tabular-nums">
                  {(erpState.documents || []).length - signedCount}
                </div>
                <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
                  Visa ou contre-signature RH
                </div>
              </div>
            </div>

            {/* Stamp Upload Card */}
            <div className="lg:col-span-5 rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 flex items-center justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <Stamp className="w-4 h-4 text-[#c2400c] dark:text-[#ef6c22]" />
                  Photo de tampon officiel en ligne
                </div>
                <p className="text-[11px] text-[#706052] dark:text-[#ada393] leading-relaxed">
                  {erpState.organizationStampUrl
                    ? 'Cachet image enregistré pour cet espace. Prêt pour apposition automatique.'
                    : 'Importez votre cachet PNG/JPG ou utilisez le tampon numérique par défaut.'}
                </p>
                {canUpdate && (
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-1.5 text-xs font-semibold hover:border-[#c2400c] cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5" />
                    {erpState.organizationStampUrl ? 'Changer la photo de tampon' : 'Importer photo tampon'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleStampFileChange(e, true)}
                    />
                  </label>
                )}
              </div>

              <div className="h-20 w-20 shrink-0 rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-[#fffcf1] dark:bg-[#140e0a] flex items-center justify-center p-1.5">
                {erpState.organizationStampUrl ? (
                  <img
                    src={erpState.organizationStampUrl}
                    alt="Tampon entreprise"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <div className="text-center font-mono text-[9px] text-[#124c2a] dark:text-[#4da46b] leading-tight">
                    CACHET
                    <br />
                    NUMÉRIQUE
                    <br />
                    {erpState.nif.slice(0, 6)}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Create / Upload Document Form */}
          {showNewDocForm && canCreate && (
            <form
              onSubmit={handleCreateDoc}
              className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold">
                  Nouveau dossier à viser, signer (DocuSign) ou échanger
                </h3>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#c2400c] dark:text-[#ef6c22] cursor-pointer hover:underline">
                  <FileText className="w-3.5 h-3.5" />
                  {fileName ? `Fichier : ${fileName}` : 'Joindre un fichier local (optionnel)'}
                  <input type="file" className="hidden" onChange={handleDocumentFileAttach} />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium mb-1">Intitulé du document</label>
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="ex: Attestation / Contrat / PV matériel / Marché Public"
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Type de visa / destinataire</label>
                  <select
                    value={targetType}
                    onChange={(e) => {
                      const next = e.target.value as typeof targetType;
                      setTargetType(next);
                      if (next === 'Employé / Personnel RH') {
                        setRequiresEmployeeSignature(true);
                      }
                    }}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  >
                    <option value="Client">Client</option>
                    <option value="Établissement public">Établissement public</option>
                    <option value="Employé / Personnel RH">Employé / Personnel RH</option>
                    <option value="Interne">Interne</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Destinataire / Organisme</label>
                  <input
                    required={!linkedEmployeeId}
                    value={counterparty}
                    onChange={(e) => setCounterparty(e.target.value)}
                    placeholder="ex: Ministère / Client / Employé"
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {employees.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-[#fcf7e8]/60 dark:bg-[#140e0a] p-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Lier à un employé / personnel RH (optionnel)
                    </label>
                    <select
                      value={linkedEmployeeId}
                      onChange={(e) => handleSelectLinkedEmployee(e.target.value)}
                      className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-xs sm:text-sm"
                    >
                      <option value="">-- Aucun lien employé --</option>
                      {employees.map((em) => (
                        <option key={em.id} value={em.id}>
                          {em.matricule} · {em.fullName} ({em.department})
                        </option>
                      ))}
                    </select>
                  </div>

                  {linkedEmployeeId ? (
                    <>
                      <div>
                        <label className="block text-xs font-medium mb-1">Contrat RH lié (optionnel)</label>
                        <select
                          value={linkedContractId}
                          onChange={(e) => setLinkedContractId(e.target.value)}
                          className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-xs sm:text-sm"
                        >
                          <option value="">-- Aucun contrat lié --</option>
                          {filteredContractsForEmployee.map((ctr) => (
                            <option key={ctr.id} value={ctr.id}>
                              {ctr.reference} · {ctr.contractType} ({ctr.status})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Matériel de service lié (optionnel)</label>
                        <select
                          value={linkedAssetId}
                          onChange={(e) => setLinkedAssetId(e.target.value)}
                          className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-xs sm:text-sm"
                        >
                          <option value="">-- Aucun matériel lié --</option>
                          {filteredAssetsForEmployee.map((ast) => (
                            <option key={ast.id} value={ast.id}>
                              {ast.assetCode} · {ast.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  ) : (
                    <div className="sm:col-span-2 flex items-center text-xs text-[#706052] dark:text-[#ada393]">
                      Sélectionnez un collaborateur pour rattacher directement son contrat RH ou son PV de matériel de service à ce document DocuSign.
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium mb-1">Catégorie</label>
                  <input
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="ex: Contrat RH, PV Matériel, DAO..."
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Objet &amp; mentions du document</label>
                  <input
                    value={summaryContent}
                    onChange={(e) => setSummaryContent(e.target.value)}
                    placeholder="Résumé ou texte officiel à inclure dans le dossier téléchargeable..."
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requiresEmployeeSignature}
                    onChange={(e) => setRequiresEmployeeSignature(e.target.checked)}
                    className="h-4 w-4 accent-[#124c2a]"
                  />
                  Exiger double signature : Employé (DocuSign) + Visa Organisation
                </label>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewDocForm(false)}
                    className="rounded-lg border border-[#e9e2d4] dark:border-white/15 px-4 py-2 text-xs font-semibold cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction === 'add-doc'}
                    className="rounded-lg bg-[#124c2a] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                  >
                    Enregistrer dans le coffre documentaire
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Enhanced Employee Search & Multi-Filter Toolbar */}
          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4 space-y-3">
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#706052] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher partout : référence, titre, employé, matricule, contenu, signataire, nom de fichier..."
                  className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] pl-9 pr-3 py-2 text-xs sm:text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={employeeFilter}
                  onChange={(e) => setEmployeeFilter(e.target.value)}
                  aria-label="Filtrer par collaborateur"
                  className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs font-medium"
                >
                  <option value="ALL">Tous les collaborateurs</option>
                  <option value="MINE">Mes documents ({activeMemberName})</option>
                  {employees.map((em) => (
                    <option key={em.id} value={em.id}>
                      {em.matricule} · {em.fullName}
                    </option>
                  ))}
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  aria-label="Filtrer par statut de signature"
                  className="rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs font-medium"
                >
                  <option value="ALL">Tous les statuts</option>
                  <option value="En attente de visa">En attente de visa</option>
                  <option value="Visé Organisation (Attente Employé)">Attente signature employé</option>
                  <option value="Signé par Employé (Attente Visa)">Attente visa organisation</option>
                  <option value="Signé & Tamponné">Signé &amp; Tamponné</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#f6f2e7] dark:bg-[#140e0a]">
                {(['Tous', 'Client', 'Établissement public', 'Employé / Personnel RH', 'Interne'] as const).map(
                  (tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setTargetFilter(tab)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        targetFilter === tab
                          ? 'bg-white dark:bg-[#1e1712] text-[#24180f] dark:text-[#f6f2e7]'
                          : 'text-[#706052] dark:text-[#ada393]'
                      }`}
                    >
                      {tab}
                    </button>
                  )
                )}
              </div>

              <span className="font-mono text-xs text-[#706052] dark:text-[#ada393]">
                {filteredDocs.length} résultat(s)
              </span>
            </div>
          </div>

          {/* Documents List */}
          {filteredDocs.length === 0 ? (
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-8 text-center space-y-2">
              <FileCheck2 className="w-7 h-7 mx-auto text-[#706052]" />
              <p className="text-sm font-medium">Aucun document ne correspond à votre recherche.</p>
              <p className="text-xs text-[#706052] dark:text-[#ada393]">
                Modifiez les filtres ou remplissez un formulaire administratif dans l’onglet « Documents Administratifs ».
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {filteredDocs.map((doc) => {
                const isFullySigned = doc.status === 'Signé & Tamponné';
                const isPartialSigned =
                  doc.status === 'Visé Organisation (Attente Employé)' ||
                  doc.status === 'Signé par Employé (Attente Visa)';
                const isEmpDocPriority =
                  Boolean(doc.requiresEmployeeSignature) || doc.targetType === 'Employé / Personnel RH';
                const showProofStrip =
                  Boolean(doc.signedAt) || Boolean(doc.employeeSignedAt) || isFullySigned;

                return (
                  <div
                    key={doc.id}
                    className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#706052] dark:text-[#ada393]">
                          <span>
                            {doc.reference} · {doc.targetType} · {doc.category} · {doc.createdAt}
                          </span>
                          {doc.employeeName && (
                            <span className="rounded bg-[#124c2a]/10 dark:bg-[#4da46b]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#124c2a] dark:text-[#4da46b]">
                              RH : {doc.employeeMatricule ? `${doc.employeeMatricule} · ` : ''}
                              {doc.employeeName}
                            </span>
                          )}
                          {doc.requiresEmployeeSignature && (
                            <span className="rounded border border-[#e9e2d4] dark:border-white/15 px-1.5 py-0.5 text-[10px] font-semibold">
                              Double signature DocuSign
                            </span>
                          )}
                        </div>
                        <h3 className="font-display text-base font-bold">{doc.title}</h3>
                        <div className="text-xs text-[#706052] dark:text-[#ada393]">
                          Destinataire :{' '}
                          <strong className="text-[#24180f] dark:text-[#f6f2e7]">{doc.counterparty}</strong>
                        </div>
                        <p className="text-xs sm:text-sm text-[#3a2a1f] dark:text-[#e4ddcf] leading-relaxed whitespace-pre-line pt-1">
                          {doc.summaryContent}
                        </p>
                      </div>

                      <div className="flex flex-wrap lg:flex-col items-start lg:items-end justify-between gap-3 shrink-0">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            isFullySigned
                              ? 'text-[#124c2a] dark:text-[#4da46b]'
                              : isPartialSigned
                                ? 'text-[#24180f] dark:text-[#f6f2e7]'
                                : 'text-[#c2400c] dark:text-[#ef6c22]'
                          }`}
                        >
                          {isFullySigned ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : (
                            <PenTool className="w-4 h-4" />
                          )}
                          {doc.status}
                        </span>

                        <div className="flex flex-wrap items-center gap-2">
                          {!doc.signedAt && (
                            <button
                              type="button"
                              onClick={() => openSigningModal(doc)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-3.5 py-2 text-xs font-semibold text-[#fefcf4] dark:text-[#1a0b05] cursor-pointer whitespace-nowrap"
                            >
                              <PenTool className="w-3.5 h-3.5" />
                              Visa Organisation &amp; Tampon
                            </button>
                          )}
                          {!doc.employeeSignedAt && (
                            <button
                              type="button"
                              onClick={() => openEmployeeSigningModal(doc)}
                              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                                isEmpDocPriority
                                  ? 'bg-[#124c2a] text-white'
                                  : 'border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] hover:border-[#124c2a]'
                              }`}
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              Signature Employé (DocuSign)
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => downloadSignedDossier(doc, erpState, 'html')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs font-semibold hover:border-[#c2400c] cursor-pointer whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Télécharger
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadSignedDossier(doc, erpState, 'doc')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs font-semibold hover:border-[#124c2a] cursor-pointer whitespace-nowrap"
                            title="Télécharger en format Word éditable (.doc)"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5" />
                            Word (.doc)
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Live Signature(s) + Stamp Proof Strip */}
                    {showProofStrip && (
                      <div
                        className={`pt-4 border-t border-[#e9e2d4] dark:border-white/10 grid grid-cols-1 ${
                          isEmpDocPriority || doc.employeeSignedAt ? 'md:grid-cols-3' : 'md:grid-cols-2'
                        } gap-4`}
                      >
                        {/* Organization Visa Block */}
                        <div className="rounded-lg bg-[#fffcf1] dark:bg-[#140e0a] border border-[#e9e2d4] dark:border-white/10 p-3.5 flex items-center justify-between gap-3">
                          {doc.signedAt ? (
                            <>
                              <div className="min-w-0">
                                <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
                                  Visa Organisation ({doc.signedByFirstName})
                                </div>
                                <div className="text-xs font-semibold mt-0.5 truncate">
                                  {doc.signedByFullName}
                                </div>
                                <div className="font-mono text-[10px] text-[#706052] dark:text-[#ada393] mt-1">
                                  {doc.signedAt} · {doc.verificationHash}
                                </div>
                              </div>
                              {doc.signatureSvgPath && (
                                <div className="shrink-0 text-right">
                                  <svg
                                    width="110"
                                    height="34"
                                    viewBox="0 0 220 62"
                                    className="text-[#24180f] dark:text-[#f6f2e7]"
                                  >
                                    <path
                                      d={doc.signatureSvgPath}
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="3"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    />
                                  </svg>
                                  <div className="font-serif italic text-xs text-[#24180f] dark:text-[#f6f2e7] -mt-1">
                                    {doc.signedByFirstName}
                                  </div>
                                </div>
                              )}
                            </>
                          ) : (
                            <div className="text-xs text-[#706052] dark:text-[#ada393]">
                              Visa Organisation : en attente de validation.
                            </div>
                          )}
                        </div>

                        {/* Employee DocuSign Block */}
                        {(isEmpDocPriority || doc.employeeSignedAt) && (
                          <div className="rounded-lg bg-[#fffcf1] dark:bg-[#140e0a] border border-[#124c2a]/25 dark:border-[#4da46b]/25 p-3.5 flex items-center justify-between gap-3">
                            {doc.employeeSignedAt ? (
                              <>
                                <div className="min-w-0">
                                  <div className="text-[11px] font-semibold text-[#124c2a] dark:text-[#4da46b]">
                                    Signature Employé DocuSign ({doc.employeeSignedByFirstName})
                                  </div>
                                  <div className="text-xs font-semibold mt-0.5 truncate">
                                    {doc.employeeSignedByFullName}
                                    {doc.employeeMatricule ? ` (${doc.employeeMatricule})` : ''}
                                  </div>
                                  <div className="font-mono text-[10px] text-[#706052] dark:text-[#ada393] mt-1">
                                    {doc.employeeSignedAt} · {doc.employeeVerificationHash}
                                  </div>
                                </div>
                                {doc.employeeSignatureSvgPath && (
                                  <div className="shrink-0 text-right">
                                    <svg
                                      width="110"
                                      height="34"
                                      viewBox="0 0 220 62"
                                      className="text-[#124c2a] dark:text-[#4da46b]"
                                    >
                                      <path
                                        d={doc.employeeSignatureSvgPath}
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="3"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                      />
                                    </svg>
                                    <div className="font-serif italic text-xs text-[#124c2a] dark:text-[#4da46b] -mt-1">
                                      {doc.employeeSignedByFirstName}
                                    </div>
                                  </div>
                                )}
                              </>
                            ) : (
                              <div className="text-xs text-[#c2400c] dark:text-[#ef6c22]">
                                En attente de contre-signature de l’employé
                                {doc.employeeName ? ` (${doc.employeeName})` : ''}.
                              </div>
                            )}
                          </div>
                        )}

                        {/* Stamp Proof Block */}
                        <div className="rounded-lg bg-[#fffcf1] dark:bg-[#140e0a] border border-[#e9e2d4] dark:border-white/10 p-3.5 flex items-center justify-between gap-3">
                          <div>
                            <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
                              Cachet &amp; Tampon en ligne
                            </div>
                            <div className="text-xs font-semibold mt-0.5">
                              {doc.stampApplied ? 'Tampon officiel apposé' : 'Sans tampon'}
                            </div>
                            <div className="font-mono text-[10px] text-[#706052] dark:text-[#ada393] mt-1">
                              NIF {erpState.nif} · {erpState.name}
                            </div>
                          </div>
                          {doc.stampApplied && (
                            <div className="h-14 w-14 shrink-0 flex items-center justify-center">
                              {doc.stampImageUrl || erpState.organizationStampUrl ? (
                                <img
                                  src={doc.stampImageUrl || erpState.organizationStampUrl}
                                  alt="Tampon apposé"
                                  className="max-h-full max-w-full object-contain"
                                />
                              ) : (
                                <svg width="54" height="54" viewBox="0 0 110 110">
                                  <circle
                                    cx="55"
                                    cy="55"
                                    r="48"
                                    fill="none"
                                    stroke="#124c2a"
                                    strokeWidth="3"
                                    strokeDasharray="5 3"
                                  />
                                  <circle cx="55" cy="55" r="36" fill="none" stroke="#124c2a" strokeWidth="1.5" />
                                  <text
                                    x="55"
                                    y="53"
                                    textAnchor="middle"
                                    fontSize="13"
                                    fontWeight="700"
                                    fill="#124c2a"
                                  >
                                    VISÉ
                                  </text>
                                  <text x="55" y="69" textAnchor="middle" fontSize="9" fill="#124c2a">
                                    MHUB
                                  </text>
                                </svg>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: ADMINISTRATIVE DOCUMENTS & FILLABLE TEMPLATES LIBRARY        */}
      {/* =================================================================== */}
      {activeSubTab === 'templates' && (
        <div className="space-y-5">
          {/* Search & Category Bar for Administrative Templates */}
          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4 space-y-3">
            <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#706052] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={templateSearch}
                  onChange={(e) => setTemplateSearch(e.target.value)}
                  placeholder="Rechercher un document administratif : congé, attestation, avance salaire, ordre de mission, note de frais, quitus..."
                  className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] pl-9 pr-3 py-2 text-xs sm:text-sm"
                />
              </div>
              <span className="font-mono text-xs text-[#706052] dark:text-[#ada393] shrink-0">
                {filteredTemplates.length} modèle(s) prêt(s)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#f6f2e7] dark:bg-[#140e0a]">
              {(
                [
                  'Toutes',
                  'RH & Congés',
                  'Attestations',
                  'Paie & Finance',
                  'Missions & Matériel',
                  'Administration',
                ] as const
              ).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setTemplateCategoryFilter(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    templateCategoryFilter === cat
                      ? 'bg-white dark:bg-[#1e1712] text-[#24180f] dark:text-[#f6f2e7]'
                      : 'text-[#706052] dark:text-[#ada393]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {filteredTemplates.length === 0 ? (
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-8 text-center text-sm text-[#706052] dark:text-[#ada393]">
              Aucun modèle administratif ne correspond à votre recherche.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredTemplates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                      <span className="font-bold text-[#c2400c] dark:text-[#ef6c22]">
                        {tpl.code}
                      </span>
                      <span className="rounded bg-[#fcf7e8] dark:bg-[#140e0a] border border-[#e9e2d4] dark:border-white/15 px-2 py-0.5 font-semibold text-[#124c2a] dark:text-[#4da46b]">
                        {tpl.category}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-bold leading-snug">{tpl.title}</h3>
                    <p className="text-xs text-[#706052] dark:text-[#ada393] leading-relaxed">
                      {tpl.description}
                    </p>
                    <p className="text-[11px] text-[#706052] dark:text-[#ada393] italic">
                      {tpl.legalNote}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#e9e2d4] dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => openTemplateFiller(tpl)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#124c2a] text-white px-3.5 py-2 text-xs font-semibold hover:opacity-90 cursor-pointer"
                    >
                      <PenTool className="w-3.5 h-3.5" />
                      Remplir en ligne &amp; Télécharger
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadTemplate(tpl, 'html', true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs font-semibold hover:border-[#c2400c] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Vierge (.html)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadTemplate(tpl, 'doc', true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs font-semibold hover:border-[#124c2a] cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Vierge Word (.doc)
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: FILLABLE ADMINISTRATIVE DOCUMENT & EXPORT / DOCUSIGN SUBMIT  */}
      {/* =================================================================== */}
      {activeTemplate && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Remplir document administratif"
        >
          <form
            onSubmit={handleSubmitFilledAdminDocToVault}
            className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] p-6 space-y-5"
          >
            <div className="flex items-start justify-between border-b border-[#e9e2d4] dark:border-white/10 pb-3">
              <div>
                <div className="font-mono text-xs font-bold text-[#c2400c] dark:text-[#ef6c22]">
                  {activeTemplate.code} · {activeTemplate.category}
                </div>
                <h3 className="font-display text-lg font-bold">{activeTemplate.title}</h3>
                <p className="text-xs text-[#706052] dark:text-[#ada393]">
                  Remplissez les champs ci-dessous puis téléchargez en Word (.doc), Imprimable (.html) ou envoyez directement dans DocuSign.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTemplate(null)}
                className="p-1.5 rounded-lg hover:bg-[#f6f2e7] dark:hover:bg-[#1e1712] cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Collaborator / Applicant identification */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
              {employees.length > 0 && (
                <div>
                  <label className="block text-xs font-medium mb-1">Fiche collaborateur (RH)</label>
                  <select
                    value={tplEmployeeId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setTplEmployeeId(id);
                      const found = employees.find((em) => em.id === id);
                      if (found) setTplApplicantName(found.fullName);
                    }}
                    className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-xs sm:text-sm"
                  >
                    <option value="">-- Collaborateur connecté --</option>
                    {employees.map((em) => (
                      <option key={em.id} value={em.id}>
                        {em.matricule} · {em.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium mb-1">Nom &amp; Prénom du demandeur</label>
                <input
                  required
                  value={tplApplicantName}
                  onChange={(e) => setTplApplicantName(e.target.value)}
                  className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Date de la demande</label>
                <input
                  type="date"
                  required
                  value={tplIssueDate}
                  onChange={(e) => setTplIssueDate(e.target.value)}
                  className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            {/* Dynamic Template Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activeTemplate.fields.map((field) => {
                const isWide = field.type === 'textarea';
                return (
                  <div key={field.key} className={isWide ? 'sm:col-span-2' : ''}>
                    <label className="block text-xs font-medium mb-1">{field.label}</label>
                    {field.type === 'select' ? (
                      <select
                        required={field.required}
                        value={tplValues[field.key] || ''}
                        onChange={(e) =>
                          setTplValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-sm"
                      >
                        {(field.options || []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : field.type === 'textarea' ? (
                      <textarea
                        rows={3}
                        required={field.required}
                        value={tplValues[field.key] || ''}
                        onChange={(e) =>
                          setTplValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        placeholder={field.placeholder}
                        className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-sm"
                      />
                    ) : (
                      <input
                        type={field.type}
                        required={field.required}
                        value={tplValues[field.key] || ''}
                        onChange={(e) =>
                          setTplValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        placeholder={field.placeholder}
                        className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-sm"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Live JSX Document Preview */}
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between border-b border-[#e9e2d4] dark:border-white/10 pb-2">
                <span className="font-bold">
                  Aperçu officiel — {erpState.name} (NIF {erpState.nif})
                </span>
                <span className="font-mono text-[#706052] dark:text-[#ada393]">
                  {activeTemplate.code} · {tplIssueDate}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                <div>
                  <span className="text-[#706052] dark:text-[#ada393]">Demandeur : </span>
                  <strong>
                    {selectedTplEmployee?.fullName || tplApplicantName}
                    {selectedTplEmployee ? ` (${selectedTplEmployee.matricule})` : ''}
                  </strong>
                </div>
                {activeTemplate.fields.map((f) => (
                  <div key={f.key}>
                    <span className="text-[#706052] dark:text-[#ada393]">{f.label} : </span>
                    <span className="font-medium">{tplValues[f.key] || '—'}</span>
                  </div>
                ))}
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={tplAutoSignEmployee}
                onChange={(e) => setTplAutoSignEmployee(e.target.checked)}
                className="h-4 w-4 accent-[#124c2a]"
              />
              Apposer automatiquement ma signature employé DocuSign lors du dépôt au coffre
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#e9e2d4] dark:border-white/10">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadTemplate(activeTemplate, 'html', false)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3.5 py-2 text-xs font-semibold hover:border-[#c2400c] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Télécharger Imprimable (.html)
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadTemplate(activeTemplate, 'doc', false)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3.5 py-2 text-xs font-semibold hover:border-[#124c2a] cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Télécharger Word (.doc)
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTemplate(null)}
                  className="rounded-lg border border-[#e9e2d4] dark:border-white/15 px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  Fermer
                </button>
                <button
                  type="submit"
                  disabled={busyAction === `adm-req-${activeTemplate.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#124c2a] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Déposer dans DocuSign
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal 1: Organization Visa & Stamp */}
      {signingDoc && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Signature électronique et tampon"
        >
          <form
            onSubmit={handleConfirmSignature}
            className="w-full max-w-lg rounded-2xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] p-6 space-y-5"
          >
            <div className="flex items-start justify-between border-b border-[#e9e2d4] dark:border-white/10 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold">
                  Visa Organisation &amp; Tampon en ligne
                </h3>
                <p className="text-xs text-[#706052] dark:text-[#ada393]">
                  {signingDoc.reference} · {signingDoc.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSigningDoc(null)}
                className="p-1.5 rounded-lg hover:bg-[#f6f2e7] dark:hover:bg-[#1e1712] cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">
                  Prénom (génère la signature)
                </label>
                <input
                  required
                  value={signFirstName}
                  onChange={(e) => setSignFirstName(e.target.value)}
                  placeholder="ex: Hery"
                  className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Nom complet du signataire</label>
                <input
                  required
                  value={signFullName}
                  onChange={(e) => setSignFullName(e.target.value)}
                  className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* Auto-generated Signature Preview */}
            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4 space-y-2">
              <div className="text-xs font-medium text-[#706052] dark:text-[#ada393]">
                Aperçu de votre signature générée automatiquement :
              </div>
              <div className="flex items-center justify-between gap-4 border border-dashed border-[#e9e2d4] dark:border-white/15 rounded-lg p-3 bg-[#fffcf1] dark:bg-[#140e0a]">
                <div>
                  <svg width="200" height="54" viewBox="0 0 220 62" className="text-[#24180f] dark:text-[#f6f2e7]">
                    <path
                      d={previewSvgPath}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <div className="font-serif italic text-lg text-[#24180f] dark:text-[#f6f2e7] -mt-2 pl-2">
                    {signFirstName || 'Prénom'}
                  </div>
                </div>
                {includeStamp && (
                  <div className="h-16 w-16 shrink-0 flex items-center justify-center">
                    {activeStampPreview ? (
                      <img
                        src={activeStampPreview}
                        alt="Aperçu tampon"
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : (
                      <svg width="58" height="58" viewBox="0 0 110 110">
                        <circle
                          cx="55"
                          cy="55"
                          r="48"
                          fill="none"
                          stroke="#124c2a"
                          strokeWidth="3"
                          strokeDasharray="5 3"
                        />
                        <text x="55" y="54" textAnchor="middle" fontSize="13" fontWeight="700" fill="#124c2a">
                          VISÉ
                        </text>
                        <text x="55" y="70" textAnchor="middle" fontSize="9" fill="#124c2a">
                          MHUB
                        </text>
                      </svg>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Stamp insertion option */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-3">
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeStamp}
                  onChange={(e) => setIncludeStamp(e.target.checked)}
                  className="h-4 w-4 accent-[#c2400c]"
                />
                Apposer aussi le tampon de l’organisation
              </label>

              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#c2400c] dark:text-[#ef6c22] cursor-pointer hover:underline">
                <ImagePlus className="w-3.5 h-3.5" />
                Importer une photo de tampon
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleStampFileChange(e, false)}
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSigningDoc(null)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={busyAction === `sign-${signingDoc.id}` || !signFirstName.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#124c2a] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Confirmer et apposer automatiquement
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 2: Employee DocuSign Signature */}
      {empSigningDoc && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Signature employé DocuSign"
        >
          <form
            onSubmit={handleConfirmEmployeeSignature}
            className="w-full max-w-lg rounded-2xl border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] p-6 space-y-5"
          >
            <div className="flex items-start justify-between border-b border-[#e9e2d4] dark:border-white/10 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold">
                  Signature Employé &amp; Personnel RH (DocuSign)
                </h3>
                <p className="text-xs text-[#706052] dark:text-[#ada393]">
                  {empSigningDoc.reference} · {empSigningDoc.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEmpSigningDoc(null)}
                className="p-1.5 rounded-lg hover:bg-[#f6f2e7] dark:hover:bg-[#1e1712] cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {employees.length > 0 && (
              <div>
                <label className="block text-xs font-medium mb-1">
                  Collaborateur signataire (RH)
                </label>
                <select
                  value={empSignEmployeeId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setEmpSignEmployeeId(id);
                    const found = employees.find((em) => em.id === id);
                    if (found) {
                      setEmpSignFullName(found.fullName);
                      setEmpSignFirstName(found.fullName.split(' ')[0] || found.fullName);
                    }
                  }}
                  className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-sm"
                >
                  <option value="">-- Signataire libre / Membre connecté --</option>
                  {employees.map((em) => (
                    <option key={em.id} value={em.id}>
                      {em.matricule} · {em.fullName} ({em.department})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">
                  Prénom employé (génère le tracé)
                </label>
                <input
                  required
                  value={empSignFirstName}
                  onChange={(e) => setEmpSignFirstName(e.target.value)}
                  placeholder="ex: Rindra"
                  className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Nom complet de l’employé</label>
                <input
                  required
                  value={empSignFullName}
                  onChange={(e) => setEmpSignFullName(e.target.value)}
                  className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-white dark:bg-[#1e1712] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4 space-y-2">
              <div className="text-xs font-medium text-[#124c2a] dark:text-[#4da46b]">
                Aperçu de la signature personnelle employé :
              </div>
              <div className="border border-dashed border-[#124c2a]/30 rounded-lg p-3 bg-[#fffcf1] dark:bg-[#140e0a]">
                <svg width="200" height="54" viewBox="0 0 220 62" className="text-[#124c2a] dark:text-[#4da46b]">
                  <path
                    d={empPreviewSvgPath}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <div className="font-serif italic text-lg text-[#124c2a] dark:text-[#4da46b] -mt-2 pl-2">
                  {empSignFirstName || 'Employé'}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEmpSigningDoc(null)}
                className="rounded-lg border border-[#e9e2d4] dark:border-white/15 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={busyAction === `emp-sign-${empSigningDoc.id}` || !empSignFirstName.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#124c2a] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" />
                Signer en tant qu’employé
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
