const formatter = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export function formatBiCalculatedAt(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    return 'Date de calcul indisponible';
  }

  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? formatter.format(date)
    : 'Date de calcul indisponible';
}
