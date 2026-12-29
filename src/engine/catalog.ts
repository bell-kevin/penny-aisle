import type { Dim, Per } from './units.ts';

/**
 * The everyday items, the way a gas site has Regular, Mid and Premium: a short,
 * fixed list that means the same thing at every store. Prices attach to these.
 */
export interface Staple {
  id: string;
  name: string;
  group: Group;
  icon: string;
  dim: Dim;
  per: Per;
  /** Sizes offered as chips, in base units. The first is the usual one. */
  sizes: number[];
  /** Usually priced by weight at the register, so any amount can be bought. */
  loose?: boolean;
  /** Other words people type. */
  words?: string;
  /** Food average price series from the US Bureau of Labor Statistics, and the base units it is for. */
  bls?: [code: string, amount: number];
  /** How barcoded products are recognized as this item (see match.ts). */
  tags?: string;
  yes?: RegExp;
  no?: RegExp;
}

export const GROUPS = ['Dairy and eggs', 'Produce', 'Meat and fish', 'Bread', 'Pantry', 'Breakfast', 'Snacks', 'Drinks', 'Frozen', 'Baby', 'Household'] as const;
export type Group = (typeof GROUPS)[number];

const GAL = 128;
const HALF = 64;

export const STAPLES: Staple[] = [
  { id: 'eggs', name: 'Eggs, large', group: 'Dairy and eggs', icon: 'egg', dim: 'ct', per: 'dozen', sizes: [12, 18, 24, 60], words: 'egg dozen', bls: ['708111', 12], tags: 'chicken-eggs eggs large-eggs fresh-eggs', yes: /egg/i, no: /noodle|white|liquid|roll|salad|bite|plant|quail|duck|chocolate|candy|substitute|beater|just egg|patt/i },
  { id: 'milk-whole', name: 'Milk, whole', group: 'Dairy and eggs', icon: 'glass-of-milk', dim: 'vol', per: 'gal', sizes: [GAL, HALF, 32], words: 'vitamin d', bls: ['709112', GAL], tags: 'whole-milks milks', yes: /whole|vitamin d/i, no: /choc|goat|lactose|lactaid|powder|dry|evap|condens|butter|flav|straw|coconut|kefir|shake|organic|a2|yog/i },
  { id: 'milk-2', name: 'Milk, 2%', group: 'Dairy and eggs', icon: 'glass-of-milk', dim: 'vol', per: 'gal', sizes: [GAL, HALF, 32], words: 'two percent reduced fat', bls: ['FJ1101', GAL], tags: 'semi-skimmed-milks milks', yes: /2 ?%|reduced/i, no: /choc|goat|lactose|lactaid|powder|dry|evap|condens|butter|flav|straw|kefir|shake|organic|a2/i },
  { id: 'milk-1', name: 'Milk, 1% or skim', group: 'Dairy and eggs', icon: 'glass-of-milk', dim: 'vol', per: 'gal', sizes: [GAL, HALF, 32], words: 'low fat nonfat fat free skim one percent', bls: ['FJ1101', GAL], tags: 'skimmed-milks milks', yes: /1 ?%|low ?fat|skim|non ?fat|fat free/i, no: /choc|goat|lactose|lactaid|powder|dry|evap|condens|butter|flav|straw|kefir|shake|organic|a2/i },
  { id: 'milk-organic', name: 'Milk, organic', group: 'Dairy and eggs', icon: 'glass-of-milk', dim: 'vol', per: 'gal', sizes: [HALF, GAL], tags: 'milks whole-milks', yes: /organic/i, no: /choc|goat|powder|dry|evap|condens|butter|kefir|shake|yog/i },
  { id: 'milk-oat', name: 'Oat milk', group: 'Dairy and eggs', icon: 'beverage-box', dim: 'vol', per: 'qt', sizes: [HALF, 32], words: 'plant dairy free', tags: 'oat-based-drinks', yes: /oat/i, no: /creamer|choc|barista|ice/i },
  { id: 'milk-almond', name: 'Almond milk', group: 'Dairy and eggs', icon: 'beverage-box', dim: 'vol', per: 'qt', sizes: [HALF, 32], words: 'plant dairy free', tags: 'almond-based-drinks', yes: /almond/i, no: /creamer|choc|ice/i },
  { id: 'butter', name: 'Butter, sticks', group: 'Dairy and eggs', icon: 'butter', dim: 'wt', per: 'lb', sizes: [16, 8, 64], words: 'salted unsalted', bls: ['FS1101', 16], tags: 'butters', yes: /butter/i, no: /whipped|spreadable|tub|light|cultured|peanut|almond|spread|vegan|plant|garlic|cookie|ghee|apple|milk$|cashew|olive/i },
  { id: 'cheddar', name: 'Cheddar cheese', group: 'Dairy and eggs', icon: 'cheese-wedge', dim: 'wt', per: 'lb', sizes: [8, 16, 32], words: 'block shredded', bls: ['710212', 16], tags: 'cheeses cheddar-cheese cow-cheeses', yes: /cheddar/i, no: /cracker|sauce|snack|popcorn|vegan|soup|curd|crisp/i },
  { id: 'mozzarella', name: 'Mozzarella', group: 'Dairy and eggs', icon: 'cheese-wedge', dim: 'wt', per: 'lb', sizes: [8, 16, 32], words: 'shredded pizza cheese', tags: 'mozzarella cheeses', yes: /mozz/i, no: /stick|vegan|marinara|pizza/i },
  { id: 'cheese-slices', name: 'American cheese slices', group: 'Dairy and eggs', icon: 'cheese-wedge', dim: 'wt', per: 'lb', sizes: [12, 16, 24], words: 'singles sandwich', bls: ['710211', 16], tags: 'cheeses processed-cheeses', yes: /american|singles/i, no: /vegan/i },
  { id: 'cream-cheese', name: 'Cream cheese', group: 'Dairy and eggs', icon: 'cheese-wedge', dim: 'wt', per: 'oz', sizes: [8, 16], tags: 'cream-cheeses cheeses', yes: /cream cheese/i, no: /vegan|dip|frosting|bagel/i },
  { id: 'sour-cream', name: 'Sour cream', group: 'Dairy and eggs', icon: 'bowl-with-spoon', dim: 'wt', per: 'oz', sizes: [16, 8, 24], tags: 'sour-creams creams', yes: /sour cream/i, no: /chip|onion|dip|vegan/i },
  { id: 'yogurt', name: 'Yogurt, big tub', group: 'Dairy and eggs', icon: 'bowl-with-spoon', dim: 'wt', per: 'oz', sizes: [32, 24], words: 'plain greek', bls: ['FJ4101', 8], tags: 'yogurts greek-style-yogurts plain-yogurts', yes: /yog/i, no: /drink|covered|almond|coconut|oat|vegan|soy/i },
  { id: 'half-and-half', name: 'Half and half', group: 'Dairy and eggs', icon: 'glass-of-milk', dim: 'vol', per: 'qt', sizes: [32, 16], words: 'cream coffee', tags: 'creams milks creamer', yes: /half ?(&|and|n) ?half/i },

  { id: 'bananas', name: 'Bananas', group: 'Produce', icon: 'banana', dim: 'wt', per: 'lb', sizes: [32, 16, 48], loose: true, words: 'fruit', bls: ['711211', 16], tags: 'bananas' },
  { id: 'apples', name: 'Apples', group: 'Produce', icon: 'red-apple', dim: 'wt', per: 'lb', sizes: [48, 16, 80], loose: true, words: 'gala fuji honeycrisp granny smith fruit', yes: /apple|gala|fuji|honeycrisp|smith|pink lady/i, tags: 'apples gala-apples fuji-apples granny-smith-apples honeycrisp-apples', no: /slice|pine|juice|sauce|pie|dried|cider/i },
  { id: 'oranges', name: 'Oranges', group: 'Produce', icon: 'tangerine', dim: 'wt', per: 'lb', sizes: [48, 16, 64], loose: true, words: 'navel mandarins clementines fruit', bls: ['711311', 16], tags: 'oranges navel-oranges', no: /juice/i },
  { id: 'strawberries', name: 'Strawberries', group: 'Produce', icon: 'strawberry', dim: 'wt', per: 'lb', sizes: [16, 32], words: 'berries fruit', bls: ['711415', 12], tags: 'strawberries', yes: /strawberr/i, no: /frozen|dried|jam|chocolate|yog|covered|preserve|spread|crisp/i },
  { id: 'blueberries', name: 'Blueberries', group: 'Produce', icon: 'blueberries', dim: 'wt', per: 'oz', sizes: [6, 11, 18], words: 'berries fruit', tags: 'blueberries', yes: /blueberr/i, no: /frozen|dried|jam|chocolate|yog|covered|preserve|spread|muffin/i },
  { id: 'grapes', name: 'Grapes', group: 'Produce', icon: 'grapes', dim: 'wt', per: 'lb', sizes: [32, 16], loose: true, words: 'seedless fruit', bls: ['711417', 16], tags: 'grapes green-grapes seedless-grapes', no: /juice|leaves|jelly/i },
  { id: 'lemons', name: 'Lemons', group: 'Produce', icon: 'lemon', dim: 'ct', per: 'each', sizes: [1, 4, 6], tags: 'lemons', no: /juice/i },
  { id: 'limes', name: 'Limes', group: 'Produce', icon: 'lime', dim: 'ct', per: 'each', sizes: [1, 4, 6], tags: 'limes', no: /juice/i },
  { id: 'avocados', name: 'Avocados', group: 'Produce', icon: 'avocado', dim: 'ct', per: 'each', sizes: [1, 4, 6], words: 'guacamole hass', tags: 'avocados', no: /oil|guac|mash|spread/i },
  { id: 'potatoes', name: 'Potatoes', group: 'Produce', icon: 'potato', dim: 'wt', per: 'lb', sizes: [80, 160, 16], words: 'russet bag', bls: ['712112', 16], tags: 'potatoes russet-potatoes red-potatoes', yes: /potato/i, no: /shred|hash|diced|roast|gratin|scallop|season|simply|sweet|chip|fries|mash|frozen|salad|crisp|instant|starch|bread|gnocchi/i },
  { id: 'sweet-potatoes', name: 'Sweet potatoes', group: 'Produce', icon: 'roasted-sweet-potato', dim: 'wt', per: 'lb', sizes: [16, 48], loose: true, words: 'yams', tags: 'sweet-potatoes', yes: /sweet|yam/i, no: /chip|fries|frozen/i },
  { id: 'onions', name: 'Onions, yellow', group: 'Produce', icon: 'onion', dim: 'wt', per: 'lb', sizes: [48, 16, 80], loose: true, tags: 'yellow-onions onions white-onions', no: /kit|chopped|ring|powder|fried|dip|soup|crisp/i },
  { id: 'garlic', name: 'Garlic', group: 'Produce', icon: 'garlic', dim: 'ct', per: 'each', sizes: [1, 3], words: 'head bulb', tags: 'garlic', no: /powder|minced|sauce|salt|bread/i },
  { id: 'tomatoes', name: 'Tomatoes', group: 'Produce', icon: 'tomato', dim: 'wt', per: 'lb', sizes: [16, 32], loose: true, words: 'roma vine', bls: ['712311', 16], tags: 'tomatoes', no: /starter|marzano|cento|tomate|can|sauce|paste|sun|dice|crush|puree|ketchup|soup|stew|peel|salsa|juice|dried|whole|organic/i },
  { id: 'carrots', name: 'Carrots', group: 'Produce', icon: 'carrot', dim: 'wt', per: 'lb', sizes: [16, 32, 80], words: 'baby', tags: 'carrots', yes: /carrot/i, no: /juice|cake|can|frozen|pea/i },
  { id: 'lettuce', name: 'Lettuce, a head', group: 'Produce', icon: 'leafy-green', dim: 'ct', per: 'each', sizes: [1, 3], words: 'iceberg romaine salad', tags: 'lettuces romaine-lettuces' },
  { id: 'broccoli', name: 'Broccoli', group: 'Produce', icon: 'broccoli', dim: 'wt', per: 'lb', sizes: [16, 32], loose: true, words: 'crowns', bls: ['712412', 16], tags: 'broccoli', no: /floret|cuts|frozen|cheddar|cheese|soup|rice/i },
  { id: 'peppers', name: 'Bell peppers', group: 'Produce', icon: 'bell-pepper', dim: 'ct', per: 'each', sizes: [1, 3], words: 'green red', tags: 'bell-peppers sweet-peppers', no: /roast|jar|frozen/i },
  { id: 'cucumbers', name: 'Cucumbers', group: 'Produce', icon: 'cucumber', dim: 'ct', per: 'each', sizes: [1, 3], tags: 'cucumbers', no: /pickle/i },
  { id: 'mushrooms', name: 'Mushrooms', group: 'Produce', icon: 'brown-mushroom', dim: 'wt', per: 'oz', sizes: [8, 16], words: 'white baby bella', tags: 'mushrooms', yes: /mushroom/i, no: /can|soup|dried|jerky|sauce|pieces|coffee|ravioli|powder|crisp/i },

  { id: 'ground-beef', name: 'Ground beef', group: 'Meat and fish', icon: 'cut-of-meat', dim: 'wt', per: 'lb', sizes: [16, 48, 80], loose: true, words: 'hamburger chuck 80/20', bls: ['703112', 16], tags: 'ground-beef beef-and-its-products beef ground-meat-preparations', yes: /ground (beef|chuck)|beef.*(80|85|73)/i, no: /plant|patt|taco|jerky/i },
  { id: 'ground-beef-lean', name: 'Ground beef, lean', group: 'Meat and fish', icon: 'cut-of-meat', dim: 'wt', per: 'lb', sizes: [16, 48], loose: true, words: 'hamburger 90/10 93/7', bls: ['703113', 16], tags: 'ground-beef beef-and-its-products beef', yes: /(ground beef|beef).*(9\d|lean)|(9\d|lean).*(ground beef)/i, no: /plant|patt|jerky/i },
  { id: 'chicken-breast', name: 'Chicken breast, boneless', group: 'Meat and fish', icon: 'poultry-leg', dim: 'wt', per: 'lb', sizes: [32, 16, 80], loose: true, bls: ['FF1101', 16], tags: 'chicken-breasts chickens chicken-and-its-products', yes: /breast/i, no: /bites|patt|bread|can|deli|lunch|nugget|strip|grill|sliced|smoked|roast|cooked|chunk|tender|stuffed|season/i },
  { id: 'chicken-thighs', name: 'Chicken thighs', group: 'Meat and fish', icon: 'poultry-leg', dim: 'wt', per: 'lb', sizes: [32, 16, 80], loose: true, tags: 'chicken-thighs chickens', yes: /thigh/i, no: /bread|cooked|grill|jerky/i },
  { id: 'chicken-whole', name: 'Whole chicken', group: 'Meat and fish', icon: 'poultry-leg', dim: 'wt', per: 'lb', sizes: [80, 16], loose: true, bls: ['706111', 16], tags: 'whole-chickens', no: /rotisserie|cooked|can/i },
  { id: 'pork-chops', name: 'Pork chops', group: 'Meat and fish', icon: 'cut-of-meat', dim: 'wt', per: 'lb', sizes: [16, 32], loose: true, bls: ['FD3101', 16], tags: 'pork-chops', yes: /pork|chop/i },
  { id: 'bacon', name: 'Bacon', group: 'Meat and fish', icon: 'bacon', dim: 'wt', per: 'lb', sizes: [16, 12, 48], bls: ['704111', 16], tags: 'bacon bacons pork-bacon sliced-bacon prepared-meats meats', yes: /bacon/i, no: /sausage|chicken|turkey|bit|vegan|plant|beef|ranch|jerky|cooked|canadian|crumble|cheese/i },
  { id: 'hot-dogs', name: 'Hot dogs', group: 'Meat and fish', icon: 'hot-dog', dim: 'wt', per: 'lb', sizes: [16, 12, 48], words: 'franks frankfurters wieners', bls: ['705111', 16], tags: 'hot-dogs frankfurter-sausages sausages', yes: /frank|hot dog|wiener/i, no: /bun|vegan|plant|corn dog/i },
  { id: 'deli-turkey', name: 'Turkey lunch meat', group: 'Meat and fish', icon: 'sandwich', dim: 'wt', per: 'lb', sizes: [16, 9, 32], words: 'deli sliced sandwich', tags: 'turkey-and-its-products sliced-turkeys prepared-meats', yes: /turkey/i, no: /bacon|jerky|ground|burger|sausage|whole|frozen|broth|stick|pepperoni/i },
  { id: 'tuna', name: 'Tuna, canned', group: 'Meat and fish', icon: 'canned-food', dim: 'wt', per: 'oz', sizes: [5, 20, 60], words: 'fish chunk light albacore', tags: 'canned-tunas tunas', yes: /tuna/i, no: /salad|kit|cat|lunch/i },
  { id: 'salmon', name: 'Salmon fillets', group: 'Meat and fish', icon: 'fish', dim: 'wt', per: 'lb', sizes: [16, 32], loose: true, words: 'fish seafood', tags: 'salmons salmon-fillets', yes: /salmon/i, no: /&|lemon|honey|blacken|butter|teriyaki|can|smoked|burger|jerky|cat|pouch|pink|lox/i },
  { id: 'shrimp', name: 'Shrimp, frozen', group: 'Meat and fish', icon: 'shrimp', dim: 'wt', per: 'lb', sizes: [16, 32], words: 'seafood', tags: 'shrimps shrimp prawns', yes: /shrimp/i, no: /popcorn|bread|chip|ramen|noodle|scampi|cocktail|dumpling|tempura|cracker/i },

  { id: 'bread-white', name: 'Bread, white', group: 'Bread', icon: 'bread', dim: 'wt', per: 'oz', sizes: [20, 16, 24], words: 'loaf sandwich toast', bls: ['702111', 16], tags: 'white-breads sliced-breads breads', yes: /white|sandwich bread|texas/i, no: /tortilla|flat|pita|naan|bagel|english|wheat|whole|gluten|keto|bun|roll|crumb/i },
  { id: 'bread-wheat', name: 'Bread, whole wheat', group: 'Bread', icon: 'bread', dim: 'wt', per: 'oz', sizes: [20, 24, 16], words: 'loaf sandwich toast', bls: ['702212', 16], tags: 'wholemeal-breads wheat-breads sliced-breads breads', yes: /wheat|whole ?grain/i, no: /gluten|white|keto|bun|roll|crumb|pita|tortilla|crouton/i },
  { id: 'tortillas-flour', name: 'Tortillas, flour', group: 'Bread', icon: 'flatbread', dim: 'ct', per: 'each', sizes: [10, 20, 8], words: 'wraps burrito', tags: 'wheat-tortillas tortillas flatbreads', yes: /flour|burrito/i, no: /corn|chip|keto|carb/i },
  { id: 'tortillas-corn', name: 'Tortillas, corn', group: 'Bread', icon: 'taco', dim: 'ct', per: 'each', sizes: [30, 80, 12], words: 'taco', tags: 'corn-tortillas tortillas flatbreads', yes: /corn/i, no: /chip|flour/i },
  { id: 'buns', name: 'Hamburger or hot dog buns', group: 'Bread', icon: 'bread', dim: 'ct', per: 'each', sizes: [8, 12, 16], words: 'rolls', tags: 'hamburger-buns hot-dog-buns buns', yes: /bun/i },
  { id: 'bagels', name: 'Bagels', group: 'Bread', icon: 'bagel', dim: 'ct', per: 'each', sizes: [6, 12], tags: 'bagel-breads bagels', yes: /bagel/i, no: /chip|thin|mini|season/i },

  { id: 'rice', name: 'Rice, white', group: 'Pantry', icon: 'cooked-rice', dim: 'wt', per: 'lb', sizes: [32, 80, 160, 320], words: 'long grain jasmine', bls: ['701312', 16], tags: 'long-grain-rices rices white-rices', yes: /rice/i, no: /brown|wild|cauli|vinegar|cake|krisp|puffed|mix|pilaf|fried|microwave|ready|minute|instant|flour|noodle|season|risotto|spanish|yellow|paper|roni|cracker|sushi|arborio|basmati/i },
  { id: 'pasta', name: 'Pasta or spaghetti', group: 'Pantry', icon: 'spaghetti', dim: 'wt', per: 'lb', sizes: [16, 32], words: 'noodles macaroni penne', bls: ['701322', 16], tags: 'spaghetti durum-wheat-spaghetti pastas penne macaroni dry-pastas cereal-pastas', yes: /spaghetti|penne|macaroni|rigatoni|rotini|linguin|fusilli|fettuc|pasta|elbow|shell|angel/i, no: /meatball|sauce|cheese|gluten|chickpea|lentil|ravioli|tortellini|dinner|canned|soup|sala|kelp|protein|kit|filled|meal|palm|frozen|marinara|alfredo|mix|whole|egg|organic/i },
  { id: 'pasta-sauce', name: 'Pasta sauce', group: 'Pantry', icon: 'canned-food', dim: 'wt', per: 'oz', sizes: [24, 45], words: 'marinara spaghetti tomato', tags: 'pasta-sauces tomato-sauces', yes: /marinara|pasta sauce|tomato (&|and) basil|traditional|spaghetti sauce/i, no: /pizza|alfredo|pesto/i },
  { id: 'mac-cheese', name: 'Mac and cheese, box', group: 'Pantry', icon: 'cheese-wedge', dim: 'wt', per: 'oz', sizes: [7.25], words: 'macaroni kraft dinner', tags: 'macaroni-and-cheese', yes: /mac/i, no: /sauce mix|frozen|cup|bowl|bites|organic|gluten|protein/i },
  { id: 'flour', name: 'Flour, all purpose', group: 'Pantry', icon: 'sheaf-of-rice', dim: 'wt', per: 'lb', sizes: [80, 160], words: 'baking white', bls: ['701111', 16], tags: 'flours wheat-flours', yes: /all[- ]?purpose/i, no: /gluten|almond|coconut/i },
  { id: 'sugar', name: 'Sugar, white', group: 'Pantry', icon: 'salt', dim: 'wt', per: 'lb', sizes: [64, 160], words: 'granulated baking', bls: ['715211', 16], tags: 'sugars white-sugars granulated-sugars', yes: /granulated|white|pure cane|sugar/i, no: /brown|powder|confection|coconut|monk|free|raw|organic|cube|packet|turbinado|substitute|vanilla|cookie|demerara|maple/i },
  { id: 'oil', name: 'Vegetable or canola oil', group: 'Pantry', icon: 'amphora', dim: 'vol', per: 'floz', sizes: [48, 128, 40], words: 'cooking', tags: 'vegetable-oils rapeseed-oils canola-oils', yes: /canola|vegetable oil/i, no: /spray|olive|avocado|mayo/i },
  { id: 'olive-oil', name: 'Olive oil', group: 'Pantry', icon: 'olive', dim: 'vol', per: 'floz', sizes: [16.9, 33.8, 25.4], words: 'extra virgin', tags: 'olive-oils extra-virgin-olive-oils virgin-olive-oils', yes: /olive/i, no: /spray|mayo|blend/i },
  { id: 'peanut-butter', name: 'Peanut butter', group: 'Pantry', icon: 'peanuts', dim: 'wt', per: 'oz', sizes: [16, 40, 28], words: 'creamy crunchy spread', tags: 'peanut-butters', yes: /peanut/i, no: /powder|cup|cookie|bar|pretzel|jelly|chocolate|almond/i },
  { id: 'jelly', name: 'Jelly or jam', group: 'Pantry', icon: 'jar', dim: 'wt', per: 'oz', sizes: [20, 18, 30], words: 'grape strawberry preserves', tags: 'jams jellies grape-jellies strawberry-jams fruit-jams', yes: /jelly|jam|preserve/i, no: /pepper|bean|candy/i },
  { id: 'beans-canned', name: 'Beans, canned', group: 'Pantry', icon: 'beans', dim: 'wt', per: 'oz', sizes: [15, 60, 120], words: 'black pinto kidney', tags: 'canned-common-beans canned-legumes black-beans kidney-beans pinto-beans', yes: /black|pinto|kidney|bean/i, no: /grillin|refried|baked|green|dry|dried|chili|soup|garbanzo|chickpea|coffee|organic/i },
  { id: 'beans-dry', name: 'Beans, dry', group: 'Pantry', icon: 'beans', dim: 'wt', per: 'lb', sizes: [16, 32, 64], words: 'pinto black', bls: ['714233', 16], tags: 'dried-beans dried-legumes dry-beans', yes: /bean/i },
  { id: 'tomatoes-canned', name: 'Tomatoes, canned', group: 'Pantry', icon: 'canned-food', dim: 'wt', per: 'oz', sizes: [14.5, 28], words: 'diced crushed', tags: 'canned-tomatoes canned-tomato-products peeled-tomatoes', yes: /tomato/i, no: /soup|paste|sauce|ketchup|chil/i },
  { id: 'corn-canned', name: 'Corn, canned', group: 'Pantry', icon: 'ear-of-corn', dim: 'wt', per: 'oz', sizes: [15.25, 15], words: 'sweet kernel', bls: ['714221', 16], tags: 'canned-corn canned-sweet-corn canned-vegetables', yes: /corn/i, no: /baby|cream|beef|hominy/i },
  { id: 'soup-chicken', name: 'Chicken noodle soup, can', group: 'Pantry', icon: 'steaming-bowl', dim: 'wt', per: 'oz', sizes: [10.75, 18.6], words: 'campbells', tags: 'canned-soups chicken-soups soups', yes: /chicken noodle/i, no: /ramen|dry|mix|cup/i },
  { id: 'broth', name: 'Chicken broth', group: 'Pantry', icon: 'pot-of-food', dim: 'vol', per: 'floz', sizes: [32, 14.5], words: 'stock', tags: 'broths chicken-broths', yes: /chicken/i, no: /bone|cube|bouillon|base|powder/i },
  { id: 'ramen', name: 'Instant ramen', group: 'Pantry', icon: 'steaming-bowl', dim: 'wt', per: 'oz', sizes: [3, 36], words: 'noodles top maruchan', tags: 'instant-noodles instant-noodle-soups ramen', yes: /ramen|noodle/i, no: /cup|bowl|rice noodle/i },
  { id: 'ketchup', name: 'Ketchup', group: 'Pantry', icon: 'tomato', dim: 'wt', per: 'oz', sizes: [20, 32, 38, 64], words: 'catsup condiment', tags: 'ketchup tomato-ketchup', yes: /ketchup/i, no: /sugar|organic|spicy|curry|mush|banana/i },
  { id: 'mayo', name: 'Mayonnaise', group: 'Pantry', icon: 'jar', dim: 'vol', per: 'floz', sizes: [30, 15], words: 'mayo condiment', tags: 'mayonnaises', yes: /mayo/i, no: /vegan|avocado|chipotle|spicy|kewpie|garlic|olive|sriracha|light|plant/i },
  { id: 'salsa', name: 'Salsa', group: 'Pantry', icon: 'hot-pepper', dim: 'wt', per: 'oz', sizes: [16, 24], words: 'dip', tags: 'salsas mexican-sauces sauces dips', yes: /salsa/i, no: /con queso|chip|macha/i },
  { id: 'salt', name: 'Salt', group: 'Pantry', icon: 'salt', dim: 'wt', per: 'oz', sizes: [26], words: 'table iodized', tags: 'salts table-salts', yes: /iodized|table salt/i, no: /garlic|onion|celery|himalay|pink/i },
  { id: 'honey', name: 'Honey', group: 'Pantry', icon: 'honey-pot', dim: 'wt', per: 'oz', sizes: [12, 24, 32], tags: 'honeys', yes: /honey/i, no: /comb|manuka|hot|mustard|creamed|straw|butter/i },

  { id: 'cereal', name: 'Cereal, a big box', group: 'Breakfast', icon: 'bowl-with-spoon', dim: 'wt', per: 'oz', sizes: [18, 12, 24], words: 'cheerios corn flakes', tags: 'breakfast-cereals extruded-cereals cereal-flakes', no: /oatmeal|granola|bar|oats|hot|grits|instant|muesli|cup|treat|porridge/i },
  { id: 'oats', name: 'Oatmeal, rolled oats', group: 'Breakfast', icon: 'bowl-with-spoon', dim: 'wt', per: 'oz', sizes: [42, 18], words: 'quaker old fashioned quick', tags: 'rolled-oats oat-flakes rolled-flakes', yes: /oat/i, no: /instant|packet|cookie|bar|steel|cup|overnight|milk|gluten/i },
  { id: 'pancake-mix', name: 'Pancake mix', group: 'Breakfast', icon: 'pancakes', dim: 'wt', per: 'oz', sizes: [32, 20], words: 'waffle', tags: 'pancake-mixes baking-mixes', yes: /pancake/i, no: /gluten|frozen|cup/i },
  { id: 'syrup', name: 'Pancake syrup', group: 'Breakfast', icon: 'honey-pot', dim: 'vol', per: 'floz', sizes: [24, 12], words: 'maple', tags: 'syrups pancake-syrups flavoured-syrups', yes: /pancake|original syrup|butter/i, no: /pure|free|coffee|chocolate/i },

  { id: 'chips', name: 'Potato chips', group: 'Snacks', icon: 'french-fries', dim: 'wt', per: 'oz', sizes: [8, 13, 16], words: 'lays', bls: ['718311', 16], tags: 'potato-crisps crisps salty-snacks-made-from-potato', yes: /potato chip|potato crisp|lay|ruffle|chips/i, no: /tortilla|corn|veggie|plantain|sweet potato|apple|pita|banana|shrimp|cassava/i },
  { id: 'tortilla-chips', name: 'Tortilla chips', group: 'Snacks', icon: 'taco', dim: 'wt', per: 'oz', sizes: [11, 13, 30], words: 'corn nachos', tags: 'corn-chips tortilla-chips', yes: /tortilla|corn chip|restaurant|blue corn/i, no: /salsa|soup/i },
  { id: 'crackers', name: 'Saltine crackers', group: 'Snacks', icon: 'rice-cracker', dim: 'wt', per: 'oz', sizes: [16], words: 'saltines', tags: 'crackers saltine-crackers crackers-appetizers', yes: /saltine|soda cracker|premium/i },
  { id: 'cookies', name: 'Cookies, a package', group: 'Snacks', icon: 'cookie', dim: 'wt', per: 'oz', sizes: [13, 18], words: 'chocolate chip oreo', bls: ['702421', 16], tags: 'chocolate-chip-cookies', yes: /chip/i, no: /dough|bar|mix|vegan|gluten|keto|protein|cereal/i },
  { id: 'granola-bars', name: 'Granola bars, a box', group: 'Snacks', icon: 'chocolate-bar', dim: 'ct', per: 'each', sizes: [6, 12], words: 'chewy lunch' },
  { id: 'popcorn', name: 'Microwave popcorn', group: 'Snacks', icon: 'popcorn', dim: 'ct', per: 'each', sizes: [6, 12, 3], words: 'bags' },
  { id: 'peanuts', name: 'Peanuts', group: 'Snacks', icon: 'peanuts', dim: 'wt', per: 'oz', sizes: [16, 35], words: 'nuts roasted', tags: 'peanuts roasted-peanuts nuts', yes: /peanut/i, no: /butter|candy|chocolate|covered|brittle|bar|m&m|cookie/i },

  { id: 'coffee', name: 'Coffee, ground', group: 'Drinks', icon: 'hot-beverage', dim: 'wt', per: 'oz', sizes: [12, 24, 30], words: 'folgers beans', bls: ['717311', 16], tags: 'ground-coffees coffees', yes: /ground|roast|blend|coffee/i, no: /instant|nescaf|taster|pod|k-?cup|creamer|cold brew|capsule|drink|latte|whole (coffee )?bean|decaf|mocha|concentrate|ready|filter/i },
  { id: 'juice-orange', name: 'Orange juice', group: 'Drinks', icon: 'cup-with-straw', dim: 'vol', per: 'floz', sizes: [52, 89, 64], words: 'oj tropicana', tags: 'orange-juices fruit-juices juices-and-nectars', yes: /orange juice|orange.*pulp|oj/i, no: /frozen|mango|carrot|pineapple|soda|drink|sparkl/i },
  { id: 'juice-apple', name: 'Apple juice', group: 'Drinks', icon: 'beverage-box', dim: 'vol', per: 'floz', sizes: [64, 96], tags: 'apple-juices fruit-juices', yes: /apple juice/i, no: /pineapple|sparkl|cran/i },
  { id: 'soda-12pk', name: 'Soda, 12-pack of cans', group: 'Drinks', icon: 'cup-with-straw', dim: 'vol', per: 'floz', sizes: [144, 288], words: 'pop coke pepsi cola', bls: ['FN1102', 144], tags: 'sodas colas carbonated-drinks', yes: /12 ?(pk|pack|x|ct|can)/i },
  { id: 'soda-2l', name: 'Soda, 2 liter', group: 'Drinks', icon: 'cup-with-straw', dim: 'vol', per: 'floz', sizes: [67.6], words: 'pop coke pepsi cola bottle', bls: ['FN1101', 67.6], tags: 'sodas colas carbonated-drinks', yes: /2 ?(l|lit)/i },
  { id: 'water-bottles', name: 'Bottled water, a case', group: 'Drinks', icon: 'potable-water', dim: 'ct', per: 'each', sizes: [24, 40, 32], words: 'pack purified' },
  { id: 'tea', name: 'Tea bags, black', group: 'Drinks', icon: 'teacup-without-handle', dim: 'ct', per: 'each', sizes: [100, 20, 48], words: 'lipton' },

  { id: 'ice-cream', name: 'Ice cream', group: 'Frozen', icon: 'ice-cream', dim: 'vol', per: 'qt', sizes: [48, 64, 56], words: 'vanilla tub', bls: ['710411', 64], tags: 'ice-cream-tubs ice-creams ice-creams-and-sorbets', no: /bar|sandwich|cone|pop|mochi|non-?dairy|vegan|sorbet|bites|topping|oat|almond|coconut/i },
  { id: 'pizza-frozen', name: 'Frozen pizza', group: 'Frozen', icon: 'pizza', dim: 'ct', per: 'each', sizes: [1, 3], words: 'pepperoni digiorno' },
  { id: 'fries', name: 'French fries, frozen', group: 'Frozen', icon: 'french-fries', dim: 'wt', per: 'lb', sizes: [32, 28], words: 'potatoes tater', tags: 'frozen-fries frozen-french-fries chips-and-fries', yes: /fries/i, no: /sweet|crisp/i },
  { id: 'veg-frozen', name: 'Frozen vegetables', group: 'Frozen', icon: 'broccoli', dim: 'wt', per: 'oz', sizes: [12, 16, 32], words: 'peas mixed corn green beans', tags: 'frozen-vegetables', yes: /pea|corn|mixed|broccoli|green bean|vegetable/i, no: /organic|rice|sauce|stir|seasoned|fried|edamame/i },
  { id: 'nuggets', name: 'Chicken nuggets', group: 'Frozen', icon: 'poultry-leg', dim: 'wt', per: 'lb', sizes: [32, 64], words: 'tenders strips kids', tags: 'chicken-nuggets breaded-chicken', yes: /nugget/i, no: /vegan|plant/i },
  { id: 'fruit-frozen', name: 'Frozen fruit', group: 'Frozen', icon: 'strawberry', dim: 'wt', per: 'oz', sizes: [48, 16], words: 'berries smoothie mango', tags: 'frozen-fruits frozen-berries', yes: /strawberr|berr|mango|fruit|cherr/i, no: /organic|chocolate|bar|pop|covered/i },

  { id: 'formula', name: 'Baby formula, powder', group: 'Baby', icon: 'baby-bottle', dim: 'wt', per: 'oz', sizes: [30, 12.4, 20], words: 'infant similac enfamil' },
  { id: 'diapers', name: 'Diapers', group: 'Baby', icon: 'baby', dim: 'ct', per: 'each', sizes: [80, 120, 160, 30], words: 'pampers huggies' },
  { id: 'wipes', name: 'Baby wipes', group: 'Baby', icon: 'baby', dim: 'ct', per: '100', sizes: [500, 200, 800], words: 'huggies' },
  { id: 'baby-food', name: 'Baby food, pouch', group: 'Baby', icon: 'baby-bottle', dim: 'ct', per: 'each', sizes: [1, 12], words: 'puree gerber' },

  { id: 'toilet-paper', name: 'Toilet paper', group: 'Household', icon: 'roll-of-paper', dim: 'ct', per: 'each', sizes: [12, 24, 30, 6], words: 'tp bath tissue rolls' },
  { id: 'paper-towels', name: 'Paper towels', group: 'Household', icon: 'roll-of-paper', dim: 'ct', per: 'each', sizes: [6, 12, 2], words: 'rolls bounty' },
  { id: 'laundry', name: 'Laundry detergent', group: 'Household', icon: 'basket', dim: 'vol', per: 'floz', sizes: [92, 150, 46], words: 'tide liquid soap' },
  { id: 'dish-soap', name: 'Dish soap', group: 'Household', icon: 'sponge', dim: 'vol', per: 'floz', sizes: [19, 38, 75], words: 'dawn' },
  { id: 'trash-bags', name: 'Trash bags', group: 'Household', icon: 'wastebasket', dim: 'ct', per: 'each', sizes: [45, 80, 120], words: 'garbage kitchen' },
  { id: 'shampoo', name: 'Shampoo', group: 'Household', icon: 'lotion-bottle', dim: 'vol', per: 'floz', sizes: [12, 28], words: 'hair' },
  { id: 'toothpaste', name: 'Toothpaste', group: 'Household', icon: 'toothbrush', dim: 'wt', per: 'oz', sizes: [5, 10], words: 'crest colgate' },
  { id: 'dog-food', name: 'Dog food, dry', group: 'Household', icon: 'dog-face', dim: 'wt', per: 'lb', sizes: [240, 480, 640], words: 'kibble pet' },
  { id: 'cat-food', name: 'Cat food, dry', group: 'Household', icon: 'cat-face', dim: 'wt', per: 'lb', sizes: [112, 256], words: 'kibble pet' },
];

