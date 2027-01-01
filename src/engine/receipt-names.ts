// What a receipt calls things, and which everyday item each one is. Registers
// have room for about twenty characters, so "GV RD FAT MLK 1GAL" is a gallon
// of 2% milk. When two readings are possible, it's nobody's: the person is
// asked, or the price stays on their phone under the name that was printed.

import { STAPLE } from './catalog.ts';
import type { Staple } from './catalog.ts';
import { toDim } from './match.ts';
import { readSize } from './units.ts';

/** Short forms, as registers print them, and the words they stand for. Empty: a brand, which says nothing. */
const SHORT: Record<string, string> = Object.fromEntries(
  `
  :ks kirkland sig signature gv kro krgr kroger mm wf 365 tj's tjs tj simply nature mkt pantry ss sigsel lucerne wincof winco hyvee fm pvt sel sbr ahold btr4u wm gg good gather mp up&up market
  organic:org orgnc orgn orgncs og organc organi
  large:lg lrg lge xl xlrg jumbo jmbo
  eggs:egg egs
  milk:mlk mk
  whole:whl vitd wh
  2%:2pct rdfat rf 2%mlk
  1%:1pct lf lowfat
  skim:skm ff nf nonfat fatfree
  chocolate:choc chc chocolte choclte
  almond:alm almd almnd almonds
  butter:btr bttr buttr btter
  salted:slt sltd
  unsalted:unslt unsltd unsl uns usltd
  cheese:chs chz ches chse cheez cheeses
  cheddar:chdr ched chd chedr chddr
  mozzarella:mozz moz mozzar mzz mozza mozzarel
  american:amer amrcn amrc amern
  singles:sngl sngls sngles slices slcs
  cream:crm crem
  sour:sr sre
  yogurt:yog yogrt ygrt yogt ygt yoghurt
  greek:grk grek gk
  plain:pln
  half:hlf
  bananas:banana bana banan bnana bananna bnnas bannana
  apples:apple appl aples
  honeycrisp:honycrsp hnycrsp honeycrsp hnycrisp
  oranges:orange orng orngs orang
  mandarins:mandarin mndrn clementines clementine clmntn cuties halos
  strawberries:strawberry strawberri strwb strwbry strawb strawbry strawbrry strwbrry straw strawbs strawberr
  blueberries:blueberry blueberri blueb bluebry blubry blueberrie blueberrys bluebrry
  grapes:grape grps
  lemons:lemon lmn
  limes:lime
  avocados:avocado avo avoc avcdo avocad avos
  potatoes:potato potatos ptato pot ptto potat taters potatoe
  russet:rsst russets rusts idaho
  sweet:swt swet
  onions:onion onon onin
  yellow:yel ylw yllw yelw
  garlic:garl grlc
  tomatoes:tomato tom tomat tomatos toms tmto tomatoe tmtoes
  carrots:carrot crrt carrt carots
  lettuce:lett lettce lttc ltc
  romaine:rom romain romne
  iceberg:icbrg iceberg
  broccoli:broc brocc brocoli broccol brcli
  peppers:pepper ppr pepr pprs peper peppr
  cucumbers:cucumber cuke cucmbr cucum cucs cuc cucumbr
  mushrooms:mushroom mush mushrm mshrm mushrms
  ground:grnd grd gr grnd. groun
  beef:bf bef beff
  chicken:chkn chk chx chick chckn ckn chkin chic chickn chknn
  breast:brst brsts breasts brest bst brsts
  thighs:thigh thgh thghs thg
  boneless:bnls bnlss bls bnl bonls
  skinless:sknls skls sknlss skinls
  pork:prk
  chops:chop chps chp
  bacon:bcn bacn
  turkey:trky turk trkey tky
  franks:frank frnks frk frks
  salmon:slmn salmn
  shrimp:shrmp shrp shr
  tuna:tna
  bread:brd bred
  white:wht wh. whte
  wheat:whet wheatbrd
  tortillas:tortilla tort torts tortla tortilas trtlla tortil
  flour:flr flur
  buns:bun hambuns
  hamburger:hamb hmbrgr hamburg hamburgr hmbgr
  bagels:bagel bgl bagl
  rice:rce
  jasmine:jasm jsmn jasmin
  spaghetti:spag spagh spaghet spghtti spaghett
  macaroni:mac macar
  sauce:sce sauc sc
  sugar:sug sgr sugr
  granulated:gran grnltd granul
  brown:brn brwn
  powdered:pwdr pwd powd powder
  vegetable:veg vegtbl vegs vegetables vgtbl
  canola:cnola canla
  olive:olv oliv
  evoo:
  oil:ol
  peanut:pnut pnt pnutt peanuts
  pb:
  jelly:jly jely
  preserves:prsrv pres presrv
  strawberry jam:
  beans:bean bns bn
  black:blk blck
  pinto:pnto
  kidney:kdny
  soup:sp soups
  noodle:ndl noodl nood ndle noodles
  broth:brth stock
  ketchup:ktchp ketchp catsup ketch
  mayonnaise:mayo mayonn
  cereal:cerl crl cereals
  oats:oat oatml oatmeal
  pancake:pancke pncke pnck pancak
  syrup:syrp syr
  chips:chip chps.
  potato chips:
  crackers:crckr cracker crkr crackr
  saltines:saltine saltin
  cookies:cookie cooky cookys
  coffee:cof coff cofee coffe cffe
  juice:jce juic jc
  oj:
  soda:sda
  water:wtr watr
  ice:ic
  pizza:pza pizz pzza
  frozen:frz fz fzn frzn frozn frzen
  fries:fry frys
  nuggets:nugget nugg nuggs nugs ngt
  formula:formla frmla infnt
  diapers:diaper diap dpr diapr
  wipes:wipe wps
  toilet paper:tp
  bath tissue:
  tissue:tiss tissu tis tisu tssue
  towels:towel twl twls twel
  paper:papr pap
  laundry:lndry laund lndy
  detergent:det detrgnt detg deterg dtrgnt dtg
  soap:sp. soa
  dish:dsh
  trash:trsh
  bags:bag bgs bg
  shampoo:shamp shmp shampo
  toothpaste:tpaste toothpst tthpst
  boneless skinless:bs b/s bnls/sl bnlsskls
  shredded:shrd shred shrdd shr. shrdded
  sliced:slcd slicd slice slc
  lean:ln
  frozen vegetables:
  `
    .trim()
    .split('\n')
    .flatMap((line) => {
      const [word, forms] = line.trim().split(':') as [string, string];
      return forms.split(' ').filter(Boolean).map((f) => [f, word]);
    }),
);

