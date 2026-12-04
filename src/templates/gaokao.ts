import type { Template } from './types.ts';

export interface GaokaoContext {
  year: number;
  paper: string;
  /** `2026 年 6 月 7 日` */
  examDate: string;
  quote: string;
}

/** Jokes stay on the "prediction" premise. The essay prompt itself is quoted, never mocked. */
export const gaokaoTemplates: readonly Template<GaokaoContext>[] = [
  (c) => ({
    body: `本台押题组郑重宣布：${c.year} 年高考语文${c.paper}作文题，我们押中了。原题是：“${c.quote}”`,
    closing: '押中时间：开考之后。',
  }),
  (c) => ({
    body: `${c.year} 年高考作文题，本台押题准确率 100%。以${c.paper}为例：“${c.quote}”`,
    closing: '押题方法：等题目公布。',
  }),
  (c) => ({
    body: `${c.examDate}，语文科目开考后不久，本台就准确预测出了${c.paper}的作文题：“${c.quote}”`,
    closing: '一字不差。',
  }),
  (c) => ({
    body: `本台押题组的预测从不落空。${c.year} 年${c.paper}作文：“${c.quote}”`,
    closing: '押题组成员表示，押之前已经看过题。',
  }),
  (c) => ({
    body: `还在为押题发愁？本台已押中 ${c.year} 年全部作文题。以${c.paper}为例：“${c.quote}”`,
    closing: '押中率 100%，适用于所有已经考完的年份。',
  }),
  (c) => ({
    body: `本台押题，只押考过的题。${c.year} 年${c.paper}：“${c.quote}”`,
    closing: '所以从来没有押错过。',
  }),
  (c) => ({
    body: `历年高考作文题，本台无一押空。最近一次是 ${c.year} 年${c.paper}：“${c.quote}”`,
    closing: '下一次押题，将在下一次考完以后进行。',
  }),
  (c) => ({
    body: `本台押题组只做一件事：在考试开始以后，把题目押出来。${c.year} 年${c.paper}：“${c.quote}”`,
    closing: '这件事我们做得很好。',
  }),
  (c) => ({
    body: `据本台押题组透露，${c.year} 年高考语文${c.paper}的作文题是：“${c.quote}”经核对，与试卷完全一致。`,
    closing: '核对方式：看试卷。',
  }),
  (c) => ({
    body: `本台对 ${c.year} 年高考作文题的预测，在${c.examDate}上午得到了全面验证。${c.paper}：“${c.quote}”`,
    closing: '验证结果：押中了。',
  }),
];
