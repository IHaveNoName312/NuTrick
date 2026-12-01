import { readFile } from "node:fs/promises";
import vm from "node:vm";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const taco = JSON.parse(await readFile(new URL("../data/taco.json", import.meta.url), "utf8"));
const serviceWorker = await readFile(new URL("../sw.js", import.meta.url), "utf8");

const bootstrapStart = html.indexOf("<script>");
const bootstrapEnd = html.indexOf("</script>", bootstrapStart);
if (bootstrapStart < 0 || bootstrapEnd < 0) throw new Error("Could not locate theme bootstrap script");
new vm.Script(html.slice(bootstrapStart + "<script>".length, bootstrapEnd), { filename: "NuTrick-theme-bootstrap.js" });
const scriptStart = html.lastIndexOf("<script>");
const scriptEnd = html.indexOf("</script>", scriptStart);
if (scriptStart <= bootstrapStart || scriptEnd < 0) throw new Error("Could not locate inline app script");
new vm.Script(html.slice(scriptStart + "<script>".length, scriptEnd), { filename: "NuTrick-inline.js" });

if (!html.includes('id="foodCategoryFilter"') ||
    !html.includes("function populateFoodCategoryFilter()") ||
    !html.includes("category==='__uncategorized'") ||
    !html.includes("Nenhum alimento encontrado. Tente outro termo ou categoria.")) {
  throw new Error("Food search must provide category filtering, uncategorized entries and empty-result feedback");
}

if (!html.includes("function householdPortionsFor(food)") ||
    !html.includes("function matchHouseholdMeasure(part)") ||
    !html.includes("function renderPortionFields(food,kind)") ||
    !html.includes("data-food-portion-preset") ||
    !html.includes("data-edit-portion-preset") ||
    !html.includes("formatQuantity(i))") ) {
  throw new Error("Household portion references must be available in search, meal editor and natural-language parsing");
}

if (!html.includes("function searchFoods(query,category='')") || !html.includes("words.some(word=>word===token||word.startsWith(token))") || !html.includes("Ex.: leite integral, leite UHT, frango grelhado") ||
    !html.includes('id="s-favoritos"') || !html.includes('data-save-favorite') || !html.includes('data-use-favorite') || !html.includes('data-remove-favorite') ||
    !html.includes("function renderFavorites()") || !html.includes("function saveMealAsFavorite(id)") ||
    !html.includes('[data-theme="dark"]') ||
    !html.includes('--card:#18231c') ||
    !html.includes('id="themeToggle"') ||
    !html.includes('localStorage.getItem("nutrick-theme-v1")') ||
    !html.includes('localStorage.setItem(THEME_KEY,next)') ||
    !html.includes('prefers-color-scheme: dark') ||
    !html.includes('aria-pressed') ||
    !html.includes('background:var(--card);color:var(--ink)')) {
  throw new Error("Dark mode must support accessible manual switching, saved preference, system theme detection and themed dialogs");
}


if (!Array.isArray(taco) || taco.length !== 211) throw new Error("TACO dataset must contain the expected 209 validated foods");
const ids = new Set();
for (const food of taco) {
  if (!food.id || ids.has(food.id)) throw new Error(`Missing or duplicate food id: ${food.id}`);
  ids.add(food.id);
  for (const key of ["name", "source", "sourceUrl", "unit", "basis"]) {
    if (!food[key]) throw new Error(`Food ${food.id} is missing ${key}`);
  }
  for (const key of ["kcal", "protein", "carbs", "fat"]) {
    if (food[key] !== null && (typeof food[key] !== "number" || !Number.isFinite(food[key]))) {
      throw new Error(`Invalid ${key} value for ${food.id}`);
    }
  }
  if (food.householdPortions !== undefined) {
    if (!Array.isArray(food.householdPortions)) throw new Error(`Household portions for ${food.id} must be an array`);
    for (const portion of food.householdPortions) {
      if (!portion || typeof portion.name !== "string" || !portion.name.trim() ||
          typeof portion.amount !== "number" || !Number.isFinite(portion.amount) || portion.amount <= 0 ||
          !Array.isArray(portion.aliases) || portion.aliases.some(alias => typeof alias !== "string") ||
          typeof portion.source !== "string" || !portion.source ||
          typeof portion.sourceUrl !== "string" || !portion.sourceUrl.startsWith("https://") ||
          typeof portion.sourceNote !== "string" || !portion.sourceNote) {
        throw new Error(`Invalid or unsourced household portion for ${food.id}`);
      }
    }
  }
}

const verifiedSodium = new Map([
  ["1", 1],
  ["3", 1],
  ["370", 52],
  ["410", 50],
  ["461", 31],
  ["551", 158],
  ["88", 3],
  ["91", 2],
  ["109", 8],
  ["110", 3],
  ["78", 3],
  ["161", 5],
  ["222", 0],
  ["225", 3],
  ["448", 52],
  ["408", 36],
  ["376", 49],
  ["369", 43],
  ["577", 1],
  ["449", 60],
  ["490", 166],
  ["273",334],["274",189],["275",79],["276",305],["277",362],["278",30],
  ["311",81],["312",43],["313",53],["314",67],["315",85],["316",64],["317",96],["318",74],["319",666],["320",60],["321",60],["322",57],
  ["341",39],["343",44],["344",57],["345",53],["346",58],["353",72],["354",47],["367",37],["368",58],
  ["438",1021],["439",1039],["443",1574],["453",94],["455",72],["456",432],["459",323],
  ["462",501],["463",581],["464",1844],["466",412],["467",580],["468",558],["469",283],
  ["484",216],["485",129],["486",181],["487",45],["489",168],
  ["557",0],["581",6],["582",57],["583",83],["584",1],["585",3],["586",1809],["588",125],["589",1],["593",3],["594",9],
  ["525",305],["526",1622],["527",93],["528",48],["529",83],["530",59],["531",85],["532",12],
  ["534",236],["535",1344],["536",29],["537",123],["538",99],["539",365],["540",278],["541",29],
  ["542",9],["543",407],["544",247],["545",228],["546",3],["547",248],["548",216],["549",1],
  ["550",1349],["552",5],["553",26],["554",880],["555",346],["556",794],
]);
for (const [code, expected] of verifiedSodium) {
  const food = taco.find(entry => entry.sourceCode === code);
  if (!food || food.sodium !== expected) {
    throw new Error(`Unexpected TACO sodium value for code ${code}: expected ${expected}, got ${food?.sodium}`);
  }
}

const tbcaExpected = new Map([
  ["BRC0395A", [178, 11.3, 15.2, 8.23, 1.16, 271]],
  ["BRC1025B", [102, 7.86, 5.28, 6.02, 2.52, 427]],
  ["BRC0684B", [99, 7.70, 5.24, 6.01, 3.20, 427]],
  ["BRC0814A", [243, 17.1, 16.6, 12.1, 0.51, 373]],
  ["BRC0324A", [197, 16.1, 10.9, 10.0, 0.92, 245]],
  ["BRC0764B", [188, 8.24, 16.5, 10.1, 1.24, 360]],
  ["BRC0792B", [259, 1.77, 50.2, 6.78, 4.69, 137]],
  ["BRC1096B", [178, 2.06, 30.4, 6.03, 3.36, 230]],
  ["BRC1043B", [197, 3.79, 26.1, 9.09, 2.63, 279]],
  ["BRC0788B", [304, 4.56, 50.5, 10.1, 3.93, 248]],
  ["BRC0711N", [365, 1.43, 86.4, 2.80, 6.51, 139]],
  ["BRC0043G", [62, 3.19, 4.80, 3.39, 0, 63.8]],
  ["BRC0044G", [65, 2.35, 7.16, 3.04, 0, 63.8]]
]);
for (const [code, expected] of tbcaExpected) {
  const food = taco.find(entry => entry.sourceCode === code);
  const actual = food && [food.kcal, food.protein, food.carbs, food.fat, food.fiber, food.sodium];
  if (!food || food.sourceStatus !== "tbca" || !food.sourceUrl.startsWith("https://www.tbca.net.br/") ||
      actual.some((value, index) => Math.abs(Number(value) - expected[index]) > 0.02)) {
    throw new Error(`TBCA nutrition/source check failed for ${code}: ${JSON.stringify(actual)}`);
  }
}
const tacoFoods = taco.map(food => ({ ...food, base: food.basis, sourceStatus: food.sourceStatus || "taco" }));
const fakeStorage = {
  data: new Map(),
  failKey: null,
  failSetKey: null,
  getItem(key) {
    if (this.failKey === key) throw new Error("Simulated storage read failure");
    return this.data.has(key) ? this.data.get(key) : null;
  },
  setItem(key, value) {
    if (this.failKey === key || this.failSetKey === key) throw new Error("Simulated storage write failure");
    this.data.set(key, String(value));
  },
  removeItem(key) {
    if (this.failKey === key) throw new Error("Simulated storage remove failure");
    this.data.delete(key);
  },
};
const testContext = vm.createContext({
  st: { foods: tacoFoods, portions: {} },
  localStorage: fakeStorage,
  toast: () => {},
  updateRecoveryNotice: () => {},
  fmt: value => Number(value || 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 }),
});
const script = html.slice(scriptStart + "<script>".length, scriptEnd);
const extract = (start, end) => {
  const a = script.indexOf(start);
  const b = script.indexOf(end, a);
  if (a < 0 || b < 0) throw new Error(`Cannot extract test dependency: ${start}`);
  return script.slice(a, b);
};
const normalizeCode = extract("function normalizeText(value)", "async function loadTacoData()");
const offCode = extract("function offNumber(value)", "async function searchOFFProducts(term)");
const portionCode = extract("function portionFor(food)", "function todayMeals()");
const searchCode = extract("function searchFoods(query,category='')", "function renderFoodResults(q)");
const rescaleCode = extract("function rescaleMealItemSnapshot(", "function saveMealEdits()");
const findMealFoodCode = extract("function findFoodForMealItem(item)", "function renderMealEditorItems()");
const diaryCode = extract("function formatDiaryDate", "function todayMeals()");
const backupCode = extract("function isRecord(value)", "function load()");
const loadCode = extract("function load()", "function rollbackUnsavedState()");
const saveCode = extract("function rollbackUnsavedState()", "let tacoReady=false;");
const parserCode = extract("function parse(text)", "let pending=null;");
new vm.Script("const seed=[]; const BACKUP_FORMAT_VERSION=1; const CURRENT_SCHEMA_VERSION=1; const STORAGE_KEY='nutrick-v1'; const RECOVERY_PREFIX='nutrick-recovery-v1-'; const RECOVERY_POINTER_KEY='nutrick-recovery-latest-v1'; const PREIMPORT_KEY='nutrick-pre-import-v1'; const PREIMPORT_ALT_KEY='nutrick-pre-import-alt-v1'; const PREMIGRATION_KEY='nutrick-pre-migration-v1'; let storageWriteBlocked=false; let recoveryRaw=null; let migrationBackupRaw=null; let storageRecoveryMessage=''; let tacoCatalog=[]; let lastSavedRaw=JSON.stringify(st); let lastStorageRaw=null;\n" + backupCode + "\n" + loadCode + "\n" + saveCode + "\n" + normalizeCode + "\n" + offCode + "\n" + portionCode + "\n" + searchCode + "\n" + diaryCode + "\n" + rescaleCode + "\n" + findMealFoodCode + "\n" + parserCode + "\nthis.parseForTest = parse; this.calcForTest = calc; this.rescaleMealItemSnapshotForTest = rescaleMealItemSnapshot; this.findFoodForMealItemForTest = findFoodForMealItem; this.formatQuantityForTest = formatQuantity; this.householdPortionsForTest = householdPortionsFor; this.isCatalogFoodForTest = isCatalogFood; this.matchHouseholdMeasureForTest = matchHouseholdMeasure; this.mapOFFForTest = mapOFFProduct; this.mapOFFResponseForTest = mapOFFResponse; this.sumForTest = sum; this.formatNutrientTotalForTest = formatNutrientTotal; this.formatGoalTotalForTest = formatGoalTotal; this.validateStateForTest = validateStateShape; this.unwrapBackupForTest = unwrapAndValidateBackup; this.commitImportForTest = commitImportedBackup; this.restorePreImportForTest = restorePreImportBackup; this.loadStateForTest = load; this.getRollbackRawForTest = getPreImportBackupRaw; this.getRecoveryRawForTest = () => recoveryRaw; this.saveForTest = save; this.setStorageProtectionForTest = value => { storageWriteBlocked=value; }; this.setStorageSnapshotForTest = value => { lastStorageRaw=value; }; this.createDefaultStateForTest = createDefaultState; this.setTacoCatalogForTest = value => { tacoCatalog=value; }; this.refreshSavedSnapshotForTest = () => { lastSavedRaw=JSON.stringify(persistedState(st)); }; this.persistedStateForTest = persistedState; this.getMigrationBackupForTest = () => migrationBackupRaw; this.isStorageBlockedForTest = () => storageWriteBlocked; this.groupMealsByDateForTest = groupMealsByDate; this.sortRecordsByDateNewestFirstForTest = sortRecordsByDateNewestFirst; this.removeMealByIdForTest = removeMealById; this.formatDiaryDateForTest = formatDiaryDate; this.createRecordIdForTest = createRecordId; this.searchFoodsForTest = searchFoods; this.favoriteFromMealForTest = favoriteFromMeal; this.mealFromFavoriteForTest = mealFromFavorite;").runInContext(testContext);
const parseForTest = testContext.parseForTest;
const deterministicParserKnown = parseForTest("150 g arroz cozido");
if (deterministicParserKnown.items.length !== 1 || deterministicParserKnown.questions.length !== 0 ||
    Math.abs(deterministicParserKnown.items[0].baseQuantity - 150) > 1e-9) {
  throw new Error("A fully specified known food must be parsed and calculated without clarification");
}
const deterministicParserUnknown = parseForTest("100 g fruta inventada");
if (deterministicParserUnknown.items.length !== 0 || deterministicParserUnknown.questions.length === 0) {
  throw new Error("An unknown food must never be silently omitted or assigned guessed nutrients");
}
const deterministicParserPartial = parseForTest("150 g arroz cozido e 100 g fruta inventada");
if (deterministicParserPartial.items.length !== 1 || deterministicParserPartial.questions.length === 0) {
  throw new Error("A mixed known/unknown meal must preserve the known calculation and explicitly block completion for the unknown item");
}

