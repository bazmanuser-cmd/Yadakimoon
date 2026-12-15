import React, { useEffect, useState } from 'react';
import { MessageSquare, Send, UserPlus } from 'lucide-react';
import type { ChatMessage, Conversation, UserProfile } from '../../types/domain';

interface ChatWorkspaceProps {
  isMobile: boolean;
  currentUid: string;
  currentName: string;
  conversations: Conversation[];
  messagesByConv: Record<string, ChatMessage[]>;
  sellers: UserProfile[];
  onLoadMessages: (convId: string) => Promise<void>;
  onSendMessage: (convId: string, text: string, partRefCode?: string) => Promise<void>;
  onStartConversation: (targetUid: string, targetName: string, subject: string) => Promise<string>;
}

export const ChatWorkspace: React.FC<ChatWorkspaceProps> = ({
  isMobile,
  currentUid,
  conversations,
  messagesByConv,
  sellers,
  onLoadMessages,
  onSendMessage,
  onStartConversation,
}) => {
  const [selectedId, setSelectedId] = useState<string>(conversations[0]?.id || '');
  const [searchConv, setSearchConv] = useState('');
  const [draftText, setDraftText] = useState('');
  const [partRefCode, setPartRefCode] = useState('');
  const [sending, setSending] = useState(false);

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [targetSellerUid, setTargetSellerUid] = useState(sellers[0]?.uid || '');
  const [newSubject, setNewSubject] = useState('استعلام موجودی و قیمت قطعه');

  useEffect(() => {
    if (!selectedId && conversations[0]?.id) {
      setSelectedId(conversations[0].id);
    }
  }, [conversations, selectedId]);

  useEffect(() => {
    if (selectedId) {
      void onLoadMessages(selectedId);
    }
  }, [selectedId, onLoadMessages]);

  const filteredConvs = conversations.filter(
    (c) =>
      !searchConv.trim() ||
      c.subject.includes(searchConv) ||
      (c.participantAName || '').includes(searchConv) ||
      (c.participantBName || '').includes(searchConv),
  );

  const activeConv = conversations.find((c) => c.id === selectedId) || null;
  const activeMessages = activeConv ? messagesByConv[activeConv.id] || [] : [];

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !draftText.trim()) return;
    setSending(true);
    try {
      await onSendMessage(activeConv.id, draftText.trim(), partRefCode.trim() || undefined);
      setDraftText('');
      setPartRefCode('');
    } finally {
      setSending(false);
    }
  };

  const handleCreateConv = async (e: React.FormEvent) => {
    e.preventDefault();
    const seller = sellers.find((s) => s.uid === targetSellerUid);
    if (!seller) return;
    const convId = await onStartConversation(
      seller.uid,
      seller.businessName || seller.displayName,
      newSubject.trim() || 'گفت‌وگوی مستقیم قطعه',
    );
    setSelectedId(convId);
    setNewChatOpen(false);
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[540px]">
      {/* Conversations List */}
      <div className={`lg:col-span-4 border-b lg:border-b-0 lg:border-l border-slate-200 dark:border-slate-800 flex flex-col ${isMobile && activeConv ? 'max-h-72' : ''}`}>
        <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-amber-500" />
              <span>گفت‌وگوهای مستقیم ({conversations.length.toLocaleString('fa-IR')})</span>
            </h2>
            <button
              type="button"
              onClick={() => setNewChatOpen((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>گفت‌وگوی جدید</span>
            </button>
          </div>
          <input
            type="search"
            value={searchConv}
            onChange={(e) => setSearchConv(e.target.value)}
            placeholder="جست‌وجو در مخاطبان یا موضوع..."
            className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none"
          />
          {newChatOpen && sellers.length > 0 && (
            <form onSubmit={(e) => void handleCreateConv(e)} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 space-y-2">
              <select
                value={targetSellerUid}
                onChange={(e) => setTargetSellerUid(e.target.value)}
                aria-label="انتخاب مخاطب"
                className="w-full h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
              >
                {sellers.map((s) => (
                  <option key={s.uid} value={s.uid}>
                    {s.businessName || s.displayName} ({s.city})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                placeholder="موضوع گفت‌وگو..."
                className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
              />
              <button
                type="submit"
                className="w-full h-9 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer"
              >
                شروع مکالمه
              </button>
            </form>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {filteredConvs.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-500">گفت‌وگویی ثبت نشده است.</p>
          ) : (
            filteredConvs.map((c) => {
              const otherName = c.participantA === currentUid ? c.participantBName || c.participantB : c.participantAName || c.participantA;
              const isActive = c.id === selectedId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full p-3.5 text-right transition-colors cursor-pointer ${
                    isActive ? 'bg-amber-500/10' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{otherName}</p>
                  <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400 truncate mt-0.5">{c.subject}</p>
                  {c.lastMessage && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-1">{c.lastMessage}</p>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Active Thread */}
      <div className="lg:col-span-8 flex flex-col">
        {!activeConv ? (
          <div className="flex-1 flex items-center justify-center p-8 text-sm text-slate-500">
            یک گفت‌وگو را انتخاب کنید یا گفت‌وگوی جدیدی آغاز نمایید.
          </div>
        ) : (
          <>
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {activeConv.participantA === currentUid
                    ? activeConv.participantBName || activeConv.participantB
                    : activeConv.participantAName || activeConv.participantA}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{activeConv.subject}</p>
              </div>
              <span className="text-[11px] text-slate-400">مکالمه خصوصی رمزنگاری‌شده در مسیر سرور</span>
            </div>

            <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[380px]">
              {activeMessages.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">هنوز پیامی در این مکالمه ارسال نشده است.</p>
              ) : (
                activeMessages.map((msg) => {
                  const mine = msg.senderId === currentUid;
                  return (
                    <div key={msg.id} className={`flex ${mine ? 'justify-start' : 'justify-end'}`}>
                      <div
                        className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs space-y-1 ${
                          mine
                            ? 'bg-amber-500 text-slate-950 font-medium'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {msg.partRefCode && (
                          <p className="text-[10px] font-tech opacity-80">کد مرجع قطعه: {msg.partRefCode}</p>
                        )}
                        <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={(e) => void handleSend(e)} className="p-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={partRefCode}
                  onChange={(e) => setPartRefCode(e.target.value)}
                  placeholder="کد OEM یا فنی (اختیاری)"
                  className="sm:w-44 h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-tech outline-none"
                />
                <div className="flex-1 flex gap-2">
                  <input
                    type="text"
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder="پیام خود را بنویسید..."
                    className="flex-1 h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draftText.trim()}
                    aria-label="ارسال پیام"
                    className="min-w-[44px] h-10 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>ارسال</span>
                  </button>
                </div>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
