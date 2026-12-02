import React, { useState } from 'react';
import { Building2, CarFront, Check, Download, Pencil, Plus, Trash2, X } from 'lucide-react';
import type {
  ClientPaymentSubmission,
  ClientServiceRequest,
  ErpStatePayload,
  RentalListing,
  RentalLease,
  RentalPayment,
} from '../types/erp';
import { formatMga } from '../utils/madagascarTax';
import { createRentalReceiptHtml } from '../utils/rentalReceipt';

interface RentalsModuleProps {
  erpState: ErpStatePayload;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  canApprove: boolean;
  busyAction: string | null;
  onRunAction: (
    key: string,
    url: string,
    method: 'POST' | 'PATCH' | 'DELETE',
    body: Record<string, unknown>
  ) => Promise<boolean>;
}

type RentalTab = 'logement' | 'transport' | 'leases' | 'client-requests';
type PaymentMethod = 'MVola' | 'Orange Money' | 'Airtel Money' | 'Virement' | 'Espèces';

const today = new Date().toISOString().slice(0, 10);
const paymentMethods: PaymentMethod[] = ['MVola', 'Orange Money', 'Airtel Money', 'Virement', 'Espèces'];

const downloadRentalReceipt = (
  erpState: ErpStatePayload,
  payment: RentalPayment,
  listing?: RentalListing
) => {
  const html = createRentalReceiptHtml(erpState, payment, listing);
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${payment.receiptNumber.toLowerCase()}.html`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const RentalsModule: React.FC<RentalsModuleProps> = ({
  erpState,
  canCreate,
  canUpdate,
  canDelete,
  canApprove,
  busyAction,
  onRunAction,
}) => {
  const [tab, setTab] = useState<RentalTab>('logement');
  const [editing, setEditing] = useState<RentalListing | null>(null);
  const [type, setType] = useState<RentalListing['type']>('logement');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priceMga, setPriceMga] = useState('');
  const [billingPeriod, setBillingPeriod] = useState<RentalListing['billingPeriod']>('mois');
  const [propertyNumber, setPropertyNumber] = useState('');
  const [vehicleType, setVehicleType] = useState<NonNullable<RentalListing['vehicleType']>>('Moto');
  const [includesDriver, setIncludesDriver] = useState(false);
  const [capacity, setCapacity] = useState('1');
  const [leaseListingId, setLeaseListingId] = useState('');
  const [editingLease, setEditingLease] = useState<RentalLease | null>(null);
  const [tenantMemberId, setTenantMemberId] = useState('');
  const [leaseStart, setLeaseStart] = useState(today);
  const [leaseEnd, setLeaseEnd] = useState('');
  const [leasePrice, setLeasePrice] = useState('');
  const [leaseNotes, setLeaseNotes] = useState('');
  const [paymentLeaseId, setPaymentLeaseId] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('MVola');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentDate, setPaymentDate] = useState(today);
  const [leaseTypeFilter, setLeaseTypeFilter] = useState<'all' | RentalListing['type']>('all');
  const listings = erpState.rentalListings || [];
  const leases = erpState.rentalLeases || [];
  const rentalPayments = erpState.rentalPayments || [];
  const requests = erpState.clientServiceRequests || [];
  const payments = erpState.clientPaymentSubmissions || [];
  const clients = erpState.members.filter(
    (member) => member.roleId === 'role-client' && member.status === 'active'
  );
  const selectedLeaseListing = listings.find((listing) => listing.id === leaseListingId);
  const activeType = tab === 'transport' ? 'transport' : 'logement';
  const visibleListings = listings.filter((listing) => listing.type === activeType);
  const visibleLeases = leases.filter((lease) => {
    const listing = listings.find((item) => item.id === lease.listingId);
    return leaseTypeFilter === 'all' || listing?.type === leaseTypeFilter;
  }
  );

  const resetListingForm = (listingType: RentalListing['type'] = activeType) => {
    setEditing(null);
    setType(listingType);
    setTitle('');
    setDescription('');
    setPriceMga('');
    setBillingPeriod(listingType === 'logement' ? 'mois' : 'jour');
    setPropertyNumber('');
    setVehicleType('Moto');
    setIncludesDriver(false);
    setCapacity('1');
  };

  const beginEdit = (listing: RentalListing) => {
    setEditing(listing);
    setType(listing.type);
    setTitle(listing.title);
    setDescription(listing.description);
    setPriceMga(String(listing.priceMga));
    setBillingPeriod(listing.billingPeriod);
    setPropertyNumber(listing.propertyNumber || '');
    setVehicleType(listing.vehicleType || 'Moto');
    setIncludesDriver(Boolean(listing.includesDriver));
    setCapacity(String(listing.capacity || 1));
  };

  const openDomainTab = (nextTab: 'logement' | 'transport') => {
    setTab(nextTab);
    resetListingForm(nextTab);
  };

  const submitListing = async (event: React.FormEvent) => {
    event.preventDefault();
    const body = {
      type,
      title: title.trim(),
      description: description.trim(),
      priceMga: Number(priceMga),
      billingPeriod,
      propertyNumber: propertyNumber.trim(),
      vehicleType,
      includesDriver,
      capacity: Number(capacity),
      availability: editing?.availability || 'available',
    };
    const saved = await onRunAction(
      editing ? `rental-${editing.id}` : 'rental-create',
      editing ? `/api/v1/sales/rentals/${editing.id}` : '/api/v1/sales/rentals',
      editing ? 'PATCH' : 'POST',
      body
    );
    if (!saved) return;
    resetListingForm();
  };

  const submitLease = async (event: React.FormEvent) => {
    event.preventDefault();
    if ((!leaseListingId || !tenantMemberId) && !editingLease) return;
    const saved = await onRunAction(
      editingLease ? `rental-lease-${editingLease.id}` : 'rental-lease-create',
      editingLease
        ? `/api/v1/sales/rental-leases/${editingLease.id}`
        : '/api/v1/sales/rental-leases',
      editingLease ? 'PATCH' : 'POST',
      {
        listingId: leaseListingId,
        tenantMemberId,
        startsAt: leaseStart,
        endsAt: leaseEnd || undefined,
        priceMga: Number(leasePrice),
        notes: leaseNotes,
      }
    );
    if (!saved) return;
    setEditingLease(null);
    setLeaseListingId('');
    setTenantMemberId('');
    setLeaseEnd('');
    setLeasePrice('');
    setLeaseNotes('');
  };

  const beginLeaseEdit = (lease: RentalLease) => {
    setEditingLease(lease);
    setLeaseListingId(lease.listingId);
    setTenantMemberId(lease.tenantMemberId);
    setLeaseStart(lease.startsAt);
    setLeaseEnd(lease.endsAt || '');
    setLeasePrice(String(lease.priceMga));
    setLeaseNotes(lease.notes || '');
  };

  const submitRentalPayment = async (event: React.FormEvent, lease: RentalLease) => {
    event.preventDefault();
    const saved = await onRunAction(
      `rental-payment-${lease.id}`,
      `/api/v1/sales/rental-leases/${lease.id}/payments`,
      'POST',
      {
        amountMga: Number(paymentAmount),
        paymentMethod,
        paymentReference: paymentReference.trim(),
        paidAt: paymentDate,
      }
    );
    if (!saved) return;
    setPaymentLeaseId(null);
    setPaymentAmount('');
    setPaymentReference('');
    setPaymentDate(today);
  };

  const beginRentalPayment = (lease: RentalLease) => {
    setPaymentLeaseId(lease.id);
    setPaymentAmount('');
    setPaymentMethod('MVola');
    setPaymentReference('');
    setPaymentDate(today);
  };

  const decideRequest = (
    request: ClientServiceRequest,
    status: 'accepted' | 'declined' | 'cancelled'
  ) =>
    onRunAction(`request-${request.id}`, `/api/v1/sales/client-requests/${request.id}`, 'PATCH', {
      status,
    });

  const decidePayment = (payment: ClientPaymentSubmission, status: 'accepted' | 'rejected') =>
    onRunAction(
      `payment-${payment.id}`,
      `/api/v1/sales/client-payment-submissions/${payment.id}`,
      'PATCH',
      { status }
    );

  const tabs: Array<{ key: RentalTab; label: string }> = [
    { key: 'logement', label: 'Locations' },
    { key: 'transport', label: 'Transport' },
    { key: 'leases', label: 'Contrats & reçus' },
    { key: 'client-requests', label: 'Demandes & paiements' },
  ];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold">Locations &amp; transport</h2>
          <p className="text-sm text-[#706052] dark:text-[#ada393]">
            Catalogue interne, contrats de location et demandes des clients déjà inscrits.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                if (item.key === 'logement' || item.key === 'transport') {
                  openDomainTab(item.key);
                } else {
                  setTab(item.key);
                }
              }}
              className={`min-h-[38px] rounded-lg px-3 text-xs font-bold ${
                tab === item.key
                  ? 'bg-[#c2400c] dark:bg-[#ef6c22] text-[#fefcf4] dark:text-[#1a0b05]'
                  : 'border border-[#e9e2d4] dark:border-white/15'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {(tab === 'logement' || tab === 'transport') && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(300px,0.7fr)]">
          <div className="space-y-3">
            {visibleListings.length === 0 && (
              <p className="rounded-xl border border-dashed p-5 text-sm text-[#706052]">
                {activeType === 'logement'
                  ? 'Aucun logement dans le catalogue.'
                  : 'Aucun véhicule ou service de transport dans le catalogue.'}
              </p>
            )}
            {visibleListings.map((listing) => {
              const activeLease = leases.some(
                (lease) => lease.listingId === listing.id && lease.status === 'active'
              );
              const acceptedReservation = requests.some(
                (request) =>
                  request.listingId === listing.id &&
                  request.type === 'transport-booking' &&
                  request.status === 'accepted'
              );
              return (
                <article key={listing.id} className="rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
                  <div className="flex items-start gap-3">
                    {listing.type === 'logement' ? <Building2 className="mt-1 h-5 w-5 text-[#124c2a]" /> : <CarFront className="mt-1 h-5 w-5 text-[#c2400c]" />}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold">{listing.title}</h3>
                        <span className="text-xs text-[#706052]">{listing.reference}</span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${listing.availability === 'available' && !activeLease ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
                          {listing.availability === 'available' && !activeLease ? 'Disponible' : acceptedReservation ? 'Réservé' : activeLease ? 'Loué' : 'Indisponible'}
                        </span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-[#706052] dark:text-[#ada393]">{listing.description || 'Aucune description.'}</p>
                      <p className="mt-2 text-sm font-bold">{formatMga(listing.priceMga)} / {listing.billingPeriod}</p>
                      {listing.type === 'logement' && listing.propertyNumber && <p className="text-xs text-[#706052]">N° {listing.propertyNumber}</p>}
                      {listing.type === 'transport' && <p className="text-xs text-[#706052]">{listing.vehicleType || 'Véhicule'}{listing.includesDriver ? ' · avec chauffeur' : ' · sans chauffeur'}{listing.capacity ? ` · ${listing.capacity} place(s)` : ''}</p>}
                    </div>
                    <div className="flex gap-1">
                      {canUpdate && <button type="button" onClick={() => beginEdit(listing)} aria-label="Modifier l’offre" className="rounded-lg p-2 hover:bg-[#f6f2e7]"><Pencil size={16} /></button>}
                      {canDelete && <button type="button" onClick={() => void onRunAction(`delete-${listing.id}`, `/api/v1/sales/rentals/${listing.id}`, 'DELETE', {})} aria-label="Supprimer l’offre" className="rounded-lg p-2 text-red-600 hover:bg-red-50"><Trash2 size={16} /></button>}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {(canCreate || editing) && (
            <form onSubmit={(event) => void submitListing(event)} className="h-fit space-y-3 rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold">{editing ? 'Modifier une offre' : 'Ajouter une offre'}</h3>
                {editing && <button type="button" onClick={() => resetListingForm()} aria-label="Annuler la modification"><X size={18} /></button>}
              </div>
              <label className="block text-xs font-semibold">Nom / description courte
                <input required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-[#140e0a]" />
              </label>
              {type === 'logement' ? (
                <label className="block text-xs font-semibold">Numéro du logement
                  <input value={propertyNumber} onChange={(event) => setPropertyNumber(event.target.value)} className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-[#140e0a]" />
                </label>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <label className="block text-xs font-semibold">Véhicule
                    <select value={vehicleType} onChange={(event) => setVehicleType(event.target.value as NonNullable<RentalListing['vehicleType']>)} className="mt-1 w-full rounded-lg border p-2 text-sm accent-[#c2400c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c2400c] dark:bg-[#140e0a]">
                      <option>Moto</option><option>Voiture</option><option>Autre</option>
                    </select>
                  </label>
                  <label className="block text-xs font-semibold">Places
                    <input type="number" min="1" value={capacity} onChange={(event) => setCapacity(event.target.value)} className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-[#140e0a]" />
                  </label>
                  <label className="col-span-2 flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={includesDriver} onChange={(event) => setIncludesDriver(event.target.checked)} /> Chauffeur inclus
                  </label>
                </div>
              )}
              <label className="block text-xs font-semibold">Description
                <textarea rows={3} value={description} onChange={(event) => setDescription(event.target.value)} className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-[#140e0a]" />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block text-xs font-semibold">Prix (MGA)
                  <input required type="number" min="1" value={priceMga} onChange={(event) => setPriceMga(event.target.value)} className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-[#140e0a]" />
                </label>
                <label className="block text-xs font-semibold">Facturation
                  <select value={billingPeriod} onChange={(event) => setBillingPeriod(event.target.value as RentalListing['billingPeriod'])} className="mt-1 w-full rounded-lg border p-2 text-sm accent-[#c2400c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c2400c] dark:bg-[#140e0a]">
                    <option value="jour">Par jour</option><option value="mois">Par mois</option>{type === 'transport' && <option value="trajet">Par trajet</option>}
                  </select>
                </label>
              </div>
              {editing && (
                <label className="block text-xs font-semibold">Disponibilité manuelle
                  <select value={editing.availability} onChange={(event) => setEditing({ ...editing, availability: event.target.value as RentalListing['availability'] })} className="mt-1 w-full rounded-lg border p-2 text-sm accent-[#c2400c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c2400c] dark:bg-[#140e0a]">
                    <option value="available">Disponible</option><option value="unavailable">Indisponible</option>
                  </select>
                </label>
              )}
              <button disabled={busyAction === (editing ? `rental-${editing.id}` : 'rental-create')} className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-3 text-sm font-bold text-[#fefcf4] dark:text-[#1a0b05]">
                <Plus size={16} /> {editing ? 'Enregistrer' : 'Ajouter au catalogue'}
              </button>
            </form>
          )}
        </div>
      )}

      {tab === 'leases' && (
        <div className="space-y-4">
          {((canCreate && clients.length > 0) || editingLease) && (
            <form onSubmit={(event) => void submitLease(event)} className="grid gap-3 rounded-xl border border-[#e9e2d4] dark:border-white/10 bg-white dark:bg-[#1e1712] p-4 md:grid-cols-3">
              <h3 className="font-bold md:col-span-3">{editingLease ? 'Modifier la location' : 'Créer une location client'}</h3>
              <label className="text-xs font-semibold">Logement / véhicule
                <select required disabled={Boolean(editingLease)} value={leaseListingId} onChange={(event) => { const id = event.target.value; setLeaseListingId(id); const selected = listings.find((item) => item.id === id); if (selected) setLeasePrice(String(selected.priceMga)); }} className="mt-1 w-full rounded-lg border p-2 text-sm accent-[#c2400c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c2400c] dark:bg-[#140e0a]">
                  <option value="">Choisir une offre</option>{listings.filter((listing) => listing.id === editingLease?.listingId || (listing.availability === 'available' && !leases.some((lease) => lease.listingId === listing.id && lease.status === 'active'))).map((listing) => <option key={listing.id} value={listing.id}>{listing.reference} · {listing.title}</option>)}
                </select>
              </label>
              <label className="text-xs font-semibold">Client
                <select required disabled={Boolean(editingLease)} value={tenantMemberId} onChange={(event) => setTenantMemberId(event.target.value)} className="mt-1 w-full rounded-lg border p-2 text-sm accent-[#c2400c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c2400c] dark:bg-[#140e0a]">
                  <option value="">Choisir un client</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.fullName} · {client.email}</option>)}
                </select>
              </label>
              <label className="text-xs font-semibold">Tarif par {selectedLeaseListing?.billingPeriod || 'période'} (MGA)
                <input required type="number" min="1" value={leasePrice} onChange={(event) => setLeasePrice(event.target.value)} className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-[#140e0a]" />
              </label>
              <label className="text-xs font-semibold">Début
                <input required type="date" value={leaseStart} onChange={(event) => setLeaseStart(event.target.value)} className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-[#140e0a]" />
              </label>
              <label className="text-xs font-semibold">Fin prévue
                <input type="date" value={leaseEnd} onChange={(event) => setLeaseEnd(event.target.value)} className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-[#140e0a]" />
              </label>
              <label className="text-xs font-semibold">Notes
                <input value={leaseNotes} onChange={(event) => setLeaseNotes(event.target.value)} className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-[#140e0a]" />
              </label>
              <div className="flex items-end gap-2">
                <button disabled={busyAction === (editingLease ? `rental-lease-${editingLease.id}` : 'rental-lease-create')} className="flex-1 rounded-lg bg-[#c2400c] dark:bg-[#ef6c22] px-3 py-2 text-sm font-bold text-[#fefcf4] dark:text-[#1a0b05]">{editingLease ? 'Enregistrer la location' : 'Créer la location'}</button>
                {editingLease && <button type="button" onClick={() => { setEditingLease(null); setLeaseListingId(''); setTenantMemberId(''); setLeasePrice(''); setLeaseEnd(''); setLeaseNotes(''); }} className="rounded-lg border px-3 py-2 text-sm font-bold">Annuler</button>}
              </div>
            </form>
          )}
          <div className="flex flex-wrap gap-2" aria-label="Filtrer les contrats">
            {([
              ['all', 'Tout'],
              ['logement', 'Locations'],
              ['transport', 'Transport'],
            ] as const).map(([filter, label]) => (
              <button key={filter} type="button" onClick={() => setLeaseTypeFilter(filter)} className={`rounded-lg px-3 py-2 text-xs font-bold ${leaseTypeFilter === filter ? 'bg-[#c2400c] text-white' : 'border border-[#e9e2d4] dark:border-white/15'}`}>{label}</button>
            ))}
          </div>
          {visibleLeases.length === 0 ? <p className="rounded-xl border border-dashed p-5 text-sm text-[#706052]">Aucun contrat ou réservation enregistré dans ce filtre.</p> : visibleLeases.map((lease: RentalLease) => {
            const listing = listings.find((item) => item.id === lease.listingId);
            const leasePayments = rentalPayments.filter((payment) => payment.leaseId === lease.id);
            return <article key={lease.id} className="space-y-3 rounded-xl border border-[#e9e2d4] p-4 dark:border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><h3 className="font-bold">{listing?.title || 'Offre supprimée'} · {lease.tenantName}</h3><p className="text-xs text-[#706052]">{lease.startsAt}{lease.endsAt ? ` → ${lease.endsAt}` : ' · sans date de fin'} · {formatMga(lease.priceMga)} / {lease.billingPeriod}</p><p className="text-[11px] text-[#706052]">{listing?.type === 'transport' ? 'Transport' : 'Location logement'} · {lease.status === 'active' ? 'En cours' : 'Terminée'}</p></div>
                <div className="flex flex-wrap items-center gap-2">{canUpdate && <button type="button" onClick={() => beginLeaseEdit(lease)} className="rounded-lg border px-3 py-2 text-xs font-bold">Modifier</button>}{canUpdate && lease.status === 'active' && <button type="button" onClick={() => void onRunAction(`lease-end-${lease.id}`, `/api/v1/sales/rental-leases/${lease.id}`, 'PATCH', { status: 'ended', endsAt: today })} className="rounded-lg border px-3 py-2 text-xs font-bold">Clôturer</button>}{canApprove && <button type="button" onClick={() => beginRentalPayment(lease)} className="rounded-lg bg-[#c2400c] px-3 py-2 text-xs font-bold text-white">Enregistrer un paiement</button>}</div>
              </div>
              {paymentLeaseId === lease.id && (
                <form onSubmit={(event) => void submitRentalPayment(event, lease)} className="grid gap-2 rounded-lg bg-[#fbf8f2] p-3 dark:bg-[#140e0a] sm:grid-cols-2 lg:grid-cols-4">
                  <label className="text-xs font-semibold">Montant encaissé (MGA)<input required type="number" min="1" step="1" value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} className="mt-1 w-full rounded-lg border p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c2400c] dark:bg-[#1e1712]" /></label>
                  <label className="text-xs font-semibold">Moyen de paiement<select required value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)} className="mt-1 w-full rounded-lg border p-2 text-sm accent-[#c2400c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c2400c] dark:bg-[#1e1712]">{paymentMethods.map((method) => <option key={method}>{method}</option>)}</select></label>
                  <label className="text-xs font-semibold">Référence de transaction<input required maxLength={80} value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} className="mt-1 w-full rounded-lg border p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c2400c] dark:bg-[#1e1712]" /></label>
                  <label className="text-xs font-semibold">Date d'encaissement<input required type="date" max={today} value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} className="mt-1 w-full rounded-lg border p-2 text-sm accent-[#c2400c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c2400c] dark:bg-[#1e1712]" /></label>
                  <p className="text-xs text-[#706052] sm:col-span-2 lg:col-span-4">Le reçu sera créé uniquement après l'enregistrement de cet encaissement. Il ne remplace pas une facture fiscale.</p>
                  <div className="flex gap-2 sm:col-span-2 lg:col-span-4"><button disabled={busyAction === `rental-payment-${lease.id}`} className="rounded-lg bg-[#c2400c] px-3 py-2 text-xs font-bold text-white">Confirmer l'encaissement</button><button type="button" onClick={() => setPaymentLeaseId(null)} className="rounded-lg border px-3 py-2 text-xs font-bold">Annuler</button></div>
                </form>
              )}
              {leasePayments.length > 0 && <div className="space-y-2 border-t border-[#e9e2d4] pt-3 dark:border-white/10"><h4 className="text-xs font-bold">Reçus de paiement</h4>{leasePayments.map((payment) => <div key={payment.id} className="flex flex-wrap items-center justify-between gap-2 text-xs"><span>{payment.receiptNumber} · {formatMga(payment.amountMga)} · {payment.paymentMethod} · {payment.paidAt}</span><button type="button" onClick={() => downloadRentalReceipt(erpState, payment, listing)} className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-bold"><Download size={13} /> Télécharger le reçu</button></div>)}</div>}
            </article>;
          })}
        </div>
      )}

      {tab === 'client-requests' && (
        <div className="space-y-5">
          <section className="space-y-3">
            <h3 className="font-bold">Demandes de clients</h3>
            {requests.length === 0 ? <p className="rounded-xl border border-dashed p-5 text-sm text-[#706052]">Aucune demande client.</p> : requests.map((request: ClientServiceRequest) => (
              <article key={request.id} className="rounded-xl border border-[#e9e2d4] p-4 dark:border-white/10">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><h4 className="font-bold">{request.memberName} · {request.type === 'neighboring-room' ? 'Chambre voisine' : request.type === 'transport-booking' ? 'Demande de transport' : 'Disponibilité'}</h4><p className="text-sm">{request.message}</p><p className="text-xs text-[#706052]">{request.desiredDate ? `${request.desiredDate}${request.desiredEndDate ? ` → ${request.desiredEndDate}` : ''}` : request.createdAt} · {listings.find((listing) => listing.id === request.listingId)?.title || 'Sans offre précise'} · {request.status === 'accepted' ? 'Confirmée' : request.status === 'declined' ? 'Refusée' : request.status === 'cancelled' ? 'Annulée' : 'En attente'}</p>{request.adminResponse && <p className="mt-1 text-xs">Réponse : {request.adminResponse}</p>}</div>
                  {canUpdate && request.status === 'pending' && <div className="flex gap-2"><button type="button" onClick={() => void decideRequest(request, 'accepted')} className="inline-flex items-center gap-1 rounded-lg bg-green-700 px-3 py-2 text-xs font-bold text-white"><Check size={14} /> {request.type === 'transport-booking' ? 'Confirmer la réservation' : 'Accepter'}</button><button type="button" onClick={() => void decideRequest(request, 'declined')} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-bold"><X size={14} /> Refuser</button></div>}
                  {canUpdate && request.type === 'transport-booking' && request.status === 'accepted' && <button type="button" onClick={() => void decideRequest(request, 'cancelled')} className="rounded-lg border px-3 py-2 text-xs font-bold">Annuler la réservation</button>}
                </div>
              </article>
            ))}
          </section>
          <section className="space-y-3">
            <h3 className="font-bold">Paiements déclarés par les clients</h3>
            {payments.length === 0 ? <p className="rounded-xl border border-dashed p-5 text-sm text-[#706052]">Aucun paiement déclaré.</p> : payments.map((payment: ClientPaymentSubmission) => (
              <article key={payment.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e9e2d4] p-4 dark:border-white/10">
                <div><h4 className="font-bold">{payment.memberName} · {payment.invoiceNumber}</h4><p className="text-sm">{formatMga(payment.amountMga)} · {payment.paymentMethod} · référence {payment.paymentReference}</p><p className="text-xs text-[#706052]">{payment.createdAt} · {payment.status}{payment.note ? ` · ${payment.note}` : ''}</p></div>
                {canApprove && payment.status === 'pending' && <div className="flex gap-2"><button type="button" onClick={() => void decidePayment(payment, 'accepted')} className="rounded-lg bg-green-700 px-3 py-2 text-xs font-bold text-white">Confirmer</button><button type="button" onClick={() => void decidePayment(payment, 'rejected')} className="rounded-lg border px-3 py-2 text-xs font-bold">Refuser</button></div>}
              </article>
            ))}
          </section>
        </div>
      )}
    </div>
  );
};
