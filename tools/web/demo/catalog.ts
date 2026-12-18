import { createHash } from "node:crypto";
import { catalogIndex, checkTranslations, type CatalogIndex, type Translations } from "../../../packages/asset-schema/catalog.ts";
import { glb, png, primitives, type Mesh } from "./mesh.ts";

const categories = [
  { key: "gear", ru: "Снаряжение", en: "Gear" },
  { key: "nature", ru: "Природа", en: "Nature" },
  { key: "home", ru: "Быт", en: "Home" },
  { key: "buildings", ru: "Здания", en: "Buildings" },
];
const forms = [
  ["Походный фонарь", "Camp lantern", 0],
  ["Колючий кактус", "Prickly cactus", 1],
  ["Бочонок", "Wooden keg", 2],
  ["Береговой маяк", "Coastal lighthouse", 3],
  ["Глиняный кувшин", "Clay jug", 2],
  ["Лесная ель", "Forest spruce", 1],
  ["Ящик для инструментов", "Toolbox", 0],
  ["Лесной домик", "Woodland cabin", 3],
  ["Песочные часы", "Hourglass", 2],
  ["Красный мухомор", "Fly agaric", 1],
  ["Полевая фляга", "Field flask", 0],
  ["Сторожевая башня", "Watchtower", 3],
] as const;

function model(i: number) {
  const mesh: Mesh = [];
  const { turn, box } = primitives(mesh);
  const steel = 0x425465, brass = 0xf0ae53, wood = 0xa8643a, pine = 0x438768;
  const cream = 0xffe4af, red = 0xda5942, teal = 0x32888b, ink = 0x293748;
  switch (i) {
    case 0:
      turn(ink, [0,.42,.07,.44,.2,.33,.25,.36]);
      turn(0xffc451, [.24,.32,.36,.38,.81,.3,.9,.29], 10);
      turn(steel, [.88,.43,.95,.44,1.08,.21,1.19,.18,1.22,.1]);
      for (const x of [-.4,.4]) box(brass,x,.58,0,.05,.84,.07);
      for (const x of [-.16,.16]) box(ink,x,1.3,0,.045,.28,.05);
      box(ink,0,1.43,0,.36,.05,.05);
      break;
    case 1:
      turn(0xd6784b,[0,.29,.53,.43,.58,.42]);
      turn(0xed9861,[.46,.46,.61,.46]);
      turn(wood,[.6,.4,.62,.4]);
      turn(pine,[.61,.17,1.49,.18,1.6,.12,1.64,.05],10);
      for (const x of [-.31,.31]) {
        const y = x < 0 ? .86 : 1.08;
        box(pine,x*.7,y,0,.29,.16,.16);
        turn(0x66ab63,[y-.08,.06,y,.113,y+.24,.113,y+.32,.05],9,x);
      }
      turn(red,[1.56,.04,1.7,.12,1.75,.05],7,.06);
      break;
    case 2:
      turn(0xbc7643,[0,.43,.1,.48,.57,.54,1.03,.48,1.15,.43],14);
      for (const h of [.08,.32,.75,.98]) {
        const r = h === .08 || h === .98 ? .5 : .55;
        turn(steel,[h,r,h+.083,r],14);
      }
      turn(wood,[1.15,.42,1.17,.42],14);
      turn(brass,[1.17,.073,1.21,.073],10,.23);
      break;
    case 3:
      turn(steel,[0,.48,.15,.48]);
      for (let j=0;j<4;j++) turn(j%2 ? red : cream,[.15+j*.3,.37-j*.035,.45+j*.3,.335-j*.035]);
      turn(ink,[1.35,.35,1.45,.35]);
      turn(brass,[1.45,.2,1.73,.2],8);
      turn(red,[1.73,.31,1.94,.04],8);
      box(ink,0,.32,.36,.17,.34,.06);
      break;
    case 4:
      turn(teal,[0,.26,.1,.3,.45,.52,.74,.5,.93,.22,1.14,.21,1.18,.27,1.25,.27]);
      turn(brass,[.55,.522,.62,.518]);
      box(teal,.52,.77,0,.13,.42,.12);
      box(teal,.38,.98,0,.38,.1,.12);
      turn(ink,[1.25,.19,1.255,.19]);
      break;
    case 5:
      turn(wood,[0,.13,.54,.13],8);
      for (let j=0;j<4;j++) turn([0x266054,pine,0x55a174,0x8abd6d][j],
        [.34+j*.33,.66-j*.1,1.13+j*.33,.025],9);
      break;
    case 6:
      box(red,0,.32,0,1.6,.62,.87);
      box(steel,0,.63,0,1.65,.09,.92);
      box(0xf27749,0,.76,0,1.6,.18,.87);
      for (const x of [-.51,.51]) box(brass,x,.59,.47,.15,.23,.07);
      for (const x of [-.28,.28]) box(ink,x,.96,0,.08,.22,.1);
      box(ink,0,1.08,0,.64,.09,.1);
      break;
    case 7:
      box(cream,0,.43,0,1.27,.86,1);
      for (let j=0;j<6;j++) box(red,0,.91+j*.09,0,1.53-j*.24,.1,1.2);
      box(steel,.44,1.28,-.26,.2,.6,.24);
      box(wood,-.26,.33,.51,.33,.66,.05);
      box(teal,.29,.48,.51,.35,.33,.05);
      box(cream,.29,.48,.55,.037,.33,.03);
      break;
    case 8:
      for (const h of [0,1.3]) turn(wood,[h,.47,h+.1,.47]);
      for (const x of [-.29,.29]) for (const z of [-.29,.29]) turn(brass,[.1,.036,1.3,.036],8,x,z);
      turn(0x81c5ce,[.1,.31,.26,.32,.7,.036,1.14,.32,1.3,.31]);
      turn(brass,[.1,.32,.26,.33,.41,.22]);
      break;
    case 9:
      turn(cream,[0,.23,.17,.3,.67,.18,.82,.26]);
      turn(red,[.73,.64,.84,.65,1.2,.41,1.31,.23,1.34,.09]);
      for (let j=0;j<7;j++) turn(cream,[1,.08,1.09,.066],7,.47*Math.sin(j*.898),.47*Math.cos(j*.898));
      turn(cream,[1.31,.14,1.35,.08]);
      break;
    case 10:
      turn(0x7299bd,[0,.34,.16,.45,.84,.45,1.07,.19,1.25,.19],12);
      turn(steel,[1.19,.24,1.37,.24],12);
      turn(wood,[.4,.46,.61,.46],12);
      box(brass,0,.51,.46,.2,.19,.04);
      break;
    case 11:
      turn(0x9095a1,[0,.5,.19,.5,.22,.42,1.17,.38,1.25,.52,1.49,.52],10);
      for (let j=0;j<10;j++) box(0xadb1b7,.43*Math.sin(j*.628),1.55,.43*Math.cos(j*.628),.17,.16,.17);
      box(ink,0,.31,.42,.23,.61,.06);
      box(ink,0,1,.4,.08,.2,.06);
  }
  return mesh;
}

