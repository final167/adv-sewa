// Starter data (courts, work types, payment settings).
// Runs from the admin dashboard and only adds what is missing, so it is safe
// to call repeatedly. Existing documents are never changed or deleted.

import { backend } from './backend';
import { DEFAULT_COURT_TYPES } from '@/lib/courtTypes';

const COURTS = [
  { name: 'Delhi High Court', code: 'DHC', court_type: 'high_court', address: 'Sher Shah Road, New Delhi' },
  { name: 'Saket District Court', code: 'SDC', court_type: 'district_court', address: 'Saket, New Delhi' },
  { name: 'Patiala House Court', code: 'PHC', court_type: 'district_court', address: 'Patiala House, New Delhi' },
  { name: 'Tis Hazari Court', code: 'THC', court_type: 'district_court', address: 'Tis Hazari, Delhi' },
  { name: 'Karkardooma Court', code: 'KDC', court_type: 'district_court', address: 'Karkardooma, Delhi' },
  { name: 'Rohini Court', code: 'RHC', court_type: 'district_court', address: 'Rohini, Delhi' },
  { name: 'Dwarka Court', code: 'DWC', court_type: 'district_court', address: 'Dwarka, New Delhi' },
];

const WORK_TYPES = [
  { name: 'Filing', description: 'Document filing in court', normal_price: 200, urgent_price: 400 },
  { name: 'Certified Copy', description: 'Obtain certified copy of orders/judgments', normal_price: 300, urgent_price: 500 },
  { name: 'Caveat Filing', description: 'File caveat petition', normal_price: 500, urgent_price: 800 },
  { name: 'Vakalatnama Filing', description: 'File vakalatnama', normal_price: 150, urgent_price: 300 },
  { name: 'Date Checking', description: 'Check next date of hearing', normal_price: 100, urgent_price: 200 },
  { name: 'Order Collection', description: 'Collect court orders', normal_price: 250, urgent_price: 450 },
  { name: 'Affidavit Filing', description: 'File affidavit in court', normal_price: 350, urgent_price: 600 },
];

const PAYMENT_SETTINGS: Record<string, string> = {
  upi_id: '',
  bank_name: '',
  account_number: '',
  ifsc_code: '',
  account_holder: '',
  qr_code_url: '',
  commission_percent: '18',
  customer_care_phone: '8745016857',
};

let seedPromise: Promise<void> | null = null;

export function ensureSeedData(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((e) => {
      seedPromise = null;
      console.warn('[seed] could not seed starter data', e);
    });
  }
  return seedPromise;
}

async function runSeed() {
  // Court types (Supreme Court, High Court, District Court, NCLT). Adds only the ones that are missing.
  const { data: types } = await backend.from('court_types').select('id');
  const haveTypes = new Set((types ?? []).map((t: { id: string }) => t.id));
  const missingTypes = DEFAULT_COURT_TYPES.filter((t) => !haveTypes.has(t.id));
  if (missingTypes.length) await backend.from('court_types').insert(missingTypes);

  const { data: courts } = await backend.from('courts').select('id').limit(1);
  if (!courts?.length) {
    await backend.from('courts').insert(COURTS.map((c) => ({ ...c, is_active: true })));
  }

  const { data: workTypes } = await backend.from('work_types').select('id').limit(1);
  if (!workTypes?.length) {
    await backend.from('work_types').insert(WORK_TYPES.map((w) => ({ ...w, is_active: true })));
  }

  const { data: settings } = await backend.from('payment_settings').select('*');
  const have = new Set((settings ?? []).map((s: { setting_key: string }) => s.setting_key));
  const missing = Object.entries(PAYMENT_SETTINGS)
    .filter(([key]) => !have.has(key))
    .map(([setting_key, setting_value]) => ({ setting_key, setting_value }));
  if (missing.length) {
    await backend.from('payment_settings').insert(missing);
  }
}
