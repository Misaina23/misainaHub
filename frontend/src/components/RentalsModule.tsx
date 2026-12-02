import React, { useState } from 'react';
import { Building2, CarFront, Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import type {
  ClientPaymentSubmission,
  ClientServiceRequest,
  ErpStatePayload,
  RentalListing,
  RentalLease,
} from '../types/erp';
import { formatMga } from '../utils/madagascarTax';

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
  ) => Promise<void>;
}

type RentalTab = 'offers' | 'leases' | 'client-requests';

const today = new Date().toISOString().slice(0, 10);

export const RentalsModule: React.FC<RentalsModuleProps> = ({
  erpState,
  canCreate,
  canUpdate,
  canDelete,
  canApprove,
  busyAction,
  onRunAction,
}) => {
  const [tab, setTab] = useState<RentalTab>('offers');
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
  const listings = erpState.rentalListings || [];
  const leases = erpState.rentalLeases || [];
  const requests = erpState.clientServiceRequests || [];
  const payments = erpState.clientPaymentSubmissions || [];
  const clients = erpState.members.filter(
    (member) => member.roleId === 'role-client' && member.status === 'active'
  );
  const selectedLeaseListing = listings.find((listing) => listing.id === leaseListingId);

  const resetListingForm = () => {
    setEditing(null);
    setType('logement');
    setTitle('');
    setDescription('');
    setPriceMga('');
    setBillingPeriod('mois');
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
    await onRunAction(
      editing ? `rental-${editing.id}` : 'rental-create',
      editing ? `/api/v1/sales/rentals/${editing.id}` : '/api/v1/sales/rentals',
      editing ? 'PATCH' : 'POST',
      body
    );
    resetListingForm();
  };

  const submitLease = async (event: React.FormEvent) => {
    event.preventDefault();
    if ((!leaseListingId || !tenantMemberId) && !editingLease) return;
    await onRunAction(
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
    { key: 'offers', label: 'Logements & transport' },
    { key: 'leases', label: 'Locations en cours' },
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
              onClick={() => setTab(item.key)}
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

      {tab === 'offers' && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(300px,0.7fr)]">
          <div className="space-y-3">
            {listings.length === 0 && (
              <p className="rounded-xl border border-dashed p-5 text-sm text-[#706052]">
                Aucun logement ou véhicule dans le catalogue.
              </p>
            )}
            {listings.map((listing) => {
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
                {editing && <button type="button" onClick={resetListingForm} aria-label="Annuler la modification"><X size={18} /></button>}
              </div>
              {!editing && (
                <label className="block text-xs font-semibold">Type
                  <select value={type} onChange={(event) => { const next = event.target.value as RentalListing['type']; setType(next); setBillingPeriod(next === 'logement' ? 'mois' : 'jour'); }} className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-[#140e0a]">
                    <option value="logement">Logement / chambre</option>
                    <option value="transport">Moto / voiture / transport</option>
                  </select>
                </label>
              )}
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
                    <select value={vehicleType} onChange={(event) => setVehicleType(event.target.value as NonNullable<RentalListing['vehicleType']>)} className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-[#140e0a]">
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
                  <select value={billingPeriod} onChange={(event) => setBillingPeriod(event.target.value as RentalListing['billingPeriod'])} className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-[#140e0a]">
                    <option value="jour">Par jour</option><option value="mois">Par mois</option>{type === 'transport' && <option value="trajet">Par trajet</option>}
                  </select>
                </label>
              </div>
              {editing && (
                <label className="block text-xs font-semibold">Disponibilité manuelle
                  <select value={editing.availability} onChange={(event) => setEditing({ ...editing, availability: event.target.value as RentalListing['availability'] })} className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-[#140e0a]">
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
                <select required disabled={Boolean(editingLease)} value={leaseListingId} onChange={(event) => { const id = event.target.value; setLeaseListingId(id); const selected = listings.find((item) => item.id === id); if (selected) setLeasePrice(String(selected.priceMga)); }} className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-[#140e0a]">
                  <option value="">Choisir une offre</option>{listings.filter((listing) => listing.id === editingLease?.listingId || (listing.availability === 'available' && !leases.some((lease) => lease.listingId === listing.id && lease.status === 'active'))).map((listing) => <option key={listing.id} value={listing.id}>{listing.reference} · {listing.title}</option>)}
                </select>
              </label>
              <label className="text-xs font-semibold">Client
                <select required disabled={Boolean(editingLease)} value={tenantMemberId} onChange={(event) => setTenantMemberId(event.target.value)} className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-[#140e0a]">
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
          {leases.length === 0 ? <p className="rounded-xl border border-dashed p-5 text-sm text-[#706052]">Aucune location enregistrée.</p> : leases.map((lease: RentalLease) => {
            const listing = listings.find((item) => item.id === lease.listingId);
            return <article key={lease.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e9e2d4] p-4 dark:border-white/10">
              <div><h3 className="font-bold">{listing?.title || 'Offre supprimée'} · {lease.tenantName}</h3><p className="text-xs text-[#706052]">{lease.startsAt}{lease.endsAt ? ` → ${lease.endsAt}` : ' · sans date de fin'} · {formatMga(lease.priceMga)} / {lease.billingPeriod}</p></div>
              <div className="flex items-center gap-2"><span className="text-xs font-bold">{lease.status === 'active' ? 'En cours' : 'Terminée'}</span>{canUpdate && <button type="button" onClick={() => beginLeaseEdit(lease)} className="rounded-lg border px-3 py-2 text-xs font-bold">Modifier</button>}{canUpdate && lease.status === 'active' && <button type="button" onClick={() => void onRunAction(`lease-end-${lease.id}`, `/api/v1/sales/rental-leases/${lease.id}`, 'PATCH', { status: 'ended', endsAt: today })} className="rounded-lg border px-3 py-2 text-xs font-bold">Clôturer</button>}</div>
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
