import { EmailMessage, EmailProvider } from './provider';

/**
 * Resend adapter using a plain fetch call to their HTTP API, so we don't
 * need to add the `resend` package as a dependency just for this. Reads
 * RESEND_API_KEY / EMAIL_FROM at call time (not at import time) so this
 * module can be imported safely even when those env vars aren't set.
 */
export function createResendProvider(apiKey: string, from: string): EmailProvider {
  return {
    name: 'resend',
    async send(message: EmailMessage) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: message.to,
          subject: message.subject,
          html: message.html,
          text: message.text,
        }),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`Resend API error (${res.status}): ${body.slice(0, 300)}`);
      }
    },
  };
}
