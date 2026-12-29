/** 대행사 문의. 전용 표를 새로 만들지 않고 ebook_leads 에 source='agency:<병원 수>' 로 남긴다. */
export const AGENCY_PRICE = 290_000;
export const AGENCY_CLINICS = 10;
export const AGENCY_SOURCE = 'agency';
/** 개인정보처리방침에 적은 보관 기간. 매일 도는 크론이 지운다. */
export const AGENCY_KEEP_DAYS = 365;

export const CLINIC_COUNTS = { '1-5': '5곳 이하', '6-10': '6~10곳', '11+': '11곳 이상' } as const;
export type ClinicCount = keyof typeof CLINIC_COUNTS;

export interface AgencyLead {
  readonly company: string;
  readonly email: string;
  readonly count: ClinicCount;
}
export type ParsedLead =
  | { readonly ok: true; readonly lead: AgencyLead }
  | { readonly ok: false; readonly error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[^\s@.]{2,}$/;

function isCount(value: unknown): value is ClinicCount {
  return typeof value === 'string' && Object.hasOwn(CLINIC_COUNTS, value);
}

export function parseAgencyLead(body: Readonly<Record<string, unknown>>): ParsedLead {
  // 줄바꿈을 지워 알림에 가짜 줄이 끼어들지 못하게 한다.
  const company = typeof body.company === 'string' ? body.company.replace(/\s+/g, ' ').trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (company.length < 2 || company.length > 40) return { ok: false, error: '업체 이름을 2~40자로 넣어 주세요.' };
  if (email.length > 120 || !EMAIL_RE.test(email)) return { ok: false, error: '이메일 주소를 확인해 주세요.' };
  if (!isCount(body.count)) return { ok: false, error: '맡고 계신 병원 수를 골라 주세요.' };
  return { ok: true, lead: { company, email, count: body.count } };
}

/** 알림에는 연락처를 넣지 않는다. 텔레그램에 남은 것은 1년 뒤에 지울 수 없다. */
export function agencyLeadNotice(lead: AgencyLead): string {
  return `[닥터포스트] 대행사 문의 1건\n맡은 병원: ${CLINIC_COUNTS[lead.count]}\n업체 이름과 이메일은 클로드에게 「대행사 문의 보여줘」라고 하시면 나옵니다.`;
}