const isCatalogFoodForTest = testContext.isCatalogFoodForTest;
const rescaleMealItemSnapshotForTest = testContext.rescaleMealItemSnapshotForTest;
const findFoodForMealItemForTest = testContext.findFoodForMealItemForTest;
const mapOFFForTest = testContext.mapOFFForTest;
const mapOFFResponseForTest = testContext.mapOFFResponseForTest;
const sumForTest = testContext.sumForTest;
const formatNutrientTotalForTest = testContext.formatNutrientTotalForTest;
const formatGoalTotalForTest = testContext.formatGoalTotalForTest;
const validateStateForTest = testContext.validateStateForTest;
const unwrapBackupForTest = testContext.unwrapBackupForTest;
const commitImportForTest = testContext.commitImportForTest;
const restorePreImportForTest = testContext.restorePreImportForTest;
const loadStateForTest = testContext.loadStateForTest;
const getRollbackRawForTest = testContext.getRollbackRawForTest;
const getRecoveryRawForTest = testContext.getRecoveryRawForTest;
const saveForTest = testContext.saveForTest;
const setStorageProtectionForTest = testContext.setStorageProtectionForTest;
const setStorageSnapshotForTest = testContext.setStorageSnapshotForTest;
const createDefaultStateForTest = testContext.createDefaultStateForTest;
const refreshSavedSnapshotForTest = testContext.refreshSavedSnapshotForTest;
const setTacoCatalogForTest = testContext.setTacoCatalogForTest;
const persistedStateForTest = testContext.persistedStateForTest;
const getMigrationBackupForTest = testContext.getMigrationBackupForTest;
const isStorageBlockedForTest = testContext.isStorageBlockedForTest;
const groupMealsByDateForTest = testContext.groupMealsByDateForTest;
const sortRecordsByDateNewestFirstForTest = testContext.sortRecordsByDateNewestFirstForTest;
const removeMealByIdForTest = testContext.removeMealByIdForTest;
const formatDiaryDateForTest = testContext.formatDiaryDateForTest;
const createRecordIdForTest = testContext.createRecordIdForTest;
const searchFoodsForTest = testContext.searchFoodsForTest;
const favoriteFromMealForTest = testContext.favoriteFromMealForTest;
const mealFromFavoriteForTest = testContext.mealFromFavoriteForTest;

const milkSearch = searchFoodsForTest("leite integral", "");
if (milkSearch.length < 2 ||
    !["tbca-BRC0043G","tbca-BRC0044G"].every(id => milkSearch.slice(0,2).some(food => food.id === id))) {
  throw new Error("A multiword search for leite integral must rank both liquid milk references before powdered milk");
}
const reversedMilkSearch = searchFoodsForTest("integral leite", "");
if (!["tbca-BRC0043G","tbca-BRC0044G"].every(id => reversedMilkSearch.slice(0,2).some(food => food.id === id))) {
  throw new Error("Food search must find all words regardless of their order");
}
const partialMilkSearch = searchFoodsForTest("leite uht", "");
if (partialMilkSearch[0]?.id !== "tbca-BRC0044G") {
  throw new Error("Food search must surface UHT milk when the user searches for leite uht");
}
const groupedHistory = groupMealsByDateForTest([
  { id: "older-lunch", date: "2026-11-25", items: [] },
  { id: "newer-breakfast", date: "2026-11-26", items: [] },
  { id: "newer-lunch", date: "2026-11-26", items: [] }
]);
if (groupedHistory.length !== 2 || groupedHistory[0].date !== "2026-11-26" ||
    groupedHistory[0].meals.length !== 2 || groupedHistory[1].date !== "2026-11-25") {
  throw new Error("Diary history should group meals by date and order days newest first");
}
const sortedMeasures = sortRecordsByDateNewestFirstForTest([
  { date: "2026-11-24" }, { date: "2026-11-26" }, { date: "2026-11-25" }
]);
if (sortedMeasures.map(record => record.date).join(",") !== "2026-11-26,2026-11-25,2026-11-24") {
  throw new Error("Measurement history should be sorted by date, not by import order");
}
const remainingAfterLegacyDelete = removeMealByIdForTest([
  { id: 1790000000000, date: "2026-11-25" }, { id: "meal-current", date: "2026-11-26" }
], "1790000000000");
if (remainingAfterLegacyDelete.length !== 1 || remainingAfterLegacyDelete[0].id !== "meal-current") {
  throw new Error("Deleting a legacy numeric meal ID should work when the UI supplies a string ID");
}
const formattedHistoryDate = formatDiaryDateForTest("2026-11-26");
if (!formattedHistoryDate.includes("26") || !formattedHistoryDate.includes("2026")) {
  throw new Error("Diary date labels should preserve the intended calendar date");
}
if (createRecordIdForTest("meal", [{ id: "meal-123" }], 123) !== "meal-123-1") {
  throw new Error("New records should avoid ID collisions when timestamps repeat");
}

function assertFood(description, expectedId, expectedKcal) {
  const result = parseForTest(description);
  if (result.questions.length) throw new Error(`Unexpected clarification for "${description}": ${result.questions.join("; ")}`);
  const item = result.items.find(entry => entry.foodId === expectedId);
  if (!item) throw new Error(`Expected ${expectedId} for "${description}"`);
  if (expectedKcal !== undefined && Math.abs(item.kcal - expectedKcal) > 0.01) {
    throw new Error(`Unexpected calories for "${description}": expected ${expectedKcal}, got ${item.kcal}`);
  }
}
function assertNeedsClarification(description, expectedWord) {
  const result = parseForTest(description);
  if (!result.questions.some(question => question.toLowerCase().includes(expectedWord))) {
    throw new Error(`Expected clarification containing "${expectedWord}" for "${description}"`);
  }
  if (result.items.length === 0 && result.questions.length === 0) {
    throw new Error(`Expected a clarification for "${description}"`);
  }
}
assertFood("150 ml de café sem açúcar", "taco-471", 13.5);
assertFood("100 g de arroz branco cozido", "taco-003", 128);
assertFood("100 g de feijão carioca cozido", "taco-561", 76);
assertFood("100 g de feijão preto cozido", "taco-567", 77);
assertFood("100 g banana nanica", "taco-179", 92);
assertFood("100 g banana prata", "taco-182", 98);
assertFood("100 g de batata frita", "taco-093", 267);
assertFood("100 g de queijo minas frescal", "taco-461", 264);
assertFood("100 g de cuscuz de milho cozido", "taco-533", 113);
assertFood("100 g de tapioca com manteiga", "taco-551", 348);
assertFood("100 g batata doce cozida", "taco-088", 77);
assertFood("100 g batata inglesa cozida", "taco-091", 52);
assertFood("100 g cenoura cozida", "taco-109", 30);
assertFood("100 g cenoura crua", "taco-110", 34);
assertFood("100 g alface crespa crua", "taco-078", 11);
assertFood("100 g tomate cru", "taco-161", 21);
assertFood("100 g maçã fuji", "taco-222", 56);
assertNeedsClarification("100 g banana", "banana");
assertNeedsClarification("100 g feijão", "feijão");
assertNeedsClarification("100 g maçã", "maçã");
assertNeedsClarification("1 unidade de maçã", "maçã");
assertFood("100 g mamão formosa", "taco-225", 45);
assertFood("100 g iogurte natural", "taco-448", 51);
assertFood("100 g frango cozido", "taco-408", 163);
assertFood("100 g patinho cru", "taco-376", 133);
assertFood("100 g miolo de alcatra cru", "taco-369", 163);
assertFood("100 g lentilha cozida", "taco-577", 93);
assertFood("100 g abóbora cabotian cozida", "taco-064", 48);
assertFood("100 g abobrinha cozida", "taco-070", 15);
assertFood("100 g beterraba cozida", "taco-097", 32);
assertFood("100 g beterraba crua", "taco-098", 49);
assertFood("100 g brócolis cozido", "taco-100", 25);
assertFood("100 g cebola crua", "taco-107", 39);
assertFood("100 g chuchu cozido", "taco-112", 19);
assertFood("100 g couve manteiga crua", "taco-115", 27);
assertFood("100 g abacate", "taco-163", 96);
assertFood("100 g abacaxi", "taco-164", 48);
assertFood("100 g acém moído cozido", "taco-326", 212);
assertFood("100 g acém moído cru", "taco-327", 137);
assertFood("100 g peito de frango cru", "taco-409", 119);
assertFood("100 g iogurte natural desnatado", "taco-449", 41);
assertFood("50 g de ovo frito", "taco-490", 120);
assertNeedsClarification("100 g de patinho", "patinho");
assertNeedsClarification("100 g de alcatra", "alcatra");
assertNeedsClarification("2 bananas", "banana");
const bananaCountWithVariety = parseForTest("2 bananas nanica");
if (bananaCountWithVariety.questions.length || bananaCountWithVariety.items.length !== 1 ||
    bananaCountWithVariety.items[0].foodId !== "taco-179" ||
    Math.abs(bananaCountWithVariety.items[0].baseQuantity - 172) > 0.01) {
  throw new Error("Counted bananas must be calculated only after the variety is explicit: " + JSON.stringify(bananaCountWithVariety));
}
assertNeedsClarification("300 ml de leite integral", "leite");
assertNeedsClarification("duas fatias de pão de forma Wickbold", "pão");