/** "GRND BF 80/20 3LB" as "ground beef 80/20 3lb". */
export function longForm(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s?&\s?/g, ' & ')
    .replace(/\b([a-z]{2,})\/([a-z]{2,})\b/g, (all, a: string, b: string) => SHORT[all] ?? `${a} ${b}`)
    .replace(/\bic(?:e)?\s?crm\b/g, 'ice cream')
    .replace(/\bhot\s?dogs?\b/g, 'hot dogs')
    .replace(/\br(?:e)?d(?:uced)?\s?(?:fat|ft)\b/g, '2%')
    .replace(/\bvit(?:amin)?\s?d\b/g, 'whole')
    .replace(/\blow\s?fat\b/g, '1%').replace(/\b(?:fat\s?free|non\s?fat)\b/g, 'skim')
    .replace(/\bwh(?:o)?le? wh(?:ea)?t\b/g, 'whole wheat')
    .replace(/\bpnt btr\b|\bp(?:nut|eanut)? ?b(?:tr|utter)\b|\bpb\b/g, 'peanut butter')
    .replace(/\bb(?:a)?th tis\w*|\btoilet tis\w*|\btp\b/g, 'toilet paper')
    .replace(/\bevoo\b/g, 'olive oil')
    .replace(/\boj\b/g, 'orange juice')
    .replace(/[^a-z0-9%&/.' +-]+/g, ' ')
    .split(/\s+/)
    .map((w) => {
      const bare = w.replace(/^[.'-]+|[.'-]+$/g, '');
      return Object.hasOwn(SHORT, bare) ? SHORT[bare]! : bare;
    })
    .filter(Boolean)
    .join(' ');
}

/**
 * Which everyday item a name plainly is: what it must say, and what it must
 * not. The first that fits wins, so the narrower one comes first.
 */
const MIXED = 'salad|soup|sauce|dip|kit|pizza|burrito|sandwich|sndwch|wrap|dinner|meal|entree|lasagna|casserole|flavor|flvr|seasoning|ssng|candy|cookie|cake|muffin|ravioli|ice cream|popsicle|baby food|puree|dog|cat|pet|treat';
const RULES: [id: string, yes: RegExp, no?: RegExp][] = [
  ['eggs', /\beggs\b/, /white|liquid|noodle|roll|plant|devil\w*|hard ?boiled|boiled|peeled|quail|duck|chocolate|cadbury|nog|bite|just egg|beater|plastic|dye|patt/],
  ['cheese-slices', /\bamerican\b.*\b(cheese|singles)\b|\b(cheese|kraft) singles\b/, /vegan/],
  ['cream-cheese', /\bcream cheese\b|\bphiladelphia\b|\bphilly\b/, /bagel|frosting|danish/],
  ['sour-cream', /\bsour cream\b/, /chip|onion|onions|pringle|ruffle|lay/],
  ['half-and-half', /\bhalf ?(&|and|n|\/|')? ?half\b|\bh&h\b/],
  ['ice-cream', /\bice cream\b/, /bar|sandwich|cone|sundae|topping|vegan/],
  ['milk-oat', /\b(oats milk|oatmilk|oatly)\b/, /creamer|chocolate/],
  ['milk-almond', /\balmond ?milk\b|\balmond(?= bev| breeze)/, /creamer|chocolate/],
  ['milk-organic', /\borganic\b.*\bmilk\b|\bmilk\b.*\borganic\b|\bhorizon\b.*\bmilk\b/, /chocolate|coconut|soy|almond|oats|goat|butter/],
  ['milk-whole', /\bwhole\b.*\bmilk\b|\bmilk\b.*\bwhole\b/, /chocolate|lactose|lactaid|fairlife|goat|powder|butter|coconut|soy|yogurt|cheese/],
  ['milk-2', /2 ?%.*\bmilk\b|\bmilk\b.*2 ?%/, /chocolate|lactose|lactaid|fairlife|goat|powder|butter|yogurt|cheese/],
  ['milk-1', /(1 ?%|skim).*\bmilk\b|\bmilk\b.*(1 ?%|skim)/, /chocolate|lactose|lactaid|fairlife|goat|powder|butter|yogurt|cheese/],
  ['peanut-butter', /\bpeanut butter\b|\b(jif|skippy)\b/, /cup|cookie|cracker|bar|bars|pretzel|cereal|chocolate|candy|powdered|clif|granola|reese|m&m|nature|filled/],
  ['butter', /\bbutter\b/, /peanut|almond|cashew|apples|cookie|cookies|cracker|popcorn|spray|spread|vegan|plant|body|beans|lettuce|syrup|milk|croissant|garlic|ghee|whipped|tub|bread|shea|sunflower|crunchy|creamy|chocolate|cups|flavored|toffee|lotion/],
  ['cheddar', /\bcheddar\b/, /cracker|crackers|sauce|snack|popcorn|vegan|soup|chips|macaroni|broccoli|potatoes|ruffles|jalapeno pop|goldfish|cheese its?|bites|cashew|fries|bagel/],
  ['mozzarella', /\bmozzarella\b/, /sticks|stick|string|pizza|vegan|breaded|salad|caprese/],
  ['cereal', /\bcereal\b|\b(cheerios?|cheerio|wheaties|chex|froot loops|lucky charms|rice krispies|raisin bran|(corn|frosted) flakes|cinnamon toast crunch|cap'?n crunch)\b/, /bar|bars|treats?|cup|mix|milk|snack|oats|hot|baby|gerber/],
  ['yogurt', /\byogurt\b.*\b(32 ?oz|48 ?oz|2 ?lb|3 ?lb|24 ?oz|tub)\b|\b(plain|greek)\b.*\byogurt\b.*\b(32 ?oz|48 ?oz|tub)\b/, /drink|covered|pretzel|frozen|dip/],

  ['bananas', /\bbananas\b/, /chips|\bchi?p?$|bread|pudding|muffin|frozen|dried|plantain|nut|yogurt|baby/],
  ['sweet-potatoes', /\bsweet potatoes\b|\byams?\b/, /chips|fries|frozen|can|pie|puff/],
  ['potatoes', /\bpotatoes\b|\brusset\b/, /chips|fries|hash|shredded|diced|mash|mashed|salad|frozen|instant|bread|gnocchi|roll|au gratin|scallop|sweet|soup|crisps|baked|ridge/],
  ['apples', /\bapples\b|\b(gala|fuji|honeycrisp|granny smith|pink lady|cosmic crisp|envy|jazz)\b/, /juice|sauce|pie|cider|dried|chips|slices|sliced|pine|cinnamon|butter|cereal|jacks|caramel|vinegar|fritter|crisp bar|turnover/],
  ['juice-orange', /\borange(s)? juice\b|\btropicana\b|\bsimply orange\b|\bjuice\b.*\boranges\b/, /mango|pineapple|soda|drink|frozen|concentrate|concentra/],
  ['oranges', /\boranges\b|\bnavels?\b|\bmandarins\b/, /juice|soda|chicken|drink|chocolate|marmalade|crush|fanta|concentra|sherbet|cups|vitamin|sunkist sod|can/],
  ['jelly', /\b(jelly|jam|preserves)\b/, /bean|beans|donut|pepper|belly|peanut butter/],
  ['fruit-frozen', /\bfrozen\b.*\b(strawberries|blueberries|mango|berry|berries|fruit|cherries|raspberries)\b|\b(strawberries|blueberries|mango|berry|berries|fruit|cherries)\b.*\bfrozen\b/, /yogurt|bar|bars|pie|juice|sorbet|pop/],
  ['strawberries', /\bstrawberries\b/, /yogurt|cake|dried|freeze|covered|cereal|milk|bar|bars|nutri|syrup|cream|shortcake|lemonade|cheesecake|pop/],
  ['blueberries', /\bblueberries\b/, /yogurt|muffin|dried|freeze|covered|cereal|bar|bars|waffle|bagels|pie|syrup|pancake/],
  ['grapes', /\bgrapes\b/, /juice|jelly|soda|tomatoes|leaves|nuts|drink/],
  ['lemons', /\blemons\b/, /juice|lime|limes|pepper|peppers|soda|cake|bar|tea|water|garlic|chicken|sorbet|lysol|pledge|dish|clorox/],
  ['limes', /\blimes\b/, /juice|lemon|lemons|soda|chips|tortilla|water|tostito|key|pie|seltzer|tajin/],
  ['avocados', /\bavocados\b|\bhass\b/, /oil|mash|guac|dressing|spread|chips|toast|ranch/],
  ['onions', /\byellow onions?\b|\bonions\b.*\byellow\b|^onions?( \d.*)?$/, /ring|dip|soup|powdered|salt|chips|cream|fried|minced|bagels|green/],
  ['garlic', /^(fresh )?garlic( bulbs?| heads?| whole| loose| each| ea)?$/],
  ['tomatoes-canned', /\b(diced|crushed|stewed|petite|dcd|crshd)\b.*\btomatoes\b|\btomatoes\b.*\b(can|diced|crushed|dcd)\b/, /paste|sauce|fresh/],
  ['tomatoes', /\btomatoes\b/, /sauce|paste|soup|juice|ketchup|sun|dried|can|diced|salsa|cherry|grapes|grape|basil|crushed|sauc|peeled/],
  ['carrots', /\bcarrots\b/, /juice|cake|can|frozen|pea|peas|chips|qt/],
  ['lettuce', /\b(iceberg|romaine)\b|\blettuce\b/, /salad kit|shredded|chopped|caesar|blend|mix|spring|bag/],
  ['veg-frozen', /\bfrozen\b.*\b(peas|corn|broccoli|vegetable|mixed veg|beans green|green beans)\b|\b(vegetable|peas|corn|broccoli)\b.*\bfrozen\b/, /organic|rice|stir|pizza|dumpling|lasagna|burger/],
  ['broccoli', /\bbroccoli\b/, /florets|cheddar|cheese|soup|slaw|salad|rice|chicken|beef/],
  ['peppers', /\bbell peppers\b|\bpeppers\b.*\b(green|red|bell|orange|yellow|stoplight)\b|\b(green|red) (bell )?peppers\b/, /roasted|jar|flakes|crushed|sauce|frozen|hot|mini|stuffed|ground/],
  ['cucumbers', /\bcucumbers\b/, /pickle|salad|dressing|lotion|persian|mini/],
  ['mushrooms', /\bmushrooms\b/, /soup|can|sauce|dried|pieces|ravioli|stuffed|gravy|burger|portob/],

  ['ground-beef-lean', /\b(ground beef|beef ground|ground sirloin)\b.*\b9\d\b|\b9\d\b.*\bground beef\b|\b(extra )?lean ground beef\b|\bground beef\b.*\blean\b/, /patt|patties|plant|jerky|turkey/],
  ['ground-beef', /\bground (beef|chuck)\b|\bbeef ground\b|\b(80|73|85)\b.*\bbeef\b/, /patt|patties|plant|jerky|turkey|taco/],
  ['nuggets', /\bnuggets\b/, /vegan|plant|gold|potatoes/],
  ['soup-chicken', /\bchicken noodle\b.*|\bnoodle soup\b.*\bchicken\b/, /ramen|cup|dry/],
  ['broth', /\bchicken broth\b|\bbroth\b.*\bchicken\b/, /bone|bouillon/],
  ['chicken-thighs', /\bchicken\b.*\bthighs\b|\bthighs\b/, /breaded|cooked|grilled|pork|marinated/],
  ['chicken-breast', /\bchicken\b.*\bbreast\b|\bbreast\b.*\bchicken\b|\bboneless skinless\b.*\bbreast\b/, /breaded|deli|lunch|nuggets|strips|grilled|sliced|smoked|roasted|cooked|can|canned|chunk|tender|tenders|stuffed|turkey|bone in|split|rotisserie/],
  ['chicken-whole', /\bwhole (chicken|fryer)\b|\bchicken\b.*\b(whole|fryer)\b/, /breast|thighs|leg|legs|wings?|rotisserie|cooked/],
  ['pork-chops', /\bpork\b.*\bchops\b|\bchops\b.*\bpork\b/, /breaded|smoked/],
  ['bacon', /\bbacon\b/, /bit|bits|turkey|burger|ranch|jerky|cheddar|canadian|crumble|dressing|cheese|wrapped|crumbles|eggs/],
  ['hot-dogs', /\bhot dogs\b|\b(beef|turkey|ball park|jumbo) franks\b|\bfranks\b|\bwieners\b/, /buns|corn|sauce|louisiana|red hot/],
  ['deli-turkey', /\bturkey\b.*\b(breast|sliced|lunch|deli|ovn|oven|smk|smoked)\b/, /bacon|ground|jerky|frozen|whole|burger|leg/],
  ['tuna', /\btuna\b/, /salad|helper|cat|kit|steak|ahi|fresh|sushi|noodle/],
  ['salmon', /\bsalmon\b/, /smoked|burger|jerky|cat|can|canned|pouch|lox|pink|patties|sushi|dog/],
  ['shrimp', /\bshrimp\b/, /popcorn|breaded|chips|ramen|noodle|scampi|cocktail|ring|tempura|fried|coconut/],

  ['buns', /\b(hamburger|hot dogs|burger|brioche|slider)\b.*\bbuns\b|\bbuns\b.*\b(hamburger|hot dogs)\b/, /cinnamon|honey/],
  ['bagels', /\bbagels\b/, /chips|bites|thins|mini|seasoning|everything but/],
  ['tortilla-chips', /\btortillas? chips\b|\b(tostitos|on the border|mission chips)\b|\bcorn chips\b/, /salsa|dip|queso/],
  ['tortillas-corn', /\bcorn\b.*\btortillas\b|\btortillas\b.*\bcorn\b/, /chips|flour/],
  ['tortillas-flour', /\bflour\b.*\btortillas\b|\btortillas\b.*\b(flour|burrito|fajita)\b/, /chips|corn|keto|carb/],
  ['bread-wheat', /\b(whole )?wheat\b.*\bbread\b|\bbread\b.*\bwheat\b|\bwhole (wheat|grain)\b(?=.*\b(bread|loaf)\b)/, /buns|tortillas|pita|crumbs|flour|pasta/],
  ['bread-white', /\b(white|sandwich|texas toast)\b.*\bbread\b|\bbread\b.*\bwhite\b/, /whole wheat|garlic|crumbs|pita|buns|wine|wheat/],

  ['rice', /\b(white|jasmine|long grain|lg grain|enriched) rice\b|\brice\b.*\b(white|jasmine|long grain)\b/, /brown|cake|vinegar|cauli|noodle|instant|minute|ready|krispies|fried|wild|mix|bowl/],
  ['pasta', /\b(spaghetti|penne|rigatoni|rotini|linguine?|fettuccine?|fusilli|farfalle|angel hair|elbows?|rotelle)\b/, /sauce|squash|cheese|ravioli|meatball|can|soup|frozen|chickpea|gluten|alfredo|ring|o's|os\b|wheat/],
  ['pasta-sauce', /\b(pasta|spaghetti) sauce\b|\bmarinara\b|\b(prego|ragu)\b/, /alfredo|pesto|pizza|stick|sticks/],
  ['mac-cheese', /\bmacaroni (&|and|n)? ?cheese\b|\bkraft\b.*\b(dinner|macaroni)\b/, /frozen|cup|cups|bowl|stouffer|organic|vegan|salad/],
  ['flour', /\bflour\b/, /tortillas|almond|coconut|gluten|corn|rice|whole wheat|bread|oats|cake|self|tapioca|masa/],
  ['sugar', /\b(granulated|white|cane) sugar\b|\bsugar\b.*\b(granulated|white|4 ?lb|10 ?lb|25 ?lb|cane)\b|^sugar( \d.*)?$/, /brown|powdered|free|cookie|snap|coconut|cookies|zero|raw|low|no |conf/],
  ['olive-oil', /\bolive oil\b/, /spray|mayonnaise|tuna|blend|soap/],
  ['oil', /\b(vegetable|canola) oil\b|\b(wesson|crisco)\b.*\boil\b/, /spray|olive/],
  ['beans-canned', /\b(black|pinto|kidney) beans\b.*\b(can|15|15\.?5? ?oz|canned|8pk|12pk)\b/, /dry|dried|refried|chili|soup|green|burger/],
  ['beans-dry', /\b(dry|dried)\b.*\bbeans\b|\bbeans\b.*\b(dry|dried)\b/, /green|refried|jelly/],
  ['corn-canned', /\b(can|canned|whole kernel|golden|sweet|wk)\b.*\bcorn\b|\bcorn\b.*\b(can|canned|kernel|whole|wk)\b/, /frozen|dog|chips|bread|tortillas|cob|beef|pop|ear|ears|cream/],
  ['ramen', /\b(ramen|maruchan|top ramen|cup noodles?)\b/, /cup|bowl|fresh/],
  ['ketchup', /\bketchup\b/, /chips|organic/],
  ['mayo', /\bmayonnaise\b|\b(hellmanns?|best foods)\b/, /vegan|avocado|chipotle|spicy|kewpie|light|olive|mustard/],
  ['salsa', /\bsalsa\b/, /chips|verde mex|con queso|roja can/],
  ['salt', /\b(iodized|table|morton) salt\b|\bsalt\b.*\biodized\b/, /garlic|sea|epsom|softener|water/],
  ['honey', /\bhoney\b/, /o's|nut|mustard|ham|bbq|cheerios|bunches|graham|roasted|wheat|turkey|chicken|dew|maid|buns|oats|smacks|mead|almond|butter|walnut/],
  ['oats', /\b(rolled|old fashioned|quick|quaker)\b.*\boats\b|\boats\b.*\b(rolled|old fashioned|old fash|quick|42)\b/, /instant|cookies|bars?|milk|steel|cup|overnight|creme/],
  ['pancake-mix', /\bpancake\b.*\bmix\b|\bpancake (& )?waffle mix\b|\bkrusteaz\b|\bbisquick\b/, /frozen/],
  ['syrup', /\b(pancake|maple|original|butter) syrup\b|\bsyrup\b.*\b(pancake|maple|original)\b|\b(mrs butterworths?|aunt jemima|pearl milling)\b/, /chocolate|coffee|pure|corn|cough|vanilla/],
  ['crackers', /\bsaltines\b|\bpremium crackers\b/],
  ['chips', /\bpotatoes? chips\b|\b(lays|ruffles|pringles)\b|\bchips potatoes?\b|\bpotatoes\b.*\bchips\b/, /tortilla|sweet|stax mini|variety/],
  ['coffee', /\bground coffee\b|\bcoffee\b.*\b(ground|roast|grnd)\b|\b(folgers|maxwell house)\b/, /instant|pods?|k ?cups?|creamer|cold|bean|beans|decaf|filter|filters|whole|drink|capsule|ice cream/],
  ['soda-12pk', /\b(coke|coca cola|pepsi|sprite|dr pepper|dr peppers|mtn dew|mt dew|7up|root beer|soda|fanta|a&w)\b.*\b(12 ?pk|12 ?pack|12pk12|12\/12|24 ?pk|24\/12|35 ?pk|36 ?pk|32 ?pk)\b/, /mini|7\.5|bottle/],
  ['soda-2l', /\b(coke|coca cola|pepsi|sprite|dr pepper|dr peppers|mtn dew|mt dew|7up|root beer|soda|fanta|a&w|cola)\b.*\b2 ?(l|lt|ltr|liter)\b/],
  ['water-bottles', /\b(purified|drinking|spring|bottled) water\b.*|\bwater\b.*\b(\d\d ?(pk|ct|pack))\b|\b(aquafina|dasani|niagara|arrowhead)\b/, /sparkling|gallon|gal|distilled|flavored|coconut|vitamin|heater|melon|tonic|softener|1 ?l\b/],
  ['tea', /\btea bags\b|\bblack tea\b|\blipton\b.*\btea\b/, /iced|green|herbal|sweet|bottle|cold|gal/],
  ['juice-apple', /\bapples juice\b|\bjuice\b.*\bapples\b/, /pine|cran|cider|sparkling|box|pouch/],
  ['pizza-frozen', /\b(digiorno|red baron|tombstone|freschetta|totinos?)\b|\bfrozen\b.*\bpizza\b|\bpizza\b.*\bfrozen\b/, /rolls?|bites/],
  ['fries', /\bfrench fries\b|\bfrozen fries\b|\bore ?ida\b|\b(crinkle|shoestring|steak) (cut )?fries\b/, /sweet|tater|hash/],
  ['formula', /\b(similac|enfamil|infant formula|baby formula)\b/, /liquid|rtf|drops/],
  ['wipes', /\b(baby|huggies|pampers)\b.*\bwipes\b|\bwipes\b.*\bbaby\b/],
  ['diapers', /\bdiapers\b|\b(pampers|luvs)\b/, /wipes|cream|bag|bags|genie|swim/],
  ['toilet-paper', /\btoilet paper\b|\b(charmin|angel soft|scott 1000|cottonelle|quilted northern)\b|\bbath tissue\b/, /wipes/],
  ['paper-towels', /\bpaper towels\b|\btowels\b.*\bpaper\b|\b(bounty|brawny)\b/, /napkin|napkins|holder/],
  ['laundry', /\blaundry (detergent|soap)\b|\bdetergent\b.*\blaundry\b|\btide\b|\bgain\b.*\b(liquid|detergent|oz)\b/, /pods?|sheets|dryer|stain|pen|powdered|flings/],
  ['dish-soap', /\bdish (soap|liquid|detergent)\b|\bdawn\b/, /pods?|hand|dishwasher|spray|wipes/],
  ['trash-bags', /\b(trash|garbage|kitchen) (bags|liners)\b|\b(hefty|glad)\b.*\bbags\b/, /sandwich|freezer|ziploc|lawn/],
  ['shampoo', /\bshampoo\b/, /dry|dog|pet|carpet|baby/],
  ['toothpaste', /\btoothpaste\b|\b(crest|colgate|sensodyne)\b/, /brush|toothbrush|floss|mouthwash|rinse|strips|whitestrips/],
];
const KNOWN = RULES.map(([id, yes, no]): [Staple, RegExp, RegExp | undefined] => [STAPLE.get(id)!, yes, no]);
const MADE_OF = new RegExp(`\\b(${MIXED})\\b`);
/** Items whose own name has one of those words in it. */
const MAY_MIX = new Set(['pasta-sauce', 'soup-chicken', 'mac-cheese', 'ice-cream', 'pizza-frozen', 'dog-food', 'cat-food', 'cookies', 'hot-dogs', 'buns', 'salsa', 'bread-white']);

export function stapleFor(name: string): Staple | null {
  const text = longForm(name);
  for (const [s, yes, no] of KNOWN) {
    if (!yes.test(text) || no?.test(text)) continue;
    if (!MAY_MIX.has(s.id) && MADE_OF.test(text)) continue;
    // Thirty of something that is sold by weight are bars or cups of it.
    if (s.dim === 'wt' && s.id !== 'butter' && /\b\d\d\s?ct?\b/.test(text)) continue;
    return s;
  }
  return null;
}

/** The size in a printed name, in the item's own measure, or null when it isn't there or can't be meant. */
export function sizeIn(name: string, s: Staple): number | null {
  // "160Z" is 16 oz with its O read as a zero, or else 160. Only one of them may be a size this comes in.
  if (/\d0z\b/i.test(name)) {
    const both = [name.replace(/(\d)0z\b/gi, '$1 oz'), name.replace(/(\d)0z\b/gi, '$10 oz')].map((n) => sizeIn(n, s)).filter((a) => a !== null);
    const usual = both.filter((a) => s.sizes.includes(a));
    return usual.length === 1 ? usual[0]! : both.length === 1 ? both[0]! : null;
  }
  const text = ` ${name.toLowerCase()} `
    .replace(/\b[il](?=(?:lb|gal|pk|doz|dz)\b)/g, '1')
    .replace(/\bs(?=(?:lb|oz)\b)/g, '5')
    // 80/20 is how lean the beef is.
    .replace(/\b[789]\d\s?\/\s?\d{1,2}\b/g, ' ')
    .replace(/\b(\d+)\s?%/g, ' ')
    .replace(/\bhalf ?(&|and|n|\/|')? ?half\b|\bh&h\b/g, ' ')
    // 4/1LB is four of one pound, 12/12OZ twelve cans.
    .replace(/\b(\d{1,2})\s?\/\s?(\d+(?:\.\d+)?)\s?(lb|oz|z|ct|gal|fz|floz|l|pk)\b/g, (all, n: string, each: string, unit: string) => (all.startsWith('1/2') || all.startsWith('1/4') ? all : ` ${Number(n) * Number(each)}${unit} `))
    .replace(/(\d)\s?z\b/g, '$1 oz')
    .replace(/(\d)\s?(?:dz|doz)\b/g, '$1 dozen')
    .replace(/\bdz\b|\bdoz\b/g, (m, at: number, all: string) => (/\d\s?$/.test(all.slice(0, at)) ? m : '1 dozen'))
    .replace(/\b(?:hg|hgal|h gal|hf gal|half gal|1\/2 ?g)\b/g, '1/2 gal')
    .replace(/(?<!\d\s?)\b(qt|pt)\b/g, '1 $1')
    .replace(/(\d)\s?g\b(?!al)/g, s.dim === 'vol' ? '$1 gal' : '$1 g')
    .replace(/(\d)\s?#/g, '$1 lb')
    .replace(/(\d)\s?c\b/g, '$1 ct');
  const size = readSize(text);
  if (!size) {
    // "KS LG EGGS 24": the last number, when it is one that this is sold in.
    const last = s.dim === 'ct' ? Number(/\b(\d{1,3})\s*$/.exec(text)?.[1]) : NaN;
    return last > 3 && s.sizes.includes(last) ? last : null;
  }
  let amount = toDim(s, size);
  if (amount === null) return null;
  // "12PK 12OZ": the cans of a case, all together.
  const pack = /\b(\d{1,2})\s?(?:pk|pack)\b/.exec(text);
  if (pack && size.dim !== 'ct' && s.dim !== 'ct' && amount < Math.min(...s.sizes) * 0.7) amount *= Number(pack[1]);
  // 2 liters are 67.6 fluid ounces, however they were rounded.
  amount = s.sizes.find((x) => Math.abs(x - amount!) / x < 0.012) ?? amount;
  return amount >= Math.min(...s.sizes) * 0.25 && amount <= Math.max(...s.sizes) * 4 ? amount : null;
}

/** The printed name as a person would read it: "16OZ", where the reader saw a zero. */
export const asPrinted = (name: string) => name.replace(/(\d)0Z\b/gi, '$1OZ');

/** "SR CRM ONION" as "Sr crm onion": easier on the eyes, and still what the receipt says. */
export const tidyName = (name: string) => {
  const t = asPrinted(name).toLowerCase().trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** What to remember an answer under: the chain's own number for the thing, or else its printed name. */
export const nameKey = (chain: string, code: string, name: string) => `${chain.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20)}|${code || name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}`;
