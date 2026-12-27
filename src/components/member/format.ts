/** 회원·관리자 화면에서 함께 쓰는 날짜·금액 표기. 서버와 브라우저의 시간대가 달라도 한국 날짜로 적는다. */
export function koDate(iso: string | null | undefined): string {
  return iso ? new Date(iso).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Seoul' }) : '';
}

export function won(amount: number): string {
  return `${amount.toLocaleString('ko-KR')}원`;
}

const PAYMENT_STATUS: Readonly<Record<string, string>> = {
  PAID: '결제됨', PENDING: '끝나지 않음', FAILED: '실패', CANCELLED: '취소', VIRTUAL_ACCOUNT_ISSUED: '입금 기다림',
};

export function paymentStatus(status: string): string {
  return PAYMENT_STATUS[status] ?? status;
}
