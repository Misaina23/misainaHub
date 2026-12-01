import React, { useCallback, useEffect, useState } from 'react';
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
  Bell,
  CalendarDays,
  Compass,
  FileText,
  LogOut,
  Moon,
  QrCode,
  ScanLine,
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
import type { MobileErpState, QrPassPayload } from './src/types/mobile';
import { MhubSplashAnimation } from './src/components/MhubSplashAnimation';
import { MhubLogoMark } from './src/components/MhubLogoHeader';
import { LoginScreen } from './src/screens/LoginScreen';
import { QrPassAndSecurityScreen } from './src/screens/QrPassAndSecurityScreen';
import { LeavesAndHrScreen } from './src/screens/LeavesAndHrScreen';
import { DocumentsPeerScreen } from './src/screens/DocumentsPeerScreen';
import { MeetingsAndNotifsScreen } from './src/screens/MeetingsAndNotifsScreen';
import { StructureSpaceScreen } from './src/screens/StructureSpaceScreen';

type MobileTab = 'pass' | 'hr' | 'docs' | 'meetings' | 'space';

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [showSplash, setShowSplash] = useState(true);
  const [apiUrl, setApiUrl] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [memberId, setMemberId] = useState('');
  const [erpState, setErpState] = useState<MobileErpState | null>(null);
  const [qrPass, setQrPass] = useState<QrPassPayload | null>(null);
  const [activeTab, setActiveTab] = useState<MobileTab>('pass');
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
        } catch {
          await saveToken(null);
        }
      }
      setBooting(false);
    })();
  }, []);

  const refreshQrPass = useCallback(async () => {
    if (!token || !apiUrl) return;
    try {
      const pass = await mobileApi.fetchMyQrPass(apiUrl, token);
      setQrPass(pass);
    } catch {
      // ignore
    }
  }, [apiUrl, token]);

  const handleLogin = async (email: string, password: string) => {
    setAuthError(null);
    try {
      const res = await mobileApi.login(apiUrl, email, password);
      await saveToken(res.token);
      setToken(res.token);
      setMemberId(res.memberId);
      setErpState(res.state);
      const role = res.state.roles.find(
        (r) => r.id === res.state.members.find((m) => m.id === res.memberId)?.roleId
      );
      if (role?.id === 'role-client') {
        setActiveTab('space');
      } else {
        setActiveTab('pass');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Identifiants invalides.');
    }
  };

  const handleLogout = async () => {
    await saveToken(null);
    setToken(null);
    setErpState(null);
    setQrPass(null);
    setMemberId('');
  };

  const runMutation = async (
    path: string,
    method: 'POST' | 'PATCH',
    body: Record<string, unknown>
  ) => {
    if (!token) return;
    try {
      const next = await mobileApi.mutate(apiUrl, token, path, method, body);
      setErpState(next);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur API';
      Alert.alert('MisainaHUB Mobile', msg);
      throw err;
    }
  };

  const activeMember = erpState?.members.find((m) => m.id === memberId) || erpState?.members[0];
  const activeRole = erpState?.roles.find((r) => r.id === activeMember?.roleId);
  const isSecurityUser =
    activeRole?.id === 'role-security' ||
    /sécurité|securite|accueil/i.test(activeRole?.name || '');
  const canApproveLeaves = Boolean(activeRole?.permissions?.conges?.approve);

  const unreadNotifsCount = (erpState?.notifications || []).filter(
    (n) =>
      (!n.recipientMemberId || n.recipientMemberId === memberId) &&
      !n.readByMemberIds.includes(memberId)
  ).length;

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
                  onPress={() => setActiveTab('meetings')}
                  style={styles.iconBtn}
                  accessibilityLabel="Notifications"
                >
                  <Bell size={19} color={unreadNotifsCount > 0 ? palette.primary : palette.fg} />
                  {unreadNotifsCount > 0 && (
                    <View style={[styles.badgeCount, { backgroundColor: palette.primary }]}>
                      <Text style={styles.badgeCountText}>{unreadNotifsCount}</Text>
                    </View>
                  )}
                </TouchableOpacity>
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
              {activeTab === 'pass' && (
                <QrPassAndSecurityScreen
                  palette={palette}
                  erpState={erpState}
                  activeMemberName={activeMember?.fullName || 'Collaborateur'}
                  isSecurityUser={isSecurityUser}
                  qrPass={qrPass}
                  onRefreshQrPass={refreshQrPass}
                  onScanAttendance={(payload) =>
                    runMutation('/api/v1/hr/attendance/scan', 'POST', payload)
                  }
                />
              )}

              {activeTab === 'hr' && (
                <LeavesAndHrScreen
                  palette={palette}
                  erpState={erpState}
                  activeMemberName={activeMember?.fullName || 'Collaborateur'}
                  canApproveLeaves={canApproveLeaves}
                  onSubmitLeave={(payload) => runMutation('/api/v1/hr/leaves', 'POST', payload)}
                  onDecideLeave={(id, status) =>
                    runMutation(`/api/v1/hr/leaves/${id}`, 'PATCH', { status })
                  }
                />
              )}

              {activeTab === 'docs' && (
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

              {activeTab === 'meetings' && (
                <MeetingsAndNotifsScreen
                  palette={palette}
                  erpState={erpState}
                  activeMemberId={memberId}
                  onCreateMeeting={(payload) => runMutation('/api/v1/meetings', 'POST', payload)}
                  onRsvpMeeting={(id, response) =>
                    runMutation(`/api/v1/meetings/${id}/rsvp`, 'PATCH', { response })
                  }
                  onMarkNotifRead={(id) =>
                    runMutation(`/api/v1/notifications/${id}/read`, 'PATCH', {})
                  }
                  onMarkAllRead={() => runMutation('/api/v1/notifications/read-all', 'PATCH', {})}
                />
              )}

              {activeTab === 'space' && (
                <StructureSpaceScreen
                  palette={palette}
                  erpState={erpState}
                  activeRoleId={activeRole?.id || 'role-employee'}
                />
              )}
            </View>

            {/* Fixed Bottom Thumb-Zone Navigation */}
            <View
              style={[
                styles.bottomNav,
                { backgroundColor: palette.card, borderTopColor: palette.border },
              ]}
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
