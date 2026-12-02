import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Menu,
  Mic,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { ShlokaCard } from './components/ShlokaCard';
import {
  createChat,
  deleteChat,
  listChats,
  listMessages,
  saveMessage,
} from './lib/chatStore';
import { getApiUrl } from './lib/api';
import {
  isSpeechSupported,
  speakSarathiReply,
  stopSpeaking,
} from './lib/voiceSpeaker';
import { useVoiceRecorder } from './hooks/useVoiceRecorder';
import type { ChatMessage, ChatSession } from './lib/supabase';

const HANDS_FREE_STORAGE_KEY = 'sarathi_hands_free';

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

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
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [autoSpeak, setAutoSpeak] = useState<boolean>(() => {
    try {
      return localStorage.getItem(HANDS_FREE_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const autoSpeakRef = useRef(autoSpeak);
  autoSpeakRef.current = autoSpeak;

  const speechAvailable = isSpeechSupported();

  const toggleAutoSpeak = () => {
    setAutoSpeak((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(HANDS_FREE_STORAGE_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      if (!next) {
        stopSpeaking();
        setSpeakingMsgId(null);
      }
      return next;
    });
  };

  const handleStopSpeaking = useCallback(() => {
    stopSpeaking();
    setSpeakingMsgId(null);
  }, []);

  const handleSpeakMessage = useCallback(
    (msg: ChatMessage) => {
      if (speakingMsgId === msg.id) {
        handleStopSpeaking();
        return;
      }
      setSpeakingMsgId(msg.id);
      void speakSarathiReply(
        {
          shlokaRef: msg.shloka_ref,
          shlokaSanskrit: msg.shloka_sanskrit,
          shlokaHindi: msg.shloka_hindi,
          guidance: msg.content,
        },
        {
          onStart: () => setSpeakingMsgId(msg.id),
          onEnd: () =>
            setSpeakingMsgId((current) => (current === msg.id ? null : current)),
          onError: () =>
            setSpeakingMsgId((current) => (current === msg.id ? null : current)),
        }
      );
    },
    [handleStopSpeaking, speakingMsgId]
  );

  // Stop speech on unmount
  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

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
    handleStopSpeaking();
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
      handleStopSpeaking();
      setActiveChatId(null);
      setMessages([]);
    }
  };

  const sendMessage = useCallback(
    async (textOverride?: string) => {
      const text = (textOverride ?? input).trim();
      if (!text || isLoading) return;

      handleStopSpeaking();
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

        const res = await fetch(getApiUrl('/api/chat'), {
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

        if (autoSpeakRef.current) {
          handleSpeakMessage(savedAssistantMsg);
        }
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
    },
    [activeChatId, handleSpeakMessage, handleStopSpeaking, input, isLoading, messages]
  );

  const {
    isRecording,
    isTranscribing,
    recordingSeconds,
    startRecording,
    stopRecording,
    cancelRecording,
  } = useVoiceRecorder({
    onBeforeStart: () => {
      handleStopSpeaking();
      setErrorMsg(null);
    },
    onTranscribed: (transcribedText) => {
      if (autoSpeakRef.current) {
        void sendMessage(transcribedText);
      } else {
        setInput((prev) =>
          prev.trim().length > 0 ? `${prev.trim()} ${transcribedText}` : transcribedText
        );
        textareaRef.current?.focus();
      }
    },
    onError: (msg) => {
      setErrorMsg(msg);
    },
  });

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
          handleStopSpeaking();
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

          <div className="flex items-center gap-2">
            {speechAvailable && (
              <button
                type="button"
                onClick={toggleAutoSpeak}
                aria-pressed={autoSpeak}
                title={
                  autoSpeak
                    ? 'Hands-Free Voice Mode ON'
                    : 'Hands-Free Voice Mode OFF'
                }
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                  autoSpeak
                    ? 'border-[#D4AF37]/60 bg-[#D4AF37]/20 text-[#F2D06B]'
                    : 'border-[#D4AF37]/20 bg-[#1D1714] text-[#A89B8C] hover:text-[#E7C666]'
                }`}
              >
                {autoSpeak ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">
                  {autoSpeak ? 'Hands-Free ON' : 'Hands-Free'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/25 bg-[#1D1714] px-3 py-1.5 text-xs font-medium text-[#E7C666] transition hover:bg-[#271F1B]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New Samvaad</span>
            </button>
          </div>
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
                        {speechAvailable && (
                          <div className="mt-3 flex items-center justify-end border-t border-[#D4AF37]/10 pt-2.5">
                            <button
                              type="button"
                              onClick={() => handleSpeakMessage(msg)}
                              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-medium transition ${
                                speakingMsgId === msg.id
                                  ? 'border-[#D4AF37]/60 bg-[#D4AF37]/20 text-[#F2D06B]'
                                  : 'border-[#D4AF37]/20 bg-[#231B17] text-[#C9BEB0] hover:border-[#D4AF37]/45 hover:text-[#E7C666]'
                              }`}
                            >
                              {speakingMsgId === msg.id ? (
                                <>
                                  <Square className="h-3 w-3 fill-current" />
                                  <span>Stop</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="h-3.5 w-3.5" />
                                  <span>Sunein</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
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
            {isRecording ? (
              <div className="flex min-h-[40px] flex-1 items-center justify-between gap-3 px-2">
                <div className="flex items-center gap-3">
                  <span className="relative flex h-3 w-3 items-center justify-center">
                    <span className="animate-mic-ring absolute inline-flex h-full w-full rounded-full bg-[#D4AF37]" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#F2D06B]" />
                  </span>
                  <span className="text-sm font-medium text-[#F2D06B]">
                    Boliyega mitra...
                  </span>
                  <span className="rounded-md bg-[#2A201B] px-2 py-0.5 font-mono text-xs text-[#E7C666]">
                    {formatTimer(recordingSeconds)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={cancelRecording}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D4AF37]/25 bg-[#261D18] text-[#C9BEB0] transition hover:text-[#F5EFE6]"
                  aria-label="Cancel recording"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  isTranscribing
                    ? 'Sun raha hoon...'
                    : 'Apni baat likho mitra...'
                }
                disabled={isLoading || isTranscribing}
                className="max-h-32 min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2 text-[15px] text-[#F5EFE6] placeholder-[#8C7E70] focus:outline-none disabled:opacity-60"
              />
            )}

            {/* Tactile Mic Button */}
            <div className="relative shrink-0">
              {isRecording && (
                <span className="animate-mic-ring pointer-events-none absolute inset-0 rounded-xl border-2 border-[#D4AF37]" />
              )}
              <button
                type="button"
                onClick={isRecording ? stopRecording : () => void startRecording()}
                disabled={isLoading || isTranscribing}
                className={`relative flex h-10 w-10 items-center justify-center rounded-xl border transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  isRecording
                    ? 'border-[#F2D06B] bg-[#D4AF37] text-[#14100E] shadow-[0_0_20px_rgba(212,175,55,0.45)]'
                    : 'border-[#D4AF37]/25 bg-[#261D18] text-[#E7C666] hover:border-[#D4AF37]/50 hover:bg-[#30241E]'
                }`}
                aria-label={isRecording ? 'Stop and transcribe' : 'Start voice input'}
                title={isRecording ? 'Tap to finish speaking' : 'Speak in Hinglish'}
              >
                {isRecording ? (
                  <Square className="h-4 w-4 fill-current" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => void sendMessage()}
              disabled={
                isLoading ||
                isRecording ||
                isTranscribing ||
                input.trim().length === 0
              }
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
