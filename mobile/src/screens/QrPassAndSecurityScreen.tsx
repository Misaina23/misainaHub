import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import QRCode from 'react-native-qrcode-svg';
import { RefreshCw, ScanLine, ShieldCheck, UserCheck } from 'lucide-react-native';
import type { MobilePalette } from '../theme';
import type { MobileErpState, QrPassPayload } from '../types/mobile';

interface QrPassAndSecurityScreenProps {
  palette: MobilePalette;
  erpState: MobileErpState;
  activeMemberName: string;
  isSecurityUser: boolean;
  qrPass: QrPassPayload | null;
  onRefreshQrPass: () => Promise<void>;
  onScanAttendance: (payload: {
    badgeOrMatricule?: string;
    qrPayload?: string;
    eventType?: 'entry' | 'exit';
  }) => Promise<void>;
}

export const QrPassAndSecurityScreen: React.FC<QrPassAndSecurityScreenProps> = ({
  palette,
  erpState,
  activeMemberName,
  isSecurityUser,
  qrPass,
  onRefreshQrPass,
  onScanAttendance,
}) => {
  const [subMode, setSubMode] = useState<'employee_qr' | 'security_scan'>(
    isSecurityUser ? 'security_scan' : 'employee_qr'
  );
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraOpen, setCameraOpen] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [eventType, setEventType] = useState<'auto' | 'entry' | 'exit'>('auto');
  const [scanningBusy, setScanningBusy] = useState(false);
  const [lastFeedback, setLastFeedback] = useState<string | null>(null);

  useEffect(() => {
    void onRefreshQrPass();
  }, []);

  const handleSubmitScan = async (rawValue: string) => {
    const clean = rawValue.trim();
    if (!clean || scanningBusy) return;
    setScanningBusy(true);
    setCameraOpen(false);
    try {
      await onScanAttendance({
        qrPayload: clean.startsWith('MHQR:') ? clean : undefined,
        badgeOrMatricule: clean,
        eventType: eventType === 'auto' ? undefined : eventType,
      });
      setLastFeedback(`Pointage validé pour "${clean}"`);
      setManualInput('');
    } catch (err) {
      setLastFeedback(err instanceof Error ? err.message : 'Échec du scan.');
    } finally {
      setScanningBusy(false);
    }
  };

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayEvents = (erpState.attendanceEvents || []).filter((e) => e.date === todayStr);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* Mode selector between Employee QR Pass ("Oubli de Badge") & Security Scanner */}
      <View
        style={[
          styles.segmented,
          { backgroundColor: palette.muted, borderColor: palette.border },
        ]}
      >
        <TouchableOpacity
          onPress={() => setSubMode('employee_qr')}
          style={[
            styles.segBtn,
            subMode === 'employee_qr' && { backgroundColor: palette.card },
          ]}
        >
          <UserCheck
            size={15}
            color={subMode === 'employee_qr' ? palette.primary : palette.mutedFg}
          />
          <Text
            style={[
              styles.segText,
              { color: subMode === 'employee_qr' ? palette.fg : palette.mutedFg },
            ]}
          >
            Mon QR Pass (Oubli badge)
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setSubMode('security_scan')}
          style={[
            styles.segBtn,
            subMode === 'security_scan' && { backgroundColor: palette.card },
          ]}
        >
          <ShieldCheck
            size={15}
            color={subMode === 'security_scan' ? palette.highlight : palette.mutedFg}
          />
          <Text
            style={[
              styles.segText,
              { color: subMode === 'security_scan' ? palette.fg : palette.mutedFg },
            ]}
          >
            Poste Sécurité (Scan)
          </Text>
        </TouchableOpacity>
      </View>

      {subMode === 'employee_qr' ? (
        <View
          style={[
            styles.card,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.kicker, { color: palette.primary }]}>
            BADGE NUMÉRIQUE DE SECOURS · VALIDE AUJOURD’HUI
          </Text>
          <Text style={[styles.title, { color: palette.fg }]}>
            {qrPass?.fullName || activeMemberName}
          </Text>
          <Text style={[styles.subtitle, { color: palette.mutedFg }]}>
            {qrPass?.matricule || 'Collaborateur'} · {qrPass?.department || erpState.name}
          </Text>

          <View style={styles.qrFrame}>
            {qrPass?.qrPayload ? (
              <QRCode
                value={qrPass.qrPayload}
                size={210}
                color="#24180f"
                backgroundColor="#ffffff"
              />
            ) : (
              <ActivityIndicator color={palette.primary} />
            )}
          </View>

          <Text style={[styles.helper, { color: palette.mutedFg }]}>
            Badge oublié ? Présentez ce QR Code à l’agent de sécurité à l’entrée pour valider votre arrivée ou sortie.
          </Text>

          <TouchableOpacity
            onPress={() => void onRefreshQrPass()}
            style={[styles.secondaryBtn, { borderColor: palette.border }]}
          >
            <RefreshCw size={15} color={palette.primary} />
            <Text style={[styles.secondaryBtnText, { color: palette.fg }]}>
              Actualiser le QR Pass ({qrPass?.validDate || todayStr})
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View
          style={[
            styles.card,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.kicker, { color: palette.highlight }]}>
            ESPACE SPÉCIAL SÉCURITÉ / ACCUEIL
          </Text>
          <Text style={[styles.title, { color: palette.fg }]}>
            Scanner un Badge ou QR Pass
          </Text>
          <Text style={[styles.subtitle, { color: palette.mutedFg }]}>
            Scannez le QR Code du téléphone (cas d’oubli badge) ou saisissez le matricule physique (ex: MH-001).
          </Text>

          {/* Entry / Exit Mode */}
          <View style={styles.typeRow}>
            {(['auto', 'entry', 'exit'] as const).map((t) => (
              <TouchableOpacity
                key={t}
                onPress={() => setEventType(t)}
                style={[
                  styles.typeChip,
                  {
                    borderColor: eventType === t ? palette.primary : palette.border,
                    backgroundColor: eventType === t ? `${palette.primary}15` : palette.bg,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: eventType === t ? palette.primary : palette.mutedFg,
                  }}
                >
                  {t === 'auto' ? 'Auto (E/S)' : t === 'entry' ? 'Entrée' : 'Sortie'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {cameraOpen ? (
            <View style={styles.cameraBox}>
              {permission?.granted ? (
                <CameraView
                  style={styles.camera}
                  barcodeScannerSettings={{
                    barcodeTypes: ['qr', 'code128', 'code39', 'ean13'],
                  }}
                  onBarcodeScanned={({ data }) => {
                    if (data && !scanningBusy) {
                      void handleSubmitScan(data);
                    }
                  }}
                />
              ) : (
                <View style={styles.camPermBox}>
                  <Text style={{ color: palette.fg, fontSize: 13, marginBottom: 10 }}>
                    Autorisez la caméra pour scanner les QR Codes employés.
                  </Text>
                  <TouchableOpacity
                    onPress={() => void requestPermission()}
                    style={[styles.primaryBtn, { backgroundColor: palette.primary, paddingHorizontal: 16 }]}
                  >
                    <Text style={{ color: palette.primaryFg, fontWeight: '700', fontSize: 13 }}>
                      Activer la caméra
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
              <TouchableOpacity
                onPress={() => setCameraOpen(false)}
                style={[styles.closeCamBtn, { backgroundColor: palette.fg }]}
              >
                <Text style={{ color: palette.bg, fontSize: 12, fontWeight: '700' }}>
                  Fermer la caméra
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              onPress={() => {
                if (!permission?.granted) {
                  void requestPermission();
                }
                setCameraOpen(true);
              }}
              style={[styles.primaryBtn, { backgroundColor: palette.highlight }]}
            >
              <ScanLine size={18} color="#ffffff" />
              <Text style={styles.primaryBtnText}>Ouvrir le Scanner Caméra QR / Badge</Text>
            </TouchableOpacity>
          )}

          {/* Manual fallback */}
          <View style={styles.manualRow}>
            <TextInput
              value={manualInput}
              onChangeText={setManualInput}
              placeholder="Matricule (MH-001) ou code MHQR..."
              placeholderTextColor={palette.mutedFg}
              style={[
                styles.manualInput,
                {
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                  color: palette.fg,
                },
              ]}
            />
            <TouchableOpacity
              onPress={() => void handleSubmitScan(manualInput)}
              disabled={scanningBusy || !manualInput.trim()}
              style={[
                styles.manualBtn,
                { backgroundColor: palette.primary, opacity: manualInput.trim() ? 1 : 0.5 },
              ]}
            >
              <Text style={{ color: palette.primaryFg, fontWeight: '700', fontSize: 13 }}>
                Valider
              </Text>
            </TouchableOpacity>
          </View>

          {lastFeedback && (
            <View style={[styles.feedbackBox, { backgroundColor: palette.muted }]}>
              <Text style={{ color: palette.fg, fontSize: 12, fontWeight: '600' }}>
                {lastFeedback}
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Today's Passages Log */}
      <View
        style={[
          styles.card,
          { backgroundColor: palette.card, borderColor: palette.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: palette.fg }]}>
          Passages enregistrés aujourd’hui ({todayEvents.length})
        </Text>
        {todayEvents.length === 0 ? (
          <Text style={[styles.helper, { color: palette.mutedFg, textAlign: 'left' }]}>
            Aucun passage enregistré ce jour.
          </Text>
        ) : (
          todayEvents.slice(0, 8).map((ev) => (
            <View
              key={ev.id}
              style={[styles.eventRow, { borderBottomColor: palette.border }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: palette.fg, fontWeight: '700', fontSize: 13 }}>
                  {ev.employeeName} · {ev.employeeMatricule}
                </Text>
                <Text style={{ color: palette.mutedFg, fontSize: 11 }}>
                  {ev.source} · Contrôlé par {ev.recordedBy}
                </Text>
              </View>
              <Text
                style={{
                  fontWeight: '800',
                  fontSize: 12,
                  color: ev.eventType === 'entry' ? palette.highlight : palette.primary,
                }}
              >
                {ev.eventType === 'entry' ? 'ENTRÉE' : 'SORTIE'} {ev.time}
              </Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32, gap: 14 },
  segmented: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  segText: { fontSize: 12, fontWeight: '700' },
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  title: { fontSize: 19, fontWeight: '800' },
  subtitle: { fontSize: 13 },
  qrFrame: {
    alignSelf: 'center',
    backgroundColor: '#ffffff',
    padding: 18,
    borderRadius: 16,
    marginVertical: 10,
  },
  helper: { fontSize: 12, lineHeight: 18, textAlign: 'center' },
  secondaryBtn: {
    marginTop: 6,
    borderWidth: 1,
    borderRadius: 12,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryBtnText: { fontSize: 13, fontWeight: '700' },
  typeRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  typeChip: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    marginTop: 8,
    height: 48,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: { color: '#ffffff', fontWeight: '700', fontSize: 13 },
  cameraBox: { marginTop: 8, borderRadius: 14, overflow: 'hidden' },
  camera: { width: '100%', height: 240 },
  camPermBox: { padding: 20, alignItems: 'center' },
  closeCamBtn: { paddingVertical: 10, alignItems: 'center' },
  manualRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  manualInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 13,
  },
  manualBtn: {
    borderRadius: 10,
    paddingHorizontal: 16,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedbackBox: { borderRadius: 10, padding: 10, marginTop: 6 },
  sectionTitle: { fontSize: 15, fontWeight: '800', marginBottom: 4 },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
});
