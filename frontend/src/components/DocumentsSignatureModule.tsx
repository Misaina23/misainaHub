import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileCheck2,
  FilePlus2,
  FileText,
  ImagePlus,
  Lock,
  PenTool,
  Search,
  Stamp,
  X,
} from 'lucide-react';
import type { DocumentExchangeItem, ErpStatePayload } from '../types/erp';

interface DocumentsSignatureModuleProps {
  erpState: ErpStatePayload;
  activeMemberName: string;
  canCreate: boolean;
  canUpdate: boolean;
  canApprove: boolean;
  busyAction: string | null;
  onRunAction: (
    key: string,
    url: string,
    method: 'POST' | 'PATCH',
    body: Record<string, unknown>
  ) => Promise<void>;
}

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
    .replace(/"/g, '&quot;');
}

function downloadSignedDossier(doc: DocumentExchangeItem, erpState: ErpStatePayload): void {
  const stampMarkup = doc.stampApplied
    ? doc.stampImageUrl
      ? `<img src="${doc.stampImageUrl}" alt="Tampon officiel" style="max-height:92px;max-width:160px;object-fit:contain;" />`
      : erpState.organizationStampUrl
        ? `<img src="${erpState.organizationStampUrl}" alt="Tampon officiel" style="max-height:92px;max-width:160px;object-fit:contain;" />`
        : `<svg width="110" height="110" viewBox="0 0 110 110" xmlns="http://www.w3.org/2000/svg">
            <circle cx="55" cy="55" r="48" fill="none" stroke="#124c2a" stroke-width="2.5" stroke-dasharray="4 2"/>
            <circle cx="55" cy="55" r="36" fill="none" stroke="#124c2a" stroke-width="1.2"/>
            <text x="55" y="48" text-anchor="middle" font-size="9" font-family="sans-serif" font-weight="700" fill="#124c2a">${escapeHtml(erpState.name.slice(0, 18).toUpperCase())}</text>
            <text x="55" y="62" text-anchor="middle" font-size="8" font-family="monospace" fill="#124c2a">NIF ${escapeHtml(erpState.nif)}</text>
            <text x="55" y="74" text-anchor="middle" font-size="7" font-family="sans-serif" fill="#124c2a">VISA OFFICIEL</text>
          </svg>`
    : '<p style="font-size:12px;color:#706052;">Tampon non apposé</p>';

  const signatureMarkup = doc.signatureSvgPath
    ? `<svg width="220" height="62" viewBox="0 0 220 62" xmlns="http://www.w3.org/2000/svg">
        <path d="${doc.signatureSvgPath}" fill="none" stroke="#1e293b" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <div style="font-family:Georgia,serif;font-style:italic;font-size:18px;color:#24180f;margin-top:-6px;">${escapeHtml(doc.signedByFirstName || '')}</div>
      <div style="font-size:11px;color:#706052;margin-top:4px;">Signé par ${escapeHtml(doc.signedByFullName || '')} le ${escapeHtml(doc.signedAt || '')}</div>`
    : '<p style="font-size:12px;color:#706052;">En attente de signature électronique</p>';

  const html = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(doc.reference)} - ${escapeHtml(doc.title)}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #24180f; background: #fffcf1; margin: 40px auto; max-width: 780px; padding: 32px; border: 1px solid #e9e2d4; }
    .header { display: flex; justify-content: space-between; border-bottom: 2px solid #24180f; padding-bottom: 16px; margin-bottom: 24px; }
    .meta { font-size: 12px; color: #706052; line-height: 1.6; }
    .content { background: #ffffff; border: 1px solid #e9e2d4; padding: 20px; line-height: 1.7; font-size: 14px; margin: 20px 0; }
    .visa-grid { display: flex; justify-content: space-between; gap: 24px; margin-top: 32px; padding-top: 20px; border-top: 1px solid #e9e2d4; }
    .box { flex: 1; background: #ffffff; border: 1px solid #e9e2d4; padding: 16px; min-height: 120px; }
    .hash { margin-top: 24px; font-family: monospace; font-size: 11px; color: #706052; }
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
  </div>
  <div class="content">${escapeHtml(doc.summaryContent)}</div>
  <div class="visa-grid">
    <div class="box">
      <div style="font-size:11px;text-transform:uppercase;color:#706052;margin-bottom:8px;">Signature électronique MisainaHUB</div>
      ${signatureMarkup}
    </div>
    <div class="box">
      <div style="font-size:11px;text-transform:uppercase;color:#706052;margin-bottom:8px;">Cachet / Tampon officiel</div>
      ${stampMarkup}
    </div>
  </div>
  <div class="hash">
    Empreinte de vérification : ${escapeHtml(doc.verificationHash || 'NON-SIGNÉ')} · Document certifié via MisainaHUB
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = doc.fileName.endsWith('.html') ? doc.fileName : `${doc.reference}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const DocumentsSignatureModule: React.FC<DocumentsSignatureModuleProps> = ({
  erpState,
  activeMemberName,
  canCreate,
  canUpdate,
  canApprove,
  busyAction,
  onRunAction,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [targetFilter, setTargetFilter] = useState<'Tous' | 'Client' | 'Établissement public' | 'Interne'>('Tous');
  const [showNewDocForm, setShowNewDocForm] = useState(false);

  // Create doc form state
  const [title, setTitle] = useState('');
  const [targetType, setTargetType] = useState<'Client' | 'Établissement public' | 'Interne'>('Établissement public');
  const [category, setCategory] = useState('Dossier Administratif');
  const [counterparty, setCounterparty] = useState('');
  const [summaryContent, setSummaryContent] = useState('');
  const [fileName, setFileName] = useState('');

  // Signing modal state
  const [signingDoc, setSigningDoc] = useState<DocumentExchangeItem | null>(null);
  const [signFirstName, setSignFirstName] = useState(activeMemberName.split(' ')[0] || '');
  const [signFullName, setSignFullName] = useState(activeMemberName);
  const [includeStamp, setIncludeStamp] = useState(true);
  const [draftStampUrl, setDraftStampUrl] = useState<string | undefined>(erpState.organizationStampUrl);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (erpState.documents || []).filter((doc) => {
      if (targetFilter !== 'Tous' && doc.targetType !== targetFilter) return false;
      if (!q) return true;
      return (
        doc.reference.toLowerCase().includes(q) ||
        doc.title.toLowerCase().includes(q) ||
        doc.counterparty.toLowerCase().includes(q) ||
        doc.category.toLowerCase().includes(q)
      );
    });
  }, [erpState.documents, searchQuery, targetFilter]);

  const signedCount = (erpState.documents || []).filter(
    (d) => d.status === 'Signé & Tamponné'
  ).length;

  const previewSvgPath = useMemo(() => buildAutoSignaturePath(signFirstName), [signFirstName]);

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

  const handleCreateDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !counterparty.trim()) return;
    await onRunAction('add-doc', '/api/v1/documents', 'POST', {
      title: title.trim(),
      category: category.trim(),
      targetType,
      counterparty: counterparty.trim(),
      summaryContent: summaryContent.trim(),
      fileName: fileName.trim(),
    });
    setTitle('');
    setCounterparty('');
    setSummaryContent('');
    setFileName('');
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

  const openSigningModal = (doc: DocumentExchangeItem) => {
    setSigningDoc(doc);
    setSignFirstName(activeMemberName.split(' ')[0] || '');
    setSignFullName(activeMemberName);
    setIncludeStamp(true);
    setDraftStampUrl(erpState.organizationStampUrl);
  };

  const activeStampPreview = draftStampUrl || erpState.organizationStampUrl;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold">
            Échange de Documents, Signature en ligne &amp; Tampon
          </h2>
          <p className="text-xs sm:text-sm text-[#706052] dark:text-[#ada393]">
            Signature générée automatiquement depuis le prénom, insertion de tampon officiel et dossiers à télécharger pour vos clients ou établissements publics.
          </p>
        </div>
        {canCreate ? (
          <button
            type="button"
            onClick={() => setShowNewDocForm((v) => !v)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-4 py-2 text-xs font-semibold text-[#fefcf4] dark:text-[#1a0b05] cursor-pointer whitespace-nowrap"
          >
            <FilePlus2 className="w-4 h-4" />
            Déposer un document
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs text-[#706052]">
            <Lock className="w-3.5 h-3.5" /> Lecture seule
          </span>
        )}
      </div>

      {/* KPIs + Organization Online Stamp Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5">
            <div className="text-xs text-[#706052] dark:text-[#ada393]">Documents archivés</div>
            <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
              {(erpState.documents || []).length}
            </div>
            <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
              Clients &amp; secteur public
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
            <div className="text-xs text-[#706052] dark:text-[#ada393]">En attente de visa</div>
            <div className="mt-2 font-mono text-2xl font-bold text-[#c2400c] dark:text-[#ef6c22] tabular-nums">
              {(erpState.documents || []).length - signedCount}
            </div>
            <div className="mt-1 text-xs text-[#706052] dark:text-[#ada393]">
              Validation électronique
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
                CACHÉT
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
              Nouveau dossier à viser ou échanger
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
                placeholder="ex: Attestation de bonne exécution — Marché Public"
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Type de visa / destinataire</label>
              <select
                value={targetType}
                onChange={(e) => setTargetType(e.target.value as typeof targetType)}
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              >
                <option value="Client">Client</option>
                <option value="Établissement public">Établissement public</option>
                <option value="Interne">Interne</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Destinataire / Organisme</label>
              <input
                required
                value={counterparty}
                onChange={(e) => setCounterparty(e.target.value)}
                placeholder="ex: Ministère / Mairie / Client"
                className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium mb-1">Catégorie</label>
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="ex: Visa Client, DAO, Attestation..."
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
        </form>
      )}

      {/* Search & Filter Toolbar */}
      <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#706052] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher un document à télécharger (référence, client, établissement public...)"
            className="w-full rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] pl-9 pr-3 py-2 text-xs sm:text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#f6f2e7] dark:bg-[#140e0a]">
          {(['Tous', 'Client', 'Établissement public', 'Interne'] as const).map((tab) => (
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
          ))}
        </div>
      </div>

      {/* Documents List */}
      {filteredDocs.length === 0 ? (
        <div className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-8 text-center space-y-2">
          <FileCheck2 className="w-7 h-7 mx-auto text-[#706052]" />
          <p className="text-sm font-medium">Aucun document ne correspond à votre recherche.</p>
          <p className="text-xs text-[#706052] dark:text-[#ada393]">
            Déposez un dossier client ou établissement public pour le signer et le télécharger.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredDocs.map((doc) => {
            const isSigned = doc.status === 'Signé & Tamponné';
            return (
              <div
                key={doc.id}
                className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-5 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="text-xs font-mono text-[#706052] dark:text-[#ada393]">
                      {doc.reference} · {doc.targetType} · {doc.category} · {doc.createdAt}
                    </div>
                    <h3 className="font-display text-base font-bold">{doc.title}</h3>
                    <div className="text-xs text-[#706052] dark:text-[#ada393]">
                      Destinataire : <strong className="text-[#24180f] dark:text-[#f6f2e7]">{doc.counterparty}</strong>
                    </div>
                    <p className="text-xs sm:text-sm text-[#3a2a1f] dark:text-[#e4ddcf] leading-relaxed pt-1">
                      {doc.summaryContent}
                    </p>
                  </div>

                  <div className="flex flex-wrap lg:flex-col items-start lg:items-end justify-between gap-3 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                        isSigned
                          ? 'text-[#124c2a] dark:text-[#4da46b]'
                          : 'text-[#c2400c] dark:text-[#ef6c22]'
                      }`}
                    >
                      {isSigned ? <CheckCircle2 className="w-4 h-4" /> : <PenTool className="w-4 h-4" />}
                      {doc.status}
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      {!isSigned && canApprove && (
                        <button
                          type="button"
                          onClick={() => openSigningModal(doc)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-3.5 py-2 text-xs font-semibold text-[#fefcf4] dark:text-[#1a0b05] cursor-pointer whitespace-nowrap"
                        >
                          <PenTool className="w-3.5 h-3.5" />
                          Signer &amp; Tamponner
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => downloadSignedDossier(doc, erpState)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#e9e2d4] dark:border-white/15 bg-[#fffcf1] dark:bg-[#140e0a] px-3.5 py-2 text-xs font-semibold hover:border-[#c2400c] cursor-pointer whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Télécharger
                      </button>
                    </div>
                  </div>
                </div>

                {/* Live Signature + Stamp Proof Strip when signed */}
                {isSigned && (
                  <div className="pt-4 border-t border-[#e9e2d4] dark:border-white/10 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-lg bg-[#fffcf1] dark:bg-[#140e0a] border border-[#e9e2d4] dark:border-white/10 p-3.5 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-[11px] text-[#706052] dark:text-[#ada393]">
                          Signature automatique générée ({doc.signedByFirstName})
                        </div>
                        <div className="text-xs font-semibold mt-0.5">{doc.signedByFullName}</div>
                        <div className="font-mono text-[10px] text-[#706052] dark:text-[#ada393] mt-1">
                          {doc.signedAt} · {doc.verificationHash}
                        </div>
                      </div>
                      {doc.signatureSvgPath && (
                        <div className="shrink-0 text-right">
                          <svg width="130" height="38" viewBox="0 0 220 62" className="text-[#24180f] dark:text-[#f6f2e7]">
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
                    </div>

                    <div className="rounded-lg bg-[#fffcf1] dark:bg-[#140e0a] border border-[#e9e2d4] dark:border-white/10 p-3.5 flex items-center justify-between gap-4">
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

      {/* DocuSign-style Auto First-Name Signature + Stamp Modal */}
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
                  Signature électronique &amp; Tampon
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
    </div>
  );
};
