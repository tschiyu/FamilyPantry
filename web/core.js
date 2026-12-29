const Pantry = (() => {
  const cats = ['冷凍', '冷藏', '常溫', '調味料', '日用品'];
  const art = [
    '牛',
    '鮭',
    '豬|肉片',
    '蝦',
    '花椰|青花',
    '毛豆',
    '蛋',
    '番茄|蕃茄',
    '牛奶|鮮乳|鮮奶',
    '洋蔥',
    '豆腐',
    '白飯|白米|米飯',
    '紅蘿蔔|胡蘿蔔',
    '高麗菜',
    '醬油',
    '衛生紙',
  ];
  const photo = (name) => art.findLastIndex((r) => new RegExp(r).test(name));
  const id = () =>
    crypto.randomUUID?.() ||
    'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const n = crypto.getRandomValues(new Uint8Array(1))[0] & 15;
      return (c === 'x' ? n : (n & 3) | 8).toString(16);
    });
  function date(add = 0) {
    const d = new Date();
    d.setDate(d.getDate() + add);
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0'),
    ].join('-');
  }
  const left = (x) =>
    x.expiry ? Math.round((Date.parse(x.expiry) - Date.parse(date())) / 86400000) : Infinity;
  const empty = () => ({ schema: 1, items: [], shopping: [], days: 3, log: [] });
  function item(name, cat, qty, unit, grams, days, low = 0) {
    return {
      id: id(),
      name,
      cat,
      qty,
      unit,
      grams,
      expiry: days == null ? '' : date(days),
      low,
      note: '',
      toggle: false,
    };
  }
  function demo() {
    let d = empty();
    d.items = [
      item('牛腱切塊', 0, 7, '包', 500, 28),
      item('鮭魚', 0, 3, '片', 200, 2),
      item('豬梅花火鍋肉片', 0, 2, '盒', 300, 14),
      item('阿根廷蝦仁', 0, 1, '包', 450, 21),
      item('花椰菜', 0, 1, '包', 500, 12, 1),
      item('毛豆', 0, 2, '包', 350, 16),
      item('雞蛋', 1, 8, '顆', 0, 10),
      item('番茄', 1, 3, '顆', 0, 1),
      item('鮮奶', 1, 1, '瓶', 0, 3),
      item('洋蔥', 2, 2, '顆', 0, 12),
      item('白米', 2, 1, '袋', 2000, 90),
      item('醬油', 3, 1, '瓶', 0, 120),
      item('衛生紙', 4, 2, '串', 0, null, 2),
    ];
    d.items[3].toggle = true;
    return d;
  }
  function valid(d) {
    const int = (n, max = 999999) => Number.isInteger(n) && n >= 0 && n <= max;
    const str = (s, n = 100) => typeof s === 'string' && s.length <= n;
    const common = (x) =>
      x &&
      str(x.id) &&
      /^[\da-f-]{36}$/i.test(x.id) &&
      str(x.name, 60) &&
      x.name.trim() &&
      str(x.unit, 8) &&
      x.unit.trim() &&
      int(x.qty) &&
      int(x.cat, 4);
    return (
      d?.schema === 1 &&
      int(d.days, 90) &&
      [d.items, d.shopping, d.log].every(Array.isArray) &&
      new Set([...d.items, ...d.shopping].map((x) => x?.id)).size ===
        d.items.length + d.shopping.length &&
      d.items.every(
        (x) =>
          common(x) &&
          int(x.low) &&
          int(x.grams, 9999999) &&
          ((x.packSize === undefined && x.packUnit === undefined) ||
            (int(x.packSize) &&
              x.packSize > 0 &&
              recipeUnit(x.name) === x.packUnit &&
              !!x.packUnit &&
              !x.toggle)) &&
          str(x.note, 160) &&
          typeof x.toggle === 'boolean' &&
          (!x.toggle || x.qty <= 1) &&
          str(x.expiry) &&
          (!x.expiry || (/^\d{4}-\d\d-\d\d$/.test(x.expiry) && Number.isFinite(Date.parse(x.expiry)))),
      ) &&
      d.shopping.every((x) => common(x) && x.qty > 0) &&
      d.log.every((x) => str(x, 240)) &&
      new TextEncoder().encode(JSON.stringify(d)).length < 850000
    );
  }
  function split(total, each) {
    if (![total, each].every((n) => Number.isInteger(n) && n >= 1 && n <= 999999))
      throw Error('重量請填 1 到 999999 之間的整數');
    return { bags: Math.floor(total / each), rest: total % each };
  }
  function lists(d) {
    const groups = new Map(),
      extra = d.shopping;
    for (const x of d.items) {
      let k = JSON.stringify([x.name, x.cat, x.unit, x.grams, x.toggle, x.packSize, x.packUnit]);
      if (!groups.has(k)) groups.set(k, { ...x, qty: 0 });
      let g = groups.get(k);
      g.low = Math.max(g.low, x.low);
      if (left(x) >= 0) g.qty += x.qty;
    }
    const all = [...groups.values()];
    const low = all.filter(
      (x, index) =>
        x.qty <= x.low &&
        !(
          x.cat !== 4 &&
          !x.qty &&
          !x.low &&
          all.some((y, j) => sameFood(x, y) && (y.qty > 0 || y.low > 0 || j < index))
        ) &&
        !extra.some((y) => x.cat !== 4 && y.cat !== 4 && sameFood(x, y)),
    );
    const have = d.items.filter(
      (x) => x.qty > x.low && left(x) >= 0 && ![...low, ...extra].some((y) => sameFood(x, y)),
    );
    return { low, extra, have };
  }
  function buy(d, source, qty, expiry) {
    const i = d.items.find((x) => x.id === source.id);
    if (!i) d.shopping = d.shopping.filter((x) => x.id !== source.id);
    const target =
      i ||
      d.items.find(
        (x) =>
          x.name === source.name &&
          x.cat === source.cat &&
          x.unit === source.unit &&
          !x.toggle &&
          !x.grams &&
          !x.packSize &&
          !source.grams &&
          !source.packSize &&
          x.expiry === expiry,
      );
    if (target && (!target.qty || target.expiry === expiry)) {
      target.qty = target.toggle ? 1 : target.qty + qty;
      target.expiry = expiry;
    } else {
      d.items.push({
        ...item(source.name, source.cat, qty, source.unit, source.grams || 0),
        expiry,
        toggle: !!source.toggle,
        ...(source.packSize ? { packSize: source.packSize, packUnit: source.packUnit } : {}),
      });
    }
  }
  // Base quantities are for two adults. Only matching units are selected for deduction.
  const dishes = [
    [
      '番茄炒蛋',
      12,
      '番茄:2:顆 雞蛋:3:顆',
      '番茄切塊，雞蛋打散。|熱油炒蛋，凝固後盛起。|炒軟番茄，加少許鹽，再拌入雞蛋炒熟。',
    ],
    [
      '香煎鮭魚佐花椰菜',
      20,
      '鮭魚:2:片 花椰菜:200:克',
      '花椰菜切小朵，汆燙瀝乾。|鮭魚擦乾、撒鹽，魚皮朝下煎香，再翻面煎熟。|放入花椰菜，拌入少許胡椒。',
    ],
    [
      '洋蔥豬肉片',
      18,
      '豬:200:克 洋蔥:1:顆 醬油:1:匙',
      '洋蔥切絲，肉片攤開。|洋蔥煸至透明，加入豬肉炒散。|拌入醬油及少許水，煮至肉片全熟。',
    ],
    [
      '毛豆蝦仁炒蛋',
      15,
      '毛豆:100:克 蝦:150:克 雞蛋:2:顆',
      '去殼毛豆煮熟。|蝦仁炒熟，拌入毛豆。|淋入蛋液，推炒至凝固，加鹽調味。',
    ],
    [
      '番茄燉牛肉',
      95,
      '牛:500:克 番茄:3:顆 洋蔥:1:顆',
      '牛肉切塊汆燙，洋蔥切絲。|炒香洋蔥與番茄，拌入牛肉，加水淹過食材。|煮滾轉小火燉至軟嫩，起鍋前調味。',
    ],
    [
      '洋蔥鮭魚炊飯',
      40,
      '鮭魚:1:片 洋蔥:1:顆 白米:180:克',
      '白米洗淨，放入電鍋並按平時比例加水。|鋪上洋蔥絲和去刺鮭魚，依電鍋程序煮熟。|確認魚肉熟透，撥鬆拌飯。',
    ],
    [
      '豆腐蒸蛋',
      25,
      '豆腐:1:盒 雞蛋:3:顆',
      '嫩豆腐切塊放碗底。|蛋液拌入約等量的水和少許鹽，過篩後淋上。|中小火蒸至中心凝固，趁熱享用。',
    ],
    [
      '蝦仁炒高麗菜',
      15,
      '高麗菜:250:克 蝦:150:克',
      '高麗菜洗淨撕片。|蝦仁炒香，加入高麗菜拌炒。|加少許水燜到菜軟、蝦仁熟透，以鹽調味。',
    ],
    [
      '蒜香花椰菜',
      12,
      '花椰菜:300:克 蒜:2:瓣',
      '花椰菜切小朵燙熟。|蒜末小火炒香。|加入花椰菜翻炒，以少許鹽調味。',
    ],
    [
      '家常煎蛋',
      8,
      '雞蛋:2:顆',
      '雞蛋加少許鹽打散。|平底鍋放油，倒入蛋液。|煎到兩面金黃、中心熟透，切塊盛盤。',
    ],
    [
      '番茄豆腐湯',
      20,
      '番茄:2:顆 豆腐:1:盒',
      '番茄切塊，豆腐切丁。|番茄炒出汁，加清水煮滾。|放入豆腐再煮約五分鐘，加鹽調味。',
    ],
    [
      '高麗菜炒肉片',
      18,
      '豬:200:克 高麗菜:300:克',
      '肉片切小，高麗菜剝成小片。|先將肉片炒散，再加入菜葉。|加一點水燜煮至全熟，以鹽調味。',
    ],
    ['清炒毛豆', 10, '毛豆:150:克', '去殼毛豆用水煮熟，瀝乾。|少油翻炒，撒鹽拌勻。'],
    [
      '洋蔥炒蛋',
      12,
      '洋蔥:1:顆 雞蛋:2:顆',
      '洋蔥切絲，雞蛋打勻。|小火炒軟洋蔥，倒入蛋液，拌炒至完全凝固。',
    ],
    ['香煎鮭魚', 15, '鮭魚:2:片', '鮭魚去刺，擦乾後撒少許鹽。|鍋中抹油，兩面煎香，轉小火煎至中心熟透。'],
    ['清燙花椰菜', 10, '花椰菜:200:克', '切小朵，清洗乾淨。|放入加鹽的滾水煮至熟軟，瀝乾拌少許油。'],
    [
      '高麗菜煎餅',
      18,
      '高麗菜:150:克 雞蛋:2:顆',
      '高麗菜切細絲，與蛋液及鹽拌勻。|薄鋪在油鍋中，兩面煎到中心熟透。',
    ],
    [
      '嫩煎雞胸',
      20,
      '雞胸肉:250:克',
      '雞胸切成均勻薄片，以鹽調味。|熱鍋加油，兩面煎香，加少許水加蓋燜至中心全熟。',
    ],
    [
      '玉米豆腐煲',
      18,
      '玉米粒:120:克 豆腐:1:盒',
      '豆腐切大塊，與玉米粒一起放入小鍋。|加半碗水，小火燜至熟透，起鍋前加鹽。',
    ],
    [
      '番茄蛋花湯',
      12,
      '番茄:1:顆 雞蛋:1:顆',
      '番茄切片，用少許油炒出汁。|加兩碗水煮滾，淋入蛋液煮至凝固，加鹽調味。',
    ],
    [
      '洋蔥清湯',
      18,
      '洋蔥:1:顆',
      '洋蔥切細絲，用少許油小火炒至金黃。|加兩碗水煮滾，轉小火煮至甘甜，加鹽。',
    ],
    ['蛋花清湯', 8, '雞蛋:2:顆', '兩碗水煮滾，加少許鹽。|蛋液沿鍋邊慢慢倒入，待蛋花熟透後輕拌。'],
    [
      '高麗菜肉片湯',
      18,
      '高麗菜:150:克 豬:120:克',
      '高麗菜洗淨切片，放入兩碗滾水中煮軟。|逐片放入豬肉，煮至全熟後加鹽。',
    ],
    [
      '玉米蛋花湯',
      15,
      '玉米粒:150:克 雞蛋:1:顆',
      '將玉米粒加入兩碗水中煮至熟軟。|淋入打散的蛋液，煮至全熟再加鹽。',
    ],
    [
      '花椰菜濃湯',
      20,
      '花椰菜:180:克 洋蔥:1:顆',
      '洋蔥切丁炒軟，放入花椰菜，加水蓋過食材。|煮至軟透，用壓泥器壓碎，再次煮滾後加鹽。',
    ],
    [
      '鮭魚豆腐湯',
      20,
      '鮭魚:1:片 豆腐:1:盒',
      '鮭魚去刺切塊、豆腐切丁。|鍋中加兩碗水煮滾，放入豆腐與鮭魚，煮至熟透，加鹽。',
    ],
    [
      '蒜炒空心菜',
      10,
      '空心菜:250:克 蒜:2:瓣',
      '洗淨空心菜切段，菜梗和葉分開，蒜切末。|熱油炒香蒜末，先炒梗再下葉，加鹽和一點水，翻炒至軟。',
      '蔬菜',
      'https://icook.tw/recipes/119176',
      '愛料理',
    ],
    [
      '香菇扒青江菜',
      15,
      '青江菜:250:克 香菇:100:克 醬油:1:匙',
      '青江菜縱切洗淨，燙熟排盤。|香菇切片煸出香氣，加入醬油和兩匙水煮透，淋在青江菜上。',
      '蔬菜',
      'https://icook.tw/recipes/418862',
      '愛料理',
    ],
    [
      '蒜香菠菜',
      10,
      '菠菜:250:克 蒜:2:瓣',
      '菠菜洗淨去根，切成短段，蒜切片。|蒜片用小火煎香，下菠菜快炒至熟，起鍋前撒鹽。',
      '蔬菜',
      'https://icook.tw/recipes/437721/',
      '愛料理',
    ],
    [
      '雙菇四季豆',
      18,
      '四季豆:180:克 蘑菇:80:克 杏鮑菇:80:克',
      '四季豆去筋切段，先下滾水煮至完全熟軟。|兩種菇切片乾煎，放入四季豆，加油、鹽和胡椒拌炒。',
      '蔬菜',
      'https://food.ltn.com.tw/article/6032',
      '食譜自由配',
    ],
    [
      '椒鹽杏鮑菇',
      12,
      '杏鮑菇:250:克',
      '杏鮑菇切厚片，兩面輕劃格紋。|少油煎至水分收乾，兩面上色後撒鹽和胡椒。',
      '蔬菜',
      'https://icook.tw/recipes/257582',
      '愛料理',
    ],
    [
      '蒜香玉米筍',
      12,
      '玉米筍:180:克 蒜:2:瓣 奶油:10:克',
      '玉米筍縱切，放入鍋中加少許水燜熟。|開蓋收乾水分，轉小火加入奶油和蒜末，翻炒至香。',
      '蔬菜',
      'https://icook.tw/recipes/447492/',
      '愛料理',
    ],
    [
      '肉末燒茄子',
      20,
      '茄子:250:克 豬絞肉:100:克 蒜:2:瓣 醬油:1:匙',
      '茄子切條，先蒸至軟。|熱鍋炒散絞肉至全熟，加入蒜末、醬油及少量水。|放入茄條，小火翻拌至醬汁收濃。',
      '蔬菜',
      'https://food.ltn.com.tw/article/12345',
      '食譜自由配',
    ],
    [
      '香煎馬鈴薯',
      20,
      '馬鈴薯:300:克',
      '馬鈴薯削皮切薄片，用水沖去表面澱粉並擦乾。|平鋪油鍋中，加蓋小火煎至中心軟透，再開蓋將兩面煎黃，撒鹽。',
      '蔬菜',
      'https://icook.tw/recipes/259521/',
      '愛料理',
    ],
    [
      '醋拌小黃瓜',
      15,
      '小黃瓜:200:克 蒜:1:瓣 白醋:1:匙 糖:1:匙',
      '小黃瓜洗淨拍裂切段，抓少許鹽靜置十分鐘，倒掉水分。|加入切碎的蒜、白醋及糖拌勻，冷藏入味。',
      '蔬菜',
      'https://food.ltn.com.tw/article/4406',
      '食譜自由配',
    ],
    [
      '什錦炒高麗菜',
      15,
      '高麗菜:200:克 紅蘿蔔:50:克 香菇:60:克',
      '高麗菜切片，紅蘿蔔和香菇切絲。|先炒香菇和紅蘿蔔，再放高麗菜，沿鍋邊加水燜熟後調味。',
      '蔬菜',
      'https://food.ltn.com.tw/article/9859',
      '食譜自由配',
    ],
    [
      '絲瓜烘蛋',
      18,
      '絲瓜:200:克 雞蛋:3:顆',
      '絲瓜削皮切小丁，先炒軟並收乾多餘水分。|蛋液用鹽調味後倒入，轉小火加蓋烘至中心凝固，翻面煎熟。',
      '蛋豆',
      'https://food.ltn.com.tw/article/3175',
      '食譜自由配',
    ],
    [
      '菜脯蛋',
      12,
      '菜脯:40:克 雞蛋:3:顆',
      '菜脯沖洗切碎，先在鍋裡炒乾。|加一點油，倒入打散的蛋液，以中小火煎到兩面熟透。',
      '蛋豆',
      'https://icook.tw/recipes/111830',
      '愛料理',
    ],
    [
      '塔香菜脯煎蛋',
      15,
      '菜脯:30:克 九層塔:10:克 雞蛋:3:顆',
      '菜脯洗去部分鹽分，炒香放涼；九層塔洗淨切碎。|兩者拌入蛋液，熱油入鍋，煎至兩面金黃且中心熟透。',
      '蛋豆',
      'https://icook.tw/recipes/80876',
      '愛料理',
    ],
    [
      '紅蘿蔔炒蛋',
      12,
      '紅蘿蔔:120:克 雞蛋:2:顆',
      '紅蘿蔔刨絲，雞蛋打散加少許鹽。|先把紅蘿蔔用油炒軟，加入蛋液，用鍋鏟輕推至全熟。',
      '蛋豆',
      'https://icook.tw/recipes/256999',
      '愛料理',
    ],
    [
      '玉米炒蛋',
      10,
      '玉米粒:100:克 雞蛋:3:顆',
      '玉米粒先煮熟並瀝乾，蛋液加少許鹽。|熱鍋放油，玉米略炒後倒入蛋液，用中小火翻炒至凝固。',
      '蛋豆',
      'https://icook.tw/recipes/126680',
      '愛料理',
    ],
    [
      '肉末蒸豆腐',
      25,
      '豬絞肉:120:克 豆腐:1:盒 醬油:1:匙 青蔥:1:支',
      '豆腐瀝水切片排入深盤，絞肉拌醬油鋪薄薄一層。|水滾後放入蒸鍋，加蓋蒸至肉末中心熟透，撒上蔥花再蒸一分鐘。',
      '蛋豆',
      'https://icook.tw/recipes/252001',
      '愛料理',
    ],
    [
      '蔥燒豆腐',
      18,
      '豆腐:1:盒 青蔥:2:支 醬油:1:匙',
      '豆腐擦乾切厚塊，蔥切段。|兩面煎上色後放蔥白，倒入醬油和半碗水煨煮。|收汁時加入蔥綠，輕晃鍋子讓豆腐入味。',
      '蛋豆',
      'https://food.ltn.com.tw/article/8982',
      '食譜自由配',
    ],
    [
      '皮蛋拌豆腐',
      10,
      '皮蛋:2:顆 豆腐:1:盒 醬油:1:匙 青蔥:1:支',
      '豆腐依包裝說明加熱後放涼瀝乾，皮蛋去殼切丁。|豆腐與皮蛋排盤，淋上醬油和洗淨切細的蔥花，食用前拌開。',
      '蛋豆',
      'https://icook.tw/recipes/465989/',
      '愛料理',
    ],
    [
      '馬鈴薯燉肉',
      40,
      '馬鈴薯:250:克 豬:200:克 紅蘿蔔:100:克 洋蔥:1:顆 醬油:2:匙',
      '根莖切小塊、洋蔥切絲，先下鍋炒香洋蔥和豬肉片。|放入馬鈴薯及紅蘿蔔，倒入醬油，加水至食材八分高。|加蓋小火燉到根莖軟透、豬肉熟透，再開蓋收汁。',
      '肉類',
      'https://food.ltn.com.tw/article/8828',
      '食譜自由配',
    ],
    [
      '薑燒豬肉',
      18,
      '豬:220:克 薑:15:克 洋蔥:1:顆 醬油:1:匙 糖:1:匙',
      '薑磨成泥，與糖、醬油及少許水調勻。|洋蔥切絲炒軟，加入肉片拌炒，倒入薑汁煮到全熟並略收汁。',
      '肉類',
      'https://food.ltn.com.tw/article/8357',
      '食譜自由配',
    ],
    [
      '瓜仔肉',
      25,
      '豬絞肉:200:克 醬瓜:60:克',
      '醬瓜切碎，和絞肉加兩匙水拌到有黏性。|輕壓成薄餅放入深盤，入蒸鍋蒸到中心全熟，取出後把盤汁淋回。',
      '肉類',
      'https://icook.tw/recipes/303748',
      '愛料理',
    ],
    [
      '蒜泥白肉',
      20,
      '豬:220:克 蒜:4:瓣 醬油:1:匙',
      '蒜壓泥，和醬油及少量開水拌成醬。|豬肉薄片逐片放入沸水，煮熟後撈起，瀝乾再淋上蒜泥醬。',
      '肉類',
      'https://icook.tw/recipes/404342',
      '愛料理',
    ],
    [
      '青椒洋蔥炒牛肉',
      20,
      '牛:200:克 青椒:1:顆 洋蔥:1:顆 醬油:1:匙',
      '牛肉逆紋切薄，青椒去籽切條，洋蔥切絲。|熱油快炒牛肉，再加入洋蔥和青椒。|沿鍋邊加入醬油，拌炒至牛肉熟透。',
      '肉類',
      'https://icook.tw/recipes/255851',
      '愛料理',
    ],
    [
      '番茄牛肉滑蛋',
      18,
      '牛:180:克 番茄:2:顆 雞蛋:2:顆',
      '牛肉切薄片，番茄切塊。蛋液先炒至凝固備用。|炒熟肉片，加入番茄煮出汁，蛋塊回鍋，加鹽拌勻。',
      '肉類',
      'https://icook.tw/recipes/190499',
      '愛料理',
    ],
    [
      '蒜香雞腿排',
      25,
      '雞腿肉:320:克 蒜:3:瓣',
      '去骨雞腿擦乾，厚處劃開，兩面抹鹽。|雞皮朝下慢煎，翻面後放蒜片，加蓋燜至肉的中心全熟。|開蓋收乾湯汁，切塊盛盤。',
      '肉類',
      'https://icook.tw/recipes/156732',
      '愛料理',
    ],
    [
      '香菇蒸雞',
      35,
      '雞腿肉:300:克 香菇:100:克 薑:10:克 醬油:1:匙',
      '去骨雞腿切小塊，鮮香菇切片，薑切絲。|全部拌醬油平鋪於深盤，放入已冒蒸氣的鍋中蒸到雞肉中心熟透。',
      '肉類',
      'https://icook.tw/recipes/422640',
      '愛料理',
    ],
    [
      '蔥爆雞丁',
      20,
      '雞胸肉:250:克 青蔥:3:支 蒜:2:瓣 醬油:1:匙',
      '雞胸切小丁；蔥切段，蔥白與蔥綠分開。|油鍋中炒香蒜末和蔥白，加入雞丁炒至熟透。|下醬油拌勻，最後加入蔥綠炒香。',
      '肉類',
      'https://icook.tw/recipes/481578/',
      '愛料理',
    ],
    [
      '塔香三杯雞',
      35,
      '雞腿肉:320:克 薑:15:克 蒜:4:瓣 九層塔:10:克 麻油:1:匙 醬油:2:匙 米酒:2:匙',
      '去骨雞腿切塊，麻油小火煸香薑片和蒜。|加入雞肉煎上色，倒入醬油與米酒，補少量水加蓋燒至雞肉全熟。|開蓋收汁，拌入九層塔即起鍋。',
      '肉類',
      'https://food.ltn.com.tw/article/880',
      '食譜自由配',
    ],
    [
      '薑蔥蒸鱸魚',
      20,
      '鱸魚:300:克 青蔥:1:支 薑:12:克 醬油:1:匙',
      '魚片挑刺，鋪上薑絲及蔥白。|水滾後入鍋蒸至魚肉熟透，倒去多餘湯水。|放上蔥綠，將醬油用熱水調開後淋上。',
      '海鮮',
      'https://food.ltn.com.tw/article/8599',
      '食譜自由配',
    ],
    [
      '乾煎鯖魚',
      15,
      '鯖魚:2:片',
      '鯖魚片擦乾去刺，無調味的魚片可薄撒鹽。|魚皮朝下入鍋，中小火煎至酥脆，翻面煎熟。',
      '海鮮',
      'https://icook.tw/recipes/272296',
      '愛料理',
    ],
    [
      '味噌煮鯖魚',
      20,
      '鯖魚:2:片 味噌:1:匙 薑:10:克 糖:1:匙',
      '薑切片，味噌用半碗溫水調散。|糖和薑片加半碗水煮開，放入鯖魚片蓋煮至熟。|倒入味噌汁，以小火浸煮入味。',
      '海鮮',
      'https://food.ltn.com.tw/article/12460',
      '食譜自由配',
    ],
    [
      '塔香蛤蜊',
      15,
      '蛤蜊:350:克 九層塔:10:克 蒜:3:瓣',
      '已吐沙的蛤蜊沖淨，九層塔洗淨摘葉。|炒香蒜末，倒入蛤蜊和少量水，加蓋燜至熟透。|去掉沒開口的蛤蜊，拌入九層塔。',
      '海鮮',
      'https://food.ltn.com.tw/article/4645',
      '食譜自由配',
    ],
    [
      '蛤蜊燴絲瓜',
      18,
      '蛤蜊:250:克 絲瓜:300:克 薑:8:克',
      '絲瓜去皮切滾刀塊，薑切絲。|薑絲與絲瓜略炒，加少許水燜至半透明。|加入吐沙洗淨的蛤蜊，煮透後去除未開口者，留少許湯汁盛盤。',
      '海鮮',
      'https://food.ltn.com.tw/article/3766',
      '食譜自由配',
    ],
    [
      '鮮蝦絲瓜炒蛋',
      15,
      '蝦:120:克 絲瓜:200:克 雞蛋:2:顆',
      '蛋液先炒熟，盛出備用。|先炒絲瓜，加少許水燜軟，加入蝦仁炒至全熟。|倒回蛋塊，加鹽輕輕翻勻。',
      '海鮮',
      'https://icook.tw/recipes/132756',
      '愛料理',
    ],
    [
      '蝦仁炒花椰菜',
      15,
      '蝦:150:克 花椰菜:200:克',
      '花椰菜切小朵，先用滾水燙熟。|熱鍋放油炒熟蝦仁，加入花椰菜，以鹽和胡椒拌勻。',
      '海鮮',
      'https://icook.tw/recipes/424815',
      '愛料理',
    ],
    [
      '蒜香奶油蝦仁',
      12,
      '蝦:180:克 奶油:15:克 蒜:3:瓣',
      '蝦仁去腸泥擦乾，蒜切細末。|以少量油煎蝦仁至熟，轉小火，加入奶油與蒜末裹勻。',
      '海鮮',
      'https://icook.tw/recipes/482180/',
      '愛料理',
    ],
    [
      '雞肉親子丼',
      20,
      '白飯:300:克 雞腿肉:180:克 洋蔥:1:顆 雞蛋:2:顆 醬油:1:匙',
      '去骨雞腿切丁，洋蔥切絲，醬油加半碗水煮滾。|加入洋蔥和雞肉煮透，淋入蛋液，加蓋燜至完全凝固。|分盛在熱白飯上。',
      '主食',
      'https://icook.tw/recipes/234282',
      '愛料理',
    ],
    [
      '咖哩雞肉飯',
      40,
      '白飯:300:克 雞胸肉:200:克 馬鈴薯:150:克 紅蘿蔔:80:克 咖哩塊:40:克',
      '雞肉切小塊，馬鈴薯與紅蘿蔔切丁。|雞肉炒香，放入蔬菜，加水蓋過煮到軟熟。|轉小火拌入咖哩塊，攪至濃稠，確認雞肉熟透後配熱飯。',
      '主食',
      'https://icook.tw/recipes/468761/',
      '愛料理',
    ],
    [
      '火腿蛋炒飯',
      12,
      '白飯:300:克 火腿:80:克 雞蛋:2:顆',
      '火腿切丁煎香，雞蛋打散後倒入炒熟。|放入煮好的白飯炒散，加鹽和胡椒炒到整鍋熱透。',
      '主食',
      'https://icook.tw/recipes/341216',
      '愛料理',
    ],
    [
      '蝦仁蛋炒飯',
      15,
      '白飯:300:克 蝦:120:克 雞蛋:2:顆 青蔥:1:支',
      '蝦仁去腸泥，蔥切末，雞蛋打散。|蝦仁炒熟，撥至一側，加入蛋液炒到凝固。|加入白飯翻炒至熱透，以鹽和蔥花收尾。',
      '主食',
      'https://icook.tw/recipes/408360',
      '愛料理',
    ],
    [
      '鮭魚炒飯',
      18,
      '白飯:300:克 鮭魚:1:片 雞蛋:1:顆',
      '鮭魚片煎熟後去刺剝碎。|蛋液炒熟，加入熟白飯壓散，放入鮭魚拌炒至熱透。',
      '主食',
      'https://icook.tw/recipes/399222',
      '愛料理',
    ],
    [
      '蒜香蛤蜊義大利麵',
      25,
      '義大利麵:180:克 蛤蜊:300:克 蒜:3:瓣',
      '麵條依包裝時間煮熟，保留少量煮麵水。|炒香蒜片，放入已吐沙蛤蜊和煮麵水，加蓋煮透，丟掉未開口者。|加入麵條拌到醬汁附著。',
      '主食',
      'https://food.ltn.com.tw/article/11482',
      '食譜自由配',
    ],
    [
      '香菇雞湯',
      55,
      '雞腿肉:300:克 香菇:120:克 薑:12:克',
      '雞腿肉切塊，鮮香菇對切，薑切片。|加入約三碗水煮滾，撈去浮沫，轉小火燉至雞肉熟軟，加鹽調味。',
      '湯品',
      'https://food.ltn.com.tw/article/3739',
      '食譜自由配',
    ],
    [
      '蒜頭蛤蜊雞湯',
      50,
      '雞腿肉:250:克 蒜:8:瓣 蛤蜊:200:克',
      '整瓣蒜頭和雞肉加三碗水煮開，小火燉至蒜頭綿軟、雞肉熟透。|加入吐沙洗淨的蛤蜊煮熟，去掉未開口者再試味道。',
      '湯品',
      'https://food.ltn.com.tw/article/5213',
      '食譜自由配',
    ],
    [
      '白蘿蔔排骨湯',
      65,
      '白蘿蔔:300:克 豬排骨:300:克 薑:10:克',
      '排骨汆燙洗淨，白蘿蔔削皮切塊。|排骨加薑片與四碗水煮滾，小火燉半小時。|放入蘿蔔，續煮至肉熟且蘿蔔能輕易插透，再加鹽。',
      '湯品',
      'https://food.ltn.com.tw/article/4938',
      '食譜自由配',
    ],
    [
      '蘿蔔玉米排骨湯',
      70,
      '白蘿蔔:180:克 玉米:1:根 豬排骨:300:克',
      '玉米切段、蘿蔔去皮切塊，排骨先汆燙。|排骨與玉米加四碗水燉煮約半小時，再下蘿蔔煮至食材熟軟。',
      '湯品',
      'https://icook.tw/recipes/87610',
      '愛料理',
    ],
    [
      '竹筍排骨湯',
      70,
      '竹筍:250:克 豬排骨:300:克',
      '選用煮熟的竹筍，切成厚片。排骨汆燙後洗淨。|排骨加四碗水燉煮，放入熟筍續煮至肉軟，以鹽提味。',
      '湯品',
      'https://food.ltn.com.tw/article/10688',
      '食譜自由配',
    ],
    [
      '金針排骨湯',
      65,
      '乾金針:15:克 豬排骨:300:克 薑:10:克',
      '乾金針依包裝指示浸泡清洗並瀝乾，排骨汆燙。|排骨、薑片加四碗水小火燉熟，再放金針煮透並調味。',
      '湯品',
      'https://food.ltn.com.tw/article/4348',
      '食譜自由配',
    ],
    [
      '冬瓜貢丸湯',
      30,
      '冬瓜:300:克 貢丸:6:顆 薑:8:克',
      '冬瓜去皮去籽切小塊，薑切絲。|加三碗水煮到冬瓜轉透明，放貢丸煮至中心熟透，加鹽。',
      '湯品',
      'https://cookpad.com/tw/%E9%A3%9F%E8%AD%9C/15305481',
      'Cookpad',
    ],
    [
      '山藥雞湯',
      55,
      '山藥:200:克 雞腿肉:300:克 薑:10:克',
      '雞肉與薑片加三碗水煮開，撇沫後小火燉熟。|山藥削皮切塊放入，繼續煮到鬆軟再調味。',
      '湯品',
      'https://food.ltn.com.tw/article/8636',
      '食譜自由配',
    ],
    [
      '麻油薑片雞湯',
      40,
      '雞腿肉:300:克 麻油:2:匙 薑:25:克',
      '麻油小火煸厚薑片，待邊緣略捲，放入雞肉塊煎香。|加三碗熱水煮開，轉小火煨至雞肉中心全熟，起鍋前加鹽。',
      '湯品',
      'https://food.ltn.com.tw/article/8404',
      '食譜自由配',
    ],
    [
      '蔬菜牛肉羅宋湯',
      90,
      '牛:250:克 番茄:2:顆 高麗菜:150:克 洋蔥:1:顆 馬鈴薯:150:克',
      '牛肉切小塊煎香，加入洋蔥絲及番茄塊炒軟。|加四碗水燉至牛肉熟軟，再放入馬鈴薯丁及高麗菜。|蔬菜煮透後用黑胡椒與鹽調味。',
      '湯品',
      'https://icook.tw/recipes/118285',
      '愛料理',
    ],
    [
      '鮭魚味噌湯',
      20,
      '鮭魚:1:片 味噌:1:匙 豆腐:1:盒 青蔥:1:支',
      '鮭魚去刺切塊，豆腐切丁。|兩碗水煮滾，魚肉與豆腐入鍋煮熟。|關小火，舀少量湯化開味噌，攪回鍋中，撒上蔥花。',
      '湯品',
      'https://food.ltn.com.tw/article/4547',
      '食譜自由配',
    ],
    [
      '菇香蔬菜味噌湯',
      18,
      '味噌:1:匙 香菇:80:克 高麗菜:120:克 紅蘿蔔:50:克',
      '鮮香菇與紅蘿蔔切片，加兩碗水煮至軟。|加入撕小片的高麗菜煮透，熄火後將味噌調開拌入。',
      '湯品',
      'https://food.ltn.com.tw/article/4546',
      '食譜自由配',
    ],
    [
      '薑絲蛤蜊湯',
      12,
      '蛤蜊:350:克 薑:10:克',
      '已吐沙的蛤蜊刷洗乾淨，薑切細絲。|薑絲放入兩碗水中煮開，加蛤蜊煮熟，未開口者丟棄，試味再決定是否加鹽。',
      '湯品',
      'https://icook.tw/recipes/448858/',
      '愛料理',
    ],
    [
      '薑絲鱸魚湯',
      18,
      '鱸魚:250:克 薑:12:克',
      '鱸魚片檢查魚刺後切厚塊。|薑絲加兩碗半水煮出香氣，下魚片，小火煮透，鹽與胡椒調味。',
      '湯品',
      'https://icook.tw/recipes/474592/',
      '愛料理',
    ],
    [
      '蛤蜊絲瓜湯',
      18,
      '蛤蜊:200:克 絲瓜:250:克 薑:8:克',
      '絲瓜削皮切厚片，薑切絲，加兩碗水煮至瓜肉柔軟。|放入吐沙洗淨的蛤蜊，煮至全熟並去除未開口者。',
      '湯品',
      'https://food.ltn.com.tw/article/12201',
      '食譜自由配',
    ],
    [
      '紫菜蛋花湯',
      10,
      '乾紫菜:5:克 雞蛋:2:顆',
      '乾紫菜撕小片，雞蛋打勻。|紫菜放入兩碗滾水煮軟，繞圈淋入蛋液，煮至蛋花熟透，撒鹽與胡椒。',
      '湯品',
      'https://icook.tw/recipes/396118',
      '愛料理',
    ],
    [
      '海帶芽豆腐蛋花湯',
      15,
      '乾海帶芽:5:克 豆腐:1:盒 雞蛋:1:顆',
      '乾海帶芽依包裝指示泡開瀝乾，豆腐切小丁。|加兩碗半水煮透，沿鍋邊緩緩淋入蛋液，待凝固後拌勻調味。',
      '湯品',
      'https://icook.tw/recipes/227282/',
      '愛料理',
    ],
    [
      '青江菜豆腐湯',
      12,
      '青江菜:150:克 豆腐:1:盒',
      '青江菜切段，菜梗與葉分開。|兩碗水煮開，下豆腐塊和菜梗，最後加入菜葉煮熟，鹽與胡椒調味。',
      '湯品',
      'https://icook.tw/recipes/316253/',
      '愛料理',
    ],
    [
      '蘿蔔貢丸湯',
      30,
      '白蘿蔔:250:克 貢丸:6:顆 青蔥:1:支',
      '白蘿蔔去皮切細條，加三碗水煮到半透明。|下貢丸煮至中心熟透，起鍋前加入蔥花和少許胡椒。',
      '湯品',
      'https://icook.tw/recipes/100796',
      '愛料理',
    ],
    [
      '南瓜玉米濃湯',
      30,
      '南瓜:300:克 玉米粒:100:克 鮮奶:150:毫升',
      '南瓜去皮去籽切丁，加水蓋過，煮軟後壓泥。|放入玉米粒煮熟，再倒入鮮奶，邊攪拌邊加熱至均勻，鹽調味。',
      '湯品',
      'https://icook.tw/recipes/123751/',
      '愛料理',
    ],
    [
      '馬鈴薯蘑菇濃湯',
      35,
      '馬鈴薯:200:克 蘑菇:150:克 洋蔥:1:顆 鮮奶:150:毫升',
      '洋蔥切丁與蘑菇片炒香，留少許菇片備用。|加入馬鈴薯小丁與兩碗水，煮透壓成泥。|拌入鮮奶小火加熱，放回菇片，調入胡椒和鹽。',
      '湯品',
      'https://icook.tw/recipes/248419/',
      '愛料理',
    ],
    [
      '白蘿蔔紫菜湯',
      25,
      '白蘿蔔:200:克 乾紫菜:5:克',
      '蘿蔔削皮刨絲，放入兩碗半水中煮至透明。|加入撕碎的紫菜繼續煮至柔軟，最後以鹽和胡椒調味。',
      '湯品',
      'https://icook.tw/recipes/449364/',
      '愛料理',
    ],
  ];
  const fresh = (d) =>
    d.items.filter((x) => x.cat !== 4 && x.qty > 0 && left(x) >= 0).sort((a, b) => left(a) - left(b));
  // One inventory batch can supply only one ingredient. Never infer a package weight.
  const labels = { 豬: '豬肉', 牛: '牛肉', 蝦: '蝦仁', 蒜: '蒜頭' };
  const categories = [
    '蛋豆',
    '海鮮',
    '肉類',
    '海鮮',
    '肉類',
    '主食',
    '蛋豆',
    '海鮮',
    '蔬菜',
    '蛋豆',
    '湯品',
    '肉類',
    '蔬菜',
    '蛋豆',
    '海鮮',
    '蔬菜',
    '蛋豆',
    '肉類',
    '蛋豆',
  ];
  // Inventory-only ideas combine known cooking methods with the ingredients actually on hand.
  function mixIdeas(stock) {
    const ideas = [];
    const add = (name, minutes, parts, method, group) =>
      ideas.push([name, minutes, parts, method, group]);
    const veg = {
      地瓜: 200,
      南瓜: 200,
      馬鈴薯: 200,
      花椰菜: 180,
      高麗菜: 180,
      菠菜: 160,
      青江菜: 180,
      玉米筍: 150,
      杏鮑菇: 150,
      香菇: 100,
      毛豆: 120,
      四季豆: 160,
      紅蘿蔔: 120,
    };
    const sides = Object.keys(veg).filter((k) => stock.has(k));
    const prepare = (v) =>
      ['地瓜', '南瓜', '馬鈴薯', '紅蘿蔔'].includes(v)
        ? v + '去皮切小塊，蒸至鬆軟。'
        : v + '洗淨切成適口大小，用滾水煮至全熟，瀝乾。';
    const fish = ['鮭魚', '比目魚', '鯖魚'].filter((k) => stock.has(k));
    for (const f of fish) {
      const pan = f + '去刺、擦乾後薄撒鹽，熱油鍋兩面煎香，轉小火煎至中心熟透。';
      if (f === '比目魚')
        add(
          '香煎比目魚',
          15,
          f + ':2:片',
          '魚片退冰後擦乾，兩面薄撒鹽。|平底鍋抹油，中小火煎到定型再翻面，煎至中心熟透。',
          '海鮮',
        );
      for (const v of sides) {
        if (f !== '鮭魚' || v !== '花椰菜')
          add(
            '香煎' + f + '佐' + v,
            30,
            f + ':2:片 ' + v + ':' + veg[v] + ':克',
            prepare(v) + '|' + pan + '|把' + v + '拌少許鹽與胡椒，放在魚排旁。',
            '海鮮',
          );
        if (['高麗菜', '青江菜', '香菇', '南瓜'].includes(v))
          add(
            v + f + '湯',
            25,
            f + ':1:片 ' + v + ':' + veg[v] + ':克',
            v + '洗淨切小塊，加入三碗水煮至軟。|' + f + '去刺切塊，放入湯中煮至中心熟透，加鹽調味。',
            '湯品',
          );
      }
      if (stock.has('蝦'))
        add(
          f + '鮮蝦清湯',
          20,
          f + ':1:片 蝦:100:克',
          f + '剔刺切塊，蝦仁去腸泥。|三碗水煮滾，先下魚塊，再加入蝦仁，煮至魚蝦熟透，加鹽和胡椒。',
          '湯品',
        );
    }
    for (const v of sides) {
      const part = v + ':' + veg[v] + ':克';
      if (['地瓜', '馬鈴薯', '南瓜'].includes(v))
        add('清蒸' + v, 25, part, prepare(v) + '|以筷子確認中心已鬆軟，盛盤後撒少許鹽。', '蔬菜');
      if (stock.has('蝦') && v !== '花椰菜')
        add(
          '鮮蝦拌' + v,
          25,
          '蝦:150:克 ' + part,
          prepare(v) + '|蝦仁去腸泥，熱鍋加少許油炒至全熟。|放入' + v + '，加鹽和胡椒輕拌均勻。',
          '海鮮',
        );
      if (stock.has('雞蛋') && !['毛豆', '紅蘿蔔'].includes(v))
        add(
          v + '烘蛋',
          30,
          part + ' 雞蛋:3:顆',
          prepare(v) +
            '|雞蛋加鹽打散，拌入切碎的' +
            v +
            '。|熱鍋抹油倒入蛋液，小火加蓋煎至凝固，再翻面煎至全熟。',
          '蛋豆',
        );
      for (const meat of ['豬', '牛', '雞胸肉'])
        if (stock.has(meat) && ['杏鮑菇', '香菇', '青江菜', '四季豆', '玉米筍', '菠菜'].includes(v)) {
          const label = labels[meat] || meat;
          add(
            v + '炒' + label,
            25,
            meat + ':180:克 ' + part,
            prepare(v) +
              '|' +
              label +
              '切薄片，加少許鹽和胡椒，熱油下鍋炒至全熟。|加入' +
              v +
              '翻炒均勻，起鍋前調味。',
            '肉類',
          );
        }
    }
    if (stock.has('蝦') && stock.has('雞蛋'))
      add(
        '蝦仁滑蛋',
        12,
        '蝦:120:克 雞蛋:3:顆',
        '蝦仁去腸泥炒熟，雞蛋加鹽打散。|轉小火倒入蛋液，輕推至蛋液完全凝固。',
        '蛋豆',
      );
    return ideas;
  }
  const ingredientKeys = new Set(
    dishes.flatMap((row) => row[2].split(' ').map((item) => item.split(':')[0])),
  );
  const otherNames = new Map(
    Object.entries({
      地瓜: '地瓜',
      番薯: '地瓜',
      甘藷: '地瓜',
      甘薯: '地瓜',
      比目魚: '比目魚',
      比目魚片: '比目魚',
      比目魚排: '比目魚',
      鮭魚排: '鮭魚',
      鯖魚排: '鯖魚',
      乾燥紫菜: '乾紫菜',
      紫菜: '乾紫菜',
      海帶芽乾: '乾海帶芽',
      海帶芽: '乾海帶芽',
      金針乾: '乾金針',
      金針菜乾: '乾金針',
      新鮮香菇: '香菇',
      鮮香菇: '香菇',
      鮮菇香菇: '香菇',
      洋菇: '蘑菇',
      甜玉米: '玉米',
      甜玉米粒: '玉米粒',
      去骨雞腿: '雞腿肉',
      雞腿: '雞腿肉',
      雞腿排: '雞腿肉',
      去骨雞腿肉: '雞腿肉',
      去骨雞腿排: '雞腿肉',
      排骨: '豬排骨',
      豬小排: '豬排骨',
      豬肋排: '豬排骨',
      豬軟骨: '豬排骨',
      豬肉末: '豬絞肉',
      豬肉餡: '豬絞肉',
      絞豬肉: '豬絞肉',
      豬肉絲: '豬',
      豬肉片: '豬',
      肉片: '豬',
      牛肉片: '牛',
      胡蘿蔔: '紅蘿蔔',
      蘿蔔乾: '菜脯',
      蘿蔔干: '菜脯',
      白菜頭: '白蘿蔔',
      菜頭: '白蘿蔔',
      小胡瓜: '小黃瓜',
      胡瓜: '小黃瓜',
      雞胸: '雞胸肉',
      蔥: '青蔥',
      香蔥: '青蔥',
      蔥段: '青蔥',
      薑片: '薑',
      薑絲: '薑',
      生薑: '薑',
      嫩薑: '薑',
      老薑: '薑',
      蛤蠣: '蛤蜊',
      花蛤: '蛤蜊',
      蛤仔: '蛤蜊',
      金目鱸: '鱸魚',
      鱸魚片: '鱸魚',
      鯖魚片: '鯖魚',
      薄鹽鯖魚: '鯖魚',
      無鹽奶油: '奶油',
      有鹽奶油: '奶油',
      白砂糖: '糖',
      砂糖: '糖',
      糯米醋: '白醋',
      白米醋: '白醋',
      黑麻油: '麻油',
      白味噌: '味噌',
      赤味噌: '味噌',
      醬瓜罐頭: '醬瓜',
      花瓜: '醬瓜',
      熟白飯: '白飯',
      米飯: '白飯',
      冷飯: '白飯',
      隔夜飯: '白飯',
      義大利直麵: '義大利麵',
      義大利麵條: '義大利麵',
      熟竹筍: '竹筍',
      綠竹筍: '竹筍',
      鮮乳: '鮮奶',
      牛奶: '鮮奶',
      全脂鮮乳: '鮮奶',
      全脂鮮奶: '鮮奶',
    }),
  );
  const aliases = {
    豬: /豬肉|豬梅花|梅花肉片|豬五花|五花豬|里肌豬|豬里肌/,
    牛: /牛肉|牛腱|牛排|牛肋|牛腩|牛小排/,
    蝦: /蝦仁|蝦肉/,
    蒜: /蒜頭|蒜瓣|大蒜|^蒜$/,
    雞蛋: /雞蛋|土雞蛋|^蛋$|鮮蛋/,
    番茄: /[番蕃]茄/,
    花椰菜: /花椰|青花菜/,
    白米: /白米|生米|蓬萊米/,
    雞胸肉: /雞胸/,
    鮭魚: /鮭魚/,
    豆腐: /豆腐/,
    洋蔥: /洋蔥/,
    玉米粒: /玉米粒/,
    毛豆: /毛豆/,
    高麗菜: /高麗菜|包心菜|甘藍菜/,
  };
  function ingredient(name) {
    const n = name.replace(/\s+/g, '').replace(/^(?:有機|新鮮|冷凍|冷藏|國產|台灣|臺灣|進口)+/, '');
    if (/鮭魚(?:鬆|酥|卵|罐頭|丸|漿|飯糰)|鮭魚切丁|鮭魚丁/.test(n)) return '';
    if (otherNames.has(n)) return otherNames.get(n);
    if (ingredientKeys.has(n) && !['豬', '牛', '蝦'].includes(n)) return n;
    if (
      /絞肉|排骨|雞蛋豆腐|豬肉乾|牛肉乾|香腸|肉丸|炒麵|便當|水餃|魚卵|肉鬆|海苔|牛肉麵|豬肉麵|白米醋/.test(
        n,
      )
    )
      return '';
    if (
      /餅乾|蛋糕|果汁|番茄醬|蕃茄醬|牛奶|牛乳|鮮奶|豬油|肉鬆|魚鬆|罐頭湯|口味|濃縮|調味粉|沙拉醬/.test(n)
    )
      return '';
    if (n === '醬油' || /^(薄鹽|低鈉|日式)醬油$/.test(n)) return '醬油';
    if (/醬|飲料|湯包|乾粉|炒飯|布丁|冰淇淋|濃湯|麵包|蝦仁飯|洋蔥圈|鍋貼|水餃|泡麵|豬排飯|飼料/.test(n))
      return '';
    const matches = Object.keys(aliases).filter((k) => aliases[k].test(n));
    return matches.length === 1 ? matches[0] : '';
  }
  const equivalents = new Map([
    ['g', '克'],
    ['公克', '克'],
    ['克重', '克'],
    ['毫公升', '毫升'],
    ['c.c.', '毫升'],
    ['公升裝', '公升'],
    ['個', '顆'],
    ['枚', '顆'],
    ['kg', '公斤'],
    ['千克', '公斤'],
    ['ml', '毫升'],
    ['cc', '毫升'],
    ['l', '公升'],
    ['升', '公升'],
    ['大匙', '匙'],
    ['條', '根'],
    ['枝', '支'],
    ['罐頭', '罐'],
  ]);
  const unitOf = (u) => equivalents.get(u.normalize('NFKC').trim().toLowerCase()) || u.trim();
  const recipeUnits = new Map(
    dishes.flatMap((row) =>
      row[2].split(' ').map((str) => {
        const [key, , unit] = str.split(':');
        return [key, unit];
      }),
    ),
  );
  recipeUnits.set('地瓜', '克');
  recipeUnits.set('比目魚', '片');
  const recipeUnit = (name) => recipeUnits.get(ingredient(name)) || '';
  function sameFood(x, y) {
    if (x.cat === 4 || y.cat === 4) return x.cat === y.cat && x.name === y.name;
    const key = ingredient(x.name);
    return key ? key === ingredient(y.name) : x.name.trim() === y.name.trim();
  }
  // Only fillet-based recipes count a whole piece as one slice. Never infer grams or pack size.
  function sameCount(key, a, b) {
    const u = unitOf(a),
      v = unitOf(b);
    return (
      u === v ||
      (['雞蛋', '皮蛋', '貢丸', '番茄', '洋蔥', '青椒'].includes(key) &&
        ['顆', '粒'].includes(u) &&
        ['顆', '粒'].includes(v)) ||
      (['鮭魚', '比目魚', '鯖魚'].includes(key) && ['片', '塊'].includes(u) && ['片', '塊'].includes(v))
    );
  }
  function factor(x, unit) {
    const u = unitOf(x.unit);
    if (x.toggle && !x.grams) return 0;
    if (x.packSize && x.packUnit === unit && !x.toggle) return x.packSize;
    if (u === unit || sameCount(ingredient(x.name), u, unit)) return 1;
    if (unit === '毫升' && u === '公升') return 1000;
    if (unit === '根' && u === '支') return 1;
    if (unit === '支' && u === '根') return 1;
    if (unit !== '克') return 0;
    return u === '公斤' ? 1000 : ['台斤', '臺斤'].includes(u) ? 600 : x.grams || 0;
  }
  function supplies(d) {
    const map = new Map();
    for (const x of fresh(d)) {
      const key = ingredient(x.name);
      if (!key) continue;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(x);
    }
    return map;
  }
  function recipes(d, people, time, wish = '', withMix = false) {
    const terms = wish
        .trim()
        .split(/[\s,，、]+/)
        .filter(Boolean),
      stock = supplies(d);
    const pool = withMix ? dishes.concat(mixIdeas(stock)) : dishes;
    return pool
      .map(([name, min, ingredients, steps, category, url, source], index) => {
        let score = 0;
        const parts = ingredients.split(' ').map((v) => {
          const [key, num, unit] = v.split(':');
          const qty = Math.max(1, Math.round((+num * people) / 2));
          const matching = stock.get(key) || [];
          const batches = matching.filter((x) => factor(x, unit));
          const have = batches.reduce((n, x) => n + x.qty * factor(x, unit), 0);
          const x = batches[0] || matching[0];
          score += have ? 4 : matching.length ? 2 : -5;
          if (x && left(x) <= d.days) score += 3;
          return {
            key,
            name: labels[key] || key,
            x,
            qty,
            unit,
            have,
            unknown: have < qty && matching.length > batches.length,
            unmeasured: matching.length > batches.length,
            stock: matching,
          };
        });
        const description = [name, ...parts.flatMap((p) => [p.name, p.x?.name || ''])].join(' ');
        const wishes = [
          ...new Set(
            terms.filter((t) => description.includes(t) || parts.some((p) => p.key === ingredient(t))),
          ),
        ];
        // For a requested ingredient prefer simpler dishes when coverage is similar.
        score += wishes.length * 42 + (wishes.length && parts.length <= 2 ? 5 : 0);
        return {
          name,
          mixed: index >= dishes.length,
          min,
          category: category || categories[index] || '湯品',
          url,
          source,
          soup: name.endsWith('湯'),
          steps: steps.split('|'),
          parts,
          score,
          wishes,
        };
      })
      .filter((r) => r.min <= time)
      .sort((a, b) => b.score - a.score);
  }

  function combinations(d, people, focus = [], all = false) {
    return recipes(d, people, 120, '', true)
      .filter(
        (r) =>
          r.parts.every((p) => p.have >= p.qty || p.unknown) &&
          (!focus.length || focus[all ? 'every' : 'some']((k) => r.parts.some((p) => p.key === k))),
      )
      .sort(
        (a, b) =>
          Number(a.parts.some((p) => p.unknown)) - Number(b.parts.some((p) => p.unknown)) ||
          b.parts.filter((p) => focus.includes(p.key)).length -
            a.parts.filter((p) => focus.includes(p.key)).length ||
          a.min - b.min ||
          b.score - a.score,
      );
  }
  // Rebuild the shopping gap and the deduction from the same totals, even on reopening a menu.
  function budget(d, rows) {
    const stock = supplies(d),
      sums = new Map(),
      uses = [];
    for (const row of rows)
      for (const p of row.parts) {
        if (!sums.has(p.key)) sums.set(p.key, { key: p.key, name: p.name, unit: p.unit, qty: 0 });
        sums.get(p.key).qty += p.qty;
      }
    const items = [...sums.values()];
    for (const p of items) {
      p.missing = p.qty;
      p.unknown = false;
      p.stock = stock.get(p.key) || [];
      p.manual = [];
      // Within one expiry date, finish loose units before opening another pack.
      const ordered = p.stock
        .slice()
        .sort(
          (a, b) => left(a) - left(b) || Number(factor(a, p.unit) > 1) - Number(factor(b, p.unit) > 1),
        );
      for (const x of ordered) {
        if (!p.missing) break;
        const scale = factor(x, p.unit);
        if (!scale) {
          p.unknown = true;
          p.manual.push({
            id: x.id,
            name: x.name,
            unit: x.unit,
            expiry: x.expiry,
            toggle: x.toggle,
            scale: 1,
            max: x.qty,
            amount: 0,
            manual: true,
          });
          continue;
        }
        const amount = Math.min(p.missing, scale * x.qty);
        p.missing -= amount;
        uses.push({
          id: x.id,
          name: x.name,
          expiry: x.expiry,
          unit: scale === 1 && !x.packSize && sameCount(p.key, x.unit, p.unit) ? x.unit : p.unit,
          scale,
          amount,
          max: x.qty * scale,
        });
      }
    }
    const missing = items.filter((p) => p.missing);
    return {
      items,
      uses,
      missing,
      pending: missing.filter((p) => p.unknown),
      manual: missing.flatMap((p) => p.manual),
      toBuy: missing.filter((p) => !p.unknown),
    };
  }

  // Enumerate distinct sets in score order. Reject shortages immediately in stock-only mode.
  function menus(d, f) {
    const n = +f.mains,
      s = +f.soups;
    if (![n, s].every(Number.isInteger) || n < 0 || s < 0 || n > 6 || s > 3 || !(n + s))
      throw Error('請選 0～6 道菜、0～3 道湯，合計至少一道。');
    const all = recipes(d, +f.adult + +f.kids / 2, +f.time, f.wish, f.source === 'stock' && f.includeMix);
    const stockOnly = f.source === 'stock';
    // Units affect confidence, not the existence of a fresh ingredient.
    const canCover = (part, amount) => amount <= part.have || (!f.strict && part.unmeasured);
    const eligible = all.filter((r) => !stockOnly || r.parts.every((p) => canCover(p, p.qty)));
    const groups = [eligible.filter((r) => !r.soup), eligible.filter((r) => r.soup)];
    if (groups[0].length < n || groups[1].length < s) return [];
    // Start with the scarcer category to avoid enumerating millions of impossible menus.
    const counts = [n, s];
    if (s && n && groups[1].length / s < groups[0].length / n) {
      groups.reverse();
      counts.reverse();
    }
    const used = new Map(),
      chosen = new Map(),
      selected = [],
      best = [];
    let found = 0,
      limit = 12000,
      visited = 0;
    const seen = new Set();
    function search(group, start, leftCount, score) {
      if (!leftCount) {
        if (group === 0) return search(1, 0, counts[1], score);
        found++;
        if (best.length < 24 || score > best.at(-1).score) {
          const key = selected
            .map((r) => r.name)
            .sort()
            .join('|');
          if (seen.has(key)) return;
          seen.add(key);
          best.push({ rows: selected.slice(), score });
          best.sort((a, b) => b.score - a.score);
          if (best.length > 24) best.pop();
        }
        return;
      }
      const pool = groups[group];
      if (
        stockOnly &&
        group === 0 &&
        leftCount > 1 &&
        counts[1] &&
        selected.length &&
        groups[1].filter((r) => r.parts.every((p) => canCover(p, (used.get(p.key) || 0) + p.qty)))
          .length < counts[1]
      )
        return;
      for (let i = start; i <= pool.length - leftCount; i++) {
        if (found >= limit || ++visited > 180000) return;
        const row = pool[i];
        let valid = true,
          delta = row.score;
        if (row.category === '主食' && selected.some((r) => r.category === '主食')) delta -= 25;
        if (row.soup && selected.some((r) => r.soup && r.parts[0].key === row.parts[0].key)) delta -= 18;
        if (!row.soup && selected.some((r) => r.category === row.category)) delta -= 4;
        // Reward each requested ingredient once, so an entire meal need not repeat it.
        for (const term of row.wishes) if (chosen.get(term)) delta -= 42;
        for (const p of row.parts) {
          const was = used.get(p.key) || 0;
          if (was + p.qty > p.have) {
            if (stockOnly && !canCover(p, was + p.qty)) {
              valid = false;
              break;
            }
            delta -= p.unmeasured ? (was ? 6 : 1) : was <= p.have ? 9 : 3;
          }
          if (was) delta -= 7;
        }
        if (!valid) continue;
        if (f.meal === '午餐') delta -= row.min / 20;
        else if (row.min > 15) delta += 0.5;
        for (const p of row.parts) used.set(p.key, (used.get(p.key) || 0) + p.qty);
        for (const t of row.wishes) chosen.set(t, (chosen.get(t) || 0) + 1);
        selected.push(row);
        search(group, i + 1, leftCount - 1, score + delta);
        selected.pop();
        for (const t of row.wishes) chosen.set(t, chosen.get(t) - 1);
        for (const p of row.parts) used.set(p.key, used.get(p.key) - p.qty);
      }
    }
    // Resample the larger pools when the first traversal filled its candidate budget.
    limit = 4800;
    search(0, 0, counts[0], 0);
    if (found >= limit)
      for (let pass = 1; pass <= 6; pass++) {
        // Keep one early candidate per preference, then try complementary dishes.
        if (pass === 2 && n && s) {
          groups.reverse();
          counts.reverse();
        }
        const covered = new Set();
        for (const pool of groups) {
          const head = [],
            more = [],
            tail = [];
          for (const r of pool) {
            if (!r.wishes.length) tail.push(r);
            else if (r.wishes.some((t) => !covered.has(t))) {
              head.push(r);
              for (const t of r.wishes) covered.add(t);
            } else more.push(r);
          }
          const hop = pass <= 2 ? 0 : Math.max(1, Math.floor(tail.length / 7));
          pool.splice(0, pool.length, ...head, ...tail.slice(hop), ...tail.slice(0, hop), ...more);
        }
        limit = found + 1200;
        search(0, 0, counts[0], 0);
      }
    return best.map((x) => x.rows.sort((a, b) => Number(a.soup) - Number(b.soup)));
  }
  function addMissing(d, parts) {
    for (const p of parts) {
      if (p.unknown) continue;
      const existing = d.shopping.filter((x) => x.cat !== 4 && ingredient(x.name) === p.key);
      // One existing box may already cover the request. Never append an unverified duplicate.
      if (existing.some((x) => !factor(x, p.unit))) continue;
      const matches = existing.filter((x) => sameCount(p.key, x.unit, p.unit));
      const gap = p.missing - existing.reduce((n, x) => n + x.qty * factor(x, p.unit), 0);
      if (gap <= 0) continue;
      if (matches.length) matches[0].qty += gap;
      else
        d.shopping.push({
          id: id(),
          name: p.name,
          unit: p.unit,
          qty: gap,
          cat: ['白米', '乾金針', '馬鈴薯', '義大利麵', '乾紫菜', '乾海帶芽', '咖哩塊'].includes(p.key)
            ? 2
            : ['醬油', '麻油', '白醋', '糖', '米酒', '味噌'].includes(p.key)
              ? 3
              : 1,
        });
    }
  }
  function consume(d, uses, values) {
    for (const u of uses) {
      const amount = Number(values[u.id] ?? u.amount);
      if (amount === 0) continue;
      const x = d.items.find((x) => x.id === u.id);
      if (!x || left(x) < 0 || !Number.isInteger(amount) || amount < 0 || amount > x.qty * u.scale)
        throw Error('請核對庫存數量與效期。');
      const remaining = x.qty * u.scale - amount;
      x.qty = Math.floor(remaining / u.scale);
      const loose = remaining % u.scale;
      if (loose) {
        // Unopened packages retain their conversion. The opened one becomes loose units.
        const part = { ...x, qty: loose, unit: u.unit, grams: 0, toggle: false, low: 0 };
        delete part.packSize;
        delete part.packUnit;
        if (x.qty) d.items.push({ ...part, id: id() });
        else {
          delete x.packSize;
          delete x.packUnit;
          Object.assign(x, part);
        }
      }
    }
  }
  function parseUsage(d, text) {
    let out = {},
      unknown = [];
    for (let part of text
      .split(/[,，、\n;；]+/)
      .map((x) => x.trim())
      .filter(Boolean)) {
      const m = part.match(/^(.+?)\s*(\d+)\s*([^\d\s]+)$/);
      if (!m) {
        unknown.push(part);
        continue;
      }
      const list = fresh(d).filter(
        (x) => x.name.includes(m[1].trim()) && sameCount(ingredient(x.name), x.unit, m[3]),
      );
      if (list.length !== 1 || !Number(m[2])) unknown.push(part);
      else out[list[0].id] = (out[list[0].id] || 0) + Number(m[2]);
    }
    return { out, unknown };
  }
  return {
    cats,
    photo,
    id,
    date,
    left,
    empty,
    item,
    demo,
    valid,
    split,
    lists,
    buy,
    fresh,
    ingredient,
    recipeUnit,
    factor,
    recipes,
    combinations,
    menus,
    budget,
    addMissing,
    consume,
    parseUsage,
  };
})();
if (typeof module !== 'undefined') module.exports = Pantry;
