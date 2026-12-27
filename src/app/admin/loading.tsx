import s from '@/components/adcheck/adcheck.module.css';
import { fontVars } from '@/components/adcheck/fonts';

export default function Loading() {
  return <div className={`${s.page} ${fontVars}`}><main className={s.main}><div className={s.w}><p className={s.plain} role="status">불러오고 있습니다.</p></div></main></div>;
}
