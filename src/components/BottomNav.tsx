'use client';

import {
  LayoutDashboard,
  Receipt,
  ScanLine,
  PackageSearch,
  PlusCircle,
  CalendarDays,
} from 'lucide-react';
import type { NavTab } from '@/types/expense';

interface BottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
}

export function BottomNav({ activeTab, onSelectTab }: BottomNavProps) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--bg2)]/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl">
      <div className="mx-auto grid h-16 max-w-3xl grid-cols-6 items-center px-1">
        <NavButton
          active={activeTab === 'dashboard'}
          icon={LayoutDashboard}
          label="Home"
          onClick={() => onSelectTab('dashboard')}
        />
        <NavButton
          active={activeTab === 'bills'}
          icon={Receipt}
          label="Bills"
          onClick={() => onSelectTab('bills')}
        />

        {/* Highlighted Scan Action */}
        <div className="flex flex-col items-center justify-center">
          <button
            type="button"
            onClick={() => onSelectTab('scan')}
            aria-label="Scan Bill"
            className={`-mt-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-emerald-500 text-white shadow-lg shadow-indigo-500/35 ring-4 ring-[var(--bg)] transition active:scale-95 ${
              activeTab === 'scan' ? 'scale-105 brightness-110' : 'hover:brightness-110'
            }`}
          >
            <ScanLine className="h-5 w-5" />
          </button>
          <span
            className={`mt-0.5 text-[10px] font-semibold ${
              activeTab === 'scan' ? 'text-[var(--primary-light)]' : 'text-[var(--text-muted)]'
            }`}
          >
            Scan
          </span>
        </div>

        <NavButton
          active={activeTab === 'items'}
          icon={PackageSearch}
          label="Items"
          onClick={() => onSelectTab('items')}
        />
        <NavButton
          active={activeTab === 'add'}
          icon={PlusCircle}
          label="Add"
          onClick={() => onSelectTab('add')}
        />
        <NavButton
          active={activeTab === 'calendar'}
          icon={CalendarDays}
          label="Calendar"
          onClick={() => onSelectTab('calendar')}
        />
      </div>
    </nav>
  );
}

function NavButton({
  active,
  icon: Icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: typeof LayoutDashboard;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[10px] font-medium transition active:scale-95 ${
        active
          ? 'text-[var(--primary-light)]'
          : 'text-[var(--text-muted)] hover:text-[var(--text)]'
      }`}
    >
      <div
        className={`flex h-7 w-10 items-center justify-center rounded-full transition ${
          active ? 'bg-indigo-500/15' : ''
        }`}
      >
        <Icon className="h-[18px] w-[18px]" />
      </div>
      <span>{label}</span>
    </button>
  );
}
