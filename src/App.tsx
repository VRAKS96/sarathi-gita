import { useEffect, useRef, useState } from 'react';
import { Menu, Plus, RotateCcw, Send, Sparkles } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { ShlokaCard } from './components/ShlokaCard';
import {
  createChat,
  deleteChat,
  listChats,
  listMessages,
  saveMessage,
} from './lib/chatStore';
import type { ChatMessage, ChatSession } from './lib/supabase';

const MOOD_CHIPS = [
  'Bahut stress hai',
  'Decision lene mein confusion',
  'Gussa aa raha hai',
  'Mann shant nahi hai',
];

interface ApiSarathiResponse {
  shloka_ref: string;
  shloka_sanskrit: string;
  shloka_hindi: string;
  guidance: string;
  error?: string;
}

export default function App() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [chats, setChats] = useState<ChatSession[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Load saved chats on mount
  useEffect(() => {
    listChats().then((loaded) => {
      setChats(loaded);
    });
  }, []);

  // Load messages when switching active chat
  useEffect(() => {
    if (!activeChatId) {
      setMessages([]);
      return;
    }
    listMessages(activeChatId).then((loaded) => {
      setMessages(loaded);
    });
  }, [activeChatId]);

  // Smooth auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleNewChat = () => {
    setActiveChatId(null);
    setMessages([]);
    setErrorMsg(null);
    setLastFailedPrompt(null);
    textareaRef.current?.focus();
  };

  const handleDeleteChat = async (chatId: string) => {
    await deleteChat(chatId);
    setChats((prev) => prev.filter((c) => c.id !== chatId));
    if (activeChatId === chatId) {
      setActiveChatId(null);
      setMessages([]);
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || isLoading) return;

    setInput('');
    setErrorMsg(null);
    setLastFailedPrompt(null);
    setIsLoading(true);

    let currentChatId = activeChatId;
    try {
      if (!currentChatId) {
        const newSession = await createChat(text.slice(0, 48));
        currentChatId = newSession.id;
        setChats((prev) => [newSession, ...prev]);
        setActiveChatId(currentChatId);
      }

      // Persist & show user message immediately
      const savedUserMsg = await saveMessage({
        chat_id: currentChatId,
        role: 'user',
        content: text,
      });
      setMessages((prev) => [...prev, savedUserMsg]);

      const historyPayload = messages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: historyPayload,
        }),
      });

      const data = (await res.json()) as ApiSarathiResponse;

      if (!res.ok) {
        throw new Error(
          data.error ||
            'Sarathi abhi samvaad nahi kar pa rahe hain. Kripya phir try karein.'
        );
      }

      const savedAssistantMsg = await saveMessage({
        chat_id: currentChatId,
        role: 'assistant',
        content: data.guidance,
        shloka_ref: data.shloka_ref,
        shloka_sanskrit: data.shloka_sanskrit,
        shloka_hindi: data.shloka_hindi,
      });

      setMessages((prev) => [...prev, savedAssistantMsg]);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Network mein rukawat aayi hai, mitra. Phir se koshish karein.';
      setErrorMsg(msg);
      setLastFailedPrompt(text);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#14100E] text-[#F5EFE6]">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        chats={chats}
        activeChatId={activeChatId}
        onSelectChat={(id) => {
          setErrorMsg(null);
          setActiveChatId(id);
        }}
        onNewChat={handleNewChat}
        onDeleteChat={(id) => void handleDeleteChat(id)}
      />

      {/* Main Chat Container */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="flex shrink-0 items-center justify-between border-b border-[#D4AF37]/12 bg-[#14100E]/90 px-4 py-3 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              className="rounded-xl p-2 text-[#C9BEB0] transition hover:bg-[#231B17] hover:text-[#F5EFE6]"
              aria-label="Toggle chat history"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <span className="font-serif-display text-xl font-semibold tracking-wide text-[#F5EFE6]">
                Sarathi
              </span>
              <span className="rounded-full border border-[#D4AF37]/25 bg-[#D4AF37]/10 px-2 py-0.5 text-[10px] font-medium text-[#E7C666]">
                Gita AI
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleNewChat}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/25 bg-[#1D1714] px-3 py-1.5 text-xs font-medium text-[#E7C666] transition hover:bg-[#271F1B]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New Samvaad</span>
          </button>
        </header>

        {/* Scrollable Chat Area */}
        <main className="flex-1 overflow-y-auto px-4 py-6">
          <div className="mx-auto flex max-w-2xl flex-col">
            {messages.length === 0 && !isLoading ? (
              <div className="flex min-h-[62dvh] flex-col items-center justify-center text-center">
                <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#D4AF37]/25 bg-[#1D1714] shadow-[0_0_40px_rgba(212,175,55,0.12)]">
                  <img
                    src="/icons/icon-192.svg"
                    alt="Sarathi Lotus"
                    className="h-12 w-12"
                  />
                </div>

                <h1 className="font-serif-display mb-2 text-2xl font-semibold text-[#F5EFE6] sm:text-3xl">
                  Bolo mitra, aaj mann mein kya chal raha hai?
                </h1>
                <p className="mb-7 max-w-md text-sm leading-relaxed text-[#A89B8C]">
                  Apni uljhan, darr, ya sawaal bina jhijhak likho. Bhagavad Gita
                  ke gyaan se saath milkar raasta dhoondhte hain.
                </p>

                <div className="grid w-full max-w-lg grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {MOOD_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => void sendMessage(chip)}
                      className="flex items-center justify-between rounded-2xl border border-[#D4AF37]/20 bg-[#1B1512] px-4 py-3 text-left text-sm text-[#E8DFD3] transition hover:border-[#D4AF37]/45 hover:bg-[#241C18] active:scale-[0.99]"
                    >
                      <span>{chip}</span>
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#D4AF37]/75" />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-6 pb-4">
                {messages.map((msg) =>
                  msg.role === 'user' ? (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl rounded-br-sm border border-[#D4AF37]/20 bg-[#261D18] px-4 py-3 text-[15px] leading-relaxed text-[#F5EFE6] shadow-sm sm:max-w-[75%]">
                        {msg.content}
                      </div>
                    </div>
                  ) : (
                    <div key={msg.id} className="flex flex-col items-start">
                      <div className="mb-1.5 flex items-center gap-2 pl-1">
                        <span className="h-2 w-2 rounded-full bg-[#D4AF37]" />
                        <span className="text-xs font-medium tracking-wide text-[#D4AF37]">
                          Shri Krishna
                        </span>
                      </div>
                      <div className="w-full rounded-2xl rounded-tl-sm border border-[#D4AF37]/15 bg-[#1A1412] p-4 shadow-md">
                        {msg.shloka_ref && msg.shloka_sanskrit && (
                          <ShlokaCard
                            shlokaRef={msg.shloka_ref}
                            sanskrit={msg.shloka_sanskrit}
                            hindi={msg.shloka_hindi || ''}
                          />
                        )}
                        <div className="whitespace-pre-line text-[15px] leading-relaxed text-[#F5EFE6]/92">
                          {msg.content}
                        </div>
                      </div>
                    </div>
                  )
                )}

                {isLoading && (
                  <div className="flex flex-col items-start">
                    <div className="mb-1.5 flex items-center gap-2 pl-1">
                      <span className="animate-pulse-soft h-2 w-2 rounded-full bg-[#D4AF37]" />
                      <span className="text-xs font-medium tracking-wide text-[#D4AF37]">
                        Shri Krishna
                      </span>
                    </div>
                    <div className="rounded-2xl rounded-tl-sm border border-[#D4AF37]/15 bg-[#1A1412] px-4 py-3.5 text-sm text-[#C9BEB0]">
                      Krishna vichar kar rahe hain...
                    </div>
                  </div>
                )}

                {errorMsg && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-500/30 bg-red-950/25 px-4 py-3 text-sm text-red-200">
                    <span>{errorMsg}</span>
                    {lastFailedPrompt && (
                      <button
                        type="button"
                        onClick={() => void sendMessage(lastFailedPrompt)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-red-400/30 bg-red-900/30 px-3 py-1.5 text-xs font-medium text-red-100 hover:bg-red-900/50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Retry
                      </button>
                    )}
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </main>

        {/* Bottom Input Bar */}
        <footer className="shrink-0 border-t border-[#D4AF37]/12 bg-[#14100E]/95 px-4 py-3 backdrop-blur-md">
          <div className="mx-auto flex max-w-2xl items-end gap-2 rounded-2xl border border-[#D4AF37]/25 bg-[#1D1714] p-2 focus-within:border-[#D4AF37]/55">
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Apni baat likho mitra..."
              disabled={isLoading}
              className="max-h-32 min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2 text-[15px] text-[#F5EFE6] placeholder-[#8C7E70] focus:outline-none disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => void sendMessage()}
              disabled={isLoading || input.trim().length === 0}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D4AF37] text-[#14100E] transition hover:bg-[#E2BE4C] disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Send message"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
