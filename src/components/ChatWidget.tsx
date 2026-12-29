'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useLocale } from '@/components/LocaleProvider';
import type { ChatMessage } from '@/lib/types';

type WidgetView = 'menu' | 'chat' | 'request';

interface ConversationState {
  id: string;
  visitor_name: string;
  visitor_email: string | null;
  status: 'open' | 'closed';
  created_at: string;
  updated_at: string;
}

const SESSION_KEY = 'payly_chat_session_id';

function getOrCreateSessionId(): string {
  try {
    const existing = window.localStorage.getItem(SESSION_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,120}$/.test(existing)) return existing;
    const created = `guest_${crypto.randomUUID().replace(/-/g, '')}`;
    window.localStorage.setItem(SESSION_KEY, created);
    return created;
  } catch {
    return `guest_${Math.random().toString(36).slice(2)}${Date.now()}`;
  }
}

export function ChatWidget() {
  const pathname = usePathname();
  const { locale, isAdmin } = useLocale();
  const isAr = locale === 'ar';

  const [open, setOpen] = useState(false);
  const [view, setView] = useState<WidgetView>('menu');
  const sessionIdRef = useRef<string>('');

  // Live chat state
  const [conversation, setConversation] = useState<ConversationState | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [visitorName, setVisitorName] = useState('');
  const [visitorEmail, setVisitorEmail] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatUnavailable, setChatUnavailable] = useState(false);

  // Request an app / suggestion form state
  const [productName, setProductName] = useState('');
  const [details, setDetails] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [reqSubmitting, setReqSubmitting] = useState(false);
  const [reqSuccess, setReqSuccess] = useState(false);
  const [reqError, setReqError] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const hidden = isAdmin || pathname?.startsWith('/admin');
  const isProductDetail = Boolean(pathname?.match(/^\/services\/[^/]+/));

  const ensureSessionId = useCallback((): string => {
    if (!sessionIdRef.current) {
      sessionIdRef.current = getOrCreateSessionId();
    }
    return sessionIdRef.current;
  }, []);

  const loadHistory = useCallback(async (sid: string, options?: { showLoader?: boolean }) => {
    if (!sid) return;
    if (options?.showLoader) setChatLoading(true);
    try {
      const res = await fetch(`/api/chat?sessionId=${encodeURIComponent(sid)}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (data.unavailable) {
        setChatUnavailable(true);
        return;
      }
      if (res.ok) {
        setChatUnavailable(false);
        setConversation(data.conversation ?? null);
        setMessages(data.messages ?? []);
      }
    } catch {
      // Ignore transient network errors
    } finally {
      if (options?.showLoader) setChatLoading(false);
    }
  }, []);

  // Open widget via custom event (e.g. "Request an App" card in catalog)
  useEffect(() => {
    if (hidden) return;
    function onOpenChat(e: Event) {
      const custom = e as CustomEvent<{ view?: WidgetView }>;
      const targetView = custom.detail?.view ?? 'menu';
      setOpen(true);
      setView(targetView);
      if (targetView === 'request') {
        setReqSuccess(false);
        setReqError(null);
      }
    }
    window.addEventListener('payly:open-chat', onOpenChat);
    return () => window.removeEventListener('payly:open-chat', onOpenChat);
  }, [hidden]);

  // Load existing conversation when chat view opens
  useEffect(() => {
    if (hidden || !open || view !== 'chat') return;
    let cancelled = false;
    const sid = ensureSessionId();
    (async () => {
      try {
        const res = await fetch(`/api/chat?sessionId=${encodeURIComponent(sid)}`, { cache: 'no-store' });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (data.unavailable) {
          setChatUnavailable(true);
          return;
        }
        if (res.ok) {
          setChatUnavailable(false);
          setConversation(data.conversation ?? null);
          setMessages(data.messages ?? []);
        }
      } catch {
        // Ignore transient network errors
      } finally {
        if (!cancelled) setChatLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hidden, open, view, ensureSessionId]);

  // Realtime broadcast subscription for instant admin replies
  useEffect(() => {
    if (hidden || !open || view !== 'chat' || !conversation?.id) return;
    let supabase: ReturnType<typeof createClient> | null = null;
    try {
      supabase = createClient();
    } catch {
      return;
    }

    const channel = supabase
      .channel(`payly-chat-${conversation.id}`)
      .on('broadcast', { event: 'message' }, (payload) => {
        const msg = payload.payload as ChatMessage | undefined;
        if (msg?.id && msg.conversation_id === conversation.id) {
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        }
      })
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  }, [hidden, open, view, conversation?.id]);

  // Fallback polling while chat thread is open
  useEffect(() => {
    if (hidden || !open || view !== 'chat' || !conversation?.id || chatUnavailable) return;
    const sid = ensureSessionId();
    const id = window.setInterval(() => {
      void loadHistory(sid);
    }, 8000);
    return () => window.clearInterval(id);
  }, [hidden, open, view, conversation?.id, chatUnavailable, ensureSessionId, loadHistory]);

  useEffect(() => {
    if (open && view === 'chat') {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, view, messages.length]);

  if (hidden) return null;

  async function notifyAdminChannel(msg: ChatMessage) {
    try {
      const supabase = createClient();
      const ch = supabase.channel('payly-chat-admin');
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          ch.send({ type: 'broadcast', event: 'refresh', payload: { conversationId: msg.conversation_id } }).finally(() => {
            supabase.removeChannel(ch);
          });
        }
      });
    } catch {
      // Admin inbox polling & postgres_changes handle sync
    }
  }

  async function handleStartChat(e: React.FormEvent) {
    e.preventDefault();
    if (!visitorName.trim() || !chatInput.trim()) return;
    setChatSending(true);
    setChatError(null);
    const sid = ensureSessionId();

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: sid,
          visitorName: visitorName.trim(),
          visitorEmail: visitorEmail.trim(),
          message: chatInput.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.unavailable) {
        setChatUnavailable(true);
        setChatError(
          isAr
            ? 'الدردشة المباشرة بتتجهز حالياً، جرب تاني بعد شوية.'
            : 'Live chat is being initialized. Please try again shortly.'
        );
        return;
      }
      if (!res.ok) {
        setChatError(
          data.error ?? (isAr ? 'معرفناش نبدأ المحادثة، جرب تاني.' : 'Could not start the chat. Please try again.')
        );
        return;
      }
      setConversation(data.conversation);
      setMessages(data.messages ?? []);
      setChatInput('');
      if (data.message) notifyAdminChannel(data.message as ChatMessage);
    } catch {
      setChatError(isAr ? 'في مشكلة في الاتصال بالإنترنت.' : 'Network error. Please try again.');
    } finally {
      setChatSending(false);
    }
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!conversation || !chatInput.trim()) return;
    setChatSending(true);
    setChatError(null);

    try {
      const res = await fetch('/api/chat/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: conversation.id,
          sessionId: ensureSessionId(),
          message: chatInput.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setChatError(
          data.error ?? (isAr ? 'معرفناش نبعت الرسالة، جرب تاني.' : 'Could not send message. Please try again.')
        );
        return;
      }
      const sent = data.message as ChatMessage;
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      setChatInput('');
      notifyAdminChannel(sent);
    } catch {
      setChatError(isAr ? 'في مشكلة في الاتصال بالإنترنت.' : 'Network error. Please try again.');
    } finally {
      setChatSending(false);
    }
  }

  function startNewConversation() {
    const fresh = `guest_${crypto.randomUUID().replace(/-/g, '')}`;
    try {
      window.localStorage.setItem(SESSION_KEY, fresh);
    } catch {
      // ignore
    }
    sessionIdRef.current = fresh;
    setConversation(null);
    setMessages([]);
    setChatInput('');
    setChatError(null);
  }

  async function handleSubmitRequest(e: React.FormEvent) {
    e.preventDefault();
    if (productName.trim().length < 2) {
      setReqError(isAr ? 'اكتب اسم التطبيق أو اللعبة أو المنتج.' : 'Please enter the app, game, or product name.');
      return;
    }
    setReqSubmitting(true);
    setReqError(null);
    try {
      const res = await fetch('/api/product-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productName: productName.trim(),
          details: details.trim(),
          contactInfo: contactInfo.trim(),
          sessionId: ensureSessionId(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setReqError(
          data.unavailable
            ? isAr
              ? 'نموذج الطلبات بيتجهز حالياً، جرب تاني بعد شوية.'
              : 'The request form is being initialized. Please try again soon.'
            : data.error ?? (isAr ? 'معرفناش نبعت طلبك، جرب تاني.' : 'Could not submit your request. Please try again.')
        );
        return;
      }
      setReqSuccess(true);
      setProductName('');
      setDetails('');
      setContactInfo('');
    } catch {
      setReqError(isAr ? 'في مشكلة في الاتصال بالإنترنت.' : 'Network error. Please try again.');
    } finally {
      setReqSubmitting(false);
    }
  }

  const bottomOffset = isProductDetail ? 'bottom-20 lg:bottom-5' : 'bottom-5';

  return (
    <div className={`fixed ${bottomOffset} end-5 z-40 flex flex-col items-end gap-3`}>
      {open && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label={isAr ? 'دردشة Payly المباشرة' : 'Payly Live Chat'}
          className="flex h-[480px] max-h-[calc(100vh-110px)] w-[345px] max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-2xl border border-accent/35 bg-surface shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-line bg-obsidian px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              {view !== 'menu' && (
                <button
                  type="button"
                  onClick={() => {
                    setView('menu');
                    setChatError(null);
                    setReqError(null);
                  }}
                  aria-label={isAr ? 'رجوع' : 'Back'}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-line text-ink-soft transition hover:border-accent/40 hover:text-ink"
                >
                  <svg viewBox="0 0 24 24" className={`h-4 w-4 ${isAr ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M15 18l-6-6 6-6" />
                  </svg>
                </button>
              )}
              <div>
                <p className="text-sm font-bold text-ink">
                  {view === 'menu'
                    ? isAr ? 'مساعدة Payly' : 'Payly Support'
                    : view === 'chat'
                    ? isAr ? 'الدردشة المباشرة' : 'Live Chat Support'
                    : isAr ? 'اطلب منتج أو اقتراح' : 'Request an App'}
                </p>
                <p className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                  {isAr ? 'متاحين للرد يومياً 12 ظ – 12 ص' : 'Online · 12 PM – 12 AM Cairo'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={isAr ? 'تصغير الدردشة' : 'Close chat'}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-line text-ink-soft transition hover:border-line-strong hover:text-ink"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>

          {/* Body */}
          {view === 'menu' && (
            <div className="flex flex-1 flex-col justify-center gap-3 p-5">
              <div className="mb-2">
                <h3 className="font-display text-xl font-semibold text-ink">
                  {isAr ? 'أهلاً بيك في Payly 👋' : 'Hey there! How can we help?'}
                </h3>
                <p className="mt-1.5 text-xs leading-5 text-ink-soft">
                  {isAr
                    ? 'ابعتلنا سؤال مباشر عن طلبك أو اطلب تطبيق أو لعبة نضيفها للمتجر.'
                    : 'Chat directly with our team or request an app, account, or game top-up to add to our catalog.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setView('chat')}
                className="group flex items-start gap-3.5 rounded-xl border border-accent/35 bg-accent-pale/55 p-4 text-start transition hover:border-accent hover:bg-accent-pale"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-on-accent">
                  <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                  </svg>
                </span>
                <div>
                  <p className="text-sm font-semibold text-ink">
                    {isAr ? 'دردشة مباشرة مع الدعم' : 'Live Chat Support'}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    {isAr ? 'كلّمنا مباشرة بخصوص طلبك أو الدفع.' : 'Message us in real time about orders or payments.'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setView('request');
                  setReqSuccess(false);
                  setReqError(null);
                }}
                className="group flex items-start gap-3.5 rounded-xl border border-line bg-recessed/70 p-4 text-start transition hover:border-accent/45 hover:bg-recessed"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-accent/35 bg-surface text-accent-bright">
                  <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </span>
                <div>
                  <p className="text-sm font-semibold text-ink">
                    {isAr ? 'اطلب تطبيق / سيب اقتراح' : 'Request an App / Leave a Suggestion'}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    {isAr ? 'قولنا التطبيق أو الشحن اللي نفسك تشوفه عندنا.' : 'Tell us what app, game top-up, or product to add next.'}
                  </p>
                </div>
              </button>
            </div>
          )}

          {view === 'chat' && (
            <div className="flex flex-1 flex-col overflow-hidden">
              {chatLoading ? (
                <div className="flex flex-1 items-center justify-center text-xs text-ink-soft">
                  {isAr ? 'جاري تحميل المحادثة…' : 'Loading conversation…'}
                </div>
              ) : !conversation ? (
                <form onSubmit={handleStartChat} className="flex flex-1 flex-col justify-between gap-3 overflow-y-auto p-4">
                  <div className="space-y-3">
                    <p className="text-xs leading-5 text-ink-soft">
                      {isAr
                        ? 'اكتب اسمك ورسالتك وهنرد عليك هنا مباشرة. محادثتك بتتحفظ على جهازك.'
                        : 'Enter your name and message to start chatting with us right away.'}
                    </p>
                    <label className="block text-xs font-medium text-ink">
                      {isAr ? 'الاسم' : 'Your name'}
                      <input
                        value={visitorName}
                        onChange={(e) => setVisitorName(e.target.value)}
                        required
                        maxLength={100}
                        placeholder={isAr ? 'مثال: أحمد' : 'e.g. Ahmed'}
                        className="input mt-1 py-2 text-xs"
                      />
                    </label>
                    <label className="block text-xs font-medium text-ink">
                      {isAr ? 'الإيميل (اختياري)' : 'Email (optional)'}
                      <input
                        type="email"
                        value={visitorEmail}
                        onChange={(e) => setVisitorEmail(e.target.value)}
                        maxLength={160}
                        placeholder="you@example.com"
                        className="input mt-1 py-2 text-xs"
                      />
                    </label>
                    <label className="block text-xs font-medium text-ink">
                      {isAr ? 'رسالتك' : 'Message'}
                      <textarea
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        required
                        rows={3}
                        maxLength={2000}
                        placeholder={isAr ? 'ازاي نقدر نساعدك؟' : 'How can we help you?'}
                        className="input mt-1 text-xs"
                      />
                    </label>
                    {chatError && (
                      <p role="alert" className="rounded-lg border border-danger/35 bg-danger-bg px-3 py-2 text-[11px] text-danger">
                        {chatError}
                      </p>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={chatSending || chatUnavailable}
                    className="btn-primary w-full py-2.5 text-xs disabled:opacity-60"
                  >
                    {chatSending
                      ? isAr ? 'جاري الإرسال…' : 'Starting chat…'
                      : isAr ? 'ابدأ المحادثة' : 'Start live chat'}
                  </button>
                </form>
              ) : (
                <>
                  <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
                    {messages.map((m) => (
                      <div
                        key={m.id}
                        className={`flex ${m.sender_type === 'user' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs leading-5 ${
                            m.sender_type === 'user'
                              ? 'bg-accent text-on-accent'
                              : 'border border-line bg-recessed text-ink'
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{m.message}</p>
                          <p
                            className={`mt-1 text-[10px] ${
                              m.sender_type === 'user' ? 'text-on-accent/70' : 'text-ink-muted'
                            }`}
                          >
                            {m.sender_type === 'admin' ? (isAr ? 'فريق Payly' : 'Payly Team') : (isAr ? 'أنت' : 'You')} ·{' '}
                            {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                      </div>
                    ))}
                    <div ref={bottomRef} />
                  </div>

                  {chatError && (
                    <p role="alert" className="mx-3 mb-1 rounded-lg border border-danger/35 bg-danger-bg px-3 py-1.5 text-[11px] text-danger">
                      {chatError}
                    </p>
                  )}

                  {conversation.status === 'closed' ? (
                    <div className="border-t border-line bg-recessed/50 p-3 text-center">
                      <p className="text-xs text-ink-soft">
                        {isAr ? 'تم إغلاق هذه المحادثة.' : 'This conversation has been marked resolved.'}
                      </p>
                      <button
                        type="button"
                        onClick={startNewConversation}
                        className="mt-2 btn-primary px-4 py-1.5 text-xs"
                      >
                        {isAr ? 'ابدأ محادثة جديدة' : 'Start a new chat'}
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleSendMessage} className="flex items-center gap-2 border-t border-line bg-obsidian p-3">
                      <input
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder={isAr ? 'اكتب رسالتك…' : 'Type a message…'}
                        disabled={chatSending}
                        maxLength={2000}
                        className="input flex-1 py-2 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={chatSending || !chatInput.trim()}
                        className="btn-primary px-3.5 py-2 text-xs disabled:opacity-60"
                      >
                        {isAr ? 'إرسال' : 'Send'}
                      </button>
                    </form>
                  )}
                </>
              )}
            </div>
          )}

          {view === 'request' && (
            <div className="flex flex-1 flex-col overflow-y-auto p-4">
              {reqSuccess ? (
                <div className="flex flex-1 flex-col items-center justify-center text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full border border-accent/40 bg-accent-pale text-xl text-accent-bright">
                    ✓
                  </span>
                  <h4 className="mt-4 font-display text-lg font-semibold text-ink">
                    {isAr ? 'وصلنا طلبك بنجاح!' : 'Request received!'}
                  </h4>
                  <p className="mt-2 max-w-[26ch] text-xs leading-5 text-ink-soft">
                    {isAr
                      ? 'شكراً إنك شاركتنا اقتراحك. هنراجع الطلب ونحاول نوفره في المتجر قريب جداً. لو سبت إيميلك، راجع مجلد الـ Spam كمان لو مش لاقي الإيميل في صندوق الوارد.'
                      : "Thanks for the suggestion. Our team reviews every request and works to add popular items soon. If you shared your email, check your spam/junk folder too if you don't see our email in your inbox."}
                  </p>
                  <button
                    type="button"
                    onClick={() => setReqSuccess(false)}
                    className="btn-secondary mt-5 px-4 py-2 text-xs"
                  >
                    {isAr ? 'اطلب منتج تاني' : 'Submit another request'}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmitRequest} className="flex flex-1 flex-col justify-between gap-3">
                  <div className="space-y-3">
                    <p className="text-xs leading-5 text-ink-soft">
                      {isAr
                        ? 'مش لاقي التطبيق أو شحن اللعبة اللي عايزه؟ ابعتلنا التفاصيل وهنشتغل على إضافته.'
                        : "Can't find an app, account, or in-game top-up? Let us know and we'll look into adding it."}
                    </p>
                    <label className="block text-xs font-medium text-ink">
                      {isAr ? 'اسم التطبيق / اللعبة / المنتج *' : 'App, game, or product name *'}
                      <input
                        value={productName}
                        onChange={(e) => setProductName(e.target.value)}
                        required
                        maxLength={160}
                        placeholder={isAr ? 'مثال: Midjourney / شدات PUBG' : 'e.g. Midjourney, PUBG UC, Valorant VP'}
                        className="input mt-1 py-2 text-xs"
                      />
                    </label>
                    <label className="block text-xs font-medium text-ink">
                      {isAr ? 'تفاصيل أو السعر المتوقع (اختياري)' : 'Notes or expected price (optional)'}
                      <textarea
                        value={details}
                        onChange={(e) => setDetails(e.target.value)}
                        rows={3}
                        maxLength={2000}
                        placeholder={isAr ? 'الباقة اللي محتاجها، المدة، أو أي ملاحظة' : 'Plan type, duration, region, or target EGP price'}
                        className="input mt-1 text-xs"
                      />
                    </label>
                    <label className="block text-xs font-medium text-ink">
                      {isAr ? 'إيميل أو واتساب للتواصل (اختياري)' : 'Email or WhatsApp (optional)'}
                      <input
                        value={contactInfo}
                        onChange={(e) => setContactInfo(e.target.value)}
                        maxLength={160}
                        placeholder={isAr ? 'علشان نبلغك أول ما يتوفر' : "So we can notify you once it's added"}
                        className="input mt-1 py-2 text-xs"
                      />
                    </label>
                    {reqError && (
                      <p role="alert" className="rounded-lg border border-danger/35 bg-danger-bg px-3 py-2 text-[11px] text-danger">
                        {reqError}
                      </p>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={reqSubmitting}
                    className="btn-primary w-full py-2.5 text-xs disabled:opacity-60"
                  >
                    {reqSubmitting
                      ? isAr ? 'جاري الإرسال…' : 'Submitting…'
                      : isAr ? 'إرسال الطلب' : 'Send request'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      )}

      {/* Floating bubble button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={isAr ? 'افتح الدردشة المباشرة' : 'Open live chat'}
        className="flex h-14 w-14 items-center justify-center rounded-full border border-accent/60 bg-accent text-on-accent shadow-lg shadow-black/50 transition hover:scale-105 hover:bg-accent-bright focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {open ? (
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
        )}
      </button>
    </div>
  );
}
