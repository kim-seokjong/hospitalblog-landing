import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import s from '@/components/adcheck/adcheck.module.css';
import ClinicForm from '@/components/member/ClinicForm';
import MemberShell from '@/components/member/MemberShell';
import m from '@/components/member/member.module.css';
import { createServerSupabaseClient } from '@/dev/lib/supabase/server';
import { isAdmin } from '@/hr/lib/admin';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '병원 정보', robots: { index: false, follow: false } };

export default async function ClinicInfoPage() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/check');

  const { data, error } = await supabase.from('profiles')
    .select('full_name, position, phone, hospital_name, hospital_type, hospital_address').eq('id', user.id).maybeSingle();
  if (error) console.error('[mypage] 병원 정보 조회 실패:', error.message);

  return (
    <MemberShell page="clinic" admin={isAdmin(user.email)}>
      <h1 className={s.title}>병원 정보</h1>
      <section className={s.panel}>
        <div className={s.h}><h2 className={m.head2}>등록하신 정보</h2><span>{user.email}</span></div>
        <div className={s.c}>
          {error ? <p className={s.err}>병원 정보를 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.</p> : (
            <ClinicForm initial={{
              full_name: data?.full_name ?? '', position: data?.position ?? '', phone: data?.phone ?? '',
              hospital_name: data?.hospital_name ?? '', hospital_type: data?.hospital_type ?? '', hospital_address: data?.hospital_address ?? '',
            }} />
          )}
        </div>
      </section>
      <p className={m.small}>검사할 블로그와 홈페이지 주소는 글 점검 화면에서 바꾸실 수 있습니다. 로그인 이메일을 바꾸거나 탈퇴하시려면 010-2558-1115로 연락해 주세요.</p>
    </MemberShell>
  );
}
