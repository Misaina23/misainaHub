import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type { MobilePalette } from '../theme';
import { MhubLogoMark, DevMisainaMark } from '../components/MhubLogoHeader';

interface LoginScreenProps {
  palette: MobilePalette;
  apiUrl: string;
  onChangeApiUrl: (url: string) => void;
  onLogin: (email: string, password: string) => Promise<void>;
  onReplayIntro: () => void;
  error: string | null;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  palette,
  apiUrl,
  onChangeApiUrl,
  onLogin,
  onReplayIntro,
  error,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showGateway, setShowGateway] = useState(!apiUrl);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!email.trim() || !password) return;
    setSubmitting(true);
    try {
      await onLogin(email.trim(), password);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: palette.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.topRow}>
          <MhubLogoMark size={34} palette={palette} />
          <TouchableOpacity onPress={onReplayIntro} style={styles.introBtn}>
            <Text style={[styles.introBtnText, { color: palette.primary }]}>Rejouer intro</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.heroBlock}>
          <Text style={[styles.kicker, { color: palette.highlight }]}>
            APK EMPLOYÉ · CLIENT · RH · DOCUMENTS
          </Text>
          <Text style={[styles.title, { color: palette.fg }]}>
            Votre quotidien RH &amp; terrain dans la poche.
          </Text>
          <Text style={[styles.subtitle, { color: palette.mutedFg }]}>
            Les collaborateurs accèdent à leurs fonctions RH et documents. Les clients déjà enregistrés par leur organisation disposent d’un espace séparé pour leurs factures et demandes.
          </Text>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          {error ? (
            <View
              style={[
                styles.errorBox,
                { borderColor: palette.danger, backgroundColor: `${palette.danger}14` },
              ]}
            >
              <Text style={[styles.errorText, { color: palette.danger }]}>{error}</Text>
            </View>
          ) : null}

          <Text style={[styles.label, { color: palette.fg }]}>E-mail professionnel</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="ex: rabe@organisation.mg"
            placeholderTextColor={palette.mutedFg}
            style={[
              styles.input,
              {
                backgroundColor: palette.bg,
                borderColor: palette.border,
                color: palette.fg,
              },
            ]}
          />

          <Text style={[styles.label, { color: palette.fg, marginTop: 12 }]}>Mot de passe</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="••••••••"
            placeholderTextColor={palette.mutedFg}
            style={[
              styles.input,
              {
                backgroundColor: palette.bg,
                borderColor: palette.border,
                color: palette.fg,
              },
            ]}
          />

          <TouchableOpacity
            onPress={() => void handleSubmit()}
            disabled={submitting}
            style={[
              styles.submitBtn,
              { backgroundColor: palette.primary, opacity: submitting ? 0.7 : 1 },
            ]}
          >
            {submitting ? (
              <ActivityIndicator color={palette.primaryFg} />
            ) : (
              <Text style={[styles.submitText, { color: palette.primaryFg }]}>
                Accéder à mon espace mobile
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setShowGateway((v) => !v)}
            style={styles.gatewayToggle}
          >
            <Text style={[styles.gatewayToggleText, { color: palette.mutedFg }]}>
              {showGateway ? 'Masquer serveur API' : 'Configurer l’URL Passerelle MisainaHUB'}
            </Text>
          </TouchableOpacity>

          {showGateway && (
            <View style={{ marginTop: 8 }}>
              <Text style={[styles.label, { color: palette.mutedFg, fontSize: 11 }]}>
                URL de l’API de production (HTTPS) ou URL locale pour les tests
              </Text>
              <TextInput
                value={apiUrl}
                onChangeText={onChangeApiUrl}
                autoCapitalize="none"
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.bg,
                    borderColor: palette.border,
                    color: palette.fg,
                    fontSize: 12,
                  },
                ]}
              />
            </View>
          )}
        </View>

        <View
          style={[
            styles.diffBox,
            { backgroundColor: palette.muted, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.diffTitle, { color: palette.fg }]}>
            Plateforme Web vs APK Mobile
          </Text>
          <Text style={[styles.diffText, { color: palette.mutedFg }]}>
            • Plateforme Web : suivi opérationnel des financements et dépenses, stocks, BI &amp; paramétrage RBAC.{'\n'}
            • APK Mobile Expo : espace employé limité aux RH/documents ou espace privé des clients déjà inscrits par l’organisation.
          </Text>
        </View>

        <View style={styles.footer}>
          <DevMisainaMark size={24} palette={palette} />
          <Text style={[styles.footerText, { color: palette.mutedFg }]}>
            MisainaHUB Mobile · Madagascar
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 20, paddingTop: 48, paddingBottom: 40 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  introBtn: { paddingVertical: 8, paddingHorizontal: 10 },
  introBtnText: { fontSize: 12, fontWeight: '700' },
  heroBlock: { marginBottom: 20 },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6, marginBottom: 6 },
  title: { fontSize: 26, fontWeight: '800', lineHeight: 32, marginBottom: 8 },
  subtitle: { fontSize: 14, lineHeight: 20 },
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
    marginBottom: 18,
  },
  errorBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  errorText: { fontSize: 12, fontWeight: '600' },
  label: { fontSize: 12, fontWeight: '600', marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  submitBtn: {
    marginTop: 18,
    borderRadius: 12,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: { fontSize: 14, fontWeight: '700' },
  gatewayToggle: { alignItems: 'center', marginTop: 14, paddingVertical: 6 },
  gatewayToggleText: { fontSize: 12, textDecorationLine: 'underline' },
  diffBox: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginBottom: 20,
  },
  diffTitle: { fontSize: 13, fontWeight: '700', marginBottom: 4 },
  diffText: { fontSize: 12, lineHeight: 18 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  footerText: { fontSize: 12, fontWeight: '600' },
});
