export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  headers?: Record<string, string>;
}

export interface EmailProvider {
  name: string;
  send(message: EmailMessage): Promise<void>;
}
