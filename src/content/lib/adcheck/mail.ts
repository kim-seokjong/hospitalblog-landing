import { button, renderLayout } from '../../../payment/email/layout.ts';
import { activeFindings } from './scan-service.ts';
import type { PostRow } from './store.ts';

const CHECK_URL = 'https://www.hospitalblog.kr/check';
const MAX_POSTS = 5;

function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export function alertMail(posts: readonly PostRow[]): { readonly subject: string; readonly html: string } {
  const rows = posts.slice(0, MAX_POSTS).map((p) => {
    const [first, ...rest] = activeFindings(p.findings, p.dismissed);
    const more = rest.length > 0 ? `<br>이 글에 ${rest.length}개가 더 있습니다.` : '';
    const fixed = first?.suggestion ? `<br><b>이렇게 바꾸실 수 있습니다:</b> ${esc(first.suggestion)}` : '';
    return `<div style="border-top:1px solid #d9dce1;padding:16px 0;font-size:14px;line-height:1.7;">
      <a href="${esc(p.url)}" style="font-weight:700;color:#1d1f23;">${esc(p.title ?? p.url)}</a><br>
      <span style="color:#5d626b;">${esc(first?.sentence ?? '')}</span>${fixed}${more}</div>`;
  }).join('');
  const others = posts.length > MAX_POSTS ? `<p>그 밖에 ${posts.length - MAX_POSTS}편이 더 있습니다.</p>` : '';
  return {
    subject: `고칠 문장이 있는 글이 ${posts.length}편 있습니다`,
    html: renderLayout({
      preheader: '병원 글을 확인하다가 고칠 문장을 찾았습니다.',
      bodyHtml: `<p style="font-size:16px;line-height:1.7;margin:0 0 16px;">병원에서 올린 글을 확인했습니다. 아래 글에 심의에서 지적될 수 있는 문장이 있습니다.</p>
        ${rows}${others}<p style="margin:24px 0;">${button(CHECK_URL, '고칠 문장 모두 보기')}</p>
        <p style="font-size:12px;color:#5d626b;line-height:1.6;">참고용 안내이며 의료광고 심의나 법률 판단을 대신하지 않습니다. 이 메일은 고칠 문장이 있을 때만 보냅니다.</p>`,
    }),
  };
}