/** What most carts have in them, for the first screen. The rest follow in shelf order. */
const FIRST = 'eggs milk-2 bread-white bananas chicken-breast ground-beef butter cheddar potatoes rice coffee apples bacon milk-whole pasta cereal toilet-paper'.split(' ');
export const POPULAR: string[] = [...new Set([...FIRST, ...STAPLES.map((s) => s.id)])];

export const STAPLE = new Map(STAPLES.map((s) => [s.id, s]));

/** Ready-made carts, so nobody starts from an empty page. */
export const STARTER_CARTS: { name: string; icon: string; items: [id: string, amount: number][] }[] = [
  { name: 'The basics', icon: 'shopping-cart', items: [['milk-2', 128], ['eggs', 12], ['bread-white', 20], ['butter', 16], ['bananas', 32], ['chicken-breast', 32], ['ground-beef', 16], ['rice', 32], ['pasta', 16], ['cheddar', 16], ['potatoes', 80], ['cereal', 18]] },
  { name: 'Taco night', icon: 'taco', items: [['ground-beef', 32], ['tortillas-flour', 10], ['cheddar', 16], ['tomatoes', 16], ['lettuce', 1], ['sour-cream', 16], ['salsa', 16], ['beans-canned', 15], ['avocados', 4]] },
  { name: 'Breakfast', icon: 'pancakes', items: [['eggs', 18], ['bacon', 16], ['pancake-mix', 32], ['syrup', 24], ['juice-orange', 52], ['bananas', 32], ['coffee', 24]] },
  { name: 'Lunchboxes', icon: 'sandwich', items: [['bread-wheat', 20], ['peanut-butter', 40], ['jelly', 20], ['deli-turkey', 16], ['cheese-slices', 12], ['apples', 48], ['carrots', 32], ['granola-bars', 12], ['chips', 8]] },
];
