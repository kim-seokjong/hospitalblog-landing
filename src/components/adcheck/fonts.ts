import { IBM_Plex_Sans_KR, Nanum_Pen_Script, Noto_Serif_KR } from 'next/font/google';

/**
 * 글자 파일을 사이트에 함께 싣는다. 예전에는 이름만 적고 파일이 없어 기기마다 다른 글자로 보였고,
 * 굵은 글자는 브라우저가 억지로 부풀린 것이었다(2026-12-27).
 * 한글은 조각이 많아 미리 받기(preload)를 끈다. 화면에 나온 글자 조각만 내려받는다.
 */
const body = IBM_Plex_Sans_KR({ weight: ['400', '600'], display: 'swap', preload: false, variable: '--f-body' });
const title = Noto_Serif_KR({ weight: ['600'], display: 'swap', preload: false, variable: '--f-title' });
/** 첫 화면 제목 한 줄에만 쓴다. */
const pen = Nanum_Pen_Script({ weight: '400', display: 'swap', preload: false, adjustFontFallback: false, variable: '--f-pen' });

export const fontVars = `${body.variable} ${title.variable} ${pen.variable}`;
/** .page 바깥에 뜨는 가입 창처럼 본문 글자만 필요한 곳 */
export const bodyFont = body.className;
