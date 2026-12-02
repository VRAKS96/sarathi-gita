import { MessageSquare, Plus, Trash2, X } from 'lucide-react';
import type { ChatSession } from '../lib/supabase';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  chats: ChatSession[];
  activeChatId: string | null;
  onSelectChat: (chatId: string) => void;
  onNewChat: () => void;
  onDeleteChat: (chatId: string) => void;
}

export function Sidebar({
  isOpen,
  onClose,
  chats,
  activeChatId,
  onSelectChat,
  onNewChat,
  onDeleteChat,
}: SidebarProps) {
  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/65 backdrop-blur-xs md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-[#D4AF37]/15 bg-[#191311] transition-transform duration-250 ease-out md:static md:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full md:hidden'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#D4AF37]/10 px-4 py-4">
          <div className="flex items-center gap-2.5">
            <img
              src="/icons/icon-192.svg"
              alt="Sarathi"
              className="h-7 w-7 rounded-lg"
            />
            <div>
              <h2 className="font-serif-display text-lg font-semibold tracking-wide text-[#F5EFE6]">
                Sarathi
              </h2>
              <p className="text-[11px] text-[#A89B8C]">Gita Samvaad</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#A89B8C] hover:bg-[#261E1A] hover:text-[#F5EFE6] md:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* New Samvaad Button */}
        <div className="p-3">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onClose();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/12 px-4 py-2.5 text-sm font-medium text-[#E7C666] transition hover:bg-[#D4AF37]/20 active:scale-[0.99]"
          >
            <Plus className="h-4 w-4" />
            New Samvaad
          </button>
        </div>

        {/* Saved Chats List */}
        <div className="flex-1 overflow-y-auto px-2 pb-4">
          <p className="px-2.5 py-1.5 text-[11px] font-medium tracking-wider text-[#8C7E70] uppercase">
            Pichle Samvaad
          </p>

          {chats.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-[#8C7E70]">
              Abhi koi samvaad save nahi hai.
            </p>
          ) : (
            <ul className="space-y-1">
              {chats.map((chat) => {
                const isActive = chat.id === activeChatId;
                return (
                  <li key={chat.id} className="group relative flex items-center">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectChat(chat.id);
                        onClose();
                      }}
                      className={`flex flex-1 items-center gap-2.5 rounded-xl px-3 py-2.5 pr-9 text-left text-sm transition ${
                        isActive
                          ? 'bg-[#261E1A] text-[#F5EFE6] ring-1 ring-[#D4AF37]/25'
                          : 'text-[#C9BEB0] hover:bg-[#211A16] hover:text-[#F5EFE6]'
                      }`}
                    >
                      <MessageSquare
                        className={`h-4 w-4 shrink-0 ${
                          isActive ? 'text-[#D4AF37]' : 'text-[#8C7E70]'
                        }`}
                      />
                      <span className="truncate">{chat.title}</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteChat(chat.id);
                      }}
                      className="absolute right-2 rounded-lg p-1.5 text-[#8C7E70] opacity-70 transition hover:bg-[#332620] hover:text-red-400 md:opacity-0 md:group-hover:opacity-100"
                      aria-label={`Delete ${chat.title}`}
                      title="Delete chat"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </>
  );
}
