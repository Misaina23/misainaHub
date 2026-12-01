import React, { useState } from 'react';
import {
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Bell, CalendarClock, CheckCheck, ExternalLink, Plus, Video } from 'lucide-react-native';
import type { MobilePalette } from '../theme';
import type { MobileErpState } from '../types/mobile';

interface MeetingsAndNotifsScreenProps {
  palette: MobilePalette;
  erpState: MobileErpState;
  activeMemberId: string;
  onCreateMeeting: (payload: Record<string, unknown>) => Promise<void>;
  onRsvpMeeting: (meetingId: string, response: 'Présent' | 'En ligne' | 'Excusé') => Promise<void>;
  onMarkNotifRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
}

export const MeetingsAndNotifsScreen: React.FC<MeetingsAndNotifsScreenProps> = ({
  palette,
  erpState,
  activeMemberId,
  onCreateMeeting,
  onRsvpMeeting,
  onMarkNotifRead,
  onMarkAllRead,
}) => {
  const [subTab, setSubTab] = useState<'meetings' | 'notifications'>('meetings');
  const [showNewMeeting, setShowNewMeeting] = useState(false);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('09:30');
  const [mode, setMode] = useState<'Présentiel' | 'Visioconférence' | 'Hybride'>('Hybride');
  const [locationOrLink, setLocationOrLink] = useState('Salle Réunion / Visio MisainaHUB');
  const [agenda, setAgenda] = useState('');
  const [busy, setBusy] = useState(false);

  const meetings = erpState.meetings || [];
  const notifications = (erpState.notifications || []).filter(
    (n) => !n.recipientMemberId || n.recipientMemberId === activeMemberId
  );

  const handleAddMeeting = async () => {
    if (!title.trim() || !date.trim() || busy) return;
    setBusy(true);
    try {
      await onCreateMeeting({
        title: title.trim(),
        category:
          erpState.structureType === 'ONG'
            ? 'Terrain MEAL'
            : erpState.structureType === 'Établissement public'
              ? 'Service Public'
              : 'Équipe RH',
        date: date.trim(),
        startTime,
        mode,
        locationOrLink: locationOrLink.trim(),
        agenda: agenda.trim(),
      });
      setTitle('');
      setAgenda('');
      setShowNewMeeting(false);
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
        <TouchableOpacity
          onPress={() => setSubTab('meetings')}
          style={[styles.segBtn, subTab === 'meetings' && { backgroundColor: palette.card }]}
        >
          <CalendarClock
            size={15}
            color={subTab === 'meetings' ? palette.primary : palette.mutedFg}
          />
          <Text
            style={[
              styles.segText,
              { color: subTab === 'meetings' ? palette.fg : palette.mutedFg },
            ]}
          >
            Réunions ({meetings.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setSubTab('notifications')}
          style={[styles.segBtn, subTab === 'notifications' && { backgroundColor: palette.card }]}
        >
          <Bell
            size={15}
            color={subTab === 'notifications' ? palette.primary : palette.mutedFg}
          />
          <Text
            style={[
              styles.segText,
              { color: subTab === 'notifications' ? palette.fg : palette.mutedFg },
            ]}
          >
            Notifications ({notifications.length})
          </Text>
        </TouchableOpacity>
      </View>

      {subTab === 'meetings' ? (
        <>
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: palette.fg }]}>Espace Réunions &amp; Convocations</Text>
              <Text style={[styles.subtitle, { color: palette.mutedFg }]}>
                Confirmez votre présence, rejoignez la visioconférence ou planifiez un point d’équipe.
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setShowNewMeeting((v) => !v)}
              style={[styles.addBtn, { backgroundColor: palette.primary }]}
            >
              <Plus size={15} color={palette.primaryFg} />
              <Text style={{ color: palette.primaryFg, fontSize: 12, fontWeight: '700' }}>
                Créer
              </Text>
            </TouchableOpacity>
          </View>

          {showNewMeeting && (
            <View
              style={[
                styles.card,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.label, { color: palette.fg }]}>Objet de la réunion</Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="ex: Point hebdomadaire RH & Terrain"
                placeholderTextColor={palette.mutedFg}
                style={[styles.input, { borderColor: palette.border, color: palette.fg, backgroundColor: palette.bg }]}
              />

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: palette.fg }]}>Date</Text>
                  <TextInput
                    value={date}
                    onChangeText={setDate}
                    style={[styles.input, { borderColor: palette.border, color: palette.fg, backgroundColor: palette.bg }]}
                  />
                </View>
                <View style={{ width: 96 }}>
                  <Text style={[styles.label, { color: palette.fg }]}>Heure</Text>
                  <TextInput
                    value={startTime}
                    onChangeText={setStartTime}
                    style={[styles.input, { borderColor: palette.border, color: palette.fg, backgroundColor: palette.bg }]}
                  />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
                {(['Présentiel', 'Visioconférence', 'Hybride'] as const).map((m) => (
                  <TouchableOpacity
                    key={m}
                    onPress={() => setMode(m)}
                    style={[
                      styles.chip,
                      {
                        flex: 1,
                        borderColor: mode === m ? palette.primary : palette.border,
                        backgroundColor: mode === m ? `${palette.primary}15` : palette.bg,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '700',
                        textAlign: 'center',
                        color: mode === m ? palette.primary : palette.mutedFg,
                      }}
                    >
                      {m}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[styles.label, { color: palette.fg, marginTop: 6 }]}>Salle ou Lien Visio</Text>
              <TextInput
                value={locationOrLink}
                onChangeText={setLocationOrLink}
                style={[styles.input, { borderColor: palette.border, color: palette.fg, backgroundColor: palette.bg }]}
              />

              <Text style={[styles.label, { color: palette.fg, marginTop: 6 }]}>Ordre du jour</Text>
              <TextInput
                value={agenda}
                onChangeText={setAgenda}
                multiline
                placeholder="Points à aborder..."
                placeholderTextColor={palette.mutedFg}
                style={[styles.input, { height: 64, borderColor: palette.border, color: palette.fg, backgroundColor: palette.bg }]}
              />

              <TouchableOpacity
                onPress={() => void handleAddMeeting()}
                disabled={busy}
                style={[styles.submitBtn, { backgroundColor: palette.highlight }]}
              >
                <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>
                  Envoyer les convocations
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {meetings.length === 0 ? (
            <View
              style={[
                styles.card,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Video size={20} color={palette.mutedFg} />
              <Text style={{ color: palette.mutedFg, fontSize: 13 }}>
                Aucune réunion planifiée pour le moment.
              </Text>
            </View>
          ) : (
            meetings.map((mtg) => {
              const myRsvp = mtg.rsvps.find((r) => r.memberId === activeMemberId)?.response;
              const isLink = mtg.locationOrLink.startsWith('http');
              return (
                <View
                  key={mtg.id}
                  style={[
                    styles.card,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <View style={styles.headerRow}>
                    <Text style={{ color: palette.primary, fontSize: 11, fontWeight: '800' }}>
                      {mtg.reference} · {mtg.category}
                    </Text>
                    <Text style={{ color: palette.highlight, fontSize: 11, fontWeight: '700' }}>
                      {mtg.date} {mtg.startTime}
                    </Text>
                  </View>
                  <Text style={{ color: palette.fg, fontSize: 15, fontWeight: '800' }}>
                    {mtg.title}
                  </Text>
                  <Text style={{ color: palette.mutedFg, fontSize: 12 }}>
                    {mtg.mode} · {mtg.locationOrLink} · Org: {mtg.organizerName}
                  </Text>
                  <Text style={{ color: palette.fg, fontSize: 12 }}>{mtg.agenda}</Text>

                  {isLink && (
                    <TouchableOpacity
                      onPress={() => void Linking.openURL(mtg.locationOrLink)}
                      style={[styles.linkBtn, { borderColor: palette.primary }]}
                    >
                      <ExternalLink size={14} color={palette.primary} />
                      <Text style={{ color: palette.primary, fontWeight: '700', fontSize: 12 }}>
                        Rejoindre la visio
                      </Text>
                    </TouchableOpacity>
                  )}

                  <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
                    {(['Présent', 'En ligne', 'Excusé'] as const).map((resp) => (
                      <TouchableOpacity
                        key={resp}
                        onPress={() => void onRsvpMeeting(mtg.id, resp)}
                        style={[
                          styles.chip,
                          {
                            flex: 1,
                            borderColor: myRsvp === resp ? palette.highlight : palette.border,
                            backgroundColor: myRsvp === resp ? `${palette.highlight}18` : palette.bg,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: '700',
                            textAlign: 'center',
                            color: myRsvp === resp ? palette.highlight : palette.mutedFg,
                          }}
                        >
                          {resp}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              );
            })
          )}
        </>
      ) : (
        <>
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: palette.fg, flex: 1 }]}>Notifications Employé</Text>
            <TouchableOpacity
              onPress={() => void onMarkAllRead()}
              style={[styles.chip, { borderColor: palette.border, flexDirection: 'row', gap: 6, alignItems: 'center' }]}
            >
              <CheckCheck size={14} color={palette.highlight} />
              <Text style={{ color: palette.fg, fontSize: 11, fontWeight: '700' }}>Tout lire</Text>
            </TouchableOpacity>
          </View>

          {notifications.length === 0 ? (
            <View
              style={[
                styles.card,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Text style={{ color: palette.mutedFg, fontSize: 13 }}>
                Aucune notification pour le moment.
              </Text>
            </View>
          ) : (
            notifications.map((n) => {
              const isRead = n.readByMemberIds.includes(activeMemberId);
              return (
                <TouchableOpacity
                  key={n.id}
                  onPress={() => void onMarkNotifRead(n.id)}
                  style={[
                    styles.card,
                    {
                      backgroundColor: isRead ? palette.card : `${palette.primary}08`,
                      borderColor: isRead ? palette.border : palette.primary,
                    },
                  ]}
                >
                  <View style={styles.headerRow}>
                    <Text style={{ color: palette.fg, fontWeight: '800', fontSize: 13, flex: 1 }}>
                      {n.title}
                    </Text>
                    <Text style={{ color: palette.mutedFg, fontSize: 10 }}>{n.createdAt}</Text>
                  </View>
                  <Text style={{ color: palette.mutedFg, fontSize: 12, lineHeight: 17 }}>
                    {n.body}
                  </Text>
                </TouchableOpacity>
              );
            })
          )}
        </>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32, gap: 12 },
  segmented: { flexDirection: 'row', borderWidth: 1, borderRadius: 12, padding: 4, gap: 4 },
  segBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  segText: { fontSize: 12, fontWeight: '700' },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { fontSize: 17, fontWeight: '800' },
  subtitle: { fontSize: 12, lineHeight: 17 },
  addBtn: {
    paddingHorizontal: 14,
    height: 40,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  card: { borderWidth: 1, borderRadius: 16, padding: 15, gap: 8 },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 4 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 9, fontSize: 13 },
  chip: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  submitBtn: { marginTop: 8, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  linkBtn: {
    borderWidth: 1,
    borderRadius: 10,
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
});
