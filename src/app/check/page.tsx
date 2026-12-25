import type { Metadata } from 'next';
import MemberCheck from '@/components/adcheck/MemberCheck';

export const metadata: Metadata = { title: '우리 병원 글 점검', robots: { index: false, follow: false } };

export default function CheckPage() {
  return <MemberCheck />;
}
