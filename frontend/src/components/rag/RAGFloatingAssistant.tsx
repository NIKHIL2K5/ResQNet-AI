import React, { FormEvent, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { BookOpen, ChevronDown, Loader2, MessageCircle, Plus, Send, Sparkles, X } from 'lucide-react';
import { apiFetch, isAuthRejection } from '../../lib/api';
import { useAuthStore } from '../../store/authStore';
import { RAGCitationsPanel } from './RAGCitationsPanel';

type ChatTurn = { role: 'user' | 'assistant'; content: string };
type ChatMessage = ChatTurn & { id: number; response?: any };

export function RAGFloatingAssistant({ className = '' }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { user, accessToken, isHydrated, setSession, clearSession, setHydrated } = useAuthStore();

  // /about is public and bypasses ProtectedRoutes, so restore an existing session here too.
  useEffect(() => {
    let active = true;
    if (!accessToken) {
      if (!isHydrated) setHydrated();
      return () => { active = false; };
    }
    if (user) return () => { active = false; };

    apiFetch<any>('/auth/me').then((me) => {
      if (active) setSession(me, accessToken, useAuthStore.getState().csrfToken || '');
    }).catch((err) => {
      // Only end the session on an explicit auth rejection, never on network errors / aborted requests.
      if (active && isAuthRejection(err)) clearSession();
    });
    return () => { active = false; };
  }, [accessToken, user, isHydrated, setSession, clearSession, setHydrated]);
  const ask = useMutation({
    mutationFn: ({ question, history }: { question: string; history: ChatTurn[] }) => apiFetch<any>('/rag/query', {
      method: 'POST',
      body: JSON.stringify({ query: question, module: 'ai_assistant', topK: 5, conversationHistory: history }),
    }),
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, ask.isPending]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const question = query.trim();
    if (question.length < 2 || !user || ask.isPending) return;
    const history = messages.slice(-10).map(({ role, content }) => ({ role, content }));
    setMessages((current) => [...current, { id: Date.now(), role: 'user', content: question }]);
    setQuery('');
    ask.mutate({ question, history }, {
      onSuccess: (response) => setMessages((current) => [...current, {
        id: Date.now() + 1,
        role: 'assistant',
        content: response.answer || 'I could not prepare an answer for that question.',
        response,
      }]),
      onError: (error) => setMessages((current) => [...current, {
        id: Date.now() + 1,
        role: 'assistant',
        content: error instanceof Error ? `I couldn’t complete that query: ${error.message}` : 'I couldn’t complete that query. Please try again.',
      }]),
    });
  };

  return (
    <div className={`fixed bottom-5 right-5 z-[60] flex flex-col items-end gap-3 sm:bottom-6 sm:right-6 ${className}`}>
      {open && (
        <section aria-label="ResQNet RAG assistant" className="flex max-h-[min(70vh,620px)] w-[min(92vw,400px)] flex-col overflow-hidden rounded-2xl border border-[#DCE5F0] bg-white shadow-2xl">
          <header className="flex items-center justify-between bg-[#193650] px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2563EB]"><Sparkles className="h-4 w-4" /></span>
              <div><h2 className="text-sm font-bold">ResQNet AI Assistant</h2><p className="text-[11px] text-blue-100">Evidence-backed answers from RAG</p></div>
            </div>
            <div className="flex items-center gap-1">
              {messages.length > 0 && <button type="button" disabled={ask.isPending} onClick={() => { setMessages([]); setQuery(''); ask.reset(); }} aria-label="Start a new chat" title="New chat" className="rounded-lg p-1.5 text-blue-100 hover:bg-white/10 disabled:opacity-50"><Plus className="h-4 w-4" /></button>}
              <button type="button" onClick={() => setOpen(false)} aria-label="Close assistant" className="rounded-lg p-1.5 text-blue-100 hover:bg-white/10"><X className="h-4 w-4" /></button>
            </div>
          </header>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
            {!isHydrated && accessToken ? (
              <div className="flex items-center gap-2 rounded-xl bg-blue-50 p-3 text-xs text-[#2563EB]"><Loader2 className="h-4 w-4 animate-spin" />Restoring your operator session…</div>
            ) : !user ? (
              <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-[#12304A]">
                <BookOpen className="mb-2 h-5 w-5 text-[#2563EB]" />
                <p className="font-semibold">Sign in to ask operational questions</p>
                <p className="mt-1 text-xs leading-relaxed text-[#64748B]">RAG answers use your authorized operational data and knowledge base access.</p>
                <Link to="/login" className="mt-3 inline-flex rounded-lg bg-[#2563EB] px-3 py-2 text-xs font-semibold text-white">Sign in to continue</Link>
              </div>
            ) : (
              <>
                <p className="text-xs leading-relaxed text-[#64748B]">Ask about response procedures, incidents, inventory, or logistics. Answers include their source citations.</p>
                {messages.length === 0 && <div className="rounded-xl border border-dashed border-[#DCE5F0] p-3 text-xs text-[#64748B]">Start a conversation. Follow-up questions use this thread for context and retrieve fresh evidence each turn.</div>}
                {messages.map((message) => <div key={message.id} className={message.role === 'user' ? 'ml-8 rounded-2xl rounded-br-sm bg-[#2563EB] p-3 text-xs leading-relaxed text-white' : 'mr-3 space-y-2'}>
                  {message.role === 'assistant' && <div className="rounded-2xl rounded-bl-sm border border-blue-100 bg-blue-50/70 p-3 text-xs leading-relaxed text-[#12304A]">
                    <div className="mb-1 flex items-center gap-1.5 font-semibold text-[#2563EB]"><Sparkles className="h-3.5 w-3.5" />{message.response?.intent === 'GENERAL_GREETING' ? 'ResQNet Assistant' : 'Evidence-grounded answer'}</div>
                    <p className="whitespace-pre-wrap">{message.content}</p>
                  </div>}
                  {message.role === 'user' && <p className="whitespace-pre-wrap">{message.content}</p>}
                  {message.response && message.response.intent !== 'GENERAL_GREETING' && <RAGCitationsPanel citations={message.response.citations || []} missingInformation={message.response.missingInformation || []} uncertainty={message.response.uncertainty} title="Sources" />}
                </div>)}
                {ask.isPending && <div className="mr-3 flex items-center gap-2 rounded-xl bg-blue-50 p-3 text-xs text-[#2563EB]"><Loader2 className="h-4 w-4 animate-spin" />Retrieving evidence and preparing an answer…</div>}
                <div ref={messagesEndRef} />
              </>
            )}
          </div>

          {user && <form onSubmit={submit} className="flex items-end gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <textarea aria-label="Ask the RAG assistant" rows={2} value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} placeholder="Message ResQNet AI…" className="min-h-[42px] flex-1 resize-none rounded-xl border border-[#DCE5F0] bg-white px-3 py-2 text-xs text-[#12304A] outline-none focus:border-[#2563EB]" />
            <button type="submit" aria-label="Send question" disabled={ask.isPending || query.trim().length < 2} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] text-white hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50"><Send className="h-4 w-4" /></button>
          </form>}
        </section>
      )}
      <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-label={open ? 'Close RAG assistant' : 'Open RAG assistant'} className="flex h-14 items-center gap-2 rounded-full bg-[#2563EB] px-5 text-sm font-semibold text-white shadow-lg shadow-blue-900/20 transition hover:-translate-y-0.5 hover:bg-[#1D4ED8]">
        {open ? <ChevronDown className="h-5 w-5" /> : <MessageCircle className="h-5 w-5" />}
        <span>{open ? 'Minimize' : 'Ask ResQNet AI'}</span>
      </button>
    </div>
  );
}
