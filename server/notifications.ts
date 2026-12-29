/**
 * Optional caregiver SMS / WhatsApp notifications via Twilio REST API.
 * Strictly reads credentials from process.env and falls back to clearly labelled
 * DEMO MODE simulated delivery logs when Twilio secrets are unset.
 */

export function isTwilioConfigured(): boolean {
  const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const token = process.env.TWILIO_AUTH_TOKEN?.trim();
  const from = process.env.TWILIO_FROM_NUMBER?.trim() || process.env.TWILIO_WHATSAPP_FROM?.trim();
  return Boolean(sid && token && from && sid.startsWith('AC'));
}

export function getNotificationConfigSummary() {
  const configured = isTwilioConfigured();
  return {
    configured,
    mode: configured ? 'live' : 'demo',
    provider: 'Twilio SMS / WhatsApp',
    smsReady: Boolean(configured && process.env.TWILIO_FROM_NUMBER?.trim()),
    whatsappReady: Boolean(configured && process.env.TWILIO_WHATSAPP_FROM?.trim()),
  };
}

export interface SendAlertResult {
  deliveryMode: 'live_twilio' | 'demo_mode';
  status: 'sent' | 'simulated' | 'failed';
  providerRef: string | null;
  detail: string;
}

export async function sendCaregiverAlert(params: {
  toPhone: string;
  channel: 'sms' | 'whatsapp';
  message: string;
}): Promise<SendAlertResult> {
  if (!isTwilioConfigured()) {
    return {
      deliveryMode: 'demo_mode',
      status: 'simulated',
      providerRef: null,
      detail: `DEMO MODE — Simulated ${params.channel.toUpperCase()} preview to ${params.toPhone}. Add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and sender number in Secrets for real delivery.`,
    };
  }

  const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
  const token = process.env.TWILIO_AUTH_TOKEN!.trim();
  const fromSms = process.env.TWILIO_FROM_NUMBER?.trim();
  const fromWa = process.env.TWILIO_WHATSAPP_FROM?.trim();

  const useWhatsApp = params.channel === 'whatsapp' && Boolean(fromWa);
  const fromAddr = useWhatsApp
    ? fromWa!.startsWith('whatsapp:')
      ? fromWa!
      : `whatsapp:${fromWa!}`
    : fromSms || fromWa || '';
  const toAddr = useWhatsApp
    ? params.toPhone.startsWith('whatsapp:')
      ? params.toPhone
      : `whatsapp:${params.toPhone}`
    : params.toPhone;

  if (!fromAddr) {
    return {
      deliveryMode: 'demo_mode',
      status: 'simulated',
      providerRef: null,
      detail: `Twilio sender number for ${params.channel.toUpperCase()} is not configured. Logged as simulated alert.`,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const body = new URLSearchParams({
      From: fromAddr,
      To: toAddr,
      Body: params.message.slice(0, 1200),
    });
    const authHeader = Buffer.from(`${sid}:${token}`).toString('base64');
    const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`;

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
      signal: controller.signal,
    });

    const json = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
    if (!res.ok) {
      return {
        deliveryMode: 'live_twilio',
        status: 'failed',
        providerRef: null,
        detail: `Twilio returned HTTP ${res.status}: ${json.message || 'Unable to deliver alert.'}`,
      };
    }

    return {
      deliveryMode: 'live_twilio',
      status: 'sent',
      providerRef: json.sid || null,
      detail: `Delivered via Twilio ${useWhatsApp ? 'WhatsApp' : 'SMS'}.`,
    };
  } catch (err) {
    return {
      deliveryMode: 'live_twilio',
      status: 'failed',
      providerRef: null,
      detail: err instanceof Error ? err.message : 'Network error sending Twilio alert.',
    };
  } finally {
    clearTimeout(timer);
  }
}
