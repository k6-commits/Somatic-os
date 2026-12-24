// Where a lamp can be lit, and the words for how it feels there.
// The order of every list below is part of the QR format (code.js): add at the end, never reorder.

/**
 * Boxes are in the pictures' own units (390 × 844).
 * Left and right are the person's own, as on a clinic's body chart:
 * in the front picture the person's right side is on the left of the screen.
 */
export const PARTS = [
  { id: 'head', group: 'head', name: '頭', back: false, box: [146, 186, 98, 104] },
  { id: 'throat', group: 'throat', name: 'のど', back: false, box: [160, 290, 70, 46] },
  { id: 'shoulderR', group: 'shoulder', name: '右の肩', back: false, box: [82, 316, 66, 74] },
  { id: 'shoulderL', group: 'shoulder', name: '左の肩', back: false, box: [242, 316, 66, 74] },
  { id: 'chest', group: 'chest', name: '胸', back: false, box: [148, 338, 94, 78] },
  { id: 'belly', group: 'belly', name: 'お腹', back: false, box: [142, 418, 106, 78] },
  { id: 'hands', group: 'hands', name: '手', back: false, box: [130, 498, 130, 46] },
  { id: 'legR', group: 'leg', name: '右の足', back: false, box: [30, 546, 130, 78] },
  { id: 'legL', group: 'leg', name: '左の足', back: false, box: [230, 546, 130, 78] },
  { id: 'nape', group: 'head', name: '頭のうしろ', back: true, box: [146, 186, 98, 100] },
  { id: 'neck', group: 'neck', name: '首', back: true, box: [152, 288, 86, 44] },
  { id: 'bladeL', group: 'shoulder', name: '左の肩', back: true, box: [78, 326, 76, 92] },
  { id: 'bladeR', group: 'shoulder', name: '右の肩', back: true, box: [236, 326, 76, 92] },
  { id: 'back', group: 'back', name: '背中', back: true, box: [156, 336, 78, 98] },
  { id: 'waist', group: 'waist', name: '腰', back: true, box: [142, 438, 106, 84] },
  { id: 'hip', group: 'hip', name: 'お尻', back: true, box: [106, 526, 178, 72] },
];
export const PART = Object.fromEntries(PARTS.map((p) => [p.id, p]));

/** What a doctor counts: left and right, front and back, folded into one name. */
export const GROUPS = [
  { id: 'head', name: '頭' },
  { id: 'throat', name: 'のど' },
  { id: 'neck', name: '首' },
  { id: 'shoulder', name: '肩' },
  { id: 'chest', name: '胸' },
  { id: 'back', name: '背中' },
  { id: 'belly', name: 'お腹' },
  { id: 'waist', name: '腰' },
  { id: 'hip', name: 'お尻' },
  { id: 'hands', name: '手' },
  { id: 'leg', name: '足' },
];
export const GROUP = Object.fromEntries(GROUPS.map((g) => [g.id, g]));

/** On which side of the body a group is shown when only one side fits. */
export const isBackGroup = (id) => ['neck', 'back', 'waist', 'hip'].includes(id);

export const FEELS = [
  { id: 'omoi', name: '重い', told: '重い。', te: '重くて', also: '重いです' },
  { id: 'ita', name: '痛い', told: '痛い。', te: '痛くて', also: '痛いです' },
  { id: 'kuru', name: '苦しい', told: '苦しい。', te: '苦しくて', also: '苦しいです' },
  { id: 'zawa', name: 'ざわざわ', told: 'ざわざわ。', te: 'ざわざわして', also: 'ざわざわします' },
  { id: 'kara', name: 'からっぽ', told: 'からっぽ。', te: 'からっぽで', also: 'からっぽな感じです' },
  { id: 'nazo', name: 'わからない', told: 'なんだか。', te: '変な感じで', also: 'つらいです' },
];
export const FEEL = Object.fromEntries(FEELS.map((f) => [f.id, f]));

/** The words of the sentence for the doctor: since when, and what it stops. */
export const SINCE = [
  { id: 'y', name: 'きのう' },
  { id: 'd3', name: '3日前' },
  { id: 'w1', name: '1週間前' },
  { id: 'w2', name: '2週間前' },
  { id: 'm1', name: '1か月前' },
  { id: 'm3', name: '3か月前' },
  { id: 'm6', name: '半年前' },
  { id: 'y1', name: '1年前' },
  { id: 'long', name: 'ずっと前' },
  { id: 't', name: 'きょう' },
];
export const SO = [
  { id: 'sleep', name: 'ねむれません' },
  { id: 'eat', name: '食べられません' },
  { id: 'work', name: '仕事に行けません' },
  { id: 'home', name: '家のことができません' },
  { id: 'fear', name: 'こわいです' },
  { id: 'hard', name: 'つらいです' },
];

export const ASKS = [
  { id: 'sleep', name: 'ねむれるように、なりたい' },
  { id: 'pill', name: '薬のことを、相談したい' },
  { id: 'paper', name: '休むための書類が、ほしい' },
  { id: 'where', name: 'どこで診てもらうか、知りたい' },
];

export const TESTS = [
  { id: 'blood', name: '血液' },
  { id: 'ecg', name: '心電図' },
  { id: 'xray', name: 'レントゲン' },
  { id: 'ct', name: 'CT・MRI' },
  { id: 'scope', name: '胃カメラ' },
  { id: 'echo', name: '超音波' },
];
export const RESULTS = [
  { id: 'clear', name: 'どれも「異常なし」' },
  { id: 'found', name: '見つかったことがある' },
  { id: 'unsure', name: '結果は、わからない' },
];

export const nameOf = (list, id) => (list.find((x) => x.id === id) || { name: '' }).name;
export const has = (list, id) => list.some((x) => x.id === id);
