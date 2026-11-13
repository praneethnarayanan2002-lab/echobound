/**
 * Registration masks for the existing EchoBound painted street, not replacement artwork.
 * Coordinates were traced on the 1672 × 941 master; every canvas scales as one unit.
 * Keep translations small: the source is a flattened painting, not a full character rig.
 */
const ART_WIDTH = 1672;
const ART_HEIGHT = 941;
type Point = readonly [number, number];

export interface WakeDoor {
  /** Left/right hinge and meeting line, normalized to the original art. */
  left: number;
  right: number;
  center: number;
  top: number;
  bottom: number;
}

export const WAKE_DOORS: readonly WakeDoor[] = [
  { left: 109 / ART_WIDTH, right: 394 / ART_WIDTH, center: 248 / ART_WIDTH, top: 154 / ART_HEIGHT, bottom: 797 / ART_HEIGHT },
  { left: 739 / ART_WIDTH, right: 827 / ART_WIDTH, center: 784 / ART_WIDTH, top: 337 / ART_HEIGHT, bottom: 731 / ART_HEIGHT },
];

/** Group centers at their feet. Positions use the original image's top-left origin. */
export const WAKE_PEOPLE = [
  { x: 340 / ART_WIDTH, y: 919 / ART_HEIGHT, door: 0, fromX: -0.014, fromY: -0.012 },
  { x: 568 / ART_WIDTH, y: 854 / ART_HEIGHT, door: 0, fromX: -0.018, fromY: -0.008 },
  { x: 831 / ART_WIDTH, y: 830 / ART_HEIGHT, door: 1, fromX: -0.011, fromY: -0.014 },
  { x: 1063 / ART_WIDTH, y: 798 / ART_HEIGHT, door: 1, fromX: -0.018, fromY: -0.010 },
] as const;

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Town wake artwork requires a 2D canvas.');
  ctx.scale(canvas.width / ART_WIDTH, canvas.height / ART_HEIGHT);
  return { canvas, ctx };
}

