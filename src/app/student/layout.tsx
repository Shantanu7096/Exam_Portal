import React from "react";
import Link from "next/link";
import { LogOut, Trophy, Mic, LayoutGrid, Sparkles } from "lucide-react";
import StudentCopilot from "@/components/student/StudentCopilot";
import BrandLogo from "@/components/BrandLogo";
import SignOutButton from "@/components/SignOutButton";

export default function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/student/dashboard" className="hover:opacity-90 transition">
            <BrandLogo subtitle="Candidate Prep & Assessment Hub" darkText />
          </Link>

          <nav className="flex items-center space-x-2 sm:space-x-4">
            <Link
              href="/student/dashboard"
              className="text-xs sm:text-sm font-semibold text-slate-700 hover:text-blue-600 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 transition flex items-center space-x-1.5"
            >
              <LayoutGrid className="w-4 h-4 text-blue-600" />
              <span>Prep Hub</span>
            </Link>
            <Link
              href="/student/practice"
              className="text-xs sm:text-sm font-semibold text-slate-700 hover:text-indigo-600 px-2.5 py-1.5 rounded-lg hover:bg-indigo-50 transition flex items-center space-x-1.5"
            >
              <Sparkles className="w-4 h-4 text-indigo-600" />
              <span className="hidden sm:inline">Practice Test</span>
              <span className="sm:hidden">Practice</span>
            </Link>
            <Link
              href="/student/mock-interview"
              className="text-xs sm:text-sm font-semibold text-slate-700 hover:text-purple-600 px-2.5 py-1.5 rounded-lg hover:bg-purple-50 transition flex items-center space-x-1.5"
            >
              <Mic className="w-4 h-4 text-purple-600" />
              <span className="hidden sm:inline">Mock Interview</span>
              <span className="sm:hidden">Interview</span>
            </Link>
            <Link
              href="/student/dashboard#leaderboard"
              className="text-xs sm:text-sm font-semibold text-slate-700 hover:text-amber-600 px-2.5 py-1.5 rounded-lg hover:bg-amber-50 transition flex items-center space-x-1.5"
            >
              <Trophy className="w-4 h-4 text-amber-500" />
              <span className="hidden sm:inline">Leaderboard</span>
            </Link>
            <SignOutButton
              redirectTo="/login"
              label="Sign Out"
              className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 px-3 py-1.5 rounded-lg transition flex items-center space-x-1.5 shadow-sm"
            />
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500">
        PrepPulse &bull; Developed by{" "}
        <span className="font-semibold text-slate-700">Shantanu Patil</span>
      </footer>

      <StudentCopilot />
    </div>
  );
}
