'use client';

import { useState, type FormEvent } from 'react';
import s from '@/components/adcheck/adcheck.module.css';
import { HOSPITAL_TYPES, POSITIONS } from '@/hr/lib/hospital-types';
import m from './member.module.css';

export interface ClinicInfo {
  readonly full_name: string;
  readonly position: string;
  readonly phone: string;
  readonly hospital_name: string;
  readonly hospital_type: string;
  readonly hospital_address: string;
}

const FIELDS: readonly { readonly name: keyof ClinicInfo; readonly label: string; readonly required?: boolean; readonly type?: string; readonly auto: string }[] = [
  { name: 'hospital_name', label: '병원 이름', required: true, auto: 'organization' },
  { name: 'full_name', label: '담당자 이름', required: true, auto: 'name' },
  { name: 'phone', label: '연락처', required: true, type: 'tel', auto: 'tel' },
];

export default function ClinicForm({ initial }: { initial: ClinicInfo }) {
  const [saved, setSaved] = useState(initial);
  const [value, setValue] = useState(initial);
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);
  const changed = (Object.keys(value) as (keyof ClinicInfo)[]).filter((k) => value[k].trim() !== saved[k]);

  const set = (name: keyof ClinicInfo, next: string) => {
    setValue((v) => ({ ...v, [name]: next }));
    setState('idle');
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (state === 'busy' || changed.length === 0) return;
    setState('busy');
    setError(null);
    const patch = Object.fromEntries(changed.map((k) => [k, value[k].trim()]));
    try {
      const res = await fetch('/api/profile', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(data?.error);
      const next = { ...value, ...patch };
      setSaved(next);
      setValue(next);
      setState('done');
    } catch (e) {
      setError((e instanceof Error && !(e instanceof TypeError) && e.message) || '저장하지 못했습니다. 잠시 뒤 다시 눌러 주세요.');
      setState('idle');
    }
  };

  // 예전에 목록에 없는 진료과로 저장한 병원도 자기 값을 그대로 볼 수 있어야 한다.
  const types: readonly string[] = saved.hospital_type && !(HOSPITAL_TYPES as readonly string[]).includes(saved.hospital_type)
    ? [saved.hospital_type, ...HOSPITAL_TYPES] : HOSPITAL_TYPES;

  return (
    <form onSubmit={(e) => void save(e)}>
      <div className={m.form}>
        {FIELDS.map((f) => (
          <label key={f.name}>{f.label}
            <input className={s.field} type={f.type ?? 'text'} autoComplete={f.auto} maxLength={80} value={value[f.name]} onChange={(e) => set(f.name, e.target.value)} required={f.required} />
          </label>
        ))}
        <label>직책
          <select className={s.field} value={value.position} onChange={(e) => set('position', e.target.value)}>
            {!saved.position && <option value="">선택해 주세요</option>}
            {POSITIONS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label>진료과
          <select className={s.field} value={value.hospital_type} onChange={(e) => set('hospital_type', e.target.value)}>
            {!saved.hospital_type && <option value="">선택해 주세요</option>}
            {types.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <label className={m.full}>병원 주소
          <input className={s.field} autoComplete="street-address" maxLength={200} value={value.hospital_address} onChange={(e) => set('hospital_address', e.target.value)} />
        </label>
      </div>
      <div className={m.acts}>
        <button type="submit" className={s.btn} disabled={state === 'busy' || changed.length === 0}>{state === 'busy' ? '저장하고 있습니다' : '저장하기'}</button>
        <span role="status" className={m.ok}>{state === 'done' ? '저장했습니다' : ''}</span>
      </div>
      {error && <p className={s.err} role="alert">{error}</p>}
    </form>
  );
}
