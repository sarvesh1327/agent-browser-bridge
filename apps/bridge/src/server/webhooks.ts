import crypto from 'node:crypto';

export async function dispatchWebhook(payload: any): Promise<void> {
  const webhookUrl = process.env.WEBHOOK_URL;
  const webhookSecret = process.env.WEBHOOK_SECRET;

  if (!webhookUrl) {
    console.log('⚠️ Webhook skipped (WEBHOOK_URL not configured)');
    return;
  }

  try {
    const rawBody = JSON.stringify(payload);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (webhookSecret) {
      const hmac = crypto.createHmac('sha256', webhookSecret);
      hmac.update(rawBody);
      headers['X-Webhook-Signature'] = hmac.digest('hex');
    }

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers,
      body: rawBody,
    });

    if (!response.ok) {
      console.error(`❌ Webhook failed: [${response.status}] ${response.statusText}`);
    } else {
      console.log(`📡 Webhook dispatched: ${payload.event_type}`);
    }
  } catch (error) {
    console.error(`❌ Webhook error: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}
