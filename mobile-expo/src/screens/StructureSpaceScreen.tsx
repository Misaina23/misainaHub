import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Briefcase, Building2, Compass, Globe2, Landmark } from 'lucide-react-native';
import { formatMga, type MobilePalette } from '../theme';
import type { MobileErpState } from '../types/mobile';

interface StructureSpaceScreenProps {
  palette: MobilePalette;
  erpState: MobileErpState;
  activeRoleId: string;
}

type PortalLens = 'auto' | 'ong' | 'public' | 'entreprise' | 'client';

export const StructureSpaceScreen: React.FC<StructureSpaceScreenProps> = ({
  palette,
  erpState,
  activeRoleId,
}) => {
  const [lens, setLens] = useState<PortalLens>(
    activeRoleId === 'role-client' ? 'client' : 'auto'
  );

  const effectivePortal =
    lens !== 'auto'
      ? lens
      : activeRoleId === 'role-client'
        ? 'client'
        : erpState.structureType === 'ONG' || erpState.structureType === 'Association'
          ? 'ong'
          : erpState.structureType === 'Établissement public'
            ? 'public'
            : 'entreprise';

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View
        style={[
          styles.card,
          { backgroundColor: palette.card, borderColor: palette.border },
        ]}
      >
        <Text style={[styles.kicker, { color: palette.primary }]}>
          ESPACE ADAPTATIF · {erpState.structureType.toUpperCase()}
        </Text>
        <Text style={[styles.title, { color: palette.fg }]}>
          Espace Métier Mobile ({erpState.name})
        </Text>
        <Text style={[styles.subtitle, { color: palette.mutedFg }]}>
          Contrairement à la plateforme Web complète (Comptabilité PCG, Big Data IA, Stocks), l’APK adapte cet espace au quotidien du personnel ou du client.
        </Text>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {(
              [
                { key: 'auto', label: 'Auto (Structure)' },
                { key: 'entreprise', label: 'Entreprise' },
                { key: 'ong', label: 'ONG / Terrain' },
                { key: 'public', label: 'Secteur Public' },
                { key: 'client', label: 'Espace Client' },
              ] as const
            ).map((opt) => (
              <TouchableOpacity
                key={opt.key}
                onPress={() => setLens(opt.key)}
                style={[
                  styles.chip,
                  {
                    borderColor: lens === opt.key ? palette.primary : palette.border,
                    backgroundColor: lens === opt.key ? `${palette.primary}15` : palette.bg,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: '700',
                    color: lens === opt.key ? palette.primary : palette.mutedFg,
                  }}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      </View>

      {effectivePortal === 'ong' && (
        <View
          style={[
            styles.card,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <View style={styles.rowHeader}>
            <Globe2 size={18} color={palette.highlight} />
            <Text style={[styles.title, { color: palette.fg }]}>
              Espace Terrain ONG &amp; Missions MEAL
            </Text>
          </View>
          <Text style={[styles.subtitle, { color: palette.mutedFg }]}>
            {(erpState.mealProjects || []).length} projet(s) actif(s) · {erpState.trainings.length} formation(s) · Ordres de mission &amp; feuilles de présence terrain.
          </Text>
          {(erpState.mealProjects || []).slice(0, 4).map((p) => (
            <View key={p.id} style={[styles.itemRow, { borderBottomColor: palette.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: palette.fg, fontWeight: '700', fontSize: 13 }}>
                  {p.code} · {p.title}
                </Text>
                <Text style={{ color: palette.mutedFg, fontSize: 11 }}>Zone : {p.zone}</Text>
              </View>
              <Text style={{ color: palette.highlight, fontSize: 11, fontWeight: '700' }}>
                {p.status}
              </Text>
            </View>
          ))}
        </View>
      )}

      {effectivePortal === 'public' && (
        <View
          style={[
            styles.card,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <View style={styles.rowHeader}>
            <Landmark size={18} color={palette.primary} />
            <Text style={[styles.title, { color: palette.fg }]}>
              Espace Agent Établissement Public
            </Text>
          </View>
          <Text style={[styles.subtitle, { color: palette.mutedFg }]}>
            Suivi du statut Fonctionnaire / ECD-EFA, arrêtés &amp; actes visés, registre de présence et ordres de mission officiels.
          </Text>
          {(erpState.hrContracts || []).slice(0, 4).map((c) => (
            <View key={c.id} style={[styles.itemRow, { borderBottomColor: palette.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: palette.fg, fontWeight: '700', fontSize: 13 }}>
                  {c.employeeName} · {c.contractType}
                </Text>
                <Text style={{ color: palette.mutedFg, fontSize: 11 }}>
                  {c.publicEquivalentGrade || c.reference}
                </Text>
              </View>
              <Text style={{ color: palette.primary, fontSize: 11, fontWeight: '700' }}>
                {c.status}
              </Text>
            </View>
          ))}
        </View>
      )}

      {effectivePortal === 'entreprise' && (
        <View
          style={[
            styles.card,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <View style={styles.rowHeader}>
            <Building2 size={18} color={palette.primary} />
            <Text style={[styles.title, { color: palette.fg }]}>
              Espace Employé Entreprise (PME / Startup)
            </Text>
          </View>
          <Text style={[styles.subtitle, { color: palette.mutedFg }]}>
            Accès rapide vie salariée : pointage badge/QR, demande de congé, fiche de paie CNaPS/OSTIE/IRSA et échanges internes.
          </Text>
          <View style={[styles.itemRow, { borderBottomColor: palette.border }]}>
            <Text style={{ color: palette.mutedFg, fontSize: 12 }}>Effectif actif</Text>
            <Text style={{ color: palette.fg, fontWeight: '800', fontSize: 13 }}>
              {erpState.employees.length} collaborateur(s)
            </Text>
          </View>
          <View style={[styles.itemRow, { borderBottomColor: palette.border }]}>
            <Text style={{ color: palette.mutedFg, fontSize: 12 }}>Formations internes</Text>
            <Text style={{ color: palette.fg, fontWeight: '800', fontSize: 13 }}>
              {erpState.trainings.length} session(s)
            </Text>
          </View>
        </View>
      )}

      {effectivePortal === 'client' && (
        <View
          style={[
            styles.card,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <View style={styles.rowHeader}>
            <Briefcase size={18} color={palette.highlight} />
            <Text style={[styles.title, { color: palette.fg }]}>
              Espace Client &amp; Partenaire Externe
            </Text>
          </View>
          <Text style={[styles.subtitle, { color: palette.mutedFg }]}>
            Suivi simplifié de vos factures Ariary, documents transmis à viser et rendez-vous de suivi avec l’équipe {erpState.name}.
          </Text>
          {erpState.invoices.slice(0, 5).map((inv) => (
            <View key={inv.id} style={[styles.itemRow, { borderBottomColor: palette.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: palette.fg, fontWeight: '700', fontSize: 13 }}>
                  {inv.invoiceNumber} · {inv.clientName}
                </Text>
                <Text style={{ color: palette.mutedFg, fontSize: 11 }}>Émise le {inv.issuedAt}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ color: palette.fg, fontWeight: '800', fontSize: 12 }}>
                  {formatMga(inv.totalTtcMga)}
                </Text>
                <Text
                  style={{
                    fontSize: 10,
                    fontWeight: '700',
                    color: inv.status === 'paid' ? palette.highlight : palette.primary,
                  }}
                >
                  {inv.status}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}

      <View
        style={[
          styles.card,
          { backgroundColor: palette.muted, borderColor: palette.border },
        ]}
      >
        <View style={styles.rowHeader}>
          <Compass size={16} color={palette.mutedFg} />
          <Text style={{ color: palette.fg, fontWeight: '700', fontSize: 13 }}>
            Rappel d’architecture Plateforme vs APK
          </Text>
        </View>
        <Text style={{ color: palette.mutedFg, fontSize: 12, lineHeight: 18 }}>
          • La plateforme Web gère l’administration complète (comptabilité PCG 2005, stocks multi-entrepôts, Big Data IA, création paie &amp; RBAC).{'\n'}
          • Cette APK Expo allège le quotidien de chaque employé, du garde de sécurité et des partenaires/clients en mobilité.
        </Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32, gap: 12 },
  card: { borderWidth: 1, borderRadius: 16, padding: 15, gap: 8 },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  rowHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 16, fontWeight: '800' },
  subtitle: { fontSize: 12, lineHeight: 17 },
  chip: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
});