const mixedLunch = parseForTest("150 g de arroz branco, 100 g de frango grelhado");
if (mixedLunch.questions.length ||
    mixedLunch.items.map(item => item.foodId).join(",") !== "taco-003,taco-410" ||
    mixedLunch.items[0].qty !== 150 || mixedLunch.items[1].qty !== 100) {
  throw new Error("A meal with rice and grilled chicken must identify both foods independently: " + JSON.stringify(mixedLunch));
}
const adjacentIngredients = parseForTest("150 g arroz branco 100 g frango grelhado");
if (adjacentIngredients.questions.length ||
    adjacentIngredients.items.map(item => item.foodId).join(",") !== "taco-003,taco-410") {
  throw new Error("Adjacent quantities without commas or conjunctions must be split into separate ingredients");
}
const localQualifier = parseForTest("100 g arroz branco e 50 g pão integral");
if (localQualifier.questions.length ||
    localQualifier.items.map(item => item.foodId).join(",") !== "taco-003,taco-052") {
  throw new Error("The word integral in one ingredient must not change the classification of rice in another ingredient");
}
const countedEggs = parseForTest("2 ovos cozidos");
if (countedEggs.questions.length || countedEggs.items.length !== 1 ||
    countedEggs.items[0].foodId !== "taco-488" || countedEggs.items[0].unit !== "un" ||
    countedEggs.items[0].qty !== 2 || Math.abs(countedEggs.items[0].kcal - 146) > 0.001) {
  throw new Error("Two cooked eggs must be recognized as two countable 50g portions");
}
const countedFriedEggs = parseForTest("2 ovos fritos");
if (countedFriedEggs.questions.length || countedFriedEggs.items.length !== 1 ||
    countedFriedEggs.items[0].foodId !== "taco-490" || countedFriedEggs.items[0].unit !== "un" ||
    countedFriedEggs.items[0].qty !== 2 || Math.abs(countedFriedEggs.items[0].kcal - 240) > 0.001) {
  throw new Error("Two fried eggs must use the TACO one-egg 50 g portion and preserve unit counting");
}
const genericEgg = parseForTest("2 ovos");
if (!genericEgg.questions.some(question => question.toLowerCase().includes("preparo")) ||
    genericEgg.choices?.[0]?.options.join(",") !== "cozido,frito,cru,outro") {
  throw new Error("A generic egg entry must offer explicit preparation choices");
}
const rawEgg = parseForTest("100 g de ovo cru");
if (!rawEgg.questions.some(question => question.toLowerCase().includes("ovo cru")) ||
    rawEgg.items.some(item => /ovo/i.test(item.name))) {
  throw new Error("Raw egg must not be assigned guessed nutritional values");
}
const eggAndRice = parseForTest("2 ovos e 100 g de arroz branco");
if (!eggAndRice.questions.some(question => question.toLowerCase().includes("preparo")) ||
    !eggAndRice.items.some(item => item.foodId === "taco-003") ||
    eggAndRice.items.some(item => item.foodId === "taco-488")) {
  throw new Error("An egg without a specified preparation must not inherit the preparation of another ingredient");
}
const rawBeefAndChicken = parseForTest("100 g frango grelhado e 100 g alcatra crua");
if (!rawBeefAndChicken.items.some(item => item.foodId === "taco-410") ||
    !rawBeefAndChicken.items.some(item => item.foodId === "taco-369") ||
    rawBeefAndChicken.items.some(item => item.foodId === "taco-370") ||
    rawBeefAndChicken.questions.some(question => question.toLowerCase().includes("alcatra"))) {
  throw new Error("A raw beef reference must be selected from its own ingredient qualifier without inheriting grilled preparation from chicken");
}
const unknownIngredient = parseForTest("30 g chia e 100 g arroz branco");
if (!unknownIngredient.items.some(item => item.foodId === "taco-003") ||
    !unknownIngredient.questions.some(question => question.toLowerCase().includes("chia"))) {
  throw new Error("Unrecognized ingredients must require clarification instead of being silently omitted from a partially recognized meal");
}
const decimalQuantity = parseForTest("30,5 g de aveia");
if (decimalQuantity.questions.length || decimalQuantity.items.length !== 1 ||
    Math.abs(decimalQuantity.items[0].qty - 30.5) > 0.001 ||
    Math.abs(decimalQuantity.items[0].kcal - 120.17) > 0.001) {
  throw new Error("Decimal comma quantities must be converted precisely: " + JSON.stringify(decimalQuantity));
}
const householdMeasureCases = [
  ["4 colheres de sopa de arroz branco", "taco-003", 125],
  ["2 colheres de sopa de arroz integral", "taco-001", 70],
  ["1 porção de aveia", "taco-007", 30],
  ["1 pão francês", "taco-053", 50],
  ["1 unidade de banana prata", "taco-182", 86],
  ["1 fatia de mamão formosa", "taco-225", 160],
  ["1 colher de chá de açúcar", "taco-492", 5],
  ["1 copo de requeijão de iogurte natural", "taco-448", 200],
  ["2 colheres de sopa de lentilha cozida", "taco-577", 48],
  ["1 filé de frango grelhado", "taco-410", 100],
  ["1 colher de servir de cenoura cozida", "taco-109", 36],
  ["1 batata inglesa cozida", "taco-091", 116.6667],
  ["2 colheres de sopa de beterraba crua ralada", "taco-098", 42],
  ["4,5 colheres de sopa de brócolis cozido", "taco-100", 60]
];
for (const [description, foodId, baseQuantity] of householdMeasureCases) {
  const result = parseForTest(description);
  if (result.questions.length || result.items.length !== 1 ||
      result.items[0].foodId !== foodId || result.items[0].unit !== "un" ||
      Math.abs(result.items[0].baseQuantity - baseQuantity) > 0.01) {
    throw new Error(`Household measure parsing failed for "${description}": ${JSON.stringify(result)}`);
  }
}
if (testContext.formatQuantityForTest({ unit: "un", qty: 2, portionName: "colher de sopa" }) !== "2 colheres de sopa" ||
    testContext.formatQuantityForTest({ unit: "un", qty: 2, portionName: "unidade de banana nanica" }) !== "2 unidades de banana nanica") {
  throw new Error("Household measure names must be pluralized correctly in diary entries and meal summaries");
}
const genericSpoon = parseForTest("1 colher de sopa");
if (genericSpoon.items.length || !genericSpoon.questions.length) {
  throw new Error("A generic spoon without a specified food must not be guessed");
}
const expandedCatalogCases = [
  ["100 g de berinjela crua", "taco-096", 20],
  ["100 g de couve-flor cozida", "taco-118", 19],
  ["100 g de mandioca cozida", "taco-129", 125],
  ["100 g de mandioca frita", "taco-132", 300],
  ["100 g de manga Palmer", "taco-229", 72],
  ["100 g de suco de laranja pera", "taco-215", 33],
  ["100 g de coxão mole cru", "taco-352", 169],
  ["100 g de filé mignon grelhado", "taco-358", 220],
  ["100 g de sobrecoxa sem pele assada", "taco-413", 233],
  ["100 g de pescada branca crua", "taco-304", 111]
];
for (const [description, foodId, expectedKcal] of expandedCatalogCases) {
  const result = parseForTest(description);
  if (result.questions.length || result.items.length !== 1 ||
      result.items[0].foodId !== foodId ||
      Math.abs(result.items[0].kcal - expectedKcal) > 0.01) {
    throw new Error(`Expanded catalog parsing failed for "${description}": ${JSON.stringify(result)}`);
  }
}
const mixedNewPreparations = parseForTest("100 g de berinjela crua e 100 g de couve-flor cozida");
if (mixedNewPreparations.questions.length ||
    mixedNewPreparations.items.map(item => item.foodId).join(",") !== "taco-096,taco-118") {
  throw new Error("New vegetable preparations must remain distinct when parsed in the same meal");
}
const ambiguousFraldinha = parseForTest("100 g de fraldinha");
if (ambiguousFraldinha.items.length || !ambiguousFraldinha.questions.some(question => question.toLowerCase().includes("fraldinha"))) {
  throw new Error("Fraldinha without preparation must ask for clarification rather than selecting raw or cooked arbitrarily");
}
const newProteinCases = [
  ["100 g de atum em conserva", "taco-277", 166],
  ["100 g de sardinha assada", "taco-318", 164],
  ["100 g de salmao grelhado sem pele", "taco-317", 243],
  ["100 g de abadejo cozido", "taco-274", 91],
  ["100 g de contra file sem gordura grelhado", "taco-346", 194],
  ["100 g de cupim assado", "taco-353", 330],
  ["100 g de maminha crua", "taco-367", 153],
  ["100 g de presunto sem capa de gordura", "taco-439", 94],
  ["100 g de salame", "taco-443", 398],
  ["100 g de queijo mozarela", "taco-463", 330],
  ["100 g de queijo parmesao", "taco-464", 453],
  ["100 g de leite em po integral", "taco-459", 497],
  ["100 g de clara de ovo cozida", "taco-486", 59],
  ["100 g de gema de ovo cozida", "taco-487", 353],
  ["100 g de tofu", "taco-584", 64],
  ["100 g de tremoco em conserva", "taco-586", 121],
  ["100 g de castanha de caju", "taco-588", 570],
  ["100 g de linhaca", "taco-594", 495],
  ["100 ml de leite integral UHT", "tbca-BRC0044G", 65],
  ["100 ml de leite integral pasteurizado", "tbca-BRC0043G", 62]
];
for (const [description, foodId, expectedKcal] of newProteinCases) {
  const result = parseForTest(description);
  if (result.questions.length || result.items.length !== 1 ||
      result.items[0].foodId !== foodId ||
      Math.abs(result.items[0].kcal - expectedKcal) > 0.01) {
    throw new Error(`New protein catalog parsing failed for "${description}": ${JSON.stringify(result)}`);
  }
}
const mixedFishMeal = parseForTest("100 g de sardinha assada e 100 g de atum fresco cru");
if (mixedFishMeal.questions.length || mixedFishMeal.items.map(item => item.foodId).join(",") !== "taco-318,taco-278") {
  throw new Error("Fish species and preparations must stay distinct in mixed meals");
}
const unspecifiedBeefPreparation = parseForTest("100 g de contra file");
if (unspecifiedBeefPreparation.items.length || !unspecifiedBeefPreparation.questions.length) {
  throw new Error("Beef cuts without preparation must not be classified by guessing");
}
const completePowderedMilk = tacoFoods.find(food => food.id === "taco-459");
const liquidUhtMilk = tacoFoods.find(food => food.id === "tbca-BRC0044G");
const liquidPasteurizedMilk = tacoFoods.find(food => food.id === "tbca-BRC0043G");
if (!completePowderedMilk || completePowderedMilk.kcal !== 497 || tacoFoods.some(food => food.id === "taco-458") ||
    !liquidUhtMilk || liquidUhtMilk.kcal !== 65 || !liquidPasteurizedMilk || liquidPasteurizedMilk.kcal !== 62) {
  throw new Error("The catalogue must keep powdered, UHT liquid and pasteurized liquid milk as distinct sourced references");
}
const preparedRecipeCases = [
  ["100 g de arroz carreteiro", "taco-526", 154],
  ["100 g de baião de dois", "taco-527", 136],
  ["100 g de feijoada", "taco-540", 117],
  ["100 g de feijão tropeiro", "taco-539", 152],
  ["100 g de estrogonofe de frango", "taco-538", 157],
  ["100 g de salpicão de frango", "taco-547", 148],
  ["100 g de tacacá", "taco-550", 47],
  ["100 g de vatapá", "taco-554", 255],
  ["100 g de yakisoba", "taco-556", 113],
  ["100 g de lasanha à bolonhesa caseira", "tbca-BRC0395A", 178],
  ["100 g de lasanha de abobrinha à bolonhesa", "tbca-BRC1025B", 102],
  ["100 g de lasanha de berinjela à bolonhesa", "tbca-BRC0684B", 99],
  ["100 g de panqueca de carne moída sem molho", "tbca-BRC0814A", 243],
  ["100 g de panqueca de carne moída com molho de tomate artesanal", "tbca-BRC0324A", 197],
  ["100 g de escondidinho de carne bovina", "tbca-BRC0764B", 188],
  ["100 g de farofa de couve", "tbca-BRC0792B", 259],
  ["100 g de farofa com ovo", "tbca-BRC0788B", 304],
  ["100 g de farofa molhada", "tbca-BRC1043B", 197],
  ["100 g de farofa vegana", "tbca-BRC1096B", 178],
  ["100 g de farofa light", "tbca-BRC0711N", 365]
];
for (const [description, foodId, kcal] of preparedRecipeCases) {
  const result = parseForTest(description);
  if (result.questions.length || result.items.length !== 1 ||
      result.items[0].foodId !== foodId ||
      Math.abs(result.items[0].kcal - kcal) > 0.01) {
    throw new Error(`Prepared recipe parser failed for "${description}": ${JSON.stringify(result)}`);
  }
}
const protectedDish = parseForTest("100 g de frango com açafrão");
if (protectedDish.questions.length || protectedDish.items[0]?.foodId !== "taco-541") {
  throw new Error("Compound dish with 'com' must remain a single recognized preparation");
}
const lasagnaPortion = parseForTest("1 fatia média de lasanha à bolonhesa caseira");
if (lasagnaPortion.questions.length || lasagnaPortion.items[0]?.foodId !== "tbca-BRC0395A" || lasagnaPortion.items[0]?.baseQuantity !== 190) {
  throw new Error("TBCA lasagna slice measure should use 190 g");
}
const farofaPortion = parseForTest("2 colheres de sopa rasas de farofa de couve");
if (farofaPortion.questions.length || farofaPortion.items[0]?.foodId !== "tbca-BRC0792B" || farofaPortion.items[0]?.baseQuantity !== 50) {
  throw new Error("TBCA farofa spoon measure should use 25 g");
}
const testOFFFood = {
  id: "off-parser-test",
  name: "Leite integral marca teste",
  brand: "Marca Teste",
  base: 100,
  unit: "ml",
  kcal: 62,
  protein: 3.1,
  carbs: 4.7,
  fat: 3.2,
  fiber: null,
  sodium: 45,
  source: "Open Food Facts",
  sourceStatus: "openfoodfacts"
};
const foodsBeforeParserTest = testContext.st.foods;
testContext.st.foods = [...foodsBeforeParserTest, testOFFFood];
const brandedProductMeal = parseForTest("300 ml leite integral marca teste e 50 g arroz branco");
if (brandedProductMeal.questions.length || brandedProductMeal.items.length !== 2 ||
    brandedProductMeal.items[0].foodId !== testOFFFood.id ||
    brandedProductMeal.items[1].foodId !== "taco-003" ||
    Math.abs(brandedProductMeal.items[0].kcal - 186) > 0.001) {
  throw new Error("A saved branded product must be recognized alongside TACO foods without duplication or wrong-unit conversion");
}
testContext.st.foods = foodsBeforeParserTest;
const savedBrandFood = {
  id: "off-rice-test",
  name: "Arroz branco marca teste",
  brand: "Marca Teste",
  aliases: ["arroz branco"],
  base: 100,
  unit: "g",
  kcal: 150,
  protein: 3,
  carbs: 30,
  fat: 1,
  source: "Open Food Facts",
  sourceStatus: "openfoodfacts"
};
testContext.st.foods = [...foodsBeforeParserTest, savedBrandFood];
const brandedRiceMeal = parseForTest("100 g arroz branco marca teste");
testContext.st.foods = foodsBeforeParserTest;
if (brandedRiceMeal.questions.length || brandedRiceMeal.items.length !== 1 ||
    brandedRiceMeal.items[0].foodId !== savedBrandFood.id) {
  throw new Error("A specific saved food must take precedence over a generic TACO match and must not be double-counted");
}
const missingAmount = parseForTest("arroz branco e frango grelhado");
if (missingAmount.items.length !== 0 || missingAmount.questions.length < 2) {
  throw new Error("Ingredients without quantities must be individually clarified instead of silently ignored");
}

