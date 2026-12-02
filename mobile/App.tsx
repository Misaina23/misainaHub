import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import {
  CalendarDays,
  CircleUserRound,
  FileText,
  LogOut,
  Moon,
  Sun,
} from 'lucide-react-native';
import { PALETTES, type ThemeMode } from './src/theme';
import {
  getStoredApiUrl,
  getStoredToken,
  mobileApi,
  saveApiUrl,
  saveToken,
} from './src/api/client';
import type { MobileErpState } from './src/types/mobile';
import { MhubSplashAnimation } from './src/components/MhubSplashAnimation';
import { MhubLogoMark } from './src/components/MhubLogoHeader';
import { LoginScreen } from './src/screens/LoginScreen';
import { LeavesAndHrScreen } from './src/screens/LeavesAndHrScreen';
import { DocumentsPeerScreen } from './src/screens/DocumentsPeerScreen';
import { ClientPortalScreen } from './src/screens/ClientPortalScreen';

type MobileTab = 'hr' | 'docs' | 'client';

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [showSplash, setShowSplash] = useState(true);
  const [apiUrl, setApiUrl] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [memberId, setMemberId] = useState('');
  const [erpState, setErpState] = useState<MobileErpState | null>(null);
  const [activeTab, setActiveTab] = useState<MobileTab>('hr');
  const [booting, setBooting] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const palette = PALETTES[theme];

  useEffect(() => {
    (async () => {
      const [url, savedToken] = await Promise.all([getStoredApiUrl(), getStoredToken()]);
      setApiUrl(url);
      if (savedToken) {
        try {
          const me = await mobileApi.fetchMe(url, savedToken);
          setToken(savedToken);
          setMemberId(me.memberId);
          setErpState(me.state);
          const member = me.state.members.find((item) => item.id === me.memberId);
          setActiveTab(
            member?.roleId === 'role-client'
              ? 'client'
              : me.state.enabledModules.includes('hr')
                ? 'hr'
                : 'docs'
          );
        } catch {
          await saveToken(null);
        }
      }
      setBooting(false);
    })();
  }, []);

  const handleLogin = async (email: string, password: string) => {
    setAuthError(null);
    if (!apiUrl.trim()) {
      setAuthError('Configurez d’abord l’URL de la passerelle API.');
      return;
    }
    try {
      const res = await mobileApi.login(apiUrl, email, password);
      await saveToken(res.token);
      setToken(res.token);
      setMemberId(res.memberId);
      setErpState(res.state);
      const member = res.state.members.find((item) => item.id === res.memberId);
      setActiveTab(
        member?.roleId === 'role-client'
          ? 'client'
          : res.state.enabledModules.includes('hr')
            ? 'hr'
            : 'docs'
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Identifiants invalides.');
    }
  };

  const handleLogout = async () => {
    await saveToken(null);
    setToken(null);
    setErpState(null);
    setMemberId('');
  };

  const runMutation = async (
    path: string,
    method: 'POST' | 'PATCH',
    body: Record<string, unknown>
  ): Promise<boolean> => {
    if (!token) {
      Alert.alert('MisainaHUB Mobile', 'Votre session a expiré. Reconnectez-vous.');
      return false;
    }
    try {
      const next = await mobileApi.mutate(apiUrl, token, path, method, body);
      setErpState(next);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur API';
      Alert.alert('MisainaHUB Mobile', msg);
      return false;
    }
  };

  const activeMember = erpState?.members.find((m) => m.id === memberId) || erpState?.members[0];
  const activeRole = erpState?.roles.find((r) => r.id === activeMember?.roleId);
  const canApproveLeaves = Boolean(activeRole?.permissions?.conges?.approve);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={[styles.root, { backgroundColor: palette.bg }]}>
        <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />

        <MhubSplashAnimation
          visible={showSplash}
          palette={palette}
          onComplete={() => setShowSplash(false)}
        />

        {booting ? (
          <View style={styles.loaderCenter}>
            <ActivityIndicator color={palette.primary} size="large" />
          </View>
        ) : !token || !erpState ? (
          <LoginScreen
            palette={palette}
            apiUrl={apiUrl}
            onChangeApiUrl={(u) => {
              setApiUrl(u);
              void saveApiUrl(u);
            }}
            onLogin={handleLogin}
            onReplayIntro={() => setShowSplash(true)}
            error={authError}
          />
        ) : (
          <View style={styles.root}>
            {/* Compact Mobile Top App Bar */}
            <View
              style={[
                styles.topBar,
                { backgroundColor: palette.card, borderBottomColor: palette.border },
              ]}
            >
              <MhubLogoMark size={26} palette={palette} />
              <View style={styles.topActions}>
                <TouchableOpacity
                  onPress={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                  style={styles.iconBtn}
                  accessibilityLabel="Thème"
                >
                  {theme === 'dark' ? (
                    <Sun size={19} color={palette.fg} />
                  ) : (
                    <Moon size={19} color={palette.fg} />
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => void handleLogout()}
                  style={styles.iconBtn}
                  accessibilityLabel="Déconnexion"
                >
                  <LogOut size={18} color={palette.danger} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Active Member Strip */}
            <View
              style={[
                styles.memberStrip,
                { backgroundColor: palette.muted, borderBottomColor: palette.border },
              ]}
            >
              <Text style={{ color: palette.fg, fontSize: 12, fontWeight: '700' }} numberOfLines={1}>
                {activeMember?.fullName} · {activeRole?.name}
              </Text>
              <Text style={{ color: palette.mutedFg, fontSize: 11 }}>
                {erpState.name} ({erpState.structureType})
              </Text>
            </View>

            {/* Screen Body */}
            <View style={{ flex: 1 }}>
              {activeTab === 'hr' && erpState.enabledModules.includes('hr') && (
                <LeavesAndHrScreen
                  palette={palette}
                  erpState={erpState}
                  activeMemberId={memberId}
                  activeMemberName={activeMember?.fullName || 'Collaborateur'}
                  canApproveLeaves={canApproveLeaves}
                  onSubmitLeave={(payload) => runMutation('/api/v1/hr/leaves', 'POST', payload)}
                  onDecideLeave={(id, status) =>
                    runMutation(`/api/v1/hr/leaves/${id}`, 'PATCH', { status })
                  }
                />
              )}

              {activeTab === 'hr' && !erpState.enabledModules.includes('hr') && (
                <View style={styles.disabledModule}>
                  <Text style={{ color: palette.fg, fontWeight: '700' }}>Module RH non activé</Text>
                  <Text style={{ color: palette.mutedFg, textAlign: 'center' }}>
                    Contactez l’administrateur de votre espace pour activer le module RH.
                  </Text>
                </View>
              )}

              {activeTab === 'docs' && erpState.enabledModules.includes('documents') && (
                <DocumentsPeerScreen
                  palette={palette}
                  erpState={erpState}
                  activeMemberId={memberId}
                  activeMemberName={activeMember?.fullName || 'Collaborateur'}
                  onPeerShare={(payload) =>
                    runMutation('/api/v1/documents/peer-share', 'POST', payload)
                  }
                  onPeerAck={(docId) =>
                    runMutation(`/api/v1/documents/${docId}/peer-ack`, 'PATCH', {})
                  }
                  onEmployeeSign={(docId) =>
                    runMutation(`/api/v1/documents/${docId}/employee-sign`, 'POST', {})
                  }
                  onSubmitAdminForm={(payload) =>
                    runMutation('/api/v1/documents/admin-request', 'POST', payload)
                  }
                />
              )}

              {activeTab === 'docs' && !erpState.enabledModules.includes('documents') && (
                <View style={styles.disabledModule}>
                  <Text style={{ color: palette.fg, fontWeight: '700' }}>Module Documents non activé</Text>
                  <Text style={{ color: palette.mutedFg, textAlign: 'center' }}>
                    Contactez l’administrateur de votre espace pour activer le module Documents.
                  </Text>
                </View>
              )}

              {activeTab === 'client' && (
                activeRole?.id === 'role-client' &&
                erpState.enabledModules.includes('sales') ? (
                  <ClientPortalScreen
                    palette={palette}
                    erpState={erpState}
                    memberId={memberId}
                    onCreateRequest={(payload) =>
                      runMutation('/api/v1/client/requests', 'POST', payload)
                    }
                    onSubmitPayment={(payload) =>
                      runMutation('/api/v1/client/payment-submissions', 'POST', payload)
                    }
                  />
                ) : (
                  <View style={styles.disabledModule}>
                    <Text style={{ color: palette.fg, fontWeight: '700' }}>
                      Espace client non activé
                    </Text>
                    <Text style={{ color: palette.mutedFg, textAlign: 'center' }}>
                      Demandez à l’organisation d’activer le module Ventes.
                    </Text>
                  </View>
                )
              )}
            </View>

            {/* Fixed Bottom Thumb-Zone Navigation */}
            <View
              style={[
                styles.bottomNav,
                { backgroundColor: palette.card, borderTopColor: palette.border },
              ]}
            >
              {(activeRole?.id === 'role-client'
                ? [{ key: 'client' as const, label: 'Mon espace', icon: CircleUserRound }]
                : [
                    { key: 'hr' as const, label: 'RH & Congés', icon: CalendarDays },
                    { key: 'docs' as const, label: 'Documents', icon: FileText },
                  ]
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.key;
                return (
                  <TouchableOpacity
                    key={tab.key}
                    onPress={() => setActiveTab(tab.key)}
                    style={styles.navItem}
                  >
                    <Icon size={20} color={active ? palette.primary : palette.mutedFg} />
                    <Text
                      style={{
                        fontSize: 10,
                        fontWeight: active ? '800' : '600',
                        color: active ? palette.primary : palette.mutedFg,
                        marginTop: 2,
                      }}
                    >
                      {tab.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  loaderCenter: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topBar: {
    height: 54,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  disabledModule: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  iconBtn: {
    minWidth: 40,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  badgeCount: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeCountText: { color: '#ffffff', fontSize: 9, fontWeight: '800' },
  memberStrip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  bottomNav: {
    height: 62,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  navItem: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