const sha = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");

export function demoCatalog(buildId: string) {
  const routes = new Map<string, Buffer>();
  const assets: CatalogIndex["assets"] = [];
  const translations: Translations = { buildId, assets: [], categories };
  const shapes = forms.map((_, i) => {
    const mesh = model(i);
    const bytes = glb(mesh), preview = png(mesh);
    return { bytes, preview, triangles: mesh.length, glbSha256: sha(bytes), previewSha256: sha(preview) };
  });
  for (let n=0;n<500;n++) {
    const i = n % forms.length;
    const [ru, en, group] = forms[i];
    const { bytes, preview, triangles, glbSha256, previewSha256 } = shapes[i];
    const id = "demo-prop-" + (n === 12 ? 0 : n);
    const version = n === 12 ? "v002" : "v001";
    const path = "/catalog/" + id + "/" + version + "/" + id;
    const suffix = n > 12 ? " " + (1 + Math.floor(n / forms.length)) : "";
    const reference = { id, version, assetSha256: sha([id, version, glbSha256, previewSha256].join("/")) };
    const text = {
      ru: { title: n === 13 ? "Колючий кактус в терракотовом горшке для зимнего сада" : ru + suffix,
        description: "Тестовая модель для проверки галереи. " + ru + "." },
      en: { title: n === 13 ? "Prickly cactus in a terracotta planter for the winter garden" : en + suffix,
        description: "Test model for the gallery. " + en + "." },
    };
    translations.assets.push({ ...reference, ...text });
    assets.push({ ...reference, ...text.ru, category: categories[group].key, attribution: "AssetLab Demo",
      license: null, triangles, bytes: bytes.length, glbSha256, previewSha256, glb: path + ".glb", preview: path + ".png" });
    routes.set(path + ".glb", bytes);
    routes.set(path + ".png", preview);
  }
  const index = catalogIndex.parse({ buildId, assets });
  routes.set("/catalog/index.json", Buffer.from(JSON.stringify(index)));
  routes.set("/catalog/translations.json", Buffer.from(JSON.stringify(checkTranslations(index, translations))));
  return routes;
}
