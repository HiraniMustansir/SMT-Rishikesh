import fs from 'node:fs'
let n = 742,
  rand = () => (n = (n * 16807) % 2147483647) / 2147483647
let svg = `<svg viewBox="0 0 1000 260" xmlns="http://www.w3.org/2000/svg">
<defs><linearGradient id="sky" x2="0%" y2="100%"><stop stop-color="#ffdfa8"/><stop offset=".62" stop-color="#fff2cf"/></linearGradient>
<linearGradient id="fog"><stop stop-color="#fff1d1"/><stop offset=".27" stop-color="#fff1d1"/><stop offset=".54" stop-color="#fff1d1" stop-opacity="0"/></linearGradient>
<filter id="paper"><feTurbulence baseFrequency=".56" numOctaves="3" stitchTiles="stitch"/></filter>
<path id="p" d="M0 0l-2 -12 -9 3 6 -11 -4 1 6 -10 -3 1 5 -11 -2 1 4 -15 5 16 -2 -1 5 11 -3 -2 6 11 -4 -2 6 12 -10 -4 -1 12Z"/></defs>
<path fill="url(#sky)" d="M0 0H1000V260H0Z"/><circle cx="713" cy="72" r="46" fill="#ff8950"/>
<g fill="#fff5d6"><path d="M475 55q105 -8 113 -4t82 4M676 75l76 -5 47 3 66 -7 -25 10M810 28l83 -6 66 6"/></g>`
function ridge(color, points, rough, pines = 0) {
  let line = '',
    trees = ''
  for (let k = 1; k < points.length; k++) {
    let [x, y] = points[k - 1],
      [b, c] = points[k]
    for (let j = x; j < b; j += 3) {
      let h = Math.round(y + ((c - y) * (j - x)) / (b - x) + rough * (rand() - 0.5))
      line += j + ',' + h + ' '
      if (pines && rand() < 0.46)
        trees +=
          '<use href="#p" transform="translate(' +
          j +
          ' ' +
          (h + 5) +
          ') scale(' +
          (pines * (rand() + 0.24)).toFixed(2) +
          ')"/>'
    }
  }
  svg += '<g fill="' + color + '"><polygon points="' + line + '1005,280 0,280"/>' + trees + '</g>'
}
ridge(
  '#eab184',
  [
    [270, 70],
    [490, 101],
    [555, 62],
    [601, 93],
    [641, 70],
    [729, 120],
    [841, 44],
    [878, 63],
    [948, 23],
    [1005, 69],
  ],
  7,
)
ridge(
  '#b9aa89',
  [
    [210, 85],
    [406, 121],
    [523, 86],
    [574, 118],
    [628, 98],
    [695, 137],
    [784, 84],
    [819, 92],
    [936, 38],
    [1005, 53],
  ],
  6,
)
ridge(
  '#7e9e8e',
  [
    [280, 98],
    [398, 53],
    [530, 121],
    [557, 116],
    [665, 153],
    [723, 129],
    [754, 128],
    [887, 72],
    [940, 88],
    [1005, 54],
  ],
  5,
  0.12,
)
ridge(
  '#4c8378',
  [
    [210, 150],
    [457, 89],
    [520, 134],
    [580, 149],
    [639, 168],
    [714, 144],
    [810, 126],
    [924, 83],
    [1005, 90],
  ],
  4,
  0.21,
)
svg += '<path fill="#86c4b9" d="M613 162Q766 159 805 183L940 260H357Q386 216 615 198T613 162"/>'
for (let i = 0; i < 155; i++)
  svg +=
    '<ellipse fill="#fff4cd" opacity=".59" rx="' +
    Math.floor(2 + rand() * 21) +
    '" ry=".7" cx="' +
    Math.floor(500 + rand() * 357) +
    '" cy="' +
    Math.floor(168 + rand() * 95) +
    '"/>'
svg +=
  '<path fill="#31746b" d="M430 142Q887 176 557 205L441 270H350Z"/><path fill="#286359" d="M1000 124L860 132Q627 178 727 190Q888 205 721 226L696 260H1000Z"/>'
ridge(
  '#255c50',
  [
    [0, 108],
    [430, 121],
    [528, 174],
    [590, 189],
    [693, 285],
    [790, 221],
    [882, 154],
    [1005, 104],
  ],
  7,
  0.44,
)
svg +=
  '<path d="M594 216Q776 195 655 182Q751 190 723 205L748 214L590 262H464Z" fill="#79bfb4"/><path d="M534 256Q589 225 690 213M550 237L616 219M630 252l38 -12" fill="none" stroke="#ffedc6" stroke-width="2"/>'
svg +=
  '<g stroke="#392f27" fill="none"><path stroke-width="3.3" d="M531 132L936 143"/><path stroke-width="1.8" d="M507 149L597 87Q719 176 850 92L965 164M597 87V192M850 92V177"/><path stroke-width="5" d="M598 82V188M851 87V177"/>'
for (let x = 598; x < 850; x += 7) {
  let a = (x - 597) / 253
  svg +=
    '<path stroke-width=".9" d="M' +
    x +
    ' ' +
    (87 + 5 * a + 169 * a * (1 - a)) +
    'V' +
    (134 + 7 * a) +
    '"/>'
}
svg += '</g>'
ridge(
  '#123e37',
  [
    [0, 148],
    [385, 139],
    [497, 217],
    [565, 252],
    [619, 287],
    [767, 237],
    [800, 229],
    [840, 206],
    [913, 175],
    [1005, 129],
  ],
  8,
  0.53,
)
for (let [x, y, h] of [
  [966, 195, 3.7],
  [927, 202, 2.3],
  [998, 200, 2.8],
  [470, 221, 1.92],
  [515, 237, 1.3],
  [891, 217, 1.62],
])
  svg +=
    '<use href="#p" fill="#113931" transform="translate(' + x + ' ' + y + ') scale(' + h + ')"/>'
svg += '<path fill="#092f2d" d="M710 260l39 -34 40 -8 23 4 14 -5 58 12 116 -56v87Z"/>'
for (let j = 0; j < 3; j++)
  svg +=
    '<g transform="translate(' +
    (771 + 17 * j) +
    ' ' +
    (222 - (j % 2) * 4) +
    ')"><circle cy="-27" r="4" fill="#192722"/><path stroke="#192722" stroke-width="4" d="M-4 0l4 -13 4 13"/><rect x="-5" y="-24" width="11" height="15" rx="4" fill="' +
    ['#f97634', '#f4c04e', '#d7ede4'][j] +
    '"/><rect x="2" y="-22" width="6" height="13" rx="2" fill="#233833"/></g>'
svg += '<path fill="url(#fog)" d="M0 0H1000V260H0Z"/>'
for (let j = 0; j < 16; j++)
  svg +=
    '<path d="M' +
    j * 11 +
    ' -5q-50 38 -96 47t-45 110" fill="none" stroke="#c59b52" opacity=".25"/>'
svg +=
  '<path stroke="#28453c" fill="none" stroke-width="2" d="M572 41q7 -1 11 5q3 -7 10 -8M607 53q5 0 8 4q2 -5 8 -6M539 58q4 -1 7 3q2 -5 6 -5"/><rect width="100%" height="100%" filter="url(#paper)" opacity=".19" style="mix-blend-mode:multiply"/></svg>'
fs.writeFileSync('public/valley.svg', svg)
