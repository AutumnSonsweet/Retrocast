/**
 * Insert a space between Chinese characters and numbers, the way the copy
 * templates are written: `北京时间 12 月 3 日`, `最低 −4.1℃`, `100% 的置信度`.
 * Letters are left alone (so `新课标I卷` stays intact), and nothing inside
 * “…” quotes is touched, because quotes must stay verbatim.
 */
const CJK = '\\u3400-\\u4dbf\\u4e00-\\u9fff\\uf900-\\ufaff';
const NUM_START = '0-9\\u2212';
const NUM_END = '0-9%\\u2103';

const CJK_THEN_NUM = new RegExp(`([${CJK}])([${NUM_START}])`, 'gu');
const NUM_THEN_CJK = new RegExp(`([${NUM_END}])([${CJK}])`, 'gu');

function spacePlain(text: string): string {
  return text.replace(CJK_THEN_NUM, '$1 $2').replace(NUM_THEN_CJK, '$1 $2');
}

export function spaceCjk(text: string): string {
  return text
    .split(/(“[^”]*”)/u)
    .map((part) => (part.startsWith('“') ? part : spacePlain(part)))
    .join('');
}

/** Traditional forms that turn up in place names, mapped to the simplified ones in the table. */
const TRAD: Record<string, string> = {
  臺: '台',
  灣: '湾',
  門: '门',
  縣: '县',
  區: '区',
  東: '东',
  華: '华',
  蘭: '兰',
  慶: '庆',
  廣: '广',
  陽: '阳',
  寧: '宁',
  龍: '龙',
  鄉: '乡',
  義: '义',
  興: '兴',
  島: '岛',
  連: '连',
  雲: '云',
  樂: '乐',
  漢: '汉',
  蘇: '苏',
  濟: '济',
  遼: '辽',
  瀋: '沈',
  爾: '尔',
  烏: '乌',
  魯: '鲁',
  齊: '齐',
  長: '长',
  貴: '贵',
  湯: '汤',
};

/** `臺灣省` → `台湾省`: enough of the traditional script to read place names typed or returned in it. */
export function simplifyPlace(text: string): string {
  return [...text].map((ch) => TRAD[ch] ?? ch).join('');
}