/** R/G identify closed door panels; B traces the existing open leaves outside those apertures. */
export function createDoorMask(width = 1280, height = 720): HTMLCanvasElement {
  const { canvas, ctx } = surface(width, height);
  ctx.fillStyle = '#ff0000';
  ctx.beginPath();
  ctx.moveTo(109, 797); ctx.lineTo(111, 291);
  ctx.bezierCurveTo(116, 201, 181, 156, 251, 154);
  ctx.bezierCurveTo(320, 160, 383, 211, 394, 295);
  ctx.lineTo(394, 785); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#00ff00';
  ctx.beginPath();
  ctx.moveTo(739, 731); ctx.lineTo(740, 400);
  ctx.bezierCurveTo(743, 356, 766, 336, 785, 337);
  ctx.bezierCurveTo(810, 340, 827, 367, 827, 411);
  ctx.lineTo(827, 724); ctx.closePath(); ctx.fill();
  // The painted open leaves protrude beyond the closed apertures. Hide only their silhouettes,
  // so the fanlights and surrounding masonry never acquire a rectangular transition edge.
  ctx.save();
  ctx.scale(ART_WIDTH / 1280, ART_HEIGHT / 720);
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = '#0000ff';
  for (const outline of [
    [[81,100],[148,80],[164,88],[150,666],[78,652],[71,576],[73,190]],
    [[560,254],[585,242],[598,248],[597,564],[563,565]],
  ]) {
    ctx.beginPath(); outline.forEach(([x,y], i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y)); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  return canvas;
}

function silhouette(ctx: CanvasRenderingContext2D, group: number, points: readonly Point[]) {
  ctx.fillStyle = `rgb(${[64, 128, 192, 255][group]}, 0, 0)`;
  ctx.beginPath();
  points.forEach(([x, y], i) => i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
  ctx.closePath();
  ctx.fill();
}

/**
 * R stores a discrete group ID (64, 128, 192, 255); A stores silhouette coverage.
 * Use NEAREST min/mag filtering for IDs, or quantize before any coverage feathering.
 * Figures farther away are painted first. Occluding foreground people replace their IDs.
 */
export function createPeopleMask(width = 1280, height = 720): HTMLCanvasElement {
  const { canvas, ctx } = surface(width, height);
  // Far door: the young man and the girl with a ribbon.
  silhouette(ctx, 2, [
    [820,362],[825,346],[850,340],[879,345],[894,363],[893,390],[909,412],[930,442],[939,496],[931,540],[934,618],[927,705],[915,754],[928,779],[914,799],[869,801],[846,787],[846,741],[834,689],[826,596],[811,541],[805,485],[813,425],
  ]);
  silhouette(ctx, 2, [
    [744,474],[761,450],[790,443],[815,450],[831,471],[838,499],[858,517],[865,550],[851,590],[862,685],[864,743],[840,767],[830,804],[844,819],[830,834],[786,832],[762,824],[758,784],[739,739],[722,679],[718,602],[729,547],[722,510],
  ]);
  // Right side: the woman and the boy shading his eyes.
  silhouette(ctx, 3, [
    [952,401],[962,385],[984,379],[1009,384],[1025,405],[1029,430],[1014,457],[1027,477],[1042,510],[1047,551],[1033,596],[1039,681],[1046,760],[1036,793],[1007,803],[956,797],[933,778],[945,689],[938,617],[934,553],[937,490],[948,457],[940,433],
  ]);
  silhouette(ctx, 3, [
    [1080,436],[1097,412],[1125,405],[1146,413],[1156,430],[1166,439],[1170,420],[1181,417],[1198,429],[1205,455],[1215,483],[1214,516],[1195,529],[1182,523],[1187,598],[1176,642],[1180,704],[1170,755],[1180,781],[1166,797],[1129,796],[1120,777],[1104,795],[1075,793],[1063,779],[1076,747],[1080,680],[1076,621],[1062,604],[1065,574],[1064,521],[1075,487],[1089,476],[1084,458],
  ]);
  // Woman behind the foreground boy.
  silhouette(ctx, 1, [
    [412,288],[432,266],[461,255],[487,263],[505,281],[507,309],[502,328],[514,353],[535,368],[554,396],[565,429],[563,477],[555,518],[568,598],[573,684],[562,749],[557,805],[536,831],[483,831],[449,817],[420,771],[403,683],[389,605],[381,525],[385,442],[392,381],[410,348],[408,318],
  ]);
  // Near doorway: the father and the foreground boy.
  silhouette(ctx, 0, [
    [199,374],[210,369],[214,352],[222,334],[248,316],[252,294],[242,278],[242,250],[252,223],[277,206],[304,204],[326,217],[340,236],[333,260],[340,276],[332,293],[317,304],[321,318],[345,328],[365,349],[374,401],[368,466],[355,517],[352,600],[346,670],[336,723],[329,782],[334,807],[323,827],[278,826],[262,810],[246,823],[208,823],[197,807],[211,777],[211,730],[204,659],[199,590],[204,515],[197,462],[190,420],
  ]);
  // This foreground silhouette is traced in the shipped 1280 × 720 pixels. In particular,
  // the planted boot is x258–315 at y650–704, below the step (not beside the woman's skirt).
  silhouette(ctx, 0, [
    [263,345],[273,338],[284,335],[291,329],[297,330],[307,328],[314,331],
    [322,329],[327,335],[333,338],[336,345],[331,351],[331,358],[336,363],
    [336,368],[340,375],[339,384],[337,390],[325,393],[317,397],[312,405],
    [323,408],[329,415],[335,425],[337,438],[333,446],[339,463],[344,478],
    [330,485],[329,507],[330,519],[338,525],[344,532],[342,540],[335,544],
    [329,542],[325,545],[319,542],[316,536],[316,553],[313,565],[295,562],
    [298,584],[300,600],[296,619],[294,632],[294,643],[287,652],[286,666],
    [292,678],[303,684],[312,689],[315,696],[311,701],[294,704],[268,704],
    [259,699],[257,691],[259,675],[263,664],[263,649],[259,640],[258,625],
    [253,613],[248,623],[247,636],[242,647],[234,652],[226,649],[220,641],
    [218,625],[218,610],[221,600],[228,592],[236,589],[244,576],[249,569],
    [243,552],[236,551],[218,542],[224,530],[232,511],[243,492],[250,477],
    [246,479],[235,495],[232,504],[231,511],[226,520],[220,523],[216,522],
    [212,525],[207,523],[203,518],[202,510],[201,505],[206,500],[215,496],
    [221,481],[230,464],[226,462],[224,452],[226,448],[235,440],[247,431],
    [253,416],[263,408],[271,404],[281,401],[282,394],[268,390],[260,383],
    [257,375],[256,365],[258,359],[257,353],
  ].map(([x, y]): Point => [x * ART_WIDTH / 1280, y * ART_HEIGHT / 720]));
  // Grandmother and her narrow cane are in front of the central group.
  silhouette(ctx, 1, [
    [600,381],[621,358],[650,349],[677,353],[698,367],[713,390],[715,414],[700,438],[691,449],[710,465],[722,491],[738,523],[743,559],[735,583],[724,575],[723,664],[737,733],[731,788],[724,830],[734,847],[714,859],[668,856],[644,862],[602,853],[593,835],[603,813],[595,747],[572,688],[555,650],[546,586],[551,533],[567,484],[588,456],[603,441],[594,419],[585,406],[591,391],
  ]);
  silhouette(ctx, 1, [[716,556],[726,554],[731,564],[728,846],[717,853],[713,843],[719,575]]);
  return canvas;
}