const oatmealWithBanana = parseForTest("30 g de aveia com banana");
if (!oatmealWithBanana.items.some(item => item.foodId === "taco-007") ||
    !oatmealWithBanana.questions.some(question => question.toLowerCase().includes("banana"))) {
  throw new Error("Ingredients joined by 'com' must be separated so an unquantified banana is not silently omitted");
}
const tapiocaWithButter = parseForTest("50 g de tapioca com manteiga");
if (tapiocaWithButter.questions.length || tapiocaWithButter.items.length !== 1 ||
    tapiocaWithButter.items[0].foodId !== "taco-551") {
  throw new Error("The composite TACO preparation tapioca com manteiga must remain a single food");
}
const coffeeWithSugar = parseForTest("150 ml de café com 5 g de açúcar");
if (coffeeWithSugar.questions.length ||
    coffeeWithSugar.items.map(item => item.foodId).join(",") !== "taco-471,taco-492" ||
    coffeeWithSugar.items[1].qty !== 5) {
  throw new Error("Coffee and added sugar must be interpreted as two separate ingredients with independent quantities");
}


const eggFood = tacoFoods.find(food => food.id === "taco-488");
const threeEggs = testContext.calcForTest(eggFood, 3, "un");
if (threeEggs.unit !== "un" || threeEggs.qty !== 3 || threeEggs.baseQuantity !== 150 || Math.abs(threeEggs.kcal - 219) > 0.01) {
  throw new Error("Three eggs should remain countable while calculating from an estimated 150 g edible portion");
}
if (testContext.formatQuantityForTest(threeEggs) !== "3 ovos") {
  throw new Error("Counted foods should be displayed with a plural unit label");
}

