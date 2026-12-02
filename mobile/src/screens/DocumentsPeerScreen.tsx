import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { CheckCircle2, Download, FileText, PenTool, Search, Send, Users } from 'lucide-react-native';
import type { MobilePalette } from '../theme';
import type { DocumentItem, MobileErpState } from '../types/mobile';
import { escapeHtml } from '../utils/html';

interface DocumentsPeerScreenProps {
  palette: MobilePalette;
  erpState: MobileErpState;
  activeMemberId: string;
  activeMemberName: string;
  onPeerShare: (payload: Record<string, unknown>) => Promise<boolean>;
  onPeerAck: (docId: string) => Promise<boolean>;
  onEmployeeSign: (docId: string) => Promise<boolean>;
  onSubmitAdminForm: (payload: Record<string, unknown>) => Promise<boolean>;
}

const MOBILE_ADMIN_FORMS = [
  {
    code: 'FORM-RH-01',
    title: 'Demande de Congé / Permission',
    category: 'RH & Congés',
    hint: 'À remplir, télécharger en PDF ou soumettre avec votre signature employé.',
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

export const DocumentsPeerScreen: React.FC<DocumentsPeerScreenProps> = ({
  palette,
  erpState,
  activeMemberId,
  activeMemberName,
  onPeerShare,
  onPeerAck,
  onEmployeeSign,
  onSubmitAdminForm,
}) => {
  const [subTab, setSubTab] = useState<'peer' | 'forms' | 'vault'>('peer');
  const [searchQuery, setSearchQuery] = useState('');

  // Peer Share state
  const colleagues = erpState.members.filter((m) => m.id !== activeMemberId);
  const [recipientId, setRecipientId] = useState(colleagues[0]?.id || '');
  const [peerTitle, setPeerTitle] = useState('');
  const [peerNote, setPeerNote] = useState('');
  const [busy, setBusy] = useState(false);

  // Admin Form state
  const [selectedFormCode, setSelectedFormCode] = useState(MOBILE_ADMIN_FORMS[0].code);
  const [formDetails, setFormDetails] = useState(MOBILE_ADMIN_FORMS[0].defaultDetails);

  const peerDocs = useMemo(
    () => (erpState.documents || []).filter((d) => d.isPeerExchange),
    [erpState.documents]
  );

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = erpState.documents || [];
    if (!q) return list;
    return list.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.reference.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        (d.counterparty || '').toLowerCase().includes(q)
    );
  }, [erpState.documents, searchQuery]);

  const handleDownloadPdf = async (title: string, reference: string, bodyText: string) => {
    try {
      const html = `
        <html>
          <body style="font-family: Arial, sans-serif; padding: 32px; color: #24180f; background: #fffcf1;">
            <h1 style="margin:0;color:#c2400c;">${escapeHtml(erpState.name)}</h1>
            <p style="font-size:12px;color:#706052;">${escapeHtml(erpState.structureType)} · ${escapeHtml(erpState.city)} · NIF ${escapeHtml(erpState.nif || 'N/A')}</p>
            <hr/>
            <h2>${escapeHtml(title)} (${escapeHtml(reference)})</h2>
            <p style="font-size:13px;"><strong>Collaborateur :</strong> ${escapeHtml(activeMemberName)}</p>
            <div style="background:#ffffff;border:1px solid #e9e2d4;padding:16px;white-space:pre-line;line-height:1.6;">
              ${escapeHtml(bodyText)}
            </div>
            <p style="margin-top:32px;font-size:12px;color:#706052;">Généré depuis MisainaHUB Mobile Employé (APK)</p>
          </body>
        </html>
      `;
      const { uri } = await Print.printToFileAsync({ html });
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert('PDF créé', 'Le partage de fichiers n’est pas disponible sur cet appareil.');
        return;
      }
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: title });
    } catch (error) {
      Alert.alert(
        'Création du PDF impossible',
        error instanceof Error ? error.message : 'Une erreur inattendue est survenue.'
      );
    }
  };

  const handleSendPeer = async () => {
    const targetId = recipientId || colleagues[0]?.id;
    if (!targetId || !peerTitle.trim() || busy) return;
    setBusy(true);
    try {
      const sent = await onPeerShare({
        recipientMemberId: targetId,
        title: peerTitle.trim(),
        category: 'Échange Collègue',
        summaryContent: peerNote.trim() || 'Document partagé depuis MisainaHUB Mobile.',
      });
      if (!sent) return;
      setPeerTitle('');
      setPeerNote('');
    } finally {
      setBusy(false);
    }
  };

  const activeTemplate =
    MOBILE_ADMIN_FORMS.find((f) => f.code === selectedFormCode) || MOBILE_ADMIN_FORMS[0];

  const handleSubmitTemplate = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onSubmitAdminForm({
        title: `${activeTemplate.title} — ${activeMemberName}`,
        category: activeTemplate.category,
        summaryContent: formDetails.trim(),
        signAsEmployee: true,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View
        style={[
          styles.segmented,
          { backgroundColor: palette.muted, borderColor: palette.border },
        ]}
      >
        {(
          [
            { key: 'peer', label: 'Collègues' },
            { key: 'forms', label: 'Docs à Télécharger' },
            { key: 'vault', label: 'Coffre & Signature' },
          ] as const
        ).map((tab) => (
          <TouchableOpacity
            key={tab.key}
            onPress={() => setSubTab(tab.key)}
            style={[styles.segBtn, subTab === tab.key && { backgroundColor: palette.card }]}
          >
            <Text
              style={[
                styles.segText,
                { color: subTab === tab.key ? palette.fg : palette.mutedFg },
              ]}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {subTab === 'peer' && (
        <>
          <View
            style={[
              styles.card,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.title, { color: palette.fg }]}>
                Échange de Document entre Collègues
              </Text>
              <Users size={18} color={palette.primary} />
            </View>
            <Text style={[styles.subtitle, { color: palette.mutedFg }]}>
              Transmettez un fichier, note de passation ou compte rendu directement à un collègue avec accusé de réception.
            </Text>

            <Text style={[styles.label, { color: palette.fg }]}>Collègue destinataire</Text>
            {colleagues.length === 0 ? (
              <Text style={{ color: palette.mutedFg, fontSize: 12 }}>
                Ajoutez d’autres membres dans RBAC pour activer le transfert entre collègues.
              </Text>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {colleagues.map((c) => {
                    const selected = (recipientId || colleagues[0]?.id) === c.id;
                    return (
                      <TouchableOpacity
                        key={c.id}
                        onPress={() => setRecipientId(c.id)}
                        style={[
                          styles.chip,
                          {
                            borderColor: selected ? palette.primary : palette.border,
                            backgroundColor: selected ? `${palette.primary}15` : palette.bg,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '700',
                            color: selected ? palette.primary : palette.fg,
                          }}
                        >
                          {c.fullName}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>
            )}

            <Text style={[styles.label, { color: palette.fg, marginTop: 8 }]}>Titre du document</Text>
            <TextInput
              value={peerTitle}
              onChangeText={setPeerTitle}
              placeholder="ex: Planning terrain semaine 14 / PV passation"
              placeholderTextColor={palette.mutedFg}
              style={[styles.input, { borderColor: palette.border, color: palette.fg, backgroundColor: palette.bg }]}
            />

            <Text style={[styles.label, { color: palette.fg, marginTop: 8 }]}>Contenu / Message</Text>
            <TextInput
              value={peerNote}
              onChangeText={setPeerNote}
              multiline
              placeholder="Résumé, consignes ou référence de dossier..."
              placeholderTextColor={palette.mutedFg}
              style={[styles.input, { height: 70, borderColor: palette.border, color: palette.fg, backgroundColor: palette.bg }]}
            />

            <TouchableOpacity
              onPress={() => void handleSendPeer()}
              disabled={busy || colleagues.length === 0 || !peerTitle.trim()}
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: palette.primary,
                  opacity: colleagues.length > 0 && peerTitle.trim() ? 1 : 0.5,
                },
              ]}
            >
              <Send size={15} color={palette.primaryFg} />
              <Text style={{ color: palette.primaryFg, fontWeight: '700', fontSize: 13 }}>
                Envoyer au collègue
              </Text>
            </TouchableOpacity>
          </View>

          {peerDocs.map((doc: DocumentItem) => (
            <View
              key={doc.id}
              style={[
                styles.card,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={{ color: palette.fg, fontWeight: '800', fontSize: 14, flex: 1 }}>
                  {doc.title}
                </Text>
                <Text style={{ color: palette.mutedFg, fontSize: 11 }}>{doc.reference}</Text>
              </View>
              <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '600' }}>
                {doc.senderName} → {doc.recipientName}
              </Text>
              <Text style={{ color: palette.mutedFg, fontSize: 12 }}>{doc.summaryContent}</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                <TouchableOpacity
                  onPress={() => void handleDownloadPdf(doc.title, doc.reference, doc.summaryContent)}
                  style={[styles.smallBtn, { borderColor: palette.border }]}
                >
                  <Download size={14} color={palette.fg} />
                  <Text style={{ color: palette.fg, fontSize: 12, fontWeight: '700' }}>PDF</Text>
                </TouchableOpacity>
                {doc.peerAcknowledgedAt ? (
                  <View style={[styles.smallBtn, { borderColor: palette.highlight }]}>
                    <CheckCircle2 size={14} color={palette.highlight} />
                    <Text style={{ color: palette.highlight, fontSize: 11, fontWeight: '700' }}>
                      Reçu ({doc.peerAcknowledgedAt})
                    </Text>
                  </View>
                ) : (
                  <TouchableOpacity
                    onPress={() => void onPeerAck(doc.id)}
                    style={[styles.smallBtn, { backgroundColor: palette.highlight, borderColor: palette.highlight }]}
                  >
                    <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>
                      Accuser réception
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ))}
        </>
      )}

      {subTab === 'forms' && (
        <View
          style={[
            styles.card,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.title, { color: palette.fg }]}>
            Modèles Administratifs &amp; Téléchargement PDF
          </Text>
          <Text style={[styles.subtitle, { color: palette.mutedFg }]}>
            Téléchargez un formulaire pré-rempli (Congé, Attestation, Avance, Mission) ou envoyez-le signé aux RH.
          </Text>

          {MOBILE_ADMIN_FORMS.map((tpl) => {
            const active = tpl.code === selectedFormCode;
            return (
              <TouchableOpacity
                key={tpl.code}
                onPress={() => {
                  setSelectedFormCode(tpl.code);
                  setFormDetails(tpl.defaultDetails);
                }}
                style={[
                  styles.tplRow,
                  {
                    borderColor: active ? palette.primary : palette.border,
                    backgroundColor: active ? `${palette.primary}10` : palette.bg,
                  },
                ]}
              >
                <FileText size={18} color={active ? palette.primary : palette.mutedFg} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: palette.fg, fontWeight: '700', fontSize: 13 }}>
                    {tpl.title}
                  </Text>
                  <Text style={{ color: palette.mutedFg, fontSize: 11 }}>
                    {tpl.code} · {tpl.hint}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}

          <Text style={[styles.label, { color: palette.fg, marginTop: 8 }]}>
            Détails à inclure dans « {activeTemplate.title} »
          </Text>
          <TextInput
            value={formDetails}
            onChangeText={setFormDetails}
            multiline
            style={[styles.input, { height: 78, borderColor: palette.border, color: palette.fg, backgroundColor: palette.bg }]}
          />

          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            <TouchableOpacity
              onPress={() =>
                void handleDownloadPdf(activeTemplate.title, activeTemplate.code, formDetails)
              }
              style={[styles.smallBtn, { flex: 1, borderColor: palette.border, height: 44 }]}
            >
              <Download size={15} color={palette.fg} />
              <Text style={{ color: palette.fg, fontWeight: '700', fontSize: 12 }}>
                Télécharger PDF
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => void handleSubmitTemplate()}
              disabled={busy}
              style={[
                styles.smallBtn,
                { flex: 1, backgroundColor: palette.highlight, borderColor: palette.highlight, height: 44 },
              ]}
            >
              <PenTool size={15} color="#fff" />
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>
                Signer &amp; Envoyer
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {subTab === 'vault' && (
        <>
          <View
            style={[
              styles.searchBox,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <Search size={16} color={palette.mutedFg} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Rechercher un document, contrat, référence..."
              placeholderTextColor={palette.mutedFg}
              style={{ flex: 1, color: palette.fg, fontSize: 13 }}
            />
          </View>

          {filteredDocs.length === 0 ? (
            <View
              style={[
                styles.card,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Text style={{ color: palette.mutedFg, fontSize: 13 }}>
                Aucun document trouvé dans votre espace.
              </Text>
            </View>
          ) : (
            filteredDocs.map((doc) => (
              <View
                key={doc.id}
                style={[
                  styles.card,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <View style={styles.rowBetween}>
                  <Text style={{ color: palette.fg, fontWeight: '800', fontSize: 14, flex: 1 }}>
                    {doc.title}
                  </Text>
                  <Text style={{ color: palette.primary, fontSize: 11, fontWeight: '700' }}>
                    {doc.reference}
                  </Text>
                </View>
                <Text style={{ color: palette.mutedFg, fontSize: 12 }}>
                  {doc.category} · {doc.status}
                </Text>
                <Text style={{ color: palette.mutedFg, fontSize: 12 }}>{doc.summaryContent}</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                  <TouchableOpacity
                    onPress={() =>
                      void handleDownloadPdf(doc.title, doc.reference, doc.summaryContent)
                    }
                    style={[styles.smallBtn, { borderColor: palette.border }]}
                  >
                    <Download size={14} color={palette.fg} />
                    <Text style={{ color: palette.fg, fontSize: 12, fontWeight: '700' }}>
                      Télécharger PDF
                    </Text>
                  </TouchableOpacity>
                  {!doc.employeeSignedAt && (
                    <TouchableOpacity
                      onPress={() => void onEmployeeSign(doc.id)}
                      style={[styles.smallBtn, { backgroundColor: palette.primary, borderColor: palette.primary }]}
                    >
                      <PenTool size={14} color={palette.primaryFg} />
                      <Text style={{ color: palette.primaryFg, fontSize: 12, fontWeight: '700' }}>
                        Signer (Employé)
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ))
          )}
        </>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32, gap: 12 },
  segmented: { flexDirection: 'row', borderWidth: 1, borderRadius: 12, padding: 4, gap: 4 },
  segBtn: { flex: 1, minHeight: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segText: { fontSize: 11, fontWeight: '700' },
  card: { borderWidth: 1, borderRadius: 16, padding: 15, gap: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 16, fontWeight: '800' },
  subtitle: { fontSize: 12, lineHeight: 17 },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 4 },
  chip: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 9, fontSize: 13 },
  primaryBtn: {
    marginTop: 6,
    height: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  smallBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  tplRow: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchBox: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
