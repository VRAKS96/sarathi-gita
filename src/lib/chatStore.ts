import { supabase, type ChatMessage, type ChatSession } from './supabase';

const LOCAL_CHATS_KEY = 'sarathi_chats_v1';
const LOCAL_MESSAGES_KEY = 'sarathi_messages_v1';

function readLocalChats(): ChatSession[] {
  try {
    const raw = localStorage.getItem(LOCAL_CHATS_KEY);
    return raw ? (JSON.parse(raw) as ChatSession[]) : [];
  } catch {
    return [];
  }
}

function writeLocalChats(chats: ChatSession[]) {
  try {
    localStorage.setItem(LOCAL_CHATS_KEY, JSON.stringify(chats));
  } catch {
    // ignore storage quota errors
  }
}

function readLocalMessages(chatId: string): ChatMessage[] {
  try {
    const raw = localStorage.getItem(LOCAL_MESSAGES_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, ChatMessage[]>) : {};
    return all[chatId] ?? [];
  } catch {
    return [];
  }
}

function writeLocalMessages(chatId: string, messages: ChatMessage[]) {
  try {
    const raw = localStorage.getItem(LOCAL_MESSAGES_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, ChatMessage[]>) : {};
    all[chatId] = messages;
    localStorage.setItem(LOCAL_MESSAGES_KEY, JSON.stringify(all));
  } catch {
    // ignore storage quota errors
  }
}

export async function listChats(): Promise<ChatSession[]> {
  if (supabase) {
    const { data, error } = await supabase
      .from('chats')
      .select('id, title, created_at')
      .order('created_at', { ascending: false });

    if (!error && data) {
      writeLocalChats(data);
      return data;
    }
  }
  return readLocalChats();
}

export async function createChat(title: string): Promise<ChatSession> {
  const cleanTitle = title.trim().slice(0, 60) || 'Naya Samvaad';

  if (supabase) {
    const { data, error } = await supabase
      .from('chats')
      .insert({ title: cleanTitle })
      .select('id, title, created_at')
      .single();

    if (!error && data) {
      const existing = readLocalChats();
      writeLocalChats([data, ...existing.filter((c) => c.id !== data.id)]);
      return data;
    }
  }

  const localChat: ChatSession = {
    id: crypto.randomUUID(),
    title: cleanTitle,
    created_at: new Date().toISOString(),
  };
  writeLocalChats([localChat, ...readLocalChats()]);
  return localChat;
}

export async function deleteChat(chatId: string): Promise<void> {
  if (supabase) {
    await supabase.from('messages').delete().eq('chat_id', chatId);
    await supabase.from('chats').delete().eq('id', chatId);
  }

  const remaining = readLocalChats().filter((c) => c.id !== chatId);
  writeLocalChats(remaining);
  try {
    const raw = localStorage.getItem(LOCAL_MESSAGES_KEY);
    if (raw) {
      const all = JSON.parse(raw) as Record<string, ChatMessage[]>;
      delete all[chatId];
      localStorage.setItem(LOCAL_MESSAGES_KEY, JSON.stringify(all));
    }
  } catch {
    // ignore
  }
}

export async function listMessages(chatId: string): Promise<ChatMessage[]> {
  if (supabase) {
    const { data, error } = await supabase
      .from('messages')
      .select(
        'id, chat_id, role, content, shloka_ref, shloka_sanskrit, shloka_hindi, created_at'
      )
      .eq('chat_id', chatId)
      .order('created_at', { ascending: true });

    if (!error && data) {
      writeLocalMessages(chatId, data as ChatMessage[]);
      return data as ChatMessage[];
    }
  }
  return readLocalMessages(chatId);
}

export async function saveMessage(
  msg: Omit<ChatMessage, 'id' | 'created_at'>
): Promise<ChatMessage> {
  if (supabase) {
    const { data, error } = await supabase
      .from('messages')
      .insert({
        chat_id: msg.chat_id,
        role: msg.role,
        content: msg.content,
        shloka_ref: msg.shloka_ref ?? null,
        shloka_sanskrit: msg.shloka_sanskrit ?? null,
        shloka_hindi: msg.shloka_hindi ?? null,
      })
      .select(
        'id, chat_id, role, content, shloka_ref, shloka_sanskrit, shloka_hindi, created_at'
      )
      .single();

    if (!error && data) {
      const typed = data as ChatMessage;
      const existing = readLocalMessages(msg.chat_id);
      writeLocalMessages(msg.chat_id, [...existing, typed]);
      return typed;
    }
  }

  const localMsg: ChatMessage = {
    ...msg,
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
  };
  const existing = readLocalMessages(msg.chat_id);
  writeLocalMessages(msg.chat_id, [...existing, localMsg]);
  return localMsg;
}