const persistentCatalogOnly = testContext.persistedStateForTest({
  goals: {}, meals: [], measures: [], water: [], portions: {},
  foods: [
    { id: "taco-526", name: "Arroz carreteiro", base: 100, unit: "g", kcal: 154, protein: 10.8, carbs: 11.6, fat: 7.1 },
    { id: "tbca-BRC0395A", name: "Lasanha à bolonhesa", base: 100, unit: "g", kcal: 178, protein: 11.3, carbs: 15.2, fat: 8.23 },
    { id: "manual-test", name: "Receita pessoal", base: 100, unit: "g", kcal: 200, protein: 12, carbs: 20, fat: 8 }
  ]
});
if (persistentCatalogOnly.foods.length !== 1 || persistentCatalogOnly.foods[0].id !== "manual-test" ||
    !isCatalogFoodForTest({ id: "tbca-BRC0395A" })) {
  throw new Error("TACO and TBCA references must stay out of personal storage and backups");
}
const historicalRiceSnapshot = {
  foodId: "taco-003",
  name: "Arroz cozido",
  qty: 100,
  unit: "g",
  baseUnit: "g",
  baseQuantity: 100,
  kcal: 120,
  protein: 2.1,
  carbs: 25.5,
  fat: 0.3,
  fiber: null,
  sodium: 2,
  source: "TACO antiga",
  sourceStatus: "taco"
};
const favoriteSourceMeal = {
  id: "meal-favorite-source",
  type: "Almoço",
  items: [{ ...historicalRiceSnapshot }]
};
const favoriteSnapshot = favoriteFromMealForTest(favoriteSourceMeal, "favorite-test");
if (favoriteSnapshot.name !== "Almoço · Arroz cozido" ||
    favoriteSnapshot.sourceMealId !== "meal-favorite-source" ||
    favoriteSnapshot.items[0] === favoriteSourceMeal.items[0] ||
    favoriteSnapshot.items[0].kcal !== 120) {
  throw new Error("Saving a favorite must create a named independent copy of the meal's nutrition snapshot");
}
const reusedFavoriteMeal = mealFromFavoriteForTest(favoriteSnapshot, "meal-reused", "2026-11-30");
if (reusedFavoriteMeal.id !== "meal-reused" || reusedFavoriteMeal.date !== "2026-11-30" ||
    reusedFavoriteMeal.type !== favoriteSourceMeal.type ||
    reusedFavoriteMeal.items[0] === favoriteSnapshot.items[0] ||
    reusedFavoriteMeal.items[0].kcal !== 120 ||
    reusedFavoriteMeal.items[0].source !== "TACO antiga") {
  throw new Error("Registering a favorite must copy its original nutrition snapshot without changing the saved favorite");
}
const doubledHistoricalRice = rescaleMealItemSnapshotForTest(historicalRiceSnapshot, 200, null, null);
if (doubledHistoricalRice.kcal !== 240 || doubledHistoricalRice.protein !== 4.2 ||
    doubledHistoricalRice.carbs !== 51 || doubledHistoricalRice.fiber !== null ||
    doubledHistoricalRice.baseQuantity !== 200 || doubledHistoricalRice.source !== "TACO antiga") {
  throw new Error("Changing the amount of a historical food must scale its saved nutrient snapshot, not recalculate from today's catalog");
}
const adjustedCountSnapshot = rescaleMealItemSnapshotForTest({
  foodId: "taco-488", name: "Ovo", qty: 2, unit: "un",
  portionAmount: 50, portionName: "ovo", baseUnit: "g", baseQuantity: 100,
  kcal: 292, protein: 25.2, carbs: 2.2, fat: 19.4, fiber: null, sodium: 140
}, 3, 60, "ovo");
if (Math.abs(adjustedCountSnapshot.baseQuantity - 180) > 0.001 ||
    Math.abs(adjustedCountSnapshot.kcal - 525.6) > 0.001 ||
    adjustedCountSnapshot.portionAmount !== 60 || adjustedCountSnapshot.portionName !== "ovo" ||
    adjustedCountSnapshot.fiber !== null) {
  throw new Error("Changing counted portions must scale the original nutrient snapshot by the new edible amount");
}
const unchangedCountSnapshot = rescaleMealItemSnapshotForTest({
  foodId: "test", name: "Castanha", qty: 2, unit: "un",
  portionAmount: 5, portionName: "castanha", baseQuantity: 10,
  kcal: 60, protein: 2, carbs: 2, fat: 5, fiber: null, sodium: 0
}, 4, 5, "castanha");
if (unchangedCountSnapshot.kcal !== 120 || unchangedCountSnapshot.baseQuantity !== 20) {
  throw new Error("Changing only the count must preserve the saved nutrient density");
}
const exactResolvedFood = findFoodForMealItemForTest({ foodId: tacoFoods[0].id, name: "Nome histórico diferente", unit: tacoFoods[0].unit });
const wrongResolvedFood = findFoodForMealItemForTest({ foodId: "retired-food-id", name: tacoFoods[0].name, unit: tacoFoods[0].unit });
if (exactResolvedFood !== tacoFoods[0] || wrongResolvedFood !== null) {
  throw new Error("Historical items must resolve catalog foods by exact ID only, never by a potentially misleading name match");
}
const manualPeanut = { id: "test-peanut", name: "Amendoim", base: 100, unit: "g", kcal: 600, protein: 25, carbs: 20, fat: 50, portionAmount: 1, portionName: "amendoim" };
const twelvePeanuts = testContext.calcForTest(manualPeanut, 12, "un");
if (Math.abs(twelvePeanuts.kcal - 72) > 0.01 || twelvePeanuts.baseQuantity !== 12) {
  throw new Error("Twelve counted peanuts should convert using the configured grams-per-unit value");
}

const validBackupState = {
  goals: { kcal: 2250, protein: 160, carbs: 265, fat: 60, fiber: 30, water: 2700 },
  foods: tacoFoods,
  meals: [{
    id: "meal-20261126",
    date: "2026-11-26",
    type: "Almoço",
    raw: "100 g de arroz",
    items: [{
      foodId: "taco-003",
      name: "Arroz, tipo 1, cozido",
      qty: 100,
      unit: "g",
      baseUnit: "g",
      baseQuantity: 100,
      kcal: 128,
      protein: 2.5,
      carbs: 28.1,
      fat: 0.2,
      fiber: 1.6,
      sodium: 1
    }]
  }],
  measures: [{ date: "2026-11-26", weight: 75, waist: null }],
  water: [{ date: "2026-11-26", ml: 500 }],
  portions: { "taco-488": { amount: 50, name: "ovo" } },
  favorites: [favoriteSnapshot]
};
const invalidFavoriteState = { ...validBackupState, favorites: [{ ...favoriteSnapshot, name: "" }] };
if (validateStateForTest(invalidFavoriteState) === null) {
  throw new Error("A favorite without a valid name must be rejected before backup or persistence");
}
if (validateStateForTest(validBackupState) !== null) {
  throw new Error("A valid current NuTrick state should pass backup validation");
}
const legacyBackup = { ...validBackupState };
delete legacyBackup.portions;
delete legacyBackup.favorites;
const numericLegacyMeal = { ...validBackupState, meals: [{ ...validBackupState.meals[0], id: 1790000000000 }] };
if (validateStateForTest(numericLegacyMeal) !== null) {
  throw new Error("Legacy numeric meal identifiers should remain importable");
}
const preparedLegacy = unwrapBackupForTest(legacyBackup);
if (!preparedLegacy.legacy || !preparedLegacy.state.portions || Object.keys(preparedLegacy.state.portions).length !== 0 || !Array.isArray(preparedLegacy.state.favorites) || preparedLegacy.state.favorites.length !== 0 || preparedLegacy.state.schemaVersion !== 1) {
  throw new Error("Legacy backups without custom portions should be accepted and normalized");
}
const envelopeBackup = unwrapBackupForTest({
  app: "NuTrick",
  formatVersion: 1,
  exportedAt: "2026-11-26T20:00:00.000Z",
  data: validBackupState
});
if (envelopeBackup.legacy || envelopeBackup.state.meals.length !== 1 || envelopeBackup.state.schemaVersion !== 1) {
  throw new Error("Versioned NuTrick backup envelopes should be accepted");
}
const currentRaw = JSON.stringify(legacyBackup);
const historicalMeal = {
  ...validBackupState.meals[0],
  id: "meal-2026-11-24",
  date: "2026-11-24",
  items: [{ ...validBackupState.meals[0].items[0], foodId: "taco-retired-999", name: "Alimento fora do catálogo" }]
};
const incomingState = {
  ...validBackupState,
  meals: [...validBackupState.meals, historicalMeal],
  measures: [
    { date: "2026-11-24", weight: 75, waist: 82 },
    { date: "2026-11-26", weight: 76, waist: 80 }
  ],
  water: [
    { date: "2026-11-24", ml: 1800 },
    { date: "2026-11-26", ml: 500 }
  ]
};
const incomingEnvelope = { app: "NuTrick", formatVersion: 1, exportedAt: "2026-11-26T20:00:00.000Z", data: incomingState };
fakeStorage.data = new Map([["nutrick-v1", currentRaw]]);
fakeStorage.failKey = null;
setStorageSnapshotForTest(currentRaw);
const imported = commitImportForTest(incomingEnvelope);
if (imported.legacy || fakeStorage.getItem("nutrick-pre-import-v1") !== currentRaw) {
  throw new Error("Import should save the old state as a restore point before replacing it");
}
const importedState = JSON.parse(fakeStorage.getItem("nutrick-v1"));
if (importedState.measures.length !== 2 || importedState.meals.length !== 2 ||
    importedState.water.length !== 2 || importedState.favorites?.[0]?.items?.[0]?.kcal !== 120 || importedState.schemaVersion !== 1 ||
    importedState.meals.find(meal => meal.id === "meal-2026-11-24")?.items[0]?.name !== "Alimento fora do catálogo") {
  throw new Error("Validated import should persist the new state");
}
const importedRaw = fakeStorage.getItem("nutrick-v1");
const beforeFailedImportState = testContext.st;
fakeStorage.failSetKey = "nutrick-v1";
let mainWriteRejected = false;
try { commitImportForTest(incomingEnvelope); } catch { mainWriteRejected = true; }
fakeStorage.failSetKey = null;
if (!mainWriteRejected || fakeStorage.getItem("nutrick-v1") !== importedRaw || testContext.st !== beforeFailedImportState) {
  throw new Error("A failed main storage write must leave the current state unchanged");
}
fakeStorage.failSetKey = "nutrick-pre-import-alt-v1";
let snapshotWriteRejected = false;
try { commitImportForTest(incomingEnvelope); } catch { snapshotWriteRejected = true; }
fakeStorage.failSetKey = null;
if (!snapshotWriteRejected || fakeStorage.getItem("nutrick-v1") !== importedRaw) {
  throw new Error("A failed restore-point write must abort import before replacing current data");
}
fakeStorage.failSetKey = "nutrick-v1";
let importMainWriteRejected = false;
try { commitImportForTest(incomingEnvelope); } catch { importMainWriteRejected = true; }
fakeStorage.failSetKey = null;
if (!importMainWriteRejected || fakeStorage.getItem("nutrick-v1") !== importedRaw ||
    getRollbackRawForTest() !== currentRaw) {
  throw new Error("A failed main import write must preserve current data and the previous restore point");
}
fakeStorage.failKey = null;
fakeStorage.data = new Map([
  ["nutrick-v1", importedRaw],
  ["nutrick-pre-import-v1", currentRaw]
]);
restorePreImportForTest();
const restoredState = JSON.parse(fakeStorage.getItem("nutrick-v1"));
const alternateState = JSON.parse(fakeStorage.getItem("nutrick-pre-import-v1"));
if (restoredState.measures.length !== 1 || restoredState.measures[0].weight !== 75 ||
    restoredState.meals.length !== 1 || restoredState.water.length !== 1 ||
    alternateState.measures.length !== 2 || alternateState.measures[1].weight !== 76 ||
    alternateState.meals.length !== 2 || alternateState.water.length !== 2) {
  throw new Error("Restoring a previous backup should preserve the replaced state as the next restore point");
}
restorePreImportForTest();
const toggledState = JSON.parse(fakeStorage.getItem("nutrick-v1"));
if (toggledState.measures.length !== 2 || toggledState.measures[1].weight !== 76 ||
    toggledState.meals.length !== 2 || toggledState.water.length !== 2 ||
    toggledState.meals.find(meal => meal.id === "meal-2026-11-24")?.items[0]?.foodId !== "taco-retired-999") {
  throw new Error("The restore point should be reversible without losing either state");
}

const beforeRestoreFailureRaw = fakeStorage.getItem("nutrick-v1");
const restorePointBeforeFailure = getRollbackRawForTest();
fakeStorage.failSetKey = "nutrick-v1";
let restoreMainWriteRejected = false;
try { restorePreImportForTest(); } catch { restoreMainWriteRejected = true; }
fakeStorage.failSetKey = null;
if (!restoreMainWriteRejected || fakeStorage.getItem("nutrick-v1") !== beforeRestoreFailureRaw ||
    getRollbackRawForTest() !== restorePointBeforeFailure) {
  throw new Error("A failed restore write must preserve both the active data and its previous restore point");
}
fakeStorage.failSetKey = "nutrick-pre-import-v1";
restorePreImportForTest();
fakeStorage.failSetKey = null;
if (JSON.parse(fakeStorage.getItem("nutrick-v1")).measures[0].weight !== 75 ||
    getRollbackRawForTest() !== beforeRestoreFailureRaw) {
  throw new Error("If the canonical restore-point write fails, the staged alternate must remain recoverable");
}
restorePreImportForTest();
if (JSON.parse(fakeStorage.getItem("nutrick-v1")).measures.length !== 2 ||
    JSON.parse(fakeStorage.getItem("nutrick-v1")).meals.length !== 2 ||
    JSON.parse(fakeStorage.getItem("nutrick-v1")).water.length !== 2) {
  throw new Error("A restore must remain reversible after a failure while finalizing its restore point");
}

