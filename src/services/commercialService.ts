import { auth } from './firebaseClient';
import type { PlanDefinition } from '../utils/commercial';
import type { PlanTier } from '../types/radar';

export async function getAuthBearerHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const user = auth.currentUser;
    if (user) {
      const token = await user.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Proceed without Authorization header in offline/local mode
  }
  return headers;
}

export interface CommercialFeaturesStatus {
  paddleConfigured: boolean;
  paddleWebhookConfigured: boolean;
  paddleEnv: 'sandbox' | 'production';
  paypalConfigured: boolean;
  paypalWebhookConfigured: boolean;
  paypalEnv: 'sandbox' | 'production';
  resendConfigured: boolean;
  analyticsConfigured: boolean;
  sentryConfigured: boolean;
}

export interface UsageSnapshot {
  authenticated: boolean;
  plan: PlanTier;
  dayKey: string;
  usage: {
    ai: { used: number; limit: number };
    contact: { used: number; limit: number };
    voice: { used: number; limit: number };
  };
}

export async function fetchCommercialConfig(): Promise<{
  features: CommercialFeaturesStatus;
  plans: PlanDefinition[];
}> {
  const res = await fetch('/api/config/commercial');
  if (!res.ok) throw new Error('Could not load plan configuration.');
  return res.json();
}

export async function fetchMyUsageQuota(): Promise<UsageSnapshot> {
  const headers = await getAuthBearerHeaders();
  const res = await fetch('/api/usage/me', { headers });
  if (!res.ok) throw new Error('Could not load daily usage.');
  return res.json();
}

export async function createBillingCheckoutSession(params: {
  provider: 'paddle' | 'paypal';
  plan: 'plus' | 'pro';
  billingCycle: 'monthly' | 'annual';
}): Promise<{ checkoutUrl: string }> {
  const headers = await getAuthBearerHeaders();
  const res = await fetch('/api/billing/create-checkout-session', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not start checkout.');
  return data;
}

export async function openBillingCustomerPortal(): Promise<{ url?: string }> {
  const headers = await getAuthBearerHeaders();
  const res = await fetch('/api/billing/customer-portal', {
    method: 'POST',
    headers,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Billing portal unavailable.');
  return data;
}

export async function sendDigestEmailNow(params: {
  email: string;
  language: 'es' | 'en';
  items: Array<{ title: string; company: string; deadline?: string | null; sourceUrl?: string }>;
}): Promise<{ sent: boolean }> {
  const headers = await getAuthBearerHeaders();
  const res = await fetch('/api/notifications/send-digest', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not send email digest.');
  return data;
}

export async function submitUniversityPilotInquiry(params: {
  institution: string;
  contactName: string;
  workEmail: string;
  country: string;
  cohortSize: number;
  notes: string;
}): Promise<{ ok: boolean; receivedAt: string }> {
  const res = await fetch('/api/university/inquiry', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not submit inquiry.');
  return data;
}

export async function checkLiveOpportunityLinks(urls: string[]): Promise<{
  results: Array<{ url: string; status: 'live' | 'closed' | 'unknown'; httpCode?: number }>;
  checkedAt: string;
}> {
  const res = await fetch('/api/jobs/check-links', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ urls }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not verify links.');
  return data;
}
