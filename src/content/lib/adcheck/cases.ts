/** 의료광고 때문에 처벌받은 일. 언론 보도와 판결 내용을 직접 읽고 확인한 것만 적는다. 병원과 의사 이름은 쓰지 않는다. */
export interface PenaltyCase {
  readonly id: string;
  readonly harm: string;
  readonly also: string;
  readonly title: string;
  readonly body: readonly string[];
  /** 원장님이 우리 병원에서 살펴볼 것 */
  readonly look: string;
  readonly source: { readonly label: string; readonly url: string };
}

export const PENALTY_CASES: readonly PenaltyCase[] = [
  {
    id: 'dental-trial-group',
    harm: '업무정지 1개월',
    also: '과징금 1,500만원을 내고 대신함. 벌금 100만원은 따로',
    title: '치과에서 대행업체에 미백 체험단을 맡겼습니다',
    body: [
      '2019년 12월 서울의 한 치과의사가 광고대행업체에 체험단 모집과 치료 후기 글을 맡겼습니다. 2021년 9월 누군가 공익신고를 했고, 2023년 5월 벌금 100만원이 나왔습니다. 넉 달 뒤에는 보건소가 업무정지 1개월 대신 과징금 1,500만원을 물렸습니다.',
      '그해 12월 보건소는 과징금 1억 9,923만원을 더 내라고 했습니다. 이 추가분은 소송 끝에 2025년 6월 서울행정법원에서 취소됐습니다. 신고부터 이 판결까지 3년 9개월이 걸렸습니다.',
    ],
    look: '예전에 체험단으로 받은 치료 후기가 아직 블로그에 남아 있는지 보세요. 이 사건도 신고 때까지 글이 지워지지 않고 있었습니다.',
    source: { label: '2025년 9월 1일 법률신문', url: 'https://www.lawtimes.co.kr/news/210975' },
  },
  {
    id: 'blog-trial-license',
    harm: '자격정지 2개월',
    also: '소송 끝에 취소. 벌금 100만원은 따로',
    title: '광고회사를 통해 블로그 체험단을 모집했습니다',
    body: [
      '2015년부터 이듬해까지 산부인과 체험단을 모집한 의사가 벌금 100만원을 받았습니다. 2018년에는 보건복지부가 의사면허까지 2개월 정지했습니다. 의사는 소송을 냈고, 법원은 환자를 꾀어낸 행위로 볼 수 없다며 자격정지를 취소했습니다.',
    ],
    look: '체험단을 맡긴 업체가 참여자에게 무엇을 주기로 했는지 계약 내용을 보세요.',
    source: { label: '2019년 2월 28일 법률신문', url: 'https://www.lawtimes.co.kr/news/articleView.html?idxno=151058' },
  },
  {
    id: 'blog-without-review',
    harm: '원장도 벌금',
    also: '원장과 직원 각각 70만원',
    title: '직원이 병원 블로그에 시술 비용과 효과를 올렸습니다',
    body: [
      '2025년 3월 부산의 한 성형외과 직원이 사전심의를 받지 않고 네이버 블로그에 리프팅 시술 글을 올렸습니다. 심의를 받아야 하는 글인지 분명하지 않았다고 했지만, 병원은 석 달 전 구청에서 블로그도 심의 대상이라는 안내를 받은 상태였습니다.',
      '법원은 원장이 광고 업무를 충분히 관리하지 않았다고 봤습니다. 두 사람 모두 전에도 의료법 위반으로 처벌받은 적이 있었습니다.',
    ],
    look: '직원이 올리는 글을 올리기 전에 누가 확인하는지, 심의를 받아야 하는 글은 받았는지 보세요.',
    source: { label: '2026년 11월 3일 데일리메디', url: 'https://dailymedi.com/news/news_view.php?wr_id=942183' },
  },
  {
    id: 'drug-on-homepage',
    harm: '벌금 100만원',
    also: '약사법 위반',
    title: '제작업체가 만든 홈페이지에 주사제 사진이 있었습니다',
    body: [
      '2023년 서울의 한 병원 홈페이지에 전문의약품 사진과 홍보 문구가 올라갔습니다. 원장은 마케팅 회사에 맡긴 일이라고 했지만, 법원은 맡겼다고 책임이 없어지지 않는다고 했습니다. 이 사건은 의료법이 아니라 약사법으로 처벌됐습니다.',
    ],
    look: '홈페이지 시술 소개에 전문의약품 이름이나 사진이 들어 있는지 보세요.',
    source: { label: '2025년 7월 3일 데일리메디', url: 'https://www.dailymedi.com/news/news_view.php?wr_id=926489' },
  },
  {
    id: 'fake-review',
    harm: '벌금 200만원',
    also: '의료법 위반',
    title: '의사가 환자 가족인 척 후기를 썼습니다',
    body: [
      '2021년 한 신경외과 의사가 환자들이 모인 인터넷 카페에 자기 수술을 칭찬하는 글과 댓글을 아홉 번 올렸습니다. 얻은 이익이 없어 광고가 아니라고 했지만, 법원은 이익을 얻었는지와 상관없이 금지된 광고라고 봤습니다.',
    ],
    look: '병원 사람이 환자처럼 쓴 후기나 댓글이 있는지 보세요.',
    source: { label: '2023년 8월 8일 데일리메디', url: 'https://www.dailymedi.com/news/news_view.php?wr_id=900845' },
  },
];

/** 2026년 12월 24일 시행 의료법과 의료관계 행정처분 규칙 별표에서 확인했다. */
export const PENALTY_RULES: readonly { readonly what: string; readonly result: string }[] = [
  { what: '거짓 광고', result: '업무정지 2개월' },
  { what: '과장 광고', result: '업무정지 1개월' },
  { what: '치료 후기처럼 금지된 내용의 광고', result: '업무정지 1개월' },
  { what: '심의를 받지 않은 광고', result: '처음은 경고, 두 번째 업무정지 15일, 세 번째 1개월' },
  { what: '업무정지 대신 내는 과징금', result: '최고 10억원' },
  { what: '형사처벌', result: '1년 이하 징역이나 1천만원 이하 벌금' },
];

export const PENALTY_LAWS = [
  ['의료법', 'https://www.law.go.kr/법령/의료법'],
  ['의료관계 행정처분 규칙 별표', 'https://www.law.go.kr/법령/의료관계행정처분규칙'],
] as const;