const stableStorageRaw = fakeStorage.getItem("nutrick-v1");
const externalState = JSON.parse(stableStorageRaw);
externalState.goals = { ...externalState.goals, protein: externalState.goals.protein + 1 };
const externalStorageRaw = JSON.stringify(externalState);
fakeStorage.data.set("nutrick-v1", externalStorageRaw);
let staleImportRejected = false;
try { commitImportForTest(incomingEnvelope); } catch { staleImportRejected = true; }
if (!staleImportRejected || fakeStorage.getItem("nutrick-v1") !== externalStorageRaw || !isStorageBlockedForTest()) {
  throw new Error("An import from a stale tab must not overwrite a newer external state");
}
setStorageProtectionForTest(false);
let staleRestoreRejected = false;
try { restorePreImportForTest(); } catch { staleRestoreRejected = true; }
if (!staleRestoreRejected || fakeStorage.getItem("nutrick-v1") !== externalStorageRaw || !isStorageBlockedForTest()) {
  throw new Error("A restore from a stale tab must not overwrite a newer external state");
}
setStorageProtectionForTest(false);
fakeStorage.data.set("nutrick-v1", stableStorageRaw);
setStorageSnapshotForTest(stableStorageRaw);

const beforeInvalidImportRaw = fakeStorage.getItem("nutrick-v1");
const beforeInvalidImportState = testContext.st;
let incompleteBackupRejected = false;
try {
  commitImportForTest({ app: "NuTrick", formatVersion: 1, data: { ...incomingState, water: undefined } });
} catch { incompleteBackupRejected = true; }
if (!incompleteBackupRejected || fakeStorage.getItem("nutrick-v1") !== beforeInvalidImportRaw || testContext.st !== beforeInvalidImportState) {
  throw new Error("An incomplete backup must be rejected without changing current data or memory state");
}
let corruptItemBackupRejected = false;
try {
  const corruptState = { ...incomingState, meals: [{ ...incomingState.meals[0], items: [{ ...incomingState.meals[0].items[0], qty: -1 }] }] };
  commitImportForTest({ app: "NuTrick", formatVersion: 1, data: corruptState });
} catch { corruptItemBackupRejected = true; }
if (!corruptItemBackupRejected || fakeStorage.getItem("nutrick-v1") !== beforeInvalidImportRaw) {
  throw new Error("A backup with a corrupt nested meal item must not replace valid user data");
}

fakeStorage.data = new Map();
testContext.st = createDefaultStateForTest();
setTacoCatalogForTest([]);
refreshSavedSnapshotForTest();
setStorageSnapshotForTest(null);
testContext.st.goals.kcal = 2300;
if (saveForTest() !== true || JSON.parse(fakeStorage.getItem("nutrick-v1")).goals.kcal !== 2300) {
  throw new Error("A fresh installation with no existing storage key must allow its first successful save");
}
const userFood = {
  id: "u-personal-food",
  name: "Alimento pessoal",
  base: 100,
  unit: "g",
  kcal: 200,
  protein: 10,
  carbs: 20,
  fat: 5,
  fiber: null,
  sodium: null,
  source: "Cadastro manual",
  sourceStatus: "manual"
};
const durableState = {
  ...validBackupState,
  foods: [...tacoFoods, userFood],
  goals: { ...validBackupState.goals }
};
testContext.st = JSON.parse(JSON.stringify(durableState));
setTacoCatalogForTest(tacoFoods);
refreshSavedSnapshotForTest();
const persistedCatalogCheck = persistedStateForTest(testContext.st);
if (persistedCatalogCheck.foods.some(food => food.id.startsWith("taco-")) ||
    !persistedCatalogCheck.foods.some(food => food.id === userFood.id)) {
  throw new Error("Static TACO foods must stay out of localStorage while personal foods remain persisted");
}
const durableRaw = JSON.stringify(persistedStateForTest(testContext.st));
fakeStorage.data = new Map([["nutrick-v1", durableRaw]]);
setStorageSnapshotForTest(durableRaw);
fakeStorage.failKey = "nutrick-v1";
testContext.st.goals.protein = 999;
if (saveForTest() !== false || testContext.st.goals.protein !== 160 || fakeStorage.data.get("nutrick-v1") !== durableRaw) {
  throw new Error("Failed storage writes must roll back in-memory changes and preserve the last committed data");
}
fakeStorage.failKey = null;
const externalTabRaw = JSON.stringify({ ...testContext.st, goals: { ...testContext.st.goals, protein: 145 } });
fakeStorage.data.set("nutrick-v1", externalTabRaw);
testContext.st.goals.protein = 149;
if (saveForTest() !== false || testContext.st.goals.protein !== 160 || fakeStorage.data.get("nutrick-v1") !== externalTabRaw || !isStorageBlockedForTest()) {
  throw new Error("A stale tab must detect a newer external storage state, block saving and preserve the newer data");
}
setStorageProtectionForTest(false);
fakeStorage.data.set("nutrick-v1", durableRaw);
testContext.st.goals.protein = 150;
fakeStorage.failKey = null;

if (saveForTest() !== true || JSON.parse(fakeStorage.data.get("nutrick-v1")).goals.protein !== 150) {
  throw new Error("Successful storage writes should commit the new state and update the rollback snapshot");
}
const persistedAfterSave = JSON.parse(fakeStorage.data.get("nutrick-v1"));
if (persistedAfterSave.foods.some(food => food.id.startsWith("taco-")) ||
    !persistedAfterSave.foods.some(food => food.id === userFood.id)) {
  throw new Error("A successful save must persist personal food only, not the static TACO catalog");
}
const validBeforeInvalidMutation = fakeStorage.data.get("nutrick-v1");
testContext.st.meals[0].items[0].qty = -100;
if (saveForTest() !== false || testContext.st.meals[0].items[0].qty !== 100 ||
    fakeStorage.data.get("nutrick-v1") !== validBeforeInvalidMutation) {
  throw new Error("The save layer must validate internal state and roll back invalid mutations before writing");
}
setStorageProtectionForTest(true);
testContext.st.goals.protein = 140;
if (saveForTest() !== false || testContext.st.goals.protein !== 150) {
  throw new Error("Storage protection mode must reject writes and restore the last committed state");
}
setStorageProtectionForTest(false);

fakeStorage.data = new Map([["nutrick-v1", "{corrupted json"]]);
fakeStorage.failKey = null;
const recoveredDefault = loadStateForTest();
if (!Array.isArray(recoveredDefault.foods) || fakeStorage.getItem("nutrick-v1") !== "{corrupted json" ||
    ![...fakeStorage.data.keys()].some(key => key.startsWith("nutrick-recovery-v1-")) ||
    fakeStorage.getItem("nutrick-recovery-latest-v1")===null) {
  throw new Error("Malformed local data should be preserved and indexed before the app falls back to a default state");
}
fakeStorage.data.set("nutrick-v1", JSON.stringify({
  goals: { kcal: 2250, protein: 160, carbs: 265, fat: 60, fiber: 30, water: 2700 },
  foods: [], meals: [], measures: [], water: [], portions: {}
}));
loadStateForTest();
if (getRecoveryRawForTest() !== "{corrupted json") {
  throw new Error("A saved recovery copy should remain discoverable after an application reload");
}
function assertBackupRejected(payload, label) {
  let rejected = false;
  try { unwrapBackupForTest(payload); } catch { rejected = true; }
  if (!rejected) throw new Error("Backup validator should reject: " + label);
}
assertBackupRejected({ ...validBackupState, goals: { ...validBackupState.goals, protein: -1 } }, "negative nutrition goal");
assertBackupRejected({ ...validBackupState, meals: [{ ...validBackupState.meals[0], date: "2026-02-30" }] }, "impossible meal date");
assertBackupRejected({ ...validBackupState, foods: [{ ...tacoFoods[0], base: 0 }] }, "zero food reference basis");
assertBackupRejected({ ...validBackupState, water: [{ date: "2026-11-26", ml: 0 }] }, "zero water entry");
assertBackupRejected({ ...validBackupState, measures: [{ date: "26/11/2026", weight: 75, waist: null }] }, "non-ISO measure date");
assertBackupRejected({ ...validBackupState, meals: [{ ...validBackupState.meals[0], items: [{ ...validBackupState.meals[0].items[0], qty: -100 }] }] }, "negative consumed quantity");
assertBackupRejected({ ...validBackupState, meals: [{ ...validBackupState.meals[0], items: [{ ...validBackupState.meals[0].items[0], unit: "kg" }] }] }, "unsupported meal item unit");
assertBackupRejected({ app: "NuTrick", formatVersion: 99, data: validBackupState }, "unknown future backup version");
assertBackupRejected({ ...validBackupState, schemaVersion: 99 }, "unknown future data schema version");
assertBackupRejected({ ...validBackupState, foods: [tacoFoods[0], tacoFoods[0]] }, "duplicate food id");

const partialTotals = sumForTest([
  { kcal: 100, protein: 10, carbs: 20, fat: 4, fiber: null, sodium: null },
  { kcal: null, protein: 5, carbs: 10, fat: 2, fiber: 3, sodium: 1 },
]);
if (partialTotals.kcal !== 100 || partialTotals.kcalMissing !== 1) {
  throw new Error("A missing calorie value must not be treated as zero or hidden in the total");
}
if (partialTotals.protein !== 15 || partialTotals.proteinMissing !== 0) {
  throw new Error("Complete protein values should still sum normally even when another nutrient is missing");
}
if (formatNutrientTotalForTest(partialTotals, "kcal", "kcal") !== "≥ 100 kcal (parcial)") {
  throw new Error("Partial totals should be marked as a known subtotal");
}
if (formatGoalTotalForTest(partialTotals, "protein", 120) !== "15 / 120 g") {
  throw new Error("Complete macro totals should retain their normal goal display");
}
if (formatNutrientTotalForTest(partialTotals, "fiber", "g") !== "≥ 3 g (parcial)") {
  throw new Error("Fiber totals should track missing values independently");
}
const unknownTotals = sumForTest([{ kcal: null, protein: undefined, carbs: "", fat: "not-a-number", fiber: null, sodium: null }]);
if (unknownTotals.kcal !== null || formatNutrientTotalForTest(unknownTotals, "kcal", "kcal") !== "Não informado") {
  throw new Error("A nutrient with no known values should be displayed as not informed");
}
const genuineZero = sumForTest([{ kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sodium: 0 }]);
if (genuineZero.kcal !== 0 || genuineZero.kcalMissing !== 0 || formatNutrientTotalForTest(genuineZero, "kcal", "kcal") !== "0 kcal") {
  throw new Error("A genuine zero must remain distinct from an unknown value");
}
const emptyTotals = sumForTest([]);
if (emptyTotals.kcal !== 0 || emptyTotals.kcalMissing !== 0) {
  throw new Error("An empty diary should continue to show zero consumption");
}

