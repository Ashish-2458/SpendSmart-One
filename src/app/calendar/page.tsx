import type { Metadata } from 'next';
import { CalendarPageClient } from '@/components/CalendarPageClient';

export const metadata: Metadata = {
  title: 'Spending Calendar – SpendSmart',
  description: 'Daily spending heat map, weekly pace, and receipt ledger by date.',
};

export default function CalendarPage() {
  return <CalendarPageClient />;
}
