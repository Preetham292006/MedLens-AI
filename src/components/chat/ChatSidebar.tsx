"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Activity,
  Plus,
  Search,
  MessageSquare,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
} from "lucide-react";

interface ConversationItem {
  id: string;
  title: string;
  updatedAt: string;
  messageCount: number;
}

interface ChatSidebarProps {
  conversations: ConversationItem[];
  activeConversationId?: string;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: string) => void;
  isOpen: boolean;
  onToggle: () => void;
}

export const ChatSidebar: React.FC<ChatSidebarProps> = ({
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
  isOpen,
  onToggle,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredConversations = conversations.filter((c) =>
    c.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <aside
      className={`bg-[#F1EEEA] text-[#30302E] border-r border-[#E7E2DC] flex flex-col h-full transition-all duration-300 z-30 ${
        isOpen ? "w-72" : "w-16"
      }`}
    >
      {/* Top Header & Branding */}
      <div className="h-16 px-4 border-b border-[#E7E2DC] flex items-center justify-between">
        {isOpen ? (
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href="/"
              className="w-9 h-9 rounded-xl bg-[#006C78] flex items-center justify-center text-white shadow-xs hover:bg-[#075B68] transition-colors"
              title="Return to MedLens Clinical Workspace"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <circle cx="10" cy="10" r="6" stroke="#86DFF0" strokeWidth="2.2" strokeLinecap="round" />
                <circle cx="14" cy="14" r="6" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="3 3" />
                <path d="M12 7V17M7 12H17" stroke="white" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </Link>
            <div className="min-w-0">
              <Link href="/" className="font-bold text-sm text-[#30302E] hover:text-[#006C78] transition-colors truncate block">
                Med<span className="text-[#006C78]">Lens</span>
              </Link>
              <span className="text-[10px] text-[#006C78] font-semibold block">
                AI Assistant
              </span>
            </div>
          </div>
        ) : (
          <Link
            href="/"
            className="w-9 h-9 mx-auto rounded-xl bg-[#006C78] flex items-center justify-center text-white shadow-xs hover:bg-[#075B68] transition-colors"
            title="Return to MedLens Workspace"
          >
            <Activity className="w-4 h-4" />
          </Link>
        )}

        <button
          type="button"
          onClick={onToggle}
          aria-label={isOpen ? "Collapse sidebar" : "Expand sidebar"}
          className={`p-1.5 rounded-lg text-[#777875] hover:text-[#30302E] hover:bg-[#EAE7E2] transition-colors ${
            !isOpen ? "mx-auto mt-2 hidden" : ""
          }`}
        >
          {isOpen ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </button>
      </div>

      {/* New Chat Button */}
      <div className="p-3">
        <button
          type="button"
          onClick={onNewChat}
          className={`w-full py-2.5 px-3 rounded-full bg-[#006C78] hover:bg-[#075B68] text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 shadow-xs cursor-pointer ${
            !isOpen ? "px-0" : ""
          }`}
          title="Start a new medical conversation"
        >
          <Plus className="w-4 h-4 flex-shrink-0" />
          {isOpen && <span>New Consultation</span>}
        </button>
      </div>

      {/* Search Input (When Expanded) */}
      {isOpen && (
        <div className="px-3 pb-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#777875] absolute left-2.5 top-2.5 pointer-events-none" />
            <input
              type="text"
              placeholder="Search conversations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-white border border-[#E7E2DC] rounded-xl text-xs text-[#30302E] placeholder-[#777875] focus:outline-none focus:ring-2 focus:ring-[#86DFF0] focus:border-[#006C78]"
            />
          </div>
        </div>
      )}

      {/* Conversation History List */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
        {isOpen && (
          <div className="px-2 py-1 text-[10px] font-bold text-[#777875] uppercase tracking-wider">
            Previous Consultations ({filteredConversations.length})
          </div>
        )}

        {filteredConversations.length === 0 ? (
          isOpen && (
            <p className="px-3 py-4 text-xs text-[#777875] text-center">
              No conversations found.
            </p>
          )
        ) : (
          filteredConversations.map((conv) => {
            const isActive = conv.id === activeConversationId;
            return (
              <div
                key={conv.id}
                className={`group relative flex items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors cursor-pointer ${
                  isActive
                    ? "bg-white text-[#006C78] font-bold shadow-2xs border border-[#E7E2DC]"
                    : "text-[#777875] hover:bg-[#EAE7E2] hover:text-[#30302E]"
                }`}
                onClick={() => onSelectConversation(conv.id)}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <MessageSquare className={`w-4 h-4 flex-shrink-0 ${isActive ? "text-[#006C78]" : "text-[#777875]"}`} />
                  {isOpen && (
                    <div className="min-w-0 truncate">
                      <p className="truncate text-xs">{conv.title}</p>
                      <span className="text-[10px] text-[#777875] block truncate">
                        {conv.messageCount} {conv.messageCount === 1 ? "turn" : "turns"}
                      </span>
                    </div>
                  )}
                </div>

                {isOpen && (
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    {confirmDeleteId === conv.id ? (
                      <div className="flex items-center gap-1 bg-white p-0.5 rounded border border-[#E7E2DC]" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteConversation(conv.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-1.5 py-0.5 bg-[#DC2626] text-[10px] text-white rounded font-bold hover:bg-red-700"
                          title="Confirm delete"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-1 text-[10px] text-[#777875] hover:text-[#30302E]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteId(conv.id);
                        }}
                        aria-label="Delete conversation"
                        className="p-1 rounded text-[#777875] hover:text-[#DC2626] hover:bg-white transition-colors"
                        title="Delete conversation"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Sidebar Footer */}
      <div className="p-3 border-t border-[#E7E2DC] space-y-2 text-xs">
        {isOpen ? (
          <>
            <Link
              href="/"
              className="flex items-center justify-between w-full p-2.5 rounded-xl bg-white hover:bg-[#FAF8F5] text-[#30302E] transition-colors border border-[#E7E2DC] shadow-2xs"
            >
              <span className="text-xs font-semibold">Clinical Workspace</span>
              <ExternalLink className="w-3.5 h-3.5 text-[#006C78]" />
            </Link>
            <div className="text-[10px] text-[#777875] text-center pt-0.5">
              MedLens RAG &bull; Verified Medical Guidelines
            </div>
          </>
        ) : (
          <Link
            href="/"
            aria-label="Return to Workspace"
            className="w-10 h-10 mx-auto rounded-xl bg-white flex items-center justify-center text-[#006C78] hover:bg-[#FAF8F5] border border-[#E7E2DC] transition-colors"
            title="Clinical Workspace"
          >
            <ExternalLink className="w-4 h-4" />
          </Link>
        )}
      </div>
    </aside>
  );
};