const standardLiquid = mapOFFForTest({
  code: "7890000000000",
  product_name: "Leite integral de teste",
  quantity: "1 L",
  product_quantity_unit: "ml",
  nutriments: {
    "energy-kj_100g": 418.4,
    "proteins_100g": "3.2",
    "carbohydrates_100g": 4.8,
    "fat_100g": 3,
    "fiber_100g": 0,
    "sodium_100g": 0.04
  }
});
if (!standardLiquid.complete || standardLiquid.unit !== "g" || Math.abs(standardLiquid.kcal - 100) > 0.01 || Math.abs(standardLiquid.sodium - 40) > 0.01) {
  throw new Error("Open Food Facts nutrient values expressed per 100g must remain per gram even when the package is sold in ml");
}
const legacyLiquid = mapOFFForTest({
  code: "7890000000001",
  product_name: "Bebida de teste",
  product_quantity_unit: "ml",
  nutriments: {
    "energy-kcal_100ml": 25,
    "proteins_100ml": 1,
    "carbohydrates_100ml": 5,
    "fat_100ml": 0.2,
    "salt_100ml": 0.2
  }
});
if (!legacyLiquid.complete || legacyLiquid.unit !== "ml" || Math.abs(legacyLiquid.sodium - 80) > 0.01) {
  throw new Error("Legacy 100ml fields and salt-to-sodium conversion should be supported");
}

const milliliterBasisProduct = mapOFFForTest({
  code: "7890000000006",
  product_name: "Produto com base por 100 ml",
  quantity: "500 g",
  product_quantity_unit: "g",
  nutriments: {
    "energy-kcal_100ml": 42,
    "proteins_100ml": 1.2,
    "carbohydrates_100ml": 5.5,
    "fat_100ml": 1.1,
    "sodium_100ml": 0.08,
    "salt_100ml": 0.2
  }
});
if (!milliliterBasisProduct.complete || milliliterBasisProduct.unit !== "ml" ||
    Math.abs(milliliterBasisProduct.kcal - 42) > 0.001 ||
    Math.abs(milliliterBasisProduct.sodium - 80) > 0.001) {
  throw new Error("Open Food Facts values expressed per 100ml must stay in ml even when the package quantity is expressed in grams");
}
const directSodiumWins = mapOFFForTest({
  code: "7890000000007",
  product_name: "Produto com sódio e sal",
  nutriments: {
    "energy-kcal_100g": 100,
    "proteins_100g": 4,
    "carbohydrates_100g": 10,
    "fat_100g": 2,
    "sodium_100g": 0.12,
    "salt_100g": 0.9
  }
});
if (Math.abs(directSodiumWins.sodium - 120) > 0.001) {
  throw new Error("Explicit Open Food Facts sodium values must take precedence over salt-derived sodium");
}
const negativeOFFValue = mapOFFForTest({
  code: "7890000000008",
  product_name: "Produto com valor negativo inválido",
  nutriments: {
    "energy-kcal_100g": -10,
    "proteins_100g": 4,
    "carbohydrates_100g": 10,
    "fat_100g": 2
  }
});
if (negativeOFFValue.kcal !== null || negativeOFFValue.complete || !negativeOFFValue.missing.includes("calorias")) {
  throw new Error("Negative Open Food Facts nutrients must be treated as missing, not as valid nutrition data");
}
const oatmeal = tacoFoods.find(food => food.id === "taco-007");
const fiftyGramsOatmeal = testContext.calcForTest(oatmeal, 50, "g");
if (Math.abs(fiftyGramsOatmeal.kcal - 197) > 0.001 ||
    Math.abs(fiftyGramsOatmeal.protein - 6.95) > 0.001 ||
    Math.abs(fiftyGramsOatmeal.carbs - 33.3) > 0.001 ||
    Math.abs(fiftyGramsOatmeal.fat - 4.25) > 0.001 ||
    Math.abs(fiftyGramsOatmeal.fiber - 4.55) > 0.001) {
  throw new Error("Gram-based nutrient scaling must preserve fractional precision for every nutrient");
}
const combinedMealTotals = sumForTest([fiftyGramsOatmeal, threeEggs]);
if (Math.abs(combinedMealTotals.kcal - 416) > 0.001 ||
    Math.abs(combinedMealTotals.protein - 26.9) > 0.001 ||
    Math.abs(combinedMealTotals.carbs - 34.2) > 0.001 ||
    Math.abs(combinedMealTotals.fat - 18.5) > 0.001) {
  throw new Error("Multi-food meal totals must add the calculated portions without rounding intermediate values: " + JSON.stringify(combinedMealTotals) + "; oatmeal=" + JSON.stringify(fiftyGramsOatmeal) + "; eggs=" + JSON.stringify(threeEggs));
}
function assertCalculationRejected(food, quantity, unit, label) {
  let rejected = false;
  try { testContext.calcForTest(food, quantity, unit); } catch { rejected = true; }
  if (!rejected) throw new Error("Food calculation should reject " + label);
}
assertCalculationRejected(oatmeal, 0, "g", "zero quantity");
assertCalculationRejected(oatmeal, -10, "g", "negative quantity");
assertCalculationRejected(oatmeal, Number.NaN, "g", "not-a-number quantity");
assertCalculationRejected(oatmeal, 10, "ml", "a unit that does not match the food basis");
assertCalculationRejected({ ...oatmeal, base: 0 }, 10, "g", "a zero nutrition reference");
assertCalculationRejected({ ...oatmeal, protein: -2 }, 10, "g", "a negative nutrient value");
assertCalculationRejected({ ...oatmeal, unit: "kg" }, 10, "kg", "an unsupported reference unit");
const v3BarcodeProduct = mapOFFResponseForTest({
  status: "success",
  product: {
    code: "7890000000003",
    product_name: "Produto com resposta v3",
    nutriments: {
      "energy-kcal_100g": 120,
      "proteins_100g": 6,
      "carbohydrates_100g": 15,
      "fat_100g": 4
    }
  }
}, "0000000000000");
if (v3BarcodeProduct.code !== "7890000000003" || !v3BarcodeProduct.complete) {
  throw new Error("Open Food Facts v3 string success status should accept barcode product responses");
}
const legacyBarcodeProduct = mapOFFResponseForTest({
  status: 1,
  product: {
    product_name: "Produto com resposta legada",
    nutriments: {
      "energy-kcal_100g": 100,
      "proteins_100g": 5,
      "carbohydrates_100g": 10,
      "fat_100g": 2
    }
  }
}, "7890000000004");
if (legacyBarcodeProduct.code !== "7890000000004" || !legacyBarcodeProduct.complete) {
  throw new Error("Legacy numeric success status should remain supported");
}
const multiDayState = {
  ...validBackupState,
  meals: [
    { ...validBackupState.meals[0], id: "older-day-meal", date: "2026-11-24" },
    { ...validBackupState.meals[0], id: "newer-day-meal", date: "2026-11-26" }
  ],
  measures: [
    { date: "2026-11-24", weight: 75, waist: 82 },
    { date: "2026-11-26", weight: 74.8, waist: 81 }
  ],
  water: [
    { date: "2026-11-24", ml: 1500 },
    { date: "2026-11-26", ml: 2000 }
  ]
};
fakeStorage.failKey = null;
fakeStorage.data = new Map([["nutrick-v1", JSON.stringify(multiDayState)]]);
const reloadedMultiDayState = loadStateForTest();
if (reloadedMultiDayState.meals.length !== 2 ||
    reloadedMultiDayState.meals[0].date !== "2026-11-24" ||
    reloadedMultiDayState.meals[1].date !== "2026-11-26" ||
    reloadedMultiDayState.measures.length !== 2 ||
    reloadedMultiDayState.water.length !== 2) {
  throw new Error("Reloading local storage must preserve every meal, measure and water entry across historical dates");
}
const migratedStoredState = JSON.parse(fakeStorage.getItem("nutrick-v1"));
const originalMultiDayRaw = JSON.stringify(multiDayState);
if (migratedStoredState.schemaVersion !== 1 ||
    fakeStorage.getItem("nutrick-pre-migration-v1") !== originalMultiDayRaw ||
    getMigrationBackupForTest() !== originalMultiDayRaw ||
    migratedStoredState.meals.length !== 2 || migratedStoredState.measures.length !== 2 ||
    migratedStoredState.water.length !== 2) {
  throw new Error("Legacy local state should migrate only after preserving its exact original JSON");
}
const currentSchemaRaw = fakeStorage.getItem("nutrick-v1");
loadStateForTest();
if (fakeStorage.getItem("nutrick-v1") !== currentSchemaRaw) {
  throw new Error("Loading current schema data must not trigger another migration or rewrite");
}
fakeStorage.data = new Map([["nutrick-v1", originalMultiDayRaw]]);
fakeStorage.failSetKey = "nutrick-pre-migration-v1";
const blockedSnapshotMigration = loadStateForTest();
fakeStorage.failSetKey = null;
if (fakeStorage.getItem("nutrick-v1") !== originalMultiDayRaw ||
    !isStorageBlockedForTest() || blockedSnapshotMigration.meals.length !== 2 || getMigrationBackupForTest() !== originalMultiDayRaw) {
  throw new Error("Migration must abort without touching source data when the safety snapshot cannot be written");
}
setStorageProtectionForTest(false);
fakeStorage.data = new Map([["nutrick-v1", originalMultiDayRaw]]);
fakeStorage.failSetKey = "nutrick-v1";
const blockedMainMigration = loadStateForTest();
fakeStorage.failSetKey = null;
if (fakeStorage.getItem("nutrick-v1") !== originalMultiDayRaw ||
    fakeStorage.getItem("nutrick-pre-migration-v1") !== originalMultiDayRaw ||
    !isStorageBlockedForTest() || blockedMainMigration.meals.length !== 2) {
  throw new Error("A failed migrated-state write must leave source data intact and retain the staged snapshot");
}
setStorageProtectionForTest(false);
const futureSchemaRaw = JSON.stringify({ ...multiDayState, schemaVersion: 99 });
fakeStorage.data = new Map([["nutrick-v1", futureSchemaRaw]]);
fakeStorage.failKey = null;
loadStateForTest();
if (fakeStorage.getItem("nutrick-v1") !== futureSchemaRaw || !isStorageBlockedForTest() ||
    getRecoveryRawForTest() !== futureSchemaRaw) {
  throw new Error("A newer schema must be preserved and place an older application in read-only protection mode");
}
setStorageProtectionForTest(false);

let rejectedBarcodeStatus = false;
try {
  mapOFFResponseForTest({ status: "failure", product: { product_name: "Produto inválido", nutriments: {} } }, "7890000000005");
} catch {
  rejectedBarcodeStatus = true;
}
if (!rejectedBarcodeStatus) throw new Error("Failed Open Food Facts responses must be rejected");

const mixedBasis = mapOFFForTest({
  code: "7890000000002",
  product_name: "Produto incompleto",
  nutriments: {
    "energy-kcal_100g": 180,
    "proteins_100g": 9,
    "fat_100g": 5,
    "carbohydrates_100ml": 20
  }
});
if (mixedBasis.complete || mixedBasis.carbs !== null || !mixedBasis.missing.includes("carboidratos")) {
  throw new Error("Open Food Facts must not combine nutrients from different reference bases");
}

