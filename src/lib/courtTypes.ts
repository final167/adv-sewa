import { useQuery } from '@tanstack/react-query';
import { backend } from '@/integrations/firebase/backend';

export interface CourtTypeRow {
  id: string;            // short key stored on courts and work types, e.g. "district_court"
  name: string;          // label people see, e.g. "District Court"
  is_active: boolean;
  sort_order?: number;
}

// Used when the list cannot be read yet (before the first admin login or before rules are published)
export const DEFAULT_COURT_TYPES: CourtTypeRow[] = [
  { id: 'supreme_court', name: 'Supreme Court', is_active: true, sort_order: 1 },
  { id: 'high_court', name: 'High Court', is_active: true, sort_order: 2 },
  { id: 'district_court', name: 'District Court', is_active: true, sort_order: 3 },
  { id: 'nclt', name: 'NCLT', is_active: true, sort_order: 4 },
];

export const COURT_TYPES_KEY = ['court-types'];

export function useCourtTypes(includeInactive = false) {
  return useQuery({
    queryKey: COURT_TYPES_KEY,
    queryFn: async (): Promise<CourtTypeRow[]> => {
      try {
        const { data, error } = await backend.from('court_types').select('*');
        if (error) throw error;
        const rows = (data ?? []) as unknown as CourtTypeRow[];
        return rows.length ? rows : DEFAULT_COURT_TYPES;
      } catch {
        return DEFAULT_COURT_TYPES;
      }
    },
    select: (rows) => rows
      .filter(r => includeInactive || r.is_active !== false)
      .sort((a, b) => (a.sort_order ?? 99) - (b.sort_order ?? 99) || a.name.localeCompare(b.name)),
  });
}

export function courtTypeLabel(types: CourtTypeRow[] | undefined, key: string | null | undefined): string {
  if (!key) return 'Court';
  return types?.find(t => t.id === key)?.name ?? key.replace(/_/g, ' ');
}

export function slugifyCourtType(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}
