import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { CalendarDays, Check, FileBadge2, Laptop, Wallet, X } from 'lucide-react-native';
import { formatMga, type MobilePalette } from '../theme';
import type { MobileErpState } from '../types/mobile';

interface LeavesAndHrScreenProps {
  palette: MobilePalette;
  erpState: MobileErpState;
  activeMemberName: string;
  canApproveLeaves: boolean;
  onSubmitLeave: (payload: Record<string, unknown>) => Promise<void>;
  onDecideLeave: (id: string, status: 'approved' | 'rejected') => Promise<void>;
}

const LEAVE_TYPES = [
  'Congé annuel payé',
  'Permission exceptionnelle',
  'Congé maladie',
  'Congé maternité / paternité',
  'Absence sans solde',
];

export const LeavesAndHrScreen: React.FC<LeavesAndHrScreenProps> = ({
  palette,
  erpState,
  activeMemberName,
  canApproveLeaves,
  onSubmitLeave,
  onDecideLeave,
}) => {
  const [subTab, setSubTab] = useState<'leaves' | 'payroll' | 'profile'>('leaves');
  const [showForm, setShowForm] = useState(false);
  const [leaveType, setLeaveType] = useState(LEAVE_TYPES[0]);
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10));
  const [daysCount, setDaysCount] = useState('3');
  const [interimName, setInterimName] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const matchedEmp = erpState.employees.find(
    (e) => e.fullName.toLowerCase() === activeMemberName.toLowerCase()
  );
  const myPayroll =
    erpState.payrollByEmployee.find(
      (p) => p.fullName.toLowerCase() === activeMemberName.toLowerCase()
    ) || erpState.payrollByEmployee[0];
  const myContracts = (erpState.hrContracts || []).filter(
    (c) => !matchedEmp || c.employeeId === matchedEmp.id
  );
  const myAssets = (erpState.serviceAssets || []).filter(
    (a) => !matchedEmp || a.assignedEmployeeId === matchedEmp.id
  );

  const handleSendLeave = async () => {
    if (!startDate.trim() || !endDate.trim() || busy) return;
    setBusy(true);
    try {
      await onSubmitLeave({
        employeeId: matchedEmp?.id,
        leaveType,
        startDate: startDate.trim(),
        endDate: endDate.trim(),
        daysCount: Number(daysCount || 1),
        interimName: interimName.trim() || undefined,
        reason: reason.trim() || 'Demande envoyée depuis MisainaHUB Mobile',
      });
      setShowForm(false);
      setReason('');
      setInterimName('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* Sub-navigation */}
      <View
        style={[
          styles.segmented,
          { backgroundColor: palette.muted, borderColor: palette.border },
        ]}
      >
        {(
          [
            { key: 'leaves', label: 'Congés' },
            { key: 'payroll', label: 'Ma Paie' },
            { key: 'profile', label: 'Contrat & Matériel' },
          ] as const
        ).map((tab) => (
          <TouchableOpacity
            key={tab.key}
            onPress={() => setSubTab(tab.key)}
            style={[
              styles.segBtn,
              subTab === tab.key && { backgroundColor: palette.card },
            ]}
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

      {subTab === 'leaves' && (
        <>
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: palette.fg }]}>Mes Congés &amp; Absences</Text>
              <Text style={[styles.subtitle, { color: palette.mutedFg }]}>
                Soumettez votre demande en 30 secondes et suivez la validation RH.
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setShowForm((v) => !v)}
              style={[styles.addBtn, { backgroundColor: palette.primary }]}
            >
              <Text style={{ color: palette.primaryFg, fontSize: 12, fontWeight: '700' }}>
                {showForm ? 'Fermer' : '+ Demander'}
              </Text>
            </TouchableOpacity>
          </View>

          {showForm && (
            <View
              style={[
                styles.card,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.label, { color: palette.fg }]}>Nature du congé</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {LEAVE_TYPES.map((lt) => (
                    <TouchableOpacity
                      key={lt}
                      onPress={() => setLeaveType(lt)}
                      style={[
                        styles.chip,
                        {
                          borderColor: leaveType === lt ? palette.primary : palette.border,
                          backgroundColor: leaveType === lt ? `${palette.primary}15` : palette.bg,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '700',
                          color: leaveType === lt ? palette.primary : palette.mutedFg,
                        }}
                      >
                        {lt}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: palette.fg }]}>Départ (AAAA-MM-JJ)</Text>
                  <TextInput
                    value={startDate}
                    onChangeText={setStartDate}
                    style={[styles.input, { borderColor: palette.border, color: palette.fg, backgroundColor: palette.bg }]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: palette.fg }]}>Reprise (AAAA-MM-JJ)</Text>
                  <TextInput
                    value={endDate}
                    onChangeText={setEndDate}
                    style={[styles.input, { borderColor: palette.border, color: palette.fg, backgroundColor: palette.bg }]}
                  />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <View style={{ width: 92 }}>
                  <Text style={[styles.label, { color: palette.fg }]}>Nb jours</Text>
                  <TextInput
                    value={daysCount}
                    onChangeText={setDaysCount}
                    keyboardType="numeric"
                    style={[styles.input, { borderColor: palette.border, color: palette.fg, backgroundColor: palette.bg }]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: palette.fg }]}>Intérim assuré par</Text>
                  <TextInput
                    value={interimName}
                    onChangeText={setInterimName}
                    placeholder="Nom du collègue"
                    placeholderTextColor={palette.mutedFg}
                    style={[styles.input, { borderColor: palette.border, color: palette.fg, backgroundColor: palette.bg }]}
                  />
                </View>
              </View>

              <Text style={[styles.label, { color: palette.fg, marginTop: 8 }]}>Motif / Notes</Text>
              <TextInput
                value={reason}
                onChangeText={setReason}
                multiline
                placeholder="Précisions pour la DRH..."
                placeholderTextColor={palette.mutedFg}
                style={[styles.input, { height: 68, borderColor: palette.border, color: palette.fg, backgroundColor: palette.bg }]}
              />

              <TouchableOpacity
                onPress={() => void handleSendLeave()}
                disabled={busy}
                style={[styles.submitBtn, { backgroundColor: palette.highlight }]}
              >
                <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 13 }}>
                  {busy ? 'Envoi...' : 'Envoyer la demande aux RH'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {erpState.leaves.length === 0 ? (
            <View
              style={[
                styles.card,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <CalendarDays size={22} color={palette.mutedFg} />
              <Text style={[styles.subtitle, { color: palette.mutedFg }]}>
                Aucune demande de congé enregistrée pour le moment. Appuyez sur « + Demander » pour initier une demande.
              </Text>
            </View>
          ) : (
            erpState.leaves.map((l) => (
              <View
                key={l.id}
                style={[
                  styles.card,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <View style={styles.rowBetween}>
                  <Text style={{ color: palette.fg, fontWeight: '800', fontSize: 14 }}>
                    {l.employeeName}
                  </Text>
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '800',
                      color:
                        l.status === 'approved'
                          ? palette.highlight
                          : l.status === 'rejected'
                            ? palette.danger
                            : palette.primary,
                    }}
                  >
                    {l.status === 'approved'
                      ? 'APPROUVÉ'
                      : l.status === 'rejected'
                        ? 'REFUSÉ'
                        : 'EN ATTENTE'}
                  </Text>
                </View>
                <Text style={{ color: palette.fg, fontSize: 13, fontWeight: '600' }}>
                  {l.leaveType} · {l.daysCount} jour(s)
                </Text>
                <Text style={{ color: palette.mutedFg, fontSize: 12 }}>
                  Du {l.startDate} au {l.endDate} · {l.department}
                </Text>
                {l.reason ? (
                  <Text style={{ color: palette.mutedFg, fontSize: 12 }}>{l.reason}</Text>
                ) : null}

                {l.status === 'pending' && canApproveLeaves && (
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                    <TouchableOpacity
                      onPress={() => void onDecideLeave(l.id, 'approved')}
                      style={[styles.decideBtn, { backgroundColor: palette.highlight }]}
                    >
                      <Check size={14} color="#fff" />
                      <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>Valider</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => void onDecideLeave(l.id, 'rejected')}
                      style={[styles.decideBtn, { backgroundColor: palette.danger }]}
                    >
                      <X size={14} color="#fff" />
                      <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>Refuser</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ))
          )}
        </>
      )}

      {subTab === 'payroll' && (
        <View
          style={[
            styles.card,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <View style={styles.rowBetween}>
            <Text style={[styles.title, { color: palette.fg }]}>Bulletin de Paie &amp; IRSA</Text>
            <Wallet size={20} color={palette.primary} />
          </View>
          {myPayroll ? (
            <>
              <Text style={{ color: palette.mutedFg, fontSize: 12 }}>
                {myPayroll.fullName} · {myPayroll.matricule} · {myPayroll.department}
              </Text>
              <View style={[styles.metricLine, { borderBottomColor: palette.border }]}>
                <Text style={{ color: palette.mutedFg, fontSize: 13 }}>Salaire Brut</Text>
                <Text style={{ color: palette.fg, fontWeight: '700', fontSize: 13 }}>
                  {formatMga(myPayroll.breakdown.grossSalaryMga)}
                </Text>
              </View>
              <View style={[styles.metricLine, { borderBottomColor: palette.border }]}>
                <Text style={{ color: palette.mutedFg, fontSize: 13 }}>CNaPS Salarié (1%)</Text>
                <Text style={{ color: palette.fg, fontWeight: '600', fontSize: 13 }}>
                  -{formatMga(myPayroll.breakdown.cnapsEmployeeMga)}
                </Text>
              </View>
              <View style={[styles.metricLine, { borderBottomColor: palette.border }]}>
                <Text style={{ color: palette.mutedFg, fontSize: 13 }}>OSTIE Salarié (1%)</Text>
                <Text style={{ color: palette.fg, fontWeight: '600', fontSize: 13 }}>
                  -{formatMga(myPayroll.breakdown.ostieEmployeeMga)}
                </Text>
              </View>
              <View style={[styles.metricLine, { borderBottomColor: palette.border }]}>
                <Text style={{ color: palette.mutedFg, fontSize: 13 }}>IRSA Net retenu</Text>
                <Text style={{ color: palette.fg, fontWeight: '600', fontSize: 13 }}>
                  -{formatMga(myPayroll.breakdown.irsaNetMga)}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10 }}>
                <Text style={{ color: palette.fg, fontWeight: '800', fontSize: 15 }}>Net à Payer</Text>
                <Text style={{ color: palette.highlight, fontWeight: '800', fontSize: 18 }}>
                  {formatMga(myPayroll.breakdown.netPayableMga)}
                </Text>
              </View>
            </>
          ) : (
            <Text style={{ color: palette.mutedFg, fontSize: 13 }}>
              Aucune fiche de paie rattachée pour l’instant.
            </Text>
          )}
        </View>
      )}

      {subTab === 'profile' && (
        <>
          <View
            style={[
              styles.card,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.title, { color: palette.fg }]}>Mes Contrats RH</Text>
              <FileBadge2 size={18} color={palette.primary} />
            </View>
            {myContracts.length === 0 ? (
              <Text style={{ color: palette.mutedFg, fontSize: 12 }}>
                Aucun contrat RH enregistré pour ce profil.
              </Text>
            ) : (
              myContracts.map((c) => (
                <View key={c.id} style={[styles.metricLine, { borderBottomColor: palette.border }]}>
                  <View>
                    <Text style={{ color: palette.fg, fontWeight: '700', fontSize: 13 }}>
                      {c.reference} · {c.contractType}
                    </Text>
                    <Text style={{ color: palette.mutedFg, fontSize: 11 }}>
                      Début {c.startDate} {c.endDate ? `→ Fin ${c.endDate}` : ''}
                      {c.publicEquivalentGrade ? ` · Grade ${c.publicEquivalentGrade}` : ''}
                    </Text>
                  </View>
                  <Text style={{ color: palette.highlight, fontWeight: '700', fontSize: 11 }}>
                    {c.status}
                  </Text>
                </View>
              ))
            )}
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.title, { color: palette.fg }]}>Matériel de Service Attribué</Text>
              <Laptop size={18} color={palette.highlight} />
            </View>
            {myAssets.length === 0 ? (
              <Text style={{ color: palette.mutedFg, fontSize: 12 }}>
                Aucun matériel de service (PC, téléphone, badge, moto) attribué.
              </Text>
            ) : (
              myAssets.map((a) => (
                <View key={a.id} style={[styles.metricLine, { borderBottomColor: palette.border }]}>
                  <View>
                    <Text style={{ color: palette.fg, fontWeight: '700', fontSize: 13 }}>
                      {a.assetCode} · {a.name}
                    </Text>
                    <Text style={{ color: palette.mutedFg, fontSize: 11 }}>
                      {a.category} · État {a.condition}
                    </Text>
                  </View>
                  <Text style={{ color: palette.primary, fontWeight: '700', fontSize: 11 }}>
                    {a.status}
                  </Text>
                </View>
              ))
            )}
          </View>
        </>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32, gap: 12 },
  segmented: { flexDirection: 'row', borderWidth: 1, borderRadius: 12, padding: 4, gap: 4 },
  segBtn: { flex: 1, minHeight: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segText: { fontSize: 12, fontWeight: '700' },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 17, fontWeight: '800' },
  subtitle: { fontSize: 12, lineHeight: 17 },
  addBtn: { paddingHorizontal: 14, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  card: { borderWidth: 1, borderRadius: 16, padding: 15, gap: 8 },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 4 },
  chip: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 9, fontSize: 13 },
  submitBtn: { marginTop: 10, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  decideBtn: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  metricLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
});