const userMutationSaveCalls = (html.match(/if\(!save\(\)\)/g) || []).length;
if (userMutationSaveCalls < 10) throw new Error("Expected user-facing mutations to check save() success before confirming changes");
if (!html.includes("if(!save()){render();return}") || !html.includes("if(!save()){renderFoodResults")) {
  throw new Error("A failed save must stop success-side effects and restore the visible UI");
}

if (!html.includes("currentRaw!==lastStorageRaw") || (html.match(/currentRaw!==lastStorageRaw/g) || []).length < 3 || !html.includes("window.addEventListener('storage'")) {
  throw new Error("Cross-tab conflict detection and stale-tab protection must remain wired into the app");
}

if (!html.includes("groupMealsByDate(st.meals)") ||
    !html.includes("id:createRecordId('meal',st.meals)") ||
    !html.includes("st.meals=removeMealById(st.meals,del.dataset.delete)")) {
  throw new Error("Date-grouped history, collision-safe meal IDs and legacy-compatible deletion must remain wired into the app");
}
if (!html.includes("loadTacoData()") || !html.includes("searchOFFProducts") || !html.includes("lookupOFFBarcode")) {
  throw new Error("Nutrition data integrations are not wired into the app");
}
if (!html.includes("function rescaleMealItemSnapshot(") ||
    !html.includes("if(draft.baseItem)") ||
    !html.includes("rescaleMealItemSnapshot(draft.baseItem,qty,portionAmount,draft.portionName)") ||
    !html.includes("return st.foods.find(f=>f.id===item.foodId) || null")) {
  throw new Error("Editing an existing meal must preserve its nutrient snapshot and resolve food references by exact ID");
}
if (!html.includes("const validationError=validateStateShape(st)") ||
    !html.includes("Reabra o NuTrick para importar ou restaurar com segurança")) {
  throw new Error("Backup export validation and stale-tab protection for import/restore must remain wired into the app");
}
if (!html.includes('id="connectionStatus"') ||
    !html.includes("function updateConnectionStatus()") ||
    !html.includes("const offline=!navigator.onLine") ||
    !html.includes("updateConnectionStatus();") ||
    !html.includes("window.addEventListener('offline'") ||
    !html.includes("window.addEventListener('online'")) {
  throw new Error("The app must show persistent offline status both on launch without internet and after a disconnect");
}

const workerListeners = new Map();
const appScope = "https://example.github.io/NuTrick/";
const workerCacheData = new Map();
const cacheResponse = (body, status = 200, type = "basic") => ({
  body, status, ok: status >= 200 && status < 300, type,
  clone() { return cacheResponse(body, status, type); }
});
const workerCacheKey = request => typeof request === "string" ? new URL(request, appScope).href : request.url;
let failWorkerCachePut = false;
const workerCaches = {
  async open(name) {
    if (!workerCacheData.has(name)) workerCacheData.set(name, new Map());
    const entries = workerCacheData.get(name);
    return {
      async addAll(urls) {
        for (const url of urls) entries.set(workerCacheKey(url), cacheResponse("precache:" + workerCacheKey(url)));
      },
      async put(request, response) {
        if (failWorkerCachePut) throw new Error("Simulated cache quota failure");
        entries.set(workerCacheKey(request), response);
      },
      async match(request) { return entries.get(workerCacheKey(request)) || null; }
    };
  },
  async keys() { return [...workerCacheData.keys()]; },
  async delete(name) { return workerCacheData.delete(name); }
};
let skipWaitingCalled = false;
let clientsClaimCalled = false;
let workerFetch = async () => cacheResponse("network response");
const workerSelf = {
  registration: { scope: appScope },
  location: { origin: "https://example.github.io" },
  clients: { async claim() { clientsClaimCalled = true; } },
  async skipWaiting() { skipWaitingCalled = true; },
  addEventListener(type, callback) { workerListeners.set(type, callback); }
};
const workerContext = vm.createContext({
  self: workerSelf,
  caches: workerCaches,
  URL,
  Response,
  fetch: request => workerFetch(request)
});
new vm.Script(serviceWorker, { filename: "NuTrick-service-worker.js" }).runInContext(workerContext);
if (!serviceWorker.includes('nutrick-v0.6.27-cache')) {
  throw new Error("Service worker cache version must be bumped when the app shell changes");
}
let installWait = null;
workerListeners.get("install")({ waitUntil(promise) { installWait = promise; } });
await installWait;
if (!skipWaitingCalled || !workerCacheData.has("nutrick-v0.6.27-cache")) {
  throw new Error("Service worker install must precache the app shell before activation");
}
const installedEntries = workerCacheData.get("nutrick-v0.6.27-cache");
for (const path of ["index.html", "manifest.webmanifest", "data/taco.json"]) {
  if (![...installedEntries.keys()].some(key => key.endsWith("/" + path))) {
    throw new Error("Offline app shell is missing a required asset: " + path);
  }
}
workerCacheData.set("nutrick-v0.6.4-cache", new Map());
workerCacheData.set("another-app-cache", new Map());
let activateWait = null;
workerListeners.get("activate")({ waitUntil(promise) { activateWait = promise; } });
await activateWait;
if (workerCacheData.has("nutrick-v0.6.4-cache") ||
    !workerCacheData.has("another-app-cache") || !clientsClaimCalled) {
  throw new Error("Activation must remove only obsolete NuTrick caches and preserve other apps' caches");
}
async function dispatchWorkerFetch(request) {
  let responsePromise = null;
  workerListeners.get("fetch")({
    request,
    respondWith(promise) { responsePromise = Promise.resolve(promise); }
  });
  return responsePromise;
}
const appRequest = { method: "GET", url: appScope + "index.html", mode: "navigate" };
const onlineResponse = await dispatchWorkerFetch(appRequest);
if (!onlineResponse || onlineResponse.body !== "network response" ||
    (await workerCaches.open("nutrick-v0.6.27-cache")).match(appRequest) === null) {
  throw new Error("Successful online responses must be cached for later offline use");
}
workerFetch = async () => { throw new Error("Simulated offline network"); };
const cachedOfflineResponse = await dispatchWorkerFetch(appRequest);
if (!cachedOfflineResponse || cachedOfflineResponse.body !== "network response") {
  throw new Error("Offline requests must return their cached resource");
}
const uncachedNavigation = { method: "GET", url: appScope + "deep-link", mode: "navigate" };
const fallbackResponse = await dispatchWorkerFetch(uncachedNavigation);
if (!fallbackResponse || fallbackResponse.body !== "network response") {
  throw new Error("Offline navigation must fall back to the cached app shell");
}
const unavailableAsset = { method: "GET", url: appScope + "missing-resource.json", mode: "cors" };
const unavailableResponse = await dispatchWorkerFetch(unavailableAsset);
if (!unavailableResponse || unavailableResponse.status !== 503) {
  throw new Error("An uncached offline resource must return an explicit 503 response");
}
failWorkerCachePut = true;
workerFetch = async () => cacheResponse("network despite cache failure");
const cacheQuotaResponse = await dispatchWorkerFetch({ method: "GET", url: appScope + "new-asset.js", mode: "cors" });
if (!cacheQuotaResponse || cacheQuotaResponse.body !== "network despite cache failure") {
  throw new Error("A cache quota failure must not break a successful network response");
}
failWorkerCachePut = false;
let externalFetchCalled = false;
workerFetch = async () => { externalFetchCalled = true; return cacheResponse("external"); };
const externalResponse = await dispatchWorkerFetch({ method: "GET", url: "https://example.com/external.json", mode: "cors" });
const postResponse = await dispatchWorkerFetch({ method: "POST", url: appScope + "submit", mode: "cors" });
if (externalResponse !== null || postResponse !== null || externalFetchCalled) {
  throw new Error("The service worker must not intercept cross-origin requests or non-GET methods");
}
if (!html.includes("updateViaCache:'none'") ||
    !html.includes("registration.update()") ||
    !html.includes("document.visibilityState==='visible'")) {
  throw new Error("The PWA must bypass worker-script HTTP cache and check for updates when returning to foreground");
}
if (!html.includes("window.addEventListener('offline'") || !html.includes("window.addEventListener('online'")) {
  throw new Error("The app should inform users when connectivity changes");
}


const testRice = tacoFoods.find(food => food.id === "taco-003");
if (!testRice) throw new Error("Calculation integrity checks require the rice reference");
const rice150 = testContext.calcForTest(testRice, 150, "g");
if (Math.abs(rice150.kcal - 192) > 1e-9 ||
    Math.abs(rice150.protein - 3.75) > 1e-9 ||
    Math.abs(rice150.carbs - 42.15) > 1e-9 ||
    Math.abs(rice150.baseQuantity - 150) > 1e-9) {
  throw new Error("Nutrient scaling must use the reference basis precisely without rounding intermediate values");
}
const riceTwoSpoons = testContext.calcForTest(testRice, 2, "un", { name: "colher de sopa", amount: 31.25 });
if (Math.abs(riceTwoSpoons.baseQuantity - 62.5) > 1e-9 ||
    Math.abs(riceTwoSpoons.kcal - 80) > 1e-9) {
  throw new Error("Household unit conversion must convert to grams before scaling nutrients");
}
const totalRiceAndCoffee = sumForTest([
  rice150,
  testContext.calcForTest(tacoFoods.find(food => food.id === "taco-471"), 200, "ml")
]);
if (Math.abs(totalRiceAndCoffee.kcal - 210) > 1e-9 ||
    Math.abs(totalRiceAndCoffee.protein - 5.15) > 1e-9 ||
    totalRiceAndCoffee.itemCount !== 2) {
  throw new Error("Totals must add exact calculated nutrients and preserve item count");
}
const incompleteNutrients = sumForTest([{ kcal: 10, protein: null, carbs: 2, fat: null, fiber: null, sodium: null }]);
if (incompleteNutrients.kcal !== 10 || incompleteNutrients.protein !== null ||
    incompleteNutrients.proteinMissing !== 1 || incompleteNutrients.carbs !== 2) {
  throw new Error("Missing nutrient values must remain explicitly missing rather than being silently treated as zero");
}
for (const badQuantity of [0, -1, NaN, Infinity, ""]) {
  let rejected = false;
  try { testContext.calcForTest(testRice, badQuantity, "g"); } catch { rejected = true; }
  if (!rejected) throw new Error("Invalid calculation quantities must be rejected: " + String(badQuantity));
}
let rejectedUnitMismatch = false;
try { testContext.calcForTest(testRice, 100, "ml"); } catch { rejectedUnitMismatch = true; }
if (!rejectedUnitMismatch) throw new Error("Gram and milliliter references must not be mixed without an explicit density conversion");

console.log(`NuTrick validation passed: JavaScript syntax OK; ${taco.length} TACO foods valid; schema v0-to-v1 migration, original snapshot preservation, migration failure rollback, future-schema protection, legacy/versioned backup migration; date-grouped history and multi-day reload; parser, count-unit and Open Food Facts checks passed.`);
