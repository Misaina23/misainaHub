import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Building2, CarFront, CircleDollarSign, Send } from 'lucide-react-native';
import { formatMga, type MobilePalette } from '../theme';
import type { MobileErpState, RentalListing } from '../types/mobile';

type PaymentMethod = 'MVola' | 'Orange Money' | 'Airtel Money' | 'Virement' | 'Espèces';
type RequestType = 'availability' | 'neighboring-room' | 'transport-booking';

interface ClientPortalScreenProps {
  palette: MobilePalette;
  erpState: MobileErpState;
  memberId: string;
  onCreateRequest: (payload: Record<string, unknown>) => Promise<boolean>;
  onSubmitPayment: (payload: Record<string, unknown>) => Promise<boolean>;
}

const PAYMENT_METHODS: PaymentMethod[] = [
  'MVola',
  'Orange Money',
  'Airtel Money',
  'Virement',
  'Espèces',
];

export const ClientPortalScreen: React.FC<ClientPortalScreenProps> = ({
  palette,
  erpState,
  memberId,
  onCreateRequest,
  onSubmitPayment,
}) => {
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('MVola');
  const [paymentReferences, setPaymentReferences] = useState<Record<string, string>>({});
  const [paymentAmounts, setPaymentAmounts] = useState<Record<string, string>>({});
  const [requestMessages, setRequestMessages] = useState<Record<string, string>>({});
  const [requestDates, setRequestDates] = useState<Record<string, string>>({});
  const [requestEndDates, setRequestEndDates] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const listings = erpState.rentalListings || [];
  const leases = (erpState.rentalLeases || []).filter(
    (lease) => lease.tenantMemberId === memberId && lease.status === 'active'
  );
  const invoices = erpState.invoices.filter(
    (invoice) => invoice.clientMemberId === memberId && invoice.status !== 'cancelled'
  );
  const requests = erpState.clientServiceRequests || [];
  const payments = erpState.clientPaymentSubmissions || [];
  const isOwnedListing = (listing: RentalListing) =>
    leases.some((lease) => lease.listingId === listing.id);
  const availableHomes = listings.filter(
    (listing) => listing.type === 'logement' && !isOwnedListing(listing)
  );
  const availableTransport = listings.filter(
    (listing) => listing.type === 'transport' && !isOwnedListing(listing)
  );

  const sendRequest = async (
    key: string,
    type: RequestType,
    listing?: RentalListing,
    defaultMessage = ''
  ) => {
    const message = (requestMessages[key] || defaultMessage).trim();
    if (!message || busyId) return;
    setBusyId(key);
    try {
      const created = await onCreateRequest({
        type,
        listingId: listing?.id,
        message,
        desiredDate: requestDates[key] || undefined,
        desiredEndDate: requestEndDates[key] || undefined,
      });
      if (!created) return;
      setRequestMessages((current) => ({ ...current, [key]: '' }));
      setRequestDates((current) => ({ ...current, [key]: '' }));
      setRequestEndDates((current) => ({ ...current, [key]: '' }));
    } finally {
      setBusyId(null);
    }
  };

  const sendPayment = async (invoiceId: string, outstandingMga: number) => {
    const reference = (paymentReferences[invoiceId] || '').trim();
    const amount = Number(paymentAmounts[invoiceId] || outstandingMga);
    if (!reference || amount <= 0 || busyId) return;
    setBusyId(invoiceId);
    try {
      const submitted = await onSubmitPayment({
        invoiceId,
        amountMga: amount,
        paymentMethod,
        paymentReference: reference,
      });
      if (!submitted) return;
      setPaymentReferences((current) => ({ ...current, [invoiceId]: '' }));
      setPaymentAmounts((current) => ({ ...current, [invoiceId]: '' }));
    } finally {
      setBusyId(null);
    }
  };

  const labelStatus = (status: string) =>
    status === 'pending'
      ? 'En attente de vérification'
      : status === 'accepted'
        ? 'Confirmé'
        : status === 'cancelled'
          ? 'Annulé'
          : 'Refusé';

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <Text style={[styles.kicker, { color: palette.primary }]}>ESPACE CLIENT PRIVÉ</Text>
        <Text style={[styles.title, { color: palette.fg }]}>Mon espace · {erpState.name}</Text>
        <Text style={[styles.subtitle, { color: palette.mutedFg }]}>
          Consultez les offres et vos locations, demandez une disponibilité ou déclarez un paiement. Toute demande doit être confirmée par l’organisation.
        </Text>
      </View>

      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <View style={styles.heading}>
          <Building2 size={18} color={palette.primary} />
          <Text style={[styles.title, { color: palette.fg }]}>Logements disponibles</Text>
        </View>
        {availableHomes.length === 0 ? (
          <Text style={[styles.subtitle, { color: palette.mutedFg }]}>Aucun logement disponible actuellement.</Text>
        ) : availableHomes.map((listing) => (
          <View key={listing.id} style={[styles.listing, { borderBottomColor: palette.border }]}>
            <Text style={[styles.listingTitle, { color: palette.fg }]}>{listing.propertyNumber ? `N° ${listing.propertyNumber} · ` : ''}{listing.title}</Text>
            <Text style={[styles.subtitle, { color: palette.mutedFg }]}>{listing.description}</Text>
            <Text style={[styles.price, { color: palette.primary }]}>{formatMga(listing.priceMga)} / {listing.billingPeriod}</Text>
            <TextInput
              value={requestMessages[listing.id] || ''}
              onChangeText={(text) => setRequestMessages((current) => ({ ...current, [listing.id]: text }))}
              placeholder="Votre question sur la disponibilité"
              placeholderTextColor={palette.mutedFg}
              style={[styles.input, { color: palette.fg, borderColor: palette.border, backgroundColor: palette.bg }]}
            />
            <TouchableOpacity
              disabled={busyId === listing.id}
              onPress={() => void sendRequest(listing.id, 'availability', listing, 'Je souhaite connaître la disponibilité de ce logement.')}
              style={[styles.button, { backgroundColor: palette.primary }]}
            >
              <Send size={15} color="#ffffff" />
              <Text style={styles.buttonText}>Demander la disponibilité</Text>
            </TouchableOpacity>
          </View>
        ))}
        {leases.filter((lease) => listings.find((listing) => listing.id === lease.listingId)?.type === 'logement').map((lease) => {
          const listing = listings.find((item) => item.id === lease.listingId);
          const requestKey = `neighbor-${lease.id}`;
          return (
            <View key={lease.id} style={[styles.listing, { borderBottomColor: palette.border }]}>
              <Text style={[styles.listingTitle, { color: palette.fg }]}>Votre logement : {listing?.title || lease.listingId}</Text>
              <Text style={[styles.subtitle, { color: palette.mutedFg }]}>Location active · {lease.startsAt}{lease.endsAt ? ` → ${lease.endsAt}` : ''}</Text>
              <TouchableOpacity disabled={busyId === requestKey} onPress={() => void sendRequest(requestKey, 'neighboring-room', listing, 'Une chambre voisine est-elle disponible ?')} style={[styles.buttonOutline, { borderColor: palette.border }]}>
                <Text style={{ color: palette.fg, fontWeight: '700', fontSize: 12 }}>Demander si une chambre voisine est libre</Text>
              </TouchableOpacity>
            </View>
          );
        })}
      </View>

      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <View style={styles.heading}>
          <CarFront size={18} color={palette.primary} />
          <Text style={[styles.title, { color: palette.fg }]}>Transport disponible</Text>
        </View>
        {availableTransport.length === 0 ? (
          <Text style={[styles.subtitle, { color: palette.mutedFg }]}>Aucun véhicule disponible actuellement.</Text>
        ) : availableTransport.map((listing) => (
          <View key={listing.id} style={[styles.listing, { borderBottomColor: palette.border }]}>
            <Text style={[styles.listingTitle, { color: palette.fg }]}>{listing.vehicleType || 'Véhicule'} · {listing.title}</Text>
            <Text style={[styles.subtitle, { color: palette.mutedFg }]}>{listing.description}</Text>
            <Text style={[styles.price, { color: palette.primary }]}>{formatMga(listing.priceMga)} / {listing.billingPeriod}{listing.includesDriver ? ' · chauffeur inclus' : ''}</Text>
            <View style={styles.dateFields}>
              <TextInput
                value={requestDates[listing.id] || ''}
                onChangeText={(text) => setRequestDates((current) => ({ ...current, [listing.id]: text }))}
                placeholder="Début AAAA-MM-JJ"
                placeholderTextColor={palette.mutedFg}
                style={[styles.input, styles.dateInput, { color: palette.fg, borderColor: palette.border, backgroundColor: palette.bg }]}
              />
              <TextInput
                value={requestEndDates[listing.id] || ''}
                onChangeText={(text) => setRequestEndDates((current) => ({ ...current, [listing.id]: text }))}
                placeholder="Fin AAAA-MM-JJ"
                placeholderTextColor={palette.mutedFg}
                style={[styles.input, styles.dateInput, { color: palette.fg, borderColor: palette.border, backgroundColor: palette.bg }]}
              />
            </View>
            <TouchableOpacity
              disabled={
                busyId === listing.id ||
                !requestDates[listing.id] ||
                !requestEndDates[listing.id]
              }
              onPress={() => void sendRequest(listing.id, 'transport-booking', listing, 'Je souhaite demander la disponibilité de ce véhicule.')}
              style={[
                styles.button,
                {
                  backgroundColor: palette.primary,
                  opacity:
                    requestDates[listing.id] && requestEndDates[listing.id] ? 1 : 0.55,
                },
              ]}
            >
              <Send size={15} color="#ffffff" />
              <Text style={styles.buttonText}>Demander ce transport</Text>
            </TouchableOpacity>
          </View>
        ))}
      </View>

      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <View style={styles.heading}>
          <CircleDollarSign size={18} color={palette.primary} />
          <Text style={[styles.title, { color: palette.fg }]}>Mes factures et paiements</Text>
        </View>
        {invoices.length === 0 ? (
          <Text style={[styles.subtitle, { color: palette.mutedFg }]}>Aucune facture n’est encore liée à votre compte client.</Text>
        ) : invoices.map((invoice) => {
          const paid = invoice.amountPaidMga ?? (invoice.status === 'paid' ? invoice.totalTtcMga : 0);
          const outstanding = Math.max(0, invoice.totalTtcMga - paid);
          const pending = payments.some((payment) => payment.invoiceId === invoice.id && payment.status === 'pending');
          return (
            <View key={invoice.id} style={[styles.listing, { borderBottomColor: palette.border }]}>
              <Text style={[styles.listingTitle, { color: palette.fg }]}>{invoice.invoiceNumber} · {formatMga(invoice.totalTtcMga)}</Text>
              <Text style={[styles.subtitle, { color: palette.mutedFg }]}>Émise le {invoice.issuedAt} · {outstanding ? `Solde ${formatMga(outstanding)}` : 'Réglée'}</Text>
              {outstanding > 0 && !pending && (
                <>
                  <View style={styles.methods}>
                    {PAYMENT_METHODS.map((method) => (
                      <TouchableOpacity key={method} onPress={() => setPaymentMethod(method)} style={[styles.methodChip, { borderColor: paymentMethod === method ? palette.primary : palette.border, backgroundColor: paymentMethod === method ? `${palette.primary}15` : palette.bg }]}>
                        <Text style={{ color: paymentMethod === method ? palette.primary : palette.mutedFg, fontSize: 10, fontWeight: '700' }}>{method}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TextInput
                    keyboardType="numeric"
                    value={paymentAmounts[invoice.id] ?? String(outstanding)}
                    onChangeText={(text) => setPaymentAmounts((current) => ({ ...current, [invoice.id]: text }))}
                    placeholder="Montant payé en MGA"
                    placeholderTextColor={palette.mutedFg}
                    style={[styles.input, { color: palette.fg, borderColor: palette.border, backgroundColor: palette.bg }]}
                  />
                  <TextInput
                    value={paymentReferences[invoice.id] || ''}
                    onChangeText={(text) => setPaymentReferences((current) => ({ ...current, [invoice.id]: text }))}
                    placeholder="Référence de transaction / reçu"
                    placeholderTextColor={palette.mutedFg}
                    style={[styles.input, { color: palette.fg, borderColor: palette.border, backgroundColor: palette.bg }]}
                  />
                  <TouchableOpacity disabled={busyId === invoice.id} onPress={() => void sendPayment(invoice.id, outstanding)} style={[styles.button, { backgroundColor: palette.primary }]}>
                    <Send size={15} color="#ffffff" />
                    <Text style={styles.buttonText}>Déclarer ce paiement</Text>
                  </TouchableOpacity>
                </>
              )}
              {pending && <Text style={[styles.subtitle, { color: palette.primary }]}>Paiement déclaré · vérification en cours</Text>}
            </View>
          );
        })}
        {payments.map((payment) => (
          <Text key={payment.id} style={[styles.subtitle, { color: palette.mutedFg }]}>
            {payment.invoiceNumber} · {formatMga(payment.amountMga)} · {payment.paymentReference} · {labelStatus(payment.status)}
          </Text>
        ))}
      </View>

      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <Text style={[styles.title, { color: palette.fg }]}>Mes demandes</Text>
        {requests.length === 0 ? <Text style={[styles.subtitle, { color: palette.mutedFg }]}>Aucune demande envoyée.</Text> : requests.map((request) => (
          <Text key={request.id} style={[styles.subtitle, { color: palette.mutedFg }]}>
            {request.type === 'neighboring-room' ? 'Chambre voisine' : request.type === 'transport-booking' ? 'Transport' : 'Disponibilité'} · {labelStatus(request.status)}{request.adminResponse ? ` · ${request.adminResponse}` : ''}
          </Text>
        ))}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 14, paddingBottom: 28, gap: 12 },
  card: { borderWidth: 1, borderRadius: 16, padding: 15, gap: 8 },
  kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  title: { fontSize: 16, fontWeight: '800' },
  subtitle: { fontSize: 12, lineHeight: 18 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  listing: { borderBottomWidth: 1, paddingVertical: 11, gap: 7 },
  listingTitle: { fontSize: 13, fontWeight: '800' },
  price: { fontSize: 12, fontWeight: '800' },
  input: { borderWidth: 1, borderRadius: 10, minHeight: 42, paddingHorizontal: 11, fontSize: 12 },
  button: { minHeight: 40, borderRadius: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  buttonText: { color: '#ffffff', fontWeight: '800', fontSize: 12 },
  buttonOutline: { minHeight: 40, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  methods: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  dateFields: { flexDirection: 'row', gap: 6 },
  dateInput: { flex: 1 },
  methodChip: { borderWidth: 1, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 8 },
});
