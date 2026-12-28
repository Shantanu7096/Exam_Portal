"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  Users,
  FileSpreadsheet,
  BarChart3,
  Sparkles,
  BookOpen,
  ShieldCheck,
  Layers,
  Menu,
  X,
  Video,
} from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import SignOutButton from "@/components/SignOutButton";

export default function AdminShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  useEffect(() => {
    fetch("/api/admin/proctoring-auth", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data?.authorized) setIsSuperAdmin(true);
      })
      .catch(() => {});
  }, []);

  const navLinks = (
    <nav className="flex-1 px-4 py-6 space-y-1 text-sm font-medium overflow-y-auto">
      <Link
        href="/admin"
        onClick={() => setMobileMenuOpen(false)}
        className="flex items-center space-x-3 px-3 py-2.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition"
      >
        <LayoutDashboard className="w-4 h-4 text-slate-400" />
        <span>Dashboard</span>
      </Link>

      <Link
        href="/admin/exams"
        onClick={() => setMobileMenuOpen(false)}
        className="flex items-center space-x-3 px-3 py-2.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition"
      >
        <FileSpreadsheet className="w-4 h-4 text-slate-400" />
        <span>Exams &amp; Tests</span>
      </Link>

      <Link
        href="/admin/results"
        onClick={() => setMobileMenuOpen(false)}
        className="flex items-center space-x-3 px-3 py-2.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition"
      >
        <BarChart3 className="w-4 h-4 text-slate-400" />
        <span>Results &amp; Analytics</span>
      </Link>

      <Link
        href="/admin/exams/new"
        onClick={() => setMobileMenuOpen(false)}
        className="flex items-center space-x-3 px-3 py-2.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition"
      >
        <Sparkles className="w-4 h-4 text-purple-400" />
        <span>AI Test Generator</span>
      </Link>

      <Link
        href="/admin/materials"
        onClick={() => setMobileMenuOpen(false)}
        className="flex items-center space-x-3 px-3 py-2.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition"
      >
        <BookOpen className="w-4 h-4 text-amber-400" />
        <span>Study Materials &amp; Books</span>
      </Link>

      <Link
        href="/admin/students"
        onClick={() => setMobileMenuOpen(false)}
        className="flex items-center space-x-3 px-3 py-2.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition"
      >
        <Users className="w-4 h-4 text-slate-400" />
        <span>Student Management</span>
      </Link>

      <Link
        href="/admin/faculty"
        onClick={() => setMobileMenuOpen(false)}
        className="flex items-center space-x-3 px-3 py-2.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition"
      >
        <ShieldCheck className="w-4 h-4 text-indigo-400" />
        <span>Faculty &amp; Admins</span>
      </Link>

      {isSuperAdmin && (
        <Link
          href="/admin/proctoring"
          onClick={() => setMobileMenuOpen(false)}
          className="flex items-center space-x-3 px-3 py-2.5 rounded-lg text-rose-300 hover:text-white hover:bg-rose-950/50 transition"
        >
          <Video className="w-4 h-4 text-rose-400" />
          <span>Live Proctoring</span>
        </Link>
      )}

      <div className="pt-4 mt-4 border-t border-slate-800">
        <span className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Live Preview
        </span>
        <Link
          href="/student/dashboard"
          onClick={() => setMobileMenuOpen(false)}
          className="flex items-center space-x-3 px-3 py-2.5 mt-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition"
        >
          <Layers className="w-4 h-4 text-blue-400" />
          <span>Student View</span>
        </Link>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen bg-slate-100 flex font-sans">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 bg-[#1e293b] text-white flex-col shrink-0 border-r border-slate-800">
        <div className="h-16 flex items-center px-5 border-b border-slate-700/80">
          <BrandLogo subtitle="Exam Controller" size="sm" />
        </div>

        {navLinks}

        <div className="p-4 border-t border-slate-800">
          <SignOutButton
            redirectTo="/admin/login"
            label="Sign Out"
            className="w-full flex items-center space-x-2 text-xs text-rose-400 hover:text-rose-300 px-3 py-2 rounded transition"
          />
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-[#1e293b] text-white flex flex-col h-full shadow-2xl z-10">
            <div className="h-16 flex items-center justify-between px-5 border-b border-slate-700/80">
              <BrandLogo subtitle="Exam Controller" size="sm" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {navLinks}
            <div className="p-4 border-t border-slate-800">
              <SignOutButton
                redirectTo="/admin/login"
                label="Sign Out"
                className="w-full flex items-center space-x-2 text-xs text-rose-400 hover:text-rose-300 px-3 py-2 rounded transition"
              />
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between sticky top-0 z-20 gap-3">
          <div className="flex items-center space-x-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-[11px] sm:text-xs font-semibold px-2.5 py-1 bg-amber-50 text-amber-700 border border-amber-200 rounded truncate">
              Administrator Console
            </span>
          </div>

          <div className="flex items-center space-x-2.5 sm:space-x-3">
            <Link
              href="/admin/exams/new"
              className="px-3 sm:px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-[11px] sm:text-xs font-bold uppercase tracking-wider shadow transition flex items-center space-x-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Create AI Practice Test</span>
              <span className="sm:hidden">AI Test</span>
            </Link>

            <SignOutButton
              redirectTo="/admin/login"
              label="Sign Out"
              className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] sm:text-xs font-bold transition flex items-center space-x-1.5"
            />
          </div>
        </header>

        <main className="p-4 sm:p-8 flex-1">{children}</main>

        <footer className="border-t border-slate-200 bg-white py-3 px-4 sm:px-8 text-center text-xs text-slate-500">
          PrepPulse Admin Console &bull; Developed by{" "}
          <span className="font-semibold text-slate-700">Shantanu Patil</span>
        </footer>
      </div>
    </div>
  );
}
