"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  FileText,
  Ticket,
  Plus,
  Trash2,
  Search,
  ExternalLink,
  CheckCircle2,
  RotateCcw,
} from "lucide-react";
import { fetchWithTenant } from "@/lib/api-client";
import { useLanguage } from "@/components/providers";
import ActionSuccessModal from "@/components/ui/ActionSuccessModal";

interface LibraryBook {
  book_id: string;
  title: string;
  author: string;
  category: string;
  isbn?: string | null;
  total_copies: number;
  available_copies: number;
  active_tokens: number;
  pdf_url?: string | null;
  description?: string | null;
}

interface LibraryToken {
  token_code: string;
  book_id: string;
  book_title: string;
  student_name: string;
  status: "ACTIVE" | "RETURNED";
  issued_at: string;
  due_at: string;
  returned_at?: string | null;
}

export default function LibraryPage() {
  const { language } = useLanguage();
  const isBn = language === "BN";

  const [role, setRole] = useState("student");
  const [userName, setUserName] = useState("Student");
  const [loading, setLoading] = useState(true);
  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [tokens, setTokens] = useState<LibraryToken[]>([]);
  const [summary, setSummary] = useState({
    total_titles: 0,
    total_copies: 0,
    available_copies: 0,
    digital_pdfs: 0,
    active_tokens: 0,
  });
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");

  // Staff create book form
  const [showAdd, setShowAdd] = useState(false);
  const [bookForm, setBookForm] = useState({
    title: "",
    author: "",
    category: "Academic",
    isbn: "",
    total_copies: 5,
    pdf_url: "",
    description: "",
  });

  // Confirmation modal
  const [successModal, setSuccessModal] = useState<{
    open: boolean;
    title: string;
    subtitle: string;
    refId?: string;
    details?: { label: string; value: string }[];
  }>({ open: false, title: "", subtitle: "" });

  const isStaff = ["admin", "principal", "teacher", "superadmin"].includes(role);

  const loadCatalog = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchWithTenant("/api/v1/library/catalog");
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.detail || "Failed to load library catalog.");
      setBooks(data.books || []);
      setTokens(data.tokens || []);
      if (data.summary) setSummary(data.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load library catalog.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setRole((localStorage.getItem("user_role") || "student").toLowerCase());
    setUserName(localStorage.getItem("user_name") || "Student");
    void loadCatalog();
  }, []);

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return books;
    return books.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q)
    );
  }, [books, search]);

  const handleAddBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const res = await fetchWithTenant("/api/v1/library/books", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...bookForm,
        total_copies: Number(bookForm.total_copies) || 0,
        pdf_url: bookForm.pdf_url.trim() || null,
        isbn: bookForm.isbn.trim() || null,
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      setError(typeof data?.detail === "string" ? data.detail : "Could not add book.");
      return;
    }
    setShowAdd(false);
    setBookForm({ title: "", author: "", category: "Academic", isbn: "", total_copies: 5, pdf_url: "", description: "" });
    setSuccessModal({
      open: true,
      title: isBn ? "বই লাইব্রেরিতে যুক্ত হয়েছে" : "Book Added to Library",
      subtitle: `${data.title} by ${data.author}`,
      refId: data.book_id,
      details: [
        { label: "Total Copies", value: String(data.total_copies) },
        { label: "Digital PDF", value: data.pdf_url ? "Available" : "Physical Only" },
      ],
    });
    void loadCatalog();
  };

  const handleDeleteBook = async (book: LibraryBook) => {
    if (!window.confirm(`Delete "${book.title}" from the library catalog?`)) return;
    const res = await fetchWithTenant(`/api/v1/library/books/${book.book_id}`, { method: "DELETE" });
    if (res.ok) void loadCatalog();
  };

  const handleIssueToken = async (book: LibraryBook) => {
    const borrower = isStaff
      ? window.prompt("Enter student name to issue library borrow token:", "")
      : userName;
    if (!borrower || !borrower.trim()) return;

    const res = await fetchWithTenant("/api/v1/library/tokens/issue", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        book_id: book.book_id,
        student_name: borrower.trim(),
        due_days: 14,
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      setError(typeof data?.detail === "string" ? data.detail : "Could not issue token.");
      return;
    }
    setSuccessModal({
      open: true,
      title: isBn ? "লাইব্রেরি টোকেন ইস্যু হয়েছে" : "Library Borrow Token Issued",
      subtitle: isBn
        ? "বই সংগ্রহের সময় এই টোকেন কোডটি লাইব্রেরিয়ানকে দেখান।"
        : "Present this borrow token at the school library desk to collect your book.",
      refId: data.token_code,
      details: [
        { label: "Book", value: data.book_title },
        { label: "Student", value: data.student_name },
        { label: "Due Date", value: new Date(data.due_at).toLocaleDateString() },
      ],
    });
    void loadCatalog();
  };

  const handleReturnToken = async (token: LibraryToken) => {
    const res = await fetchWithTenant(`/api/v1/library/tokens/${token.token_code}/return`, {
      method: "POST",
    });
    if (res.ok) {
      setSuccessModal({
        open: true,
        title: "Book Return Recorded",
        subtitle: `Physical stock restored for "${token.book_title}".`,
        refId: token.token_code,
      });
      void loadCatalog();
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {isBn ? "স্মার্ট ডিজিটাল ও ফিজিক্যাল লাইব্রেরি" : "Smart School Library & Digital PDF Hub"}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {isBn
              ? "বইয়ের স্টক, পিডিএফ রিডিং রুম এবং শিক্ষার্থীর লাইব্রেরি টোকেন এক জায়গায়।"
              : "Unified physical book inventory, digital PDF reading room, and student borrow tokens."}
          </p>
        </div>

        {isStaff && (
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-sm transition-colors"
          >
            <Plus size={15} />
            <span>{isBn ? "নতুন বই / পিডিএফ যোগ করুন" : "Add Book / PDF"}</span>
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: isBn ? "মোট বইয়ের শিরোনাম" : "Catalog Titles", value: summary.total_titles, icon: BookOpen },
          { label: isBn ? "উপলব্ধ ফিজিক্যাল কপি" : "Available Copies", value: `${summary.available_copies}/${summary.total_copies}`, icon: CheckCircle2 },
          { label: isBn ? "ডিজিটাল পিডিএফ" : "Digital PDFs", value: summary.digital_pdfs, icon: FileText },
          { label: isBn ? "সক্রিয় লাইব্রেরি টোকেন" : "Active Tokens", value: summary.active_tokens, icon: Ticket },
        ].map((kpi, idx) => (
          <div key={idx} className="p-4 rounded-2xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-white/10 shadow-xs">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-medium">{kpi.label}</span>
              <kpi.icon size={16} className="text-indigo-500" />
            </div>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-white">{kpi.value}</div>
          </div>
        ))}
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* Staff Add Book Form */}
      {isStaff && showAdd && (
        <form onSubmit={handleAddBook} className="p-6 rounded-3xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-white/10 space-y-4 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Add Book or Digital PDF</h2>
          <div className="grid sm:grid-cols-3 gap-4">
            <input
              type="text"
              required
              value={bookForm.title}
              onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })}
              placeholder="Book Title *"
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 text-sm"
            />
            <input
              type="text"
              required
              value={bookForm.author}
              onChange={(e) => setBookForm({ ...bookForm, author: e.target.value })}
              placeholder="Author / Publisher *"
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 text-sm"
            />
            <input
              type="text"
              value={bookForm.category}
              onChange={(e) => setBookForm({ ...bookForm, category: e.target.value })}
              placeholder="Category (e.g. Science, NCTB)"
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 text-sm"
            />
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            <input
              type="number"
              min={0}
              value={bookForm.total_copies}
              onChange={(e) => setBookForm({ ...bookForm, total_copies: Number(e.target.value) })}
              placeholder="Physical Copies Count"
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 text-sm"
            />
            <input
              type="url"
              value={bookForm.pdf_url}
              onChange={(e) => setBookForm({ ...bookForm, pdf_url: e.target.value })}
              placeholder="Optional Digital PDF URL (https://...)"
              className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">
              Save Book
            </button>
          </div>
        </form>
      )}

      {/* Search & Catalog */}
      <div className="space-y-4">
        <div className="relative max-w-md">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isBn ? "বই, লেখক বা বিষয় খুঁজুন..." : "Search books, authors, or subjects..."}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-white/10 text-xs sm:text-sm"
          />
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading library catalog...</div>
        ) : filteredBooks.length === 0 ? (
          <div className="p-10 rounded-3xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-white/10 text-center space-y-2">
            <BookOpen size={28} className="mx-auto text-slate-400" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              {isBn ? "এখনো কোনো বই যোগ করা হয়নি" : "No books in the catalog yet"}
            </p>
            <p className="text-xs text-slate-400">
              {isStaff ? "Click 'Add Book / PDF' above to build your school's physical & digital library." : "Your school administrators and teachers will publish books and PDFs here."}
            </p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredBooks.map((book) => (
              <div
                key={book.book_id}
                className="p-5 rounded-3xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-white/10 flex flex-col justify-between gap-4 shadow-xs"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                      {book.category}
                    </span>
                    <span className={`text-[11px] font-semibold ${book.available_copies > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600"}`}>
                      {book.available_copies}/{book.total_copies} {isBn ? "কপি আছে" : "in stock"}
                    </span>
                  </div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white leading-snug">{book.title}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">by {book.author}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-white/5">
                  {book.pdf_url && (
                    <a
                      href={book.pdf_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:opacity-90"
                    >
                      <FileText size={13} />
                      <span>{isBn ? "পিডিএফ পড়ুন" : "Read PDF"}</span>
                      <ExternalLink size={11} />
                    </a>
                  )}

                  <button
                    type="button"
                    disabled={book.available_copies < 1}
                    onClick={() => handleIssueToken(book)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-semibold"
                  >
                    <Ticket size={13} />
                    <span>{isStaff ? (isBn ? "টোকেন ইস্যু" : "Issue Token") : (isBn ? "ধারের টোকেন নিন" : "Borrow Token")}</span>
                  </button>

                  {isStaff && (
                    <button
                      type="button"
                      onClick={() => handleDeleteBook(book)}
                      aria-label={`Delete ${book.title}`}
                      className="ml-auto p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Borrow Tokens Ledger */}
      <div className="rounded-3xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-white/10 p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Ticket size={18} className="text-indigo-500" />
          <span>{isBn ? "লাইব্রেরি টোকেন তালিকা" : "Active & Past Borrow Tokens"}</span>
        </h2>

        {tokens.length === 0 ? (
          <p className="text-xs text-slate-400">No library borrow tokens issued yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 text-slate-400 uppercase text-[10px]">
                  <th className="py-2 pr-4">Token</th>
                  <th className="py-2 pr-4">Book</th>
                  <th className="py-2 pr-4">Student</th>
                  <th className="py-2 pr-4">Due</th>
                  <th className="py-2 pr-4">Status</th>
                  {isStaff && <th className="py-2 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {tokens.map((tok) => (
                  <tr key={tok.token_code}>
                    <td className="py-2.5 pr-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">{tok.token_code}</td>
                    <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-white">{tok.book_title}</td>
                    <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-300">{tok.student_name}</td>
                    <td className="py-2.5 pr-4 text-slate-500">{new Date(tok.due_at).toLocaleDateString()}</td>
                    <td className="py-2.5 pr-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${tok.status === "ACTIVE" ? "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"}`}>
                        {tok.status}
                      </span>
                    </td>
                    {isStaff && (
                      <td className="py-2.5 text-right">
                        {tok.status === "ACTIVE" && (
                          <button
                            type="button"
                            onClick={() => handleReturnToken(tok)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/10 hover:bg-emerald-600 hover:text-white text-[11px] font-semibold transition-colors"
                          >
                            <RotateCcw size={12} />
                            <span>Mark Returned</span>
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ActionSuccessModal
        open={successModal.open}
        title={successModal.title}
        subtitle={successModal.subtitle}
        referenceId={successModal.refId}
        details={successModal.details}
        onClose={() => setSuccessModal((m) => ({ ...m, open: false }))}
      />
    </div>
  );
}
