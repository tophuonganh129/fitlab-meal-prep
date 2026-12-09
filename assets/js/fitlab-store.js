/**
 * FITLAB MEAL PREP - CORE DATA STORE, BUSINESS LOGIC & REALTIME ENGINE
 * Hỗ trợ chạy song song 2 chế độ:
 * 1) Fullstack Mode (khi chạy node server.js): Đồng bộ REST API + WebSocket đa thiết bị.
 * 2) Standalone Mode (mở trực tiếp HTML / Live Server): Đồng bộ tức thì qua localStorage + BroadcastChannel.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'fitlab_db_v2';
  const SESSION_KEY = 'fitlab_session_v2';
  const CHANNEL_NAME = 'fitlab_realtime_channel';

  const ROLE_HOME = {
    member: 'modules/2_member_portal/inbody_allergy.html',
    kitchen: 'modules/3_kitchen_kds/kds_board.html',
    counter: 'modules/4_counter_lounge/handover_scan.html',
    coach: 'modules/5_admin_system/macro_config.html',
    admin: 'modules/5_admin_system/dish_recipe.html'
  };

  const ROLE_LABELS = {
    member: 'Hội viên',
    kitchen: 'Bếp trưởng / Bếp',
    counter: 'Lễ tân Quầy Lounge',
    coach: 'HLV / Chuyên gia Dinh dưỡng',
    admin: 'Quản trị viên'
  };

  const INGREDIENT_ALLERGENS = {
    'ING-SALMON': ['seafood'],
    'ING-SHRIMP': ['seafood'],
    'ING-TOFU': ['soy']
  };

  const ORDER_STATUS_META = {
    PENDING: { label: 'Chờ nấu', badgeClass: 'bg-slate-200 text-slate-800', kdsClass: 'bg-slate-700 text-slate-200', step: 1 },
    COOKING: { label: 'Đang nấu', badgeClass: 'bg-amber-100 text-amber-800', kdsClass: 'bg-amber-500/20 text-amber-300 border border-amber-500/40', step: 2 },
    COOKED: { label: 'Nấu xong', badgeClass: 'bg-sky-100 text-sky-800', kdsClass: 'bg-sky-500/20 text-sky-300 border border-sky-500/40', step: 3 },
    READY: { label: 'Ra quầy', badgeClass: 'bg-emerald-100 text-emerald-800', kdsClass: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40', step: 4 },
    COMPLETED: { label: 'Đã nhận', badgeClass: 'bg-blue-100 text-blue-800', kdsClass: 'bg-blue-500/20 text-blue-300', step: 5 },
    NO_SHOW: { label: 'Quá hạn nhận (No-show)', badgeClass: 'bg-rose-100 text-rose-800', kdsClass: 'bg-rose-500/20 text-rose-300', step: 0 },
    CANCELLED: { label: 'Đã hủy', badgeClass: 'bg-stone-200 text-stone-500', kdsClass: 'bg-stone-700 text-stone-400', step: 0 }
  };

  const ALLERGENS_CATALOG = [
    { code: 'peanut', name: 'Đậu phộng / Lạc', icon: '🥜' },
    { code: 'seafood', name: 'Hải sản có vỏ', icon: '🦐' },
    { code: 'dairy', name: 'Sữa & Lactose', icon: '🥛' },
    { code: 'gluten', name: 'Gluten (Lúa mì)', icon: '🌾' },
    { code: 'egg', name: 'Trứng', icon: '🥚' },
    { code: 'soy', name: 'Đậu nành', icon: '🌱' }
  ];

  const SHIFTS = [
    { id: '11:30 - 12:30', label: 'Ca Trưa (11:30 - 12:30)', peak: false },
    { id: '17:00 - 18:00', label: 'Ca Cao Điểm 1 (17:00 - 18:00)', peak: true },
    { id: '18:00 - 19:00', label: 'Ca Cao Điểm 2 (18:00 - 19:00)', peak: true },
    { id: '19:00 - 20:00', label: 'Ca Tối (19:00 - 20:00)', peak: true }
  ];

  function todayStr(offsetDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  function formatDateVN(isoDate) {
    if (!isoDate || !isoDate.includes('-')) return isoDate || '';
    const [y, m, d] = isoDate.split('-');
    return `${d}/${m}/${y}`;
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeText(str) {
    return String(str || '').normalize('NFC').toLowerCase().trim();
  }

  // Deterministic lightweight hash for client-side verification (server uses salted PBKDF2)
  function hashPasswordClient(pwd) {
    let h = 2166136261;
    const s = 'FitLabSalt2026#' + pwd;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24);
    }
    return 'flh_' + (h >>> 0).toString(16);
  }

  function createDefaultDatabase() {
    const t0 = todayStr(0);
    const t1 = todayStr(1);
    const tMinus1 = todayStr(-1);
    const tMinus5 = todayStr(-5);
    const tMinus12 = todayStr(-12);

    const defaultPassHash = hashPasswordClient('123456');

    const users = [
      {
        id: 'USR-ADMIN-01',
        name: 'Quản Trị Viên FitLab',
        email: 'admin@fitlab.vn',
        phone: '0900112233',
        passwordHash: defaultPassHash,
        role: 'admin',
        status: 'active',
        gender: 'male',
        age: 32,
        createdAt: tMinus12
      },
      {
        id: 'USR-KITCHEN-01',
        name: 'Trần Minh Thành (Bếp trưởng)',
        email: 'bep@fitlab.vn',
        phone: '0987654321',
        passwordHash: defaultPassHash,
        role: 'kitchen',
        status: 'active',
        gender: 'male',
        age: 35,
        createdAt: tMinus12
      },
      {
        id: 'USR-COUNTER-01',
        name: 'Lê Thu Ngân (Quầy Lounge)',
        email: 'quay@fitlab.vn',
        phone: '0933445566',
        passwordHash: defaultPassHash,
        role: 'counter',
        status: 'active',
        gender: 'female',
        age: 24,
        createdAt: tMinus12
      },
      {
        id: 'USR-COACH-01',
        name: 'Nguyễn Gia Bảo (HLV Dinh dưỡng)',
        email: 'hlv@fitlab.vn',
        phone: '0944556677',
        passwordHash: defaultPassHash,
        role: 'coach',
        status: 'active',
        gender: 'male',
        age: 28,
        createdAt: tMinus12
      },
      {
        id: 'USR-MEM-01',
        name: 'Nguyễn Minh Khôi',
        email: 'hoivien@fitlab.vn',
        phone: '0912345678',
        passwordHash: defaultPassHash,
        role: 'member',
        status: 'active',
        memberCode: 'MEM-8899',
        gymCardCode: 'GYM-FIT-8899',
        gender: 'male',
        age: 26,
        allergens: ['peanut', 'seafood'],
        allergyNotes: '',
        packageName: 'Gói Fit Pro 30 Suất',
        remainingCredits: 18,
        totalCredits: 30,
        packageExpiresAt: todayStr(45),
        createdAt: tMinus12
      },
      {
        id: 'USR-MEM-02',
        name: 'Phạm Thảo Vy',
        email: 'thaovy@fitlab.vn',
        phone: '0918765432',
        passwordHash: defaultPassHash,
        role: 'member',
        status: 'active',
        memberCode: 'MEM-8901',
        gymCardCode: 'GYM-FIT-8901',
        gender: 'female',
        age: 24,
        allergens: ['dairy'],
        allergyNotes: 'Không dùng phô mai, bơ sữa động vật',
        packageName: 'Gói Khởi Động 15 Suất',
        remainingCredits: 9,
        totalCredits: 15,
        packageExpiresAt: todayStr(22),
        createdAt: tMinus12
      },
      {
        id: 'USR-MEM-03',
        name: 'Lê Hoàng Nam',
        email: 'hoangnam@fitlab.vn',
        phone: '0915556677',
        passwordHash: defaultPassHash,
        role: 'member',
        status: 'active',
        memberCode: 'MEM-8902',
        gymCardCode: 'GYM-FIT-8902',
        gender: 'male',
        age: 29,
        allergens: [],
        allergyNotes: '',
        packageName: 'Gói Transformation 60 Suất',
        remainingCredits: 45,
        totalCredits: 60,
        packageExpiresAt: todayStr(75),
        createdAt: tMinus12
      }
    ];

    const inbodyHistory = {
      'USR-MEM-01': [
        { id: 'INB-1', date: tMinus12, height: 175, weight: 74.8, bodyFat: 18.4, muscleMass: 33.8, goal: 'cut', pal: 1.55 },
        { id: 'INB-2', date: tMinus5, height: 175, weight: 73.6, bodyFat: 17.5, muscleMass: 34.3, goal: 'cut', pal: 1.55 },
        { id: 'INB-3', date: t0, height: 175, weight: 72.5, bodyFat: 16.5, muscleMass: 34.8, goal: 'maintain', pal: 1.55 }
      ],
      'USR-MEM-02': [
        { id: 'INB-4', date: tMinus5, height: 162, weight: 56.2, bodyFat: 24.0, muscleMass: 22.8, goal: 'cut', pal: 1.375 },
        { id: 'INB-5', date: t0, height: 162, weight: 55.4, bodyFat: 23.1, muscleMass: 23.1, goal: 'cut', pal: 1.55 }
      ],
      'USR-MEM-03': [
        { id: 'INB-6', date: t0, height: 178, weight: 78.0, bodyFat: 14.2, muscleMass: 38.6, goal: 'bulk', pal: 1.725 }
      ]
    };

    const nutritionConfig = {
      bmrFormula: 'mifflin',
      palLevels: [
        { key: '1.2', label: 'Ít vận động (Văn phòng, không tập)', factor: 1.2 },
        { key: '1.375', label: 'Vận động nhẹ (1 - 3 buổi/tuần)', factor: 1.375 },
        { key: '1.55', label: 'Vận động vừa (3 - 5 buổi/tuần)', factor: 1.55 },
        { key: '1.725', label: 'Vận động nặng (6 - 7 buổi/tuần)', factor: 1.725 },
        { key: '1.9', label: 'Vận động viên (2 buổi/ngày)', factor: 1.9 }
      ],
      goals: {
        cut: { label: 'Giảm mỡ siết cơ (-20% Calo)', kcalMultiplier: 0.80, proteinPct: 40, carbPct: 35, fatPct: 25, mealsPerDay: 3 },
        maintain: { label: 'Giữ dáng & Cân bằng (Maintain)', kcalMultiplier: 1.00, proteinPct: 30, carbPct: 45, fatPct: 25, mealsPerDay: 3 },
        bulk: { label: 'Tăng cơ nạc (+10% Calo)', kcalMultiplier: 1.10, proteinPct: 30, carbPct: 50, fatPct: 20, mealsPerDay: 3 }
      }
    };

    const ingredients = [
      { id: 'ING-CHICKEN', name: 'Ức gà phi lê tươi', lossRatePct: 20, costPerKg: 95000 },
      { id: 'ING-SALMON', name: 'Cá hồi Nauy phi lê', lossRatePct: 15, costPerKg: 420000 },
      { id: 'ING-BEEF', name: 'Thăn bò Úc', lossRatePct: 22, costPerKg: 320000 },
      { id: 'ING-SHRIMP', name: 'Tôm sú bóc vỏ', lossRatePct: 25, costPerKg: 260000 },
      { id: 'ING-PORK', name: 'Thịt heo thăn nạc', lossRatePct: 18, costPerKg: 130000 },
      { id: 'ING-DUCK', name: 'Ức vịt phi lê', lossRatePct: 22, costPerKg: 180000 },
      { id: 'ING-TOFU', name: 'Đậu hũ non hữu cơ', lossRatePct: 5, costPerKg: 45000 },
      { id: 'ING-RICE', name: 'Gạo lứt hữu cơ', lossRatePct: -120, costPerKg: 38000 },
      { id: 'ING-SWEETPOTATO', name: 'Khoai lang mật Đà Lạt', lossRatePct: 12, costPerKg: 32000 },
      { id: 'ING-QUINOA', name: 'Hạt Diêm mạch (Quinoa)', lossRatePct: -100, costPerKg: 165000 },
      { id: 'ING-BROCCOLI', name: 'Bông cải xanh', lossRatePct: 15, costPerKg: 48000 },
      { id: 'ING-ASPARAGUS', name: 'Măng tây xanh', lossRatePct: 18, costPerKg: 140000 },
      { id: 'ING-SALAD', name: 'Xà lách Roman & Rau mầm', lossRatePct: 10, costPerKg: 55000 }
    ];

    const dishes = [
      {
        id: 'DISH-01', emoji: '🍗', category: 'Ức gà',
        name: 'Ức gà áp chảo thảo mộc & Cơm gạo lứt',
        description: 'Ức gà ướp hương thảo áp chảo ít dầu, cơm gạo lứt dẻo và bông cải xanh luộc giữ giòn.',
        calories: 520, protein: 48, carb: 55, fat: 11, allergens: [], isOutOfStock: false,
        recipes: [
          { ingredientId: 'ING-CHICKEN', cookedGram: 165 },
          { ingredientId: 'ING-RICE', cookedGram: 180 },
          { ingredientId: 'ING-BROCCOLI', cookedGram: 120 }
        ]
      },
      {
        id: 'DISH-02', emoji: '🍯', category: 'Ức gà',
        name: 'Ức gà nướng mật ong mù tạt & Khoai lang hấp',
        description: 'Ức gà nướng mềm mọng kết hợp khoai lang mật hấp và măng tây xanh.',
        calories: 514, protein: 46, carb: 54, fat: 11, allergens: [], isOutOfStock: false, isActive: true,
        recipes: [
          { ingredientId: 'ING-CHICKEN', cookedGram: 160 },
          { ingredientId: 'ING-SWEETPOTATO', cookedGram: 170 },
          { ingredientId: 'ING-ASPARAGUS', cookedGram: 100 }
        ]
      },
      {
        id: 'DISH-03', emoji: '🥗', category: 'Salad',
        name: 'Salad ức gà sốt mè rang & Trứng lòng đào',
        description: 'Salad tươi mát giàu chất xơ cùng ức gà xé, trứng gà ta và mè rang.',
        calories: 498, protein: 45, carb: 42, fat: 16, allergens: ['egg', 'soy'], isOutOfStock: false, isActive: true,
        recipes: [
          { ingredientId: 'ING-CHICKEN', cookedGram: 150 },
          { ingredientId: 'ING-SALAD', cookedGram: 160 },
          { ingredientId: 'ING-SWEETPOTATO', cookedGram: 100 }
        ]
      },
      {
        id: 'DISH-04', emoji: '🥩', category: 'Thịt bò',
        name: 'Bò lúc lắc áp chảo tiêu đen & Cơm gạo lứt',
        description: 'Thăn bò Úc áp chảo lửa lớn cùng ớt chuông và cơm gạo lứt hữu cơ.',
        calories: 539, protein: 46, carb: 53, fat: 15, allergens: ['soy'], isOutOfStock: false, isActive: true,
        recipes: [
          { ingredientId: 'ING-BEEF', cookedGram: 160 },
          { ingredientId: 'ING-RICE', cookedGram: 175 },
          { ingredientId: 'ING-BROCCOLI', cookedGram: 110 }
        ]
      },
      {
        id: 'DISH-05', emoji: '🍛', category: 'Thịt bò',
        name: 'Thăn bò Úc sốt nấm & Hạt Quinoa',
        description: 'Bò thăn mềm kết hợp siêu thực phẩm Quinoa và bông cải xanh hấp.',
        calories: 540, protein: 47, carb: 51, fat: 15, allergens: [], isOutOfStock: false,
        recipes: [
          { ingredientId: 'ING-BEEF', cookedGram: 160 },
          { ingredientId: 'ING-QUINOA', cookedGram: 160 },
          { ingredientId: 'ING-BROCCOLI', cookedGram: 120 }
        ]
      },
      {
        id: 'DISH-06', emoji: '🐟', category: 'Cá & Hải sản',
        name: 'Cá hồi Nauy nướng sốt cam & Khoai lang tím',
        description: 'Giàu Omega-3 tự nhiên, nướng giữ ẩm cùng khoai lang tím và măng tây.',
        calories: 560, protein: 42, carb: 48, fat: 22, allergens: ['seafood'], isOutOfStock: false,
        recipes: [
          { ingredientId: 'ING-SALMON', cookedGram: 150 },
          { ingredientId: 'ING-SWEETPOTATO', cookedGram: 160 },
          { ingredientId: 'ING-ASPARAGUS', cookedGram: 100 }
        ]
      },
      {
        id: 'DISH-07', emoji: '🧈', category: 'Cá & Hải sản',
        name: 'Cá hồi áp chảo sốt bơ tỏi & Măng tây',
        description: 'Cá hồi tươi áp chảo giòn da với sốt bơ tỏi thơm nhẹ và măng tây.',
        calories: 585, protein: 43, carb: 36, fat: 28, allergens: ['seafood', 'dairy'], isOutOfStock: false,
        recipes: [
          { ingredientId: 'ING-SALMON', cookedGram: 155 },
          { ingredientId: 'ING-QUINOA', cookedGram: 110 },
          { ingredientId: 'ING-ASPARAGUS', cookedGram: 130 }
        ]
      },
      {
        id: 'DISH-08', emoji: '🦐', category: 'Cá & Hải sản',
        name: 'Tôm sú hấp sả chanh & Miến gạo lứt trộn',
        description: 'Tôm sú tươi ngọt thịt ít béo, dùng kèm miến gạo lứt và sốt đậu phộng nhẹ.',
        calories: 470, protein: 42, carb: 54, fat: 8, allergens: ['seafood', 'peanut'], isOutOfStock: false,
        recipes: [
          { ingredientId: 'ING-SHRIMP', cookedGram: 170 },
          { ingredientId: 'ING-RICE', cookedGram: 160 },
          { ingredientId: 'ING-SALAD', cookedGram: 120 }
        ]
      },
      {
        id: 'DISH-09', emoji: '🍖', category: 'Thịt heo',
        name: 'Thịt heo thăn nướng ngũ vị & Cơm gạo lứt',
        description: 'Thăn heo nạc ướp ngũ vị nướng lò không dầu, cân bằng đạm và tinh bột.',
        calories: 525, protein: 46, carb: 56, fat: 11, allergens: ['soy'], isOutOfStock: false, isActive: true,
        recipes: [
          { ingredientId: 'ING-PORK', cookedGram: 165 },
          { ingredientId: 'ING-RICE', cookedGram: 180 },
          { ingredientId: 'ING-BROCCOLI', cookedGram: 115 }
        ]
      },
      {
        id: 'DISH-10', emoji: '🦆', category: 'Gia cầm',
        name: 'Ức vịt áp chảo sốt cam & Khoai lang mật',
        description: 'Ức vịt lọc da áp chảo chuẩn vị, ít béo cùng khoai lang mật.',
        calories: 542, protein: 45, carb: 53, fat: 15, allergens: [], isOutOfStock: false,
        recipes: [
          { ingredientId: 'ING-DUCK', cookedGram: 155 },
          { ingredientId: 'ING-SWEETPOTATO', cookedGram: 170 },
          { ingredientId: 'ING-ASPARAGUS', cookedGram: 100 }
        ]
      },
      {
        id: 'DISH-11', emoji: '🥜', category: 'Thịt bò',
        name: 'Cơm gạo lứt bò băm sốt đậu phộng kiểu Thái',
        description: 'Bò băm xào húng quế đậm vị cùng sốt đậu phộng rang.',
        calories: 530, protein: 44, carb: 52, fat: 16, allergens: ['peanut', 'soy'], isOutOfStock: false,
        recipes: [
          { ingredientId: 'ING-BEEF', cookedGram: 150 },
          { ingredientId: 'ING-RICE', cookedGram: 175 },
          { ingredientId: 'ING-BROCCOLI', cookedGram: 100 }
        ]
      },
      {
        id: 'DISH-12', emoji: '🥬', category: 'Món chay',
        name: 'Đậu hũ non sốt nấm Đông Cô & Quinoa (Chay)',
        description: 'Đạm thực vật thanh đạm kết hợp hạt Quinoa và bông cải xanh.',
        calories: 485, protein: 32, carb: 60, fat: 13, allergens: ['soy', 'gluten'], isOutOfStock: false,
        recipes: [
          { ingredientId: 'ING-TOFU', cookedGram: 220 },
          { ingredientId: 'ING-QUINOA', cookedGram: 170 },
          { ingredientId: 'ING-BROCCOLI', cookedGram: 130 }
        ]
      },
      {
        id: 'DISH-13', emoji: '🍗', category: 'Ức gà',
        name: 'Cơm gà xé Phô mai ít béo & Bông cải xanh',
        description: 'Ức gà xé mềm phủ phô mai tách béo nướng nhẹ, giàu protein.',
        calories: 515, protein: 47, carb: 52, fat: 12, allergens: ['dairy'], isOutOfStock: false,
        recipes: [
          { ingredientId: 'ING-CHICKEN', cookedGram: 165 },
          { ingredientId: 'ING-RICE', cookedGram: 170 },
          { ingredientId: 'ING-BROCCOLI', cookedGram: 120 }
        ]
      }
    ];

    const packages = [
      { id: 'PKG-15', name: 'Gói Khởi Động 15 Suất', credits: 15, days: 30, price: 1125000 },
      { id: 'PKG-30', name: 'Gói Fit Pro 30 Suất', credits: 30, days: 45, price: 2100000 },
      { id: 'PKG-60', name: 'Gói Transformation 60 Suất', credits: 60, days: 90, price: 3900000 }
    ];

    const packageSales = [
      { id: 'SALE-01', userId: 'USR-MEM-01', userName: 'Nguyễn Minh Khôi', packageName: 'Gói Fit Pro 30 Suất', credits: 30, amount: 2100000, date: tMinus12, soldBy: 'Lê Thu Ngân' },
      { id: 'SALE-02', userId: 'USR-MEM-02', userName: 'Phạm Thảo Vy', packageName: 'Gói Khởi Động 15 Suất', credits: 15, amount: 1125000, date: tMinus5, soldBy: 'Lê Thu Ngân' },
      { id: 'SALE-03', userId: 'USR-MEM-03', userName: 'Lê Hoàng Nam', packageName: 'Gói Transformation 60 Suất', credits: 60, amount: 3900000, date: tMinus1, soldBy: 'Lê Thu Ngân' }
    ];

    const orders = [
      {
        id: 'ORD-1024', userId: 'USR-MEM-01', customerName: 'Nguyễn Minh Khôi', memberCode: 'MEM-8899', gymCardCode: 'GYM-FIT-8899',
        dishId: 'DISH-01', dishName: 'Ức gà áp chảo thảo mộc & Cơm gạo lứt',
        date: t0, shift: '17:00 - 18:00', diningMode: 'takeaway', status: 'COOKING',
        pickupPin: '8899', allergens: ['peanut', 'seafood'], allergyNotes: 'Tuyệt đối không dùng sốt lạc & hải sản',
        calories: 520, protein: 48, carb: 55, fat: 11, createdAt: new Date().toISOString()
      },
      {
        id: 'ORD-1025', userId: 'USR-MEM-02', customerName: 'Phạm Thảo Vy', memberCode: 'MEM-8901', gymCardCode: 'GYM-FIT-8901',
        dishId: 'DISH-04', dishName: 'Bò lúc lắc áp chảo tiêu đen & Cơm gạo lứt',
        date: t0, shift: '17:00 - 18:00', diningMode: 'lounge', status: 'PENDING',
        pickupPin: '4521', allergens: ['dairy'], allergyNotes: 'Không dùng phô mai, bơ sữa động vật',
        calories: 535, protein: 46, carb: 53, fat: 14, createdAt: new Date().toISOString()
      },
      {
        id: 'ORD-1026', userId: 'USR-MEM-03', customerName: 'Lê Hoàng Nam', memberCode: 'MEM-8902', gymCardCode: 'GYM-FIT-8902',
        dishId: 'DISH-06', dishName: 'Cá hồi Nauy nướng sốt cam & Khoai lang tím',
        date: t0, shift: '17:00 - 18:00', diningMode: 'lounge', status: 'COOKED',
        pickupPin: '7734', allergens: [], allergyNotes: '',
        calories: 560, protein: 42, carb: 48, fat: 22, createdAt: new Date().toISOString()
      },
      {
        id: 'ORD-1027', userId: 'USR-MEM-01', customerName: 'Nguyễn Minh Khôi', memberCode: 'MEM-8899', gymCardCode: 'GYM-FIT-8899',
        dishId: 'DISH-05', dishName: 'Thăn bò Úc sốt nấm & Hạt Quinoa',
        date: t0, shift: '18:00 - 19:00', diningMode: 'takeaway', status: 'READY',
        pickupPin: '9102', allergens: ['peanut', 'seafood'], allergyNotes: 'Tuyệt đối không dùng sốt lạc & hải sản',
        calories: 540, protein: 47, carb: 51, fat: 15, readyAt: '17:45', createdAt: new Date().toISOString()
      },
      {
        id: 'ORD-1028', userId: 'USR-MEM-02', customerName: 'Phạm Thảo Vy', memberCode: 'MEM-8901', gymCardCode: 'GYM-FIT-8901',
        dishId: 'DISH-02', dishName: 'Ức gà nướng mật ong mù tạt & Khoai lang hấp',
        date: t0, shift: '18:00 - 19:00', diningMode: 'lounge', status: 'READY',
        pickupPin: '3318', allergens: ['dairy'], allergyNotes: 'Không dùng phô mai, bơ sữa động vật',
        calories: 510, protein: 46, carb: 54, fat: 10, readyAt: '17:50', createdAt: new Date().toISOString()
      },
      {
        id: 'ORD-1029', userId: 'USR-MEM-03', customerName: 'Lê Hoàng Nam', memberCode: 'MEM-8902', gymCardCode: 'GYM-FIT-8902',
        dishId: 'DISH-09', dishName: 'Thịt heo thăn nướng ngũ vị & Cơm gạo lứt',
        date: t0, shift: '11:30 - 12:30', diningMode: 'lounge', status: 'NO_SHOW',
        pickupPin: '6610', allergens: [], allergyNotes: '',
        calories: 525, protein: 46, carb: 56, fat: 12, createdAt: new Date().toISOString()
      },
      {
        id: 'ORD-1030', userId: 'USR-MEM-01', customerName: 'Nguyễn Minh Khôi', memberCode: 'MEM-8899', gymCardCode: 'GYM-FIT-8899',
        dishId: 'DISH-02', dishName: 'Ức gà nướng mật ong mù tạt & Khoai lang hấp',
        date: t0, shift: '19:00 - 20:00', diningMode: 'lounge', status: 'PENDING',
        pickupPin: '8811', allergens: ['peanut', 'seafood'], allergyNotes: 'Tuyệt đối không dùng sốt lạc & hải sản',
        calories: 510, protein: 46, carb: 54, fat: 10, createdAt: new Date().toISOString()
      },
      {
        id: 'ORD-1031', userId: 'USR-MEM-01', customerName: 'Nguyễn Minh Khôi', memberCode: 'MEM-8899', gymCardCode: 'GYM-FIT-8899',
        dishId: 'DISH-01', dishName: 'Ức gà áp chảo thảo mộc & Cơm gạo lứt',
        date: t1, shift: '17:00 - 18:00', diningMode: 'lounge', status: 'PENDING',
        pickupPin: '5209', allergens: ['peanut', 'seafood'], allergyNotes: 'Tuyệt đối không dùng sốt lạc & hải sản',
        calories: 520, protein: 48, carb: 55, fat: 11, createdAt: new Date().toISOString()
      },
      {
        id: 'ORD-1020', userId: 'USR-MEM-03', customerName: 'Lê Hoàng Nam', memberCode: 'MEM-8902', gymCardCode: 'GYM-FIT-8902',
        dishId: 'DISH-01', dishName: 'Ức gà áp chảo thảo mộc & Cơm gạo lứt',
        date: tMinus1, shift: '17:00 - 18:00', diningMode: 'lounge', status: 'COMPLETED',
        pickupPin: '2114', allergens: [], allergyNotes: '',
        calories: 520, protein: 48, carb: 55, fat: 11, completedAt: '17:25', createdAt: new Date(Date.now() - 86400000).toISOString()
      }
    ];

    const auditLogs = [
      {
        id: 'AUD-01',
        actorName: 'Quản Trị Viên FitLab',
        actorRole: 'admin',
        action: 'SEED_INIT',
        target: 'Hệ thống FitLab',
        details: 'Khởi tạo dữ liệu chuẩn ban đầu (4 vai trò, 13 món ăn, 8 đơn hàng mẫu)',
        timestamp: new Date().toISOString()
      },
      {
        id: 'AUD-02',
        actorName: 'Nguyễn Minh Khôi',
        actorRole: 'member',
        action: 'UPDATE_ALLERGY',
        target: 'MEM-8899',
        details: 'Khai báo dị ứng: Đậu phộng, Hải sản có vỏ',
        timestamp: new Date(Date.now() - 3600000).toISOString()
      },
      {
        id: 'AUD-03',
        actorName: 'Trần Minh Thành (Bếp trưởng)',
        actorRole: 'kitchen',
        action: 'KDS_STATUS_CHANGE',
        target: 'ORD-1027',
        details: 'Chuyển trạng thái đơn #ORD-1027 sang Ra quầy',
        timestamp: new Date(Date.now() - 1200000).toISOString()
      }
    ];

    const memberPackages = [
      { id: 'MPKG-01', userId: 'USR-MEM-01', packageId: 'PKG-30', packageName: 'Gói Fit Pro 30 Suất', totalCredits: 30, remainingCredits: 18, amount: 2100000, purchasedAt: tMinus12, expiresAt: todayStr(45) },
      { id: 'MPKG-02', userId: 'USR-MEM-02', packageId: 'PKG-15', packageName: 'Gói Khởi Động 15 Suất', totalCredits: 15, remainingCredits: 9, amount: 1125000, purchasedAt: tMinus5, expiresAt: todayStr(22) },
      { id: 'MPKG-03', userId: 'USR-MEM-03', packageId: 'PKG-60', packageName: 'Gói Transformation 60 Suất', totalCredits: 60, remainingCredits: 45, amount: 3900000, purchasedAt: tMinus1, expiresAt: todayStr(75) }
    ];

    return {
      version: 2,
      users,
      inbodyHistory,
      nutritionConfig,
      ingredients,
      dishes,
      packages,
      memberPackages,
      packageSales,
      orders,
      reconciliationLocks: [],
      auditLogs,
      simulatedTime: null // { h, m } or null
    };
  }

  class FitLabStoreClass {
    constructor() {
      this.channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;
      this.listeners = [];
      this.ws = null;
      this.isServerMode = false;
      this._wsEnabled = false;
      this._wsReconnectTimer = null;
      this._serverTimeOffset = 0;
      this._pendingOtp = null;
      this._writeSeq = 0;
      this._serverPollTimer = null;

      if (this.channel) {
        this.channel.onmessage = (ev) => {
          if (ev.data && ev.data.type === 'DB_UPDATED') {
            this._notifyListeners(ev.data.event || 'sync', ev.data.payload);
          }
        };
      }

      if (typeof window !== 'undefined') {
        window.addEventListener('storage', (e) => {
          if (e.key === STORAGE_KEY) {
            this._notifyListeners('sync', {});
          }
        });
        window.addEventListener('focus', () => {
          this._notifyListeners('sync', {});
        });
      }

      this.ensureInitialized();
      this._lastRawDB = localStorage.getItem(STORAGE_KEY) || '';
      this._startSyncWatcher();
      this._tryConnectBackend();
    }

    _startSyncWatcher() {
      if (typeof window === 'undefined') return;
      setInterval(() => {
        const currentRaw = localStorage.getItem(STORAGE_KEY) || '';
        if (currentRaw && currentRaw !== this._lastRawDB) {
          this._lastRawDB = currentRaw;
          this._notifyListeners('sync', {});
        }
      }, 700);
    }

    _migrateDB(db) {
      if (!db.nutritionConfig) db.nutritionConfig = createDefaultDatabase().nutritionConfig;
      if (!db.nutritionConfig.bmrFormula) db.nutritionConfig.bmrFormula = 'mifflin';
      if (!Array.isArray(db.users)) db.users = [];
      if (!db._coachSeeded) {
        const hasCoach = db.users.some(u => u.id === 'USR-COACH-01' || normalizeText(u.email) === 'hlv@fitlab.vn');
        if (!hasCoach) {
          const defaultCoach = createDefaultDatabase().users.find(u => u.id === 'USR-COACH-01');
          if (defaultCoach) {
            const counterIdx = db.users.findIndex(u => u.role === 'counter');
            if (counterIdx >= 0) db.users.splice(counterIdx + 1, 0, defaultCoach);
            else db.users.push(defaultCoach);
          }
        }
        db._coachSeeded = true;
      }
      if (!Array.isArray(db.dishes)) db.dishes = [];
      db.dishes.forEach(d => {
        if (d.isActive === undefined) d.isActive = true;
      });
      if (!Array.isArray(db.memberPackages)) {
        db.memberPackages = (db.users || [])
          .filter(u => u.role === 'member' && (u.remainingCredits || 0) > 0)
          .map((u, idx) => ({
            id: 'MPKG-MIG-' + (idx + 1),
            userId: u.id,
            packageId: 'PKG-LEGACY',
            packageName: u.packageName || 'Gói FitLab Hiện Hành',
            totalCredits: u.totalCredits || u.remainingCredits || 15,
            remainingCredits: u.remainingCredits || 0,
            amount: 0,
            purchasedAt: u.createdAt || todayStr(0),
            expiresAt: u.packageExpiresAt || todayStr(30)
          }));
      }
      if (!Array.isArray(db.reconciliationLocks)) db.reconciliationLocks = [];
      if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
      if (!Array.isArray(db.packageSales)) db.packageSales = [];
      if (!db._trialPkgCleaned) {
        (db.users || []).forEach(u => {
          if (u.role === 'member' && u.packageName === 'Gói Trải Nghiệm 15 Suất') {
            const hasOrders = (db.orders || []).some(o => o.userId === u.id);
            const hasPaidSale = (db.packageSales || []).some(s => s.userId === u.id && (s.amount || 0) > 0);
            if (!hasOrders && !hasPaidSale) {
              u.packageName = null;
              u.remainingCredits = 0;
              u.totalCredits = 0;
              u.packageExpiresAt = null;
              if (u.gymCardCode === ('GYM-FIT-' + String(u.id).replace('USR-MEM-', ''))) {
                u.gymCardCode = null;
              }
              db.memberPackages = db.memberPackages.filter(mp => !(mp.userId === u.id && mp.packageName === 'Gói Trải Nghiệm 15 Suất' && (mp.amount || 0) === 0));
            }
          }
        });
        db._trialPkgCleaned = true;
      }
      return db;
    }

    ensureInitialized() {
      let raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const db = createDefaultDatabase();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
        return db;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || parsed.version !== 2) {
          const db = createDefaultDatabase();
          localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
          return db;
        }
        return this._migrateDB(parsed);
      } catch (e) {
        const db = createDefaultDatabase();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
        return db;
      }
    }

    getDB() {
      return this.ensureInitialized();
    }

    saveDB(db, eventName = 'sync', payload = {}) {
      const serialized = JSON.stringify(db);
      this._lastRawDB = serialized;
      this._writeSeq += 1;
      localStorage.setItem(STORAGE_KEY, serialized);
      if (this.channel) {
        this.channel.postMessage({ type: 'DB_UPDATED', event: eventName, payload });
      }
      if (this.isServerMode) {
        this._pushStateToServer(db, eventName, payload);
      }
      this._notifyListeners(eventName, payload);
    }

    resetDemoData() {
      const db = createDefaultDatabase();
      this.saveDB(db, 'reset', {});
      return db;
    }

    subscribe(fn) {
      this.listeners.push(fn);
      return () => {
        this.listeners = this.listeners.filter(l => l !== fn);
      };
    }

    _notifyListeners(event, payload) {
      this.listeners.forEach(fn => {
        try { fn(event, payload, this.getDB()); } catch (err) { console.error(err); }
      });
    }

    async _tryConnectBackend() {
      if (typeof window === 'undefined' || window.location.protocol === 'file:') return;
      try {
        const res = await fetch('/api/health');
        if (!res.ok) return;
        const health = await res.json().catch(() => ({}));
        this.isServerMode = true;
        if (typeof health.serverTime === 'number') {
          this._serverTimeOffset = health.serverTime - Date.now();
        } else {
          this._syncServerTime();
        }

        const stateRes = await fetch('/api/state');
        if (stateRes.ok) {
          const serverDb = await stateRes.json();
          if (serverDb && serverDb.version === 2) {
            const migrated = this._migrateDB(serverDb);
            const serialized = JSON.stringify(migrated);
            this._lastRawDB = serialized;
            localStorage.setItem(STORAGE_KEY, serialized);
            this._notifyListeners('sync', {});
          } else {
            // Lần đầu chạy server: đẩy dữ liệu mẫu lên server
            await this._pushStateToServer(this.getDB(), 'sync', {});
            this._notifyListeners('sync', {});
          }
        }

        if (health.websocket !== false) {
          this._wsEnabled = true;
          this._connectWebSocket();
        }

        this._startServerPoll();
      } catch (e) {
        this.isServerMode = false;
      }
    }

    async _syncServerTime() {
      try {
        const t0 = Date.now();
        const res = await fetch('/api/time', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        const t1 = Date.now();
        if (typeof data.now === 'number') {
          this._serverTimeOffset = data.now - Math.round((t0 + t1) / 2);
        }
      } catch (e) {}
    }

    _connectWebSocket() {
      if (!this._wsEnabled || typeof window === 'undefined') return;
      if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) return;
      try {
        const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        this.ws = new WebSocket(`${wsProto}//${window.location.host}`);
        this.ws.onmessage = (msg) => {
          try {
            const data = JSON.parse(msg.data);
            if (data.type === 'STATE_SYNC' && data.db) {
              const migrated = this._migrateDB(data.db);
              const serialized = JSON.stringify(migrated);
              this._lastRawDB = serialized;
              localStorage.setItem(STORAGE_KEY, serialized);
              this._notifyListeners(data.event || 'sync', data.payload || {});
            }
          } catch (e) {}
        };
        this.ws.onclose = () => {
          this.ws = null;
          if (!this._wsReconnectTimer) {
            this._wsReconnectTimer = setTimeout(() => {
              this._wsReconnectTimer = null;
              this._connectWebSocket();
            }, 3000);
          }
        };
        this.ws.onerror = () => {
          try { this.ws.close(); } catch (e) {}
        };
      } catch (e) {}
    }

    _startServerPoll() {
      if (this._serverPollTimer || typeof window === 'undefined') return;
      this._serverPollTimer = setInterval(async () => {
        if (!this.isServerMode) return;
        if (this.ws && this.ws.readyState === WebSocket.OPEN) return;
        const seqBefore = this._writeSeq;
        try {
          const res = await fetch('/api/state', { cache: 'no-store' });
          if (!res.ok) return;
          const serverDb = await res.json();
          if (this._writeSeq !== seqBefore) return;
          if (serverDb && serverDb.version === 2) {
            const serialized = JSON.stringify(serverDb);
            if (serialized !== this._lastRawDB) {
              this._lastRawDB = serialized;
              localStorage.setItem(STORAGE_KEY, serialized);
              this._notifyListeners('sync', {});
            }
          }
        } catch (e) {}
      }, 1000);
    }

    async _pushStateToServer(db, event, payload) {
      try {
        await fetch('/api/state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ db, event, payload })
        });
      } catch (e) {}
    }

    // ==================== AUTH & SESSION (R01-R05) ====================
    getSession() {
      try {
        let rawSession = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(SESSION_KEY) : null;
        if (!rawSession) {
          rawSession = localStorage.getItem(SESSION_KEY);
          if (rawSession && typeof sessionStorage !== 'undefined') {
            sessionStorage.setItem(SESSION_KEY, rawSession);
          }
        }
        const s = JSON.parse(rawSession || 'null');
        if (!s || !s.expiresAt || Date.now() > s.expiresAt) {
          if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(SESSION_KEY);
          localStorage.removeItem(SESSION_KEY);
          return null;
        }
        const db = this.getDB();
        const freshUser = db.users.find(u => u.id === s.user.id);
        if (!freshUser || freshUser.status === 'locked') {
          if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(SESSION_KEY);
          localStorage.removeItem(SESSION_KEY);
          return null;
        }
        s.user = freshUser;
        return s;
      } catch (e) {
        return null;
      }
    }

    login(accountInput, passwordInput, rememberMe = true) {
      const db = this.getDB();
      const target = accountInput.trim().toLowerCase();
      const user = db.users.find(u => u.email.toLowerCase() === target || u.phone === accountInput.trim());

      if (!user) {
        this._addAudit(db, { name: accountInput.trim(), role: 'guest' }, 'LOGIN_FAILED', target, 'Đăng nhập thất bại: Tài khoản không tồn tại');
        this.saveDB(db, 'auth', {});
        return { ok: false, code: 'NOT_FOUND', message: 'Tài khoản không tồn tại trong hệ thống FitLab.' };
      }
      if (user.status === 'locked') {
        this._addAudit(db, user, 'LOGIN_FAILED', user.email, 'Đăng nhập bị từ chối: Tài khoản đang bị khóa');
        this.saveDB(db, 'auth', {});
        return { ok: false, code: 'LOCKED', message: 'Tài khoản này đã bị khóa bởi Quản trị viên.' };
      }

      const inputHash = hashPasswordClient(passwordInput);
      if (user.passwordHash !== inputHash) {
        this._addAudit(db, user, 'LOGIN_FAILED', user.email, 'Đăng nhập thất bại: Sai mật khẩu');
        this.saveDB(db, 'auth', {});
        return { ok: false, code: 'WRONG_PASSWORD', message: 'Mật khẩu không chính xác.' };
      }

      const duration = rememberMe ? (7 * 24 * 60 * 60 * 1000) : (4 * 60 * 60 * 1000);
      const session = {
        token: 'FL-' + Math.random().toString(36).slice(2) + '-' + Date.now(),
        user,
        createdAt: Date.now(),
        expiresAt: Date.now() + duration
      };
      const serializedSession = JSON.stringify(session);
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(SESSION_KEY, serializedSession);
      }
      localStorage.setItem(SESSION_KEY, serializedSession);
      this._addAudit(db, user, 'LOGIN', user.email, `Đăng nhập thành công vào vai trò ${ROLE_LABELS[user.role]}`);
      this.saveDB(db, 'auth', {});
      return { ok: true, session, targetPage: ROLE_HOME[user.role] };
    }

    registerMember({ name, email, phone, password, gymCardCode }) {
      const db = this.getDB();
      const emailLower = email.trim().toLowerCase();
      const phoneClean = phone.trim();
      if (!name || name.trim().length < 2) {
        return { ok: false, field: 'name', message: 'Họ tên tối thiểu 2 ký tự.' };
      }
      if (!/^(0[3|5|7|8|9])+([0-9]{8})$/.test(phoneClean)) {
        return { ok: false, field: 'phone', message: 'Số điện thoại phải gồm 10 chữ số hợp lệ.' };
      }
      if (db.users.some(u => u.email.toLowerCase() === emailLower)) {
        return { ok: false, field: 'email', message: 'Email đã được đăng ký.' };
      }
      if (db.users.some(u => u.phone === phoneClean)) {
        return { ok: false, field: 'phone', message: 'Số điện thoại đã được đăng ký.' };
      }
      const cleanCard = gymCardCode ? gymCardCode.trim().toUpperCase() : '';
      if (cleanCard && db.users.some(u => (u.gymCardCode || '').toUpperCase() === cleanCard)) {
        return { ok: false, field: 'gymCard', message: `Mã thẻ tập "${cleanCard}" đã được liên kết với hội viên khác.` };
      }

      let num = 0;
      do {
        num = Math.floor(1000 + Math.random() * 9000);
      } while (db.users.some(u => u.id === 'USR-MEM-' + num || u.memberCode === 'MEM-' + num));

      const newUser = {
        id: 'USR-MEM-' + num,
        name: name.trim(),
        email: emailLower,
        phone: phoneClean,
        passwordHash: hashPasswordClient(password),
        role: 'member',
        status: 'active',
        memberCode: 'MEM-' + num,
        gymCardCode: cleanCard || null,
        gender: 'male',
        age: 25,
        allergens: [],
        allergyNotes: '',
        packageName: null,
        remainingCredits: 0,
        totalCredits: 0,
        packageExpiresAt: null,
        createdAt: todayStr(0)
      };
      db.users.push(newUser);
      db.inbodyHistory[newUser.id] = [
        { id: 'INB-' + num, date: todayStr(0), height: 170, weight: 68, bodyFat: 18, muscleMass: 31, isEstimated: true, goal: 'maintain', pal: 1.55 }
      ];
      this._addAudit(db, newUser, 'REGISTER', newUser.email, `Đăng ký tài khoản hội viên mới (${newUser.memberCode})`);
      this.saveDB(db, 'register', {});
      return { ok: true, user: newUser };
    }

    logout(actorOverride) {
      let actor = actorOverride;
      if (!actor) {
        try {
          const raw = (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(SESSION_KEY)) || localStorage.getItem(SESSION_KEY);
          actor = raw ? JSON.parse(raw)?.user : null;
        } catch (e) {}
      }
      if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_KEY);
      if (actor) {
        const db = this.getDB();
        this._addAudit(db, actor, 'LOGOUT', actor.email, 'Đăng xuất khỏi phiên làm việc');
        this.saveDB(db, 'auth', {});
      }
    }

    changePassword(userId, oldPwd, newPwd) {
      const db = this.getDB();
      const user = db.users.find(u => u.id === userId);
      if (!user) return { ok: false, message: 'Không tìm thấy tài khoản.' };
      if (!oldPwd || user.passwordHash !== hashPasswordClient(oldPwd)) {
        return { ok: false, message: 'Mật khẩu hiện tại không đúng.' };
      }
      if (!newPwd || newPwd.length < 6) {
        return { ok: false, message: 'Mật khẩu mới tối thiểu 6 ký tự.' };
      }
      user.passwordHash = hashPasswordClient(newPwd);
      this._addAudit(db, user, 'CHANGE_PASSWORD', user.email, 'Cập nhật mật khẩu tài khoản');
      this.saveDB(db, 'profile', {});
      return { ok: true };
    }

    requestPasswordResetOtp(accountInput) {
      const db = this.getDB();
      const val = (accountInput || '').trim().toLowerCase();
      const user = db.users.find(u => u.email.toLowerCase() === val || u.phone === accountInput.trim());
      if (!user) return { ok: false, message: 'Không tìm thấy tài khoản khớp với Email hoặc SĐT này.' };
      if (user.status === 'locked') return { ok: false, message: 'Tài khoản đang bị khóa, vui lòng liên hệ Quản trị viên.' };
      const otp = String(Math.floor(100000 + Math.random() * 900000));
      this._pendingOtp = {
        userId: user.id,
        otp,
        expiresAt: Date.now() + 5 * 60 * 1000,
        attempts: 0
      };
      this._addAudit(db, user, 'REQUEST_OTP', user.email, 'Yêu cầu mã OTP khôi phục mật khẩu');
      this.saveDB(db, 'auth', {});
      return { ok: true, user, demoOtp: otp };
    }

    resetPasswordWithOtp(userId, otpInput, newPwd) {
      if (!this._pendingOtp || this._pendingOtp.userId !== userId) {
        return { ok: false, message: 'Chưa có yêu cầu OTP hợp lệ cho tài khoản này.' };
      }
      if (Date.now() > this._pendingOtp.expiresAt) {
        this._pendingOtp = null;
        return { ok: false, message: 'Mã OTP đã hết hạn (5 phút). Vui lòng gửi lại.' };
      }
      this._pendingOtp.attempts += 1;
      if (this._pendingOtp.attempts > 5) {
        this._pendingOtp = null;
        return { ok: false, message: 'Nhập sai OTP quá nhiều lần. Vui lòng yêu cầu mã mới.' };
      }
      if ((otpInput || '').trim() !== this._pendingOtp.otp) {
        return { ok: false, message: 'Mã OTP không chính xác.' };
      }
      if (!newPwd || newPwd.length < 6) {
        return { ok: false, message: 'Mật khẩu mới tối thiểu 6 ký tự.' };
      }
      const db = this.getDB();
      const user = db.users.find(u => u.id === userId);
      if (!user) return { ok: false, message: 'Không tìm thấy tài khoản.' };
      user.passwordHash = hashPasswordClient(newPwd);
      this._pendingOtp = null;
      this._addAudit(db, user, 'RESET_PASSWORD', user.email, 'Khôi phục mật khẩu qua xác thực OTP');
      this.saveDB(db, 'profile', {});
      return { ok: true };
    }

    updateMemberProfile(userId, { name, phone, gymCardCode, gender, age }, actor) {
      const db = this.getDB();
      const user = db.users.find(u => u.id === userId);
      if (!user) return { ok: false, message: 'Không tìm thấy tài khoản.' };

      if (name !== undefined) {
        const cleanName = name.trim();
        if (cleanName.length < 2) return { ok: false, message: 'Họ tên tối thiểu 2 ký tự.' };
        user.name = cleanName;
      }
      if (phone !== undefined) {
        const cleanPhone = phone.trim();
        if (!/^(0[3|5|7|8|9])+([0-9]{8})$/.test(cleanPhone)) {
          return { ok: false, message: 'Số điện thoại phải gồm 10 chữ số hợp lệ (bắt đầu bằng 03, 05, 07, 08, 09).' };
        }
        if (db.users.some(u => u.id !== userId && u.phone === cleanPhone)) {
          return { ok: false, message: 'Số điện thoại này đã được dùng bởi tài khoản khác.' };
        }
        user.phone = cleanPhone;
      }
      if (gymCardCode !== undefined) {
        const cleanCard = gymCardCode.trim().toUpperCase();
        if (cleanCard && db.users.some(u => u.id !== userId && (u.gymCardCode || '').toUpperCase() === cleanCard)) {
          return { ok: false, message: `Mã thẻ tập "${cleanCard}" đã được liên kết với hội viên khác.` };
        }
        user.gymCardCode = cleanCard;
      }
      if (gender) user.gender = gender;
      if (age !== undefined) {
        const parsedAge = parseInt(age, 10);
        if (!Number.isFinite(parsedAge) || parsedAge < 12 || parsedAge > 100) {
          return { ok: false, message: 'Tuổi không hợp lệ (12 - 100).' };
        }
        user.age = parsedAge;
      }
      const act = actor || user;
      this._addAudit(db, act, 'UPDATE_PROFILE', user.memberCode || user.email, `Cập nhật hồ sơ${user.role === 'member' ? ` & thẻ gym (${user.gymCardCode || 'Chưa liên kết'})` : ''}`);
      this.saveDB(db, 'profile', {});
      return { ok: true, user };
    }

    // ==================== INBODY, BMR, TDEE, MACRO (R06-R12) ====================
    estimateBodyComposition({ gender, age, height, weight, bodyFat, muscleMass }) {
      const hasBasic = gender && String(age ?? '').trim() !== '' && String(height ?? '').trim() !== '' && String(weight ?? '').trim() !== '';
      if (!hasBasic) {
        return {
          ok: false,
          message: 'Vui lòng điền đủ Giới tính, Tuổi, Chiều cao (cm) và Cân nặng (kg) trước khi ước tính.'
        };
      }

      const g = gender === 'female' ? 'female' : (gender === 'male' ? 'male' : '');
      const a = parseInt(age, 10);
      const h = parseFloat(height);
      const w = parseFloat(weight);

      if (!g) return { ok: false, message: 'Vui lòng chọn Giới tính hợp lệ.' };
      if (!Number.isFinite(a) || a < 12 || a > 100) return { ok: false, message: 'Tuổi phải trong khoảng 12 - 100.' };
      if (!Number.isFinite(h) || h < 100 || h > 250) return { ok: false, message: 'Chiều cao phải trong khoảng 100 - 250 cm.' };
      if (!Number.isFinite(w) || w < 25 || w > 250) return { ok: false, message: 'Cân nặng phải trong khoảng 25 - 250 kg.' };

      const heightM = h / 100;
      const bmi = w / (heightM * heightM);

      const hasManualFat = bodyFat !== undefined && bodyFat !== null && String(bodyFat).trim() !== '';
      const hasManualMuscle = muscleMass !== undefined && muscleMass !== null && String(muscleMass).trim() !== '';

      let bf;
      let fatEstimated = false;
      if (hasManualFat) {
        const parsedBf = parseFloat(bodyFat);
        if (!Number.isFinite(parsedBf) || parsedBf < 2 || parsedBf > 65) {
          return { ok: false, message: 'Tỷ lệ mỡ (%) phải trong khoảng 2 - 65%.' };
        }
        bf = Number(parsedBf.toFixed(1));
      } else {
        const rawBf = 1.20 * bmi + 0.23 * a - (g === 'female' ? 5.4 : 16.2);
        const clampedBf = Math.min(60, Math.max(5, rawBf));
        bf = Number(clampedBf.toFixed(1));
        fatEstimated = true;
      }

      let mm;
      let muscleEstimated = false;
      if (hasManualMuscle) {
        const parsedMm = parseFloat(muscleMass);
        if (!Number.isFinite(parsedMm) || parsedMm < 5 || parsedMm > 150) {
          return { ok: false, message: 'Khối lượng cơ (kg) phải trong khoảng 5 - 150 kg.' };
        }
        mm = Number(parsedMm.toFixed(1));
      } else {
        const fatMass = w * (bf / 100);
        mm = Number((w - fatMass).toFixed(1));
        muscleEstimated = true;
      }

      return {
        ok: true,
        bmi: Number(bmi.toFixed(1)),
        bodyFat: bf,
        muscleMass: mm,
        fatEstimated,
        muscleEstimated,
        isEstimated: fatEstimated || muscleEstimated
      };
    }

    calculateNutrition({ weight, height, age, gender, goal, pal, bodyFat }, dbOverride) {
      const db = dbOverride || this.getDB();
      const goalCfg = db.nutritionConfig.goals[goal] || db.nutritionConfig.goals.maintain;
      const formula = db.nutritionConfig.bmrFormula || 'mifflin';

      const w = parseFloat(weight) || 70;
      const h = parseFloat(height) || 170;
      const a = parseInt(age, 10) || 25;
      const bf = parseFloat(bodyFat);
      const pFactor = parseFloat(pal) || 1.55;

      const bmi = parseFloat((w / ((h / 100) * (h / 100))).toFixed(1));
      let bmiLabel = 'Cân đối';
      if (bmi < 18.5) bmiLabel = 'Thiếu cân';
      else if (bmi >= 25 && bmi < 30) bmiLabel = 'Thừa cân';
      else if (bmi >= 30) bmiLabel = 'Béo phì';

      let bmr = 0;
      let formulaUsed = 'Mifflin-St Jeor';
      if (formula === 'katch' && Number.isFinite(bf) && bf > 2 && bf < 65) {
        const lbm = w * (1 - bf / 100);
        bmr = Math.round(370 + 21.6 * lbm);
        formulaUsed = 'Katch-McArdle';
      } else {
        bmr = Math.round(gender === 'female' ? (10 * w + 6.25 * h - 5 * a - 161) : (10 * w + 6.25 * h - 5 * a + 5));
      }
      const tdee = Math.round(bmr * pFactor);
      const targetCalories = Math.round(tdee * goalCfg.kcalMultiplier);

      const proteinGram = Math.round((targetCalories * (goalCfg.proteinPct / 100)) / 4);
      const carbGram = Math.round((targetCalories * (goalCfg.carbPct / 100)) / 4);
      const fatGram = Math.round((targetCalories * (goalCfg.fatPct / 100)) / 9);

      const meals = goalCfg.mealsPerDay || 3;
      return {
        bmi, bmiLabel, bmr, tdee, targetCalories, formulaUsed,
        proteinGram, carbGram, fatGram,
        proteinPct: goalCfg.proteinPct, carbPct: goalCfg.carbPct, fatPct: goalCfg.fatPct,
        mealsPerDay: meals,
        perMeal: {
          calories: Math.round(targetCalories / meals),
          protein: Math.round(proteinGram / meals),
          carb: Math.round(carbGram / meals),
          fat: Math.round(fatGram / meals)
        }
      };
    }

    getLatestInBody(userId) {
      const db = this.getDB();
      const list = db.inbodyHistory[userId] || [];
      if (list.length === 0) {
        return { date: todayStr(0), height: 170, weight: 70, bodyFat: 18, muscleMass: 32, goal: 'maintain', pal: 1.55 };
      }
      return list[list.length - 1];
    }

    _getEffectiveDishAllergens(dish) {
      const set = new Set(dish.allergens || []);
      (dish.recipes || []).forEach(r => {
        (INGREDIENT_ALLERGENS[r.ingredientId] || []).forEach(code => set.add(code));
      });
      return Array.from(set);
    }

    _checkDishAllergy(dish, user, db) {
      const userAllergens = user?.allergens || [];
      const effectiveDishAllergens = this._getEffectiveDishAllergens(dish);
      const matchedAllergens = effectiveDishAllergens.filter(a => userAllergens.includes(a));

      const rawNotes = normalizeText(user?.allergyNotes || '');
      const otherTokens = rawNotes ? rawNotes.split(/[,;\/]+/).map(s => s.trim()).filter(s => s.length >= 2) : [];
      const matchedOtherTerms = [];
      if (otherTokens.length > 0) {
        const ingNames = (dish.recipes || []).map(r => {
          const ing = (db?.ingredients || []).find(i => i.id === r.ingredientId);
          return ing ? ing.name : '';
        }).join(' ');
        const haystack = normalizeText(`${dish.name} ${dish.description || ''} ${ingNames}`);
        otherTokens.forEach(tok => {
          if (haystack.includes(tok)) {
            matchedOtherTerms.push(tok);
          }
        });
      }

      return {
        hasAllergy: matchedAllergens.length > 0 || matchedOtherTerms.length > 0,
        matchedAllergens,
        matchedOtherTerms
      };
    }

    _syncActiveOrderAllergies(db, user) {
      db.orders.forEach(o => {
        if (o.userId === user.id && ['PENDING', 'COOKING', 'COOKED', 'READY'].includes(o.status)) {
          o.allergens = [...(user.allergens || [])];
          o.allergyNotes = user.allergyNotes || '';
          const dish = db.dishes.find(d => d.id === o.dishId);
          if (dish) {
            o.hasAllergyConflict = this._checkDishAllergy(dish, user, db).hasAllergy;
          }
        }
      });
    }

    saveInBodyAndAllergy(userId, record, allergens, allergyNotes, actor) {
      const db = this.getDB();
      const user = db.users.find(u => u.id === userId);
      if (!user) return { ok: false, message: 'Không tìm thấy hội viên.' };

      const height = parseFloat(record.height);
      const weight = parseFloat(record.weight);
      const pal = parseFloat(record.pal);
      const age = record.age !== undefined && String(record.age).trim() !== '' ? parseInt(record.age, 10) : user.age;
      const gender = record.gender || user.gender || '';

      if (!gender) return { ok: false, message: 'Vui lòng chọn Giới tính.' };
      if (!Number.isFinite(age) || age < 12 || age > 100) return { ok: false, message: 'Tuổi phải trong khoảng 12 - 100.' };
      if (!Number.isFinite(height) || height < 100 || height > 250) return { ok: false, message: 'Chiều cao phải trong khoảng 100 - 250 cm.' };
      if (!Number.isFinite(weight) || weight < 25 || weight > 250) return { ok: false, message: 'Cân nặng phải trong khoảng 25 - 250 kg.' };
      if (!Number.isFinite(pal) || pal < 1.0 || pal > 2.6) return { ok: false, message: 'Hệ số vận động PAL không hợp lệ.' };

      const hasManualFat = record.bodyFat !== undefined && record.bodyFat !== null && String(record.bodyFat).trim() !== '';
      const hasManualMuscle = record.muscleMass !== undefined && record.muscleMass !== null && String(record.muscleMass).trim() !== '';

      let bodyFat;
      let muscleMass;
      let isEstimated = Boolean(record.isEstimated);

      if (!hasManualFat || !hasManualMuscle) {
        const est = this.estimateBodyComposition({
          gender,
          age,
          height,
          weight,
          bodyFat: record.bodyFat,
          muscleMass: record.muscleMass
        });
        if (!est.ok) return est;
        bodyFat = est.bodyFat;
        muscleMass = est.muscleMass;
        isEstimated = isEstimated || est.isEstimated;
      } else {
        bodyFat = Number(parseFloat(record.bodyFat).toFixed(1));
        muscleMass = Number(parseFloat(record.muscleMass).toFixed(1));
        if (!Number.isFinite(bodyFat) || bodyFat < 2 || bodyFat > 65) return { ok: false, message: 'Tỷ lệ mỡ (%) phải trong khoảng 2 - 65%.' };
        if (!Number.isFinite(muscleMass) || muscleMass < 5 || muscleMass > 150) return { ok: false, message: 'Khối lượng cơ (kg) phải trong khoảng 5 - 150 kg.' };
      }

      const goal = db.nutritionConfig.goals[record.goal] ? record.goal : 'maintain';
      const nut = this.calculateNutrition({ weight, height, age, gender, goal, pal, bodyFat }, db);

      if (!db.inbodyHistory[userId]) db.inbodyHistory[userId] = [];
      const newEntry = {
        id: 'INB-' + Date.now(),
        date: todayStr(0),
        time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        height,
        weight,
        bodyFat,
        muscleMass,
        isEstimated,
        goal,
        pal,
        bmr: nut.bmr,
        tdee: nut.tdee,
        targetCalories: nut.targetCalories,
        proteinGram: nut.proteinGram,
        carbGram: nut.carbGram,
        fatGram: nut.fatGram
      };
      db.inbodyHistory[userId].push(newEntry);

      user.gender = gender;
      user.age = age;
      user.allergens = Array.isArray(allergens) ? allergens : [];
      user.allergyNotes = (allergyNotes || '').trim();

      this._syncActiveOrderAllergies(db, user);

      const allergyLogParts = [
        user.allergens.length ? user.allergens.join(', ') : '',
        user.allergyNotes ? `Khác: ${user.allergyNotes}` : ''
      ].filter(Boolean);
      const act = actor || user;
      const estTag = isEstimated ? ' [Ước tính]' : '';
      this._addAudit(db, act, 'UPDATE_INBODY', user.memberCode || user.email, `Cập nhật InBody (${weight}kg, ${bodyFat}% mỡ${estTag}, mục tiêu ${goal}, ${nut.targetCalories} kcal) & Dị ứng: ${allergyLogParts.join(' | ') || 'Không'}`);
      this.saveDB(db, 'inbody', { userId });
      return { ok: true, entry: newEntry, user };
    }

    updateMemberAllergies(userId, allergens, allergyNotes, actor) {
      const db = this.getDB();
      const user = db.users.find(u => u.id === userId);
      if (!user) return { ok: false, message: 'Không tìm thấy hội viên.' };

      user.allergens = Array.isArray(allergens) ? allergens : [];
      user.allergyNotes = (allergyNotes || '').trim();

      this._syncActiveOrderAllergies(db, user);

      const allergyLogParts = [
        user.allergens.length ? user.allergens.join(', ') : '',
        user.allergyNotes ? `Khác: ${user.allergyNotes}` : ''
      ].filter(Boolean);
      this._addAudit(db, actor || user, 'UPDATE_ALLERGY', user.memberCode || user.email, `Cập nhật hồ sơ dị ứng: ${allergyLogParts.join(' | ') || 'Không có'}`);
      this.saveDB(db, 'inbody', { userId });
      return { ok: true, user };
    }

    // ==================== MENU & ±5% SWAP (R13-R14, R20) ====================
    getRecommendedDishesForUser(userId) {
      const db = this.getDB();
      const user = db.users.find(u => u.id === userId);
      const latest = this.getLatestInBody(userId);
      const nut = this.calculateNutrition({ ...latest, gender: user?.gender || 'male', age: user?.age || 25 }, db);
      const targetMeal = nut.perMeal;

      return db.dishes.filter(d => d.isActive !== false).map(dish => {
        const alg = this._checkDishAllergy(dish, user, db);
        const diffPct = parseFloat((((dish.calories - targetMeal.calories) / (targetMeal.calories || 1)) * 100).toFixed(1));
        const calDev = Math.abs(dish.calories - targetMeal.calories) / (targetMeal.calories || 1);
        const pDev = Math.abs(dish.protein - targetMeal.protein) / (targetMeal.protein || 1);
        const cDev = Math.abs(dish.carb - targetMeal.carb) / (targetMeal.carb || 1);
        const fDev = Math.abs(dish.fat - targetMeal.fat) / (targetMeal.fat || 1);
        // Composite score prioritizing Calories & all 3 Macros (P, C, F)
        const score = parseFloat((calDev * 0.4 + pDev * 0.25 + cDev * 0.2 + fDev * 0.15).toFixed(4));
        const macroMatchPct = Math.max(0, Math.round((1 - Math.min(1, score)) * 100));

        return {
          ...dish,
          hasAllergy: alg.hasAllergy,
          matchedAllergens: alg.matchedAllergens,
          matchedOtherTerms: alg.matchedOtherTerms,
          diffPct,
          score,
          macroMatchPct,
          isRecommended: !dish.isOutOfStock && !alg.hasAllergy
        };
      }).sort((a, b) => {
        if (a.isRecommended !== b.isRecommended) return a.isRecommended ? -1 : 1;
        return a.score - b.score;
      });
    }

    getSwapCandidates(baseDishId, userId) {
      const db = this.getDB();
      const user = db.users.find(u => u.id === userId);
      const baseDish = db.dishes.find(d => d.id === baseDishId);
      if (!baseDish) return [];

      return db.dishes
        .filter(d => d.id !== baseDishId && d.isActive !== false)
        .map(d => {
          const calDiffPct = parseFloat((((d.calories - baseDish.calories) / (baseDish.calories || 1)) * 100).toFixed(1));
          const proteinDiffPct = parseFloat((((d.protein - baseDish.protein) / (baseDish.protein || 1)) * 100).toFixed(1));
          const carbDiffPct = parseFloat((((d.carb - baseDish.carb) / (baseDish.carb || 1)) * 100).toFixed(1));
          const fatDiffPct = parseFloat((((d.fat - baseDish.fat) / (baseDish.fat || 1)) * 100).toFixed(1));

          const within5Pct =
            Math.abs(calDiffPct) <= 5.0 &&
            Math.abs(proteinDiffPct) <= 5.0 &&
            Math.abs(carbDiffPct) <= 5.0 &&
            Math.abs(fatDiffPct) <= 5.0;

          const alg = this._checkDishAllergy(d, user, db);
          const eligible = within5Pct && !alg.hasAllergy && !d.isOutOfStock;

          let blockReason = '';
          if (d.isOutOfStock) {
            blockReason = 'Bếp báo tạm hết món trong ngày';
          } else if (alg.hasAllergy) {
            const extra = alg.matchedOtherTerms.length ? ` (${alg.matchedOtherTerms.join(', ')})` : '';
            blockReason = `Chứa thành phần dị ứng của bạn${extra}`;
          } else if (!within5Pct) {
            const overParts = [];
            if (Math.abs(calDiffPct) > 5.0) overParts.push(`Calo ${calDiffPct > 0 ? '+' : ''}${calDiffPct}%`);
            if (Math.abs(proteinDiffPct) > 5.0) overParts.push(`Đạm ${proteinDiffPct > 0 ? '+' : ''}${proteinDiffPct}%`);
            if (Math.abs(carbDiffPct) > 5.0) overParts.push(`Carb ${carbDiffPct > 0 ? '+' : ''}${carbDiffPct}%`);
            if (Math.abs(fatDiffPct) > 5.0) overParts.push(`Fat ${fatDiffPct > 0 ? '+' : ''}${fatDiffPct}%`);
            blockReason = `Chênh lệch ${overParts.join(', ')} (vượt biên ±5%)`;
          }

          return {
            ...d,
            calDiffPct,
            proteinDiffPct,
            carbDiffPct,
            fatDiffPct,
            within5Pct,
            hasAllergy: alg.hasAllergy,
            matchedAllergens: alg.matchedAllergens,
            matchedOtherTerms: alg.matchedOtherTerms,
            eligible,
            blockReason
          };
        })
        .sort((a, b) => (a.eligible === b.eligible ? Math.abs(a.calDiffPct) - Math.abs(b.calDiffPct) : a.eligible ? -1 : 1));
    }

    // ==================== CUT-OFF 20:00 & PREORDER (R15-R20) ====================
    getCurrentClock() {
      const db = this.getDB();
      const now = new Date(Date.now() + (this._serverTimeOffset || 0));
      if (db.simulatedTime) {
        now.setHours(db.simulatedTime.h, db.simulatedTime.m, 0, 0);
      }
      return now;
    }

    setSimulatedTime(mode, actor) {
      if (actor && actor.role !== 'admin') {
        return { ok: false, message: 'Chỉ Quản trị viên mới có quyền mô phỏng đồng hồ hệ thống.' };
      }
      const db = this.getDB();
      if (mode === 'before') db.simulatedTime = { h: 18, m: 30 };
      else if (mode === 'after') db.simulatedTime = { h: 20, m: 15 };
      else db.simulatedTime = null;
      this.saveDB(db, 'time_sim', {});
      return { ok: true };
    }

    isDateLockedByCutoff(dateStr) {
      const now = this.getCurrentClock();
      const today = todayStr(0);
      const tomorrow = todayStr(1);
      if (dateStr < today) return true;
      if (dateStr === today) return true; // Đặt trước cho ngày kế tiếp
      if (dateStr === tomorrow && now.getHours() >= 20) return true;
      return false;
    }

    isPeriodLocked(dateStr) {
      const db = this.getDB();
      const monthKey = dateStr ? dateStr.slice(0, 7) : '';
      return db.reconciliationLocks.some(l => l.periodKey === dateStr || l.periodKey === monthKey);
    }

    _buildRecipeSnapshot(dish, db) {
      if (!dish || !Array.isArray(dish.recipes)) return { snapshot: [], materialCost: 0 };
      let materialCost = 0;
      const snapshot = dish.recipes.map(r => {
        const ing = db.ingredients.find(i => i.id === r.ingredientId) || { name: r.ingredientId, lossRatePct: 0, costPerKg: 0 };
        const factor = Math.max(0.05, 1 - (ing.lossRatePct || 0) / 100);
        const rawGram = Math.round(r.cookedGram / factor);
        const costPerKg = ing.costPerKg || 0;
        materialCost += Math.round((rawGram / 1000) * costPerKg);
        return {
          ingredientId: r.ingredientId,
          name: ing.name,
          cookedGram: r.cookedGram,
          rawGram,
          lossRatePct: ing.lossRatePct || 0,
          costPerKg
        };
      });
      return { snapshot, materialCost };
    }

    _syncUserCreditsFromPackages(db, user) {
      const activePkgs = (db.memberPackages || []).filter(p => p.userId === user.id && p.remainingCredits > 0);
      if (activePkgs.length > 0) {
        activePkgs.sort((a, b) => (a.expiresAt || '').localeCompare(b.expiresAt || ''));
        const today = todayStr(0);
        const validPkgs = activePkgs.filter(p => !p.expiresAt || p.expiresAt >= today);
        user.remainingCredits = validPkgs.reduce((sum, p) => sum + p.remainingCredits, 0);
        const latest = validPkgs[validPkgs.length - 1] || activePkgs[activePkgs.length - 1];
        user.packageName = latest.packageName;
        user.totalCredits = latest.totalCredits;
        user.packageExpiresAt = latest.expiresAt;
      }
    }

    createOrder({ userId, dishId, date, shift, diningMode }, actor) {
      const db = this.getDB();
      const user = db.users.find(u => u.id === userId);
      const dish = db.dishes.find(d => d.id === dishId && d.isActive !== false);
      if (!user || !dish) return { ok: false, message: 'Dữ liệu hội viên hoặc món ăn không hợp lệ.' };
      if (user.status === 'locked') return { ok: false, message: 'Tài khoản hội viên đang bị khóa.' };
      if (!SHIFTS.some(s => s.id === shift)) return { ok: false, message: 'Khung giờ nhận suất ăn không hợp lệ.' };
      if (!['lounge', 'takeaway'].includes(diningMode)) return { ok: false, message: 'Hình thức nhận món không hợp lệ.' };

      if (this.isPeriodLocked(date)) {
        return { ok: false, message: `Kỳ đối soát ngày ${formatDateVN(date)} đã được khóa sổ, không thể tạo đơn.` };
      }
      if (this.isDateLockedByCutoff(date)) {
        return { ok: false, message: 'Đã quá giờ chốt đơn 20:00 cho ngày mai hoặc ngày không hợp lệ.' };
      }
      if (dish.isOutOfStock) {
        return { ok: false, message: `Món "${dish.name}" hiện đang tạm hết trong ngày.` };
      }
      const alg = this._checkDishAllergy(dish, user, db);
      if (alg.hasAllergy) {
        const extra = alg.matchedOtherTerms.length ? ` (${alg.matchedOtherTerms.join(', ')})` : '';
        return { ok: false, message: `Cảnh báo an toàn: Món ăn này chứa thành phần bạn bị dị ứng${extra}!` };
      }

      const today = todayStr(0);
      if (!user.packageExpiresAt || user.packageExpiresAt < today) {
        return { ok: false, message: 'Gói suất ăn của bạn đã hết hạn sử dụng. Vui lòng gia hạn tại Quầy Lounge.' };
      }
      if (date > user.packageExpiresAt) {
        return { ok: false, message: `Ngày đặt (${formatDateVN(date)}) vượt quá hạn sử dụng gói (${formatDateVN(user.packageExpiresAt)}).` };
      }
      if ((user.remainingCredits || 0) <= 0) {
        return { ok: false, message: 'Số dư suất ăn trong gói đã hết. Vui lòng gia hạn tại Quầy Lounge.' };
      }

      const hasDuplicate = db.orders.some(o =>
        o.userId === userId &&
        o.date === date &&
        o.shift === shift &&
        o.status !== 'CANCELLED' &&
        o.status !== 'NO_SHOW'
      );
      if (hasDuplicate) {
        return { ok: false, message: `Bạn đã có suất ăn đặt trước trong khung giờ ${shift} ngày ${formatDateVN(date)}. Hãy dùng tính năng Đổi món nếu muốn thay đổi.` };
      }

      // Trừ 1 suất ăn theo FIFO gói còn hạn
      let deductedPkg = null;
      const validPkgs = (db.memberPackages || [])
        .filter(p => p.userId === userId && p.remainingCredits > 0 && (!p.expiresAt || p.expiresAt >= date))
        .sort((a, b) => (a.expiresAt || '').localeCompare(b.expiresAt || ''));

      if (validPkgs.length > 0) {
        deductedPkg = validPkgs[0];
        deductedPkg.remainingCredits -= 1;
        this._syncUserCreditsFromPackages(db, user);
      } else {
        user.remainingCredits -= 1;
      }

      const creditUnitPrice = deductedPkg && deductedPkg.totalCredits > 0 && deductedPkg.amount > 0
        ? Math.round(deductedPkg.amount / deductedPkg.totalCredits)
        : 70000;
      const { snapshot, materialCost } = this._buildRecipeSnapshot(dish, db);

      let orderId = '';
      do {
        orderId = 'ORD-' + Math.floor(1032 + Math.random() * 8900);
      } while (db.orders.some(o => o.id === orderId));
      const newOrder = {
        id: orderId,
        userId: user.id,
        customerName: user.name,
        memberCode: user.memberCode,
        gymCardCode: user.gymCardCode,
        dishId: dish.id,
        dishName: dish.name,
        date,
        shift,
        diningMode,
        status: 'PENDING',
        pickupPin: String(Math.floor(1000 + Math.random() * 9000)),
        allergens: [...(user.allergens || [])],
        allergyNotes: user.allergyNotes || '',
        hasAllergyConflict: false,
        calories: dish.calories,
        protein: dish.protein,
        carb: dish.carb,
        fat: dish.fat,
        memberPackageId: deductedPkg?.id || null,
        creditUnitPrice,
        recipeSnapshot: snapshot,
        materialCost,
        isLocked: false,
        createdAt: new Date().toISOString()
      };

      db.orders.unshift(newOrder);
      this._addAudit(db, actor || user, 'CREATE_ORDER', orderId, `Đặt món "${dish.name}" ngày ${formatDateVN(date)} (${shift}) - Trừ 1 suất (còn ${user.remainingCredits})`);
      this.saveDB(db, 'new_order', { order: newOrder });
      return { ok: true, order: newOrder };
    }

    swapOrderDish(orderId, newDishId, actor) {
      const db = this.getDB();
      const order = db.orders.find(o => o.id === orderId);
      if (!order) return { ok: false, message: 'Không tìm thấy đơn hàng.' };
      if (order.isLocked || this.isPeriodLocked(order.date)) return { ok: false, message: 'Kỳ đối soát đã khóa.' };
      if (actor && actor.role === 'member' && order.userId !== actor.id) {
        return { ok: false, message: 'Bạn không có quyền thao tác đơn hàng của người khác.' };
      }
      if (order.status !== 'PENDING') return { ok: false, message: 'Bếp đã bắt đầu chế biến, không thể đổi món.' };

      const now = this.getCurrentClock();
      if (order.date <= todayStr(0)) {
        return { ok: false, message: 'Đơn trong ngày phục vụ đã qua mốc chốt 20:00 hôm trước, không thể đổi món.' };
      }
      if (order.date === todayStr(1) && now.getHours() >= 20) {
        return { ok: false, message: 'Đã qua giờ chốt đơn 20:00, không thể hoán đổi món cho ngày mai.' };
      }

      const candidates = this.getSwapCandidates(order.dishId, order.userId);
      const chosen = candidates.find(c => c.id === newDishId);
      if (!chosen || !chosen.eligible) {
        return { ok: false, message: chosen?.blockReason || 'Món thay thế không hợp lệ (ngoài biên độ ±5% Calo/Macro hoặc dị ứng).' };
      }

      const oldName = order.dishName;
      const dishObj = db.dishes.find(d => d.id === chosen.id);
      const { snapshot, materialCost } = this._buildRecipeSnapshot(dishObj, db);

      order.originalDishId = order.originalDishId || order.dishId;
      order.dishId = chosen.id;
      order.dishName = chosen.name;
      order.calories = chosen.calories;
      order.protein = chosen.protein;
      order.carb = chosen.carb;
      order.fat = chosen.fat;
      order.hasAllergyConflict = false;
      order.recipeSnapshot = snapshot;
      order.materialCost = materialCost;

      this._addAudit(db, actor, 'SWAP_DISH', order.id, `Hoán đổi món "${oldName}" -> "${chosen.name}" (chênh ${chosen.calDiffPct}% Calo, ${chosen.proteinDiffPct}% P, ${chosen.carbDiffPct}% C, ${chosen.fatDiffPct}% F)`);
      this.saveDB(db, 'order_swapped', { order });
      return { ok: true, order };
    }

    cancelOrder(orderId, actor) {
      const db = this.getDB();
      const order = db.orders.find(o => o.id === orderId);
      if (!order) return { ok: false, message: 'Không tìm thấy đơn hàng.' };
      if (order.isLocked || this.isPeriodLocked(order.date)) return { ok: false, message: 'Kỳ đối soát đã khóa, không thể hủy.' };
      if (actor && actor.role === 'member' && order.userId !== actor.id) {
        return { ok: false, message: 'Bạn không có quyền hủy đơn của người khác.' };
      }
      if (order.status !== 'PENDING') return { ok: false, message: 'Chỉ hủy được đơn ở trạng thái Chờ nấu.' };

      const now = this.getCurrentClock();
      if (order.date === todayStr(1) && now.getHours() >= 20) {
        return { ok: false, message: 'Đã qua giờ chốt đơn 20:00, hệ thống đã khóa thao tác hủy đơn cho ngày mai.' };
      }
      if (order.date <= todayStr(0)) {
        return { ok: false, message: 'Không thể hủy đơn trong ngày phục vụ.' };
      }

      order.status = 'CANCELLED';
      const user = db.users.find(u => u.id === order.userId);
      if (user) {
        const targetPkg = (db.memberPackages || []).find(p => p.id === order.memberPackageId);
        if (targetPkg) {
          targetPkg.remainingCredits += 1;
          this._syncUserCreditsFromPackages(db, user);
        } else {
          user.remainingCredits = (user.remainingCredits || 0) + 1;
        }
      }
      this._addAudit(db, actor, 'CANCEL_ORDER', order.id, `Hủy đơn ${order.id} trước giờ chốt 20:00 - Hoàn lại 1 suất ăn`);
      this.saveDB(db, 'order_cancelled', { order });
      return { ok: true };
    }

    // ==================== KDS & COUNTER OPERATIONS (R21-R29, R33) ====================
    getOrderIngredients(order, dbOverride) {
      const db = dbOverride || this.getDB();
      if ((order.isLocked || ['COOKED', 'READY', 'COMPLETED', 'NO_SHOW'].includes(order.status)) && Array.isArray(order.recipeSnapshot) && order.recipeSnapshot.length > 0) {
        return order.recipeSnapshot;
      }
      const dish = db.dishes.find(d => d.id === order.dishId);
      if (!dish || !dish.recipes) return Array.isArray(order.recipeSnapshot) ? order.recipeSnapshot : [];
      return this._buildRecipeSnapshot(dish, db).snapshot;
    }

    getOrderMaterialCost(order, dbOverride) {
      if ((order.isLocked || ['COOKED', 'READY', 'COMPLETED', 'NO_SHOW'].includes(order.status)) && typeof order.materialCost === 'number') {
        return order.materialCost;
      }
      const ings = this.getOrderIngredients(order, dbOverride);
      return ings.reduce((sum, i) => sum + Math.round((i.rawGram / 1000) * (i.costPerKg || 0)), 0);
    }

    updateOrderStatus(orderId, newStatus, actor) {
      const db = this.getDB();
      const order = db.orders.find(o => o.id === orderId);
      if (!order) return { ok: false, message: 'Không tìm thấy đơn hàng.' };
      if (order.isLocked || this.isPeriodLocked(order.date)) {
        return { ok: false, message: 'Kỳ đối soát đã khóa sổ, không thể thay đổi trạng thái.' };
      }

      const role = actor?.role || '';
      const KITCHEN_TRANSITIONS = {
        PENDING: ['COOKING'],
        COOKING: ['COOKED', 'PENDING'],
        COOKED: ['READY', 'COOKING'],
        READY: ['COOKED']
      };
      const COUNTER_TRANSITIONS = {
        READY: ['COMPLETED', 'NO_SHOW']
      };

      const oldStatus = order.status;
      if (oldStatus === newStatus) return { ok: true, order };

      let allowed = false;
      if (role === 'kitchen') {
        allowed = (KITCHEN_TRANSITIONS[oldStatus] || []).includes(newStatus);
      } else if (role === 'counter') {
        allowed = (COUNTER_TRANSITIONS[oldStatus] || []).includes(newStatus);
      } else if (role === 'admin') {
        allowed = (KITCHEN_TRANSITIONS[oldStatus] || []).includes(newStatus) || (COUNTER_TRANSITIONS[oldStatus] || []).includes(newStatus);
      }

      if (!allowed) {
        return { ok: false, message: `Không thể chuyển trạng thái từ "${ORDER_STATUS_META[oldStatus]?.label || oldStatus}" sang "${ORDER_STATUS_META[newStatus]?.label || newStatus}" với vai trò hiện tại.` };
      }

      order.status = newStatus;
      const nowTime = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      if (newStatus === 'COOKED' || newStatus === 'READY' || newStatus === 'COMPLETED') {
        const dish = db.dishes.find(d => d.id === order.dishId);
        if (dish) {
          const { snapshot, materialCost } = this._buildRecipeSnapshot(dish, db);
          order.recipeSnapshot = snapshot;
          order.materialCost = materialCost;
        }
      }
      if (newStatus === 'READY') order.readyAt = nowTime;
      if (newStatus === 'COMPLETED') order.completedAt = nowTime;
      if (newStatus === 'NO_SHOW') order.noShowAt = nowTime;

      this._addAudit(db, actor, 'ORDER_STATUS', order.id, `${ORDER_STATUS_META[oldStatus]?.label || oldStatus} -> ${ORDER_STATUS_META[newStatus]?.label || newStatus}`);
      this.saveDB(db, 'status_change', { order, oldStatus, newStatus });
      return { ok: true, order };
    }

    startShiftCooking(shift, date, actor) {
      if (!['kitchen', 'admin'].includes(actor?.role)) {
        return { ok: false, message: 'Chỉ Bếp hoặc Admin được phép bắt đầu mẻ nấu.' };
      }
      const db = this.getDB();
      if (this.isPeriodLocked(date)) return { ok: false, message: 'Kỳ đối soát đã khóa.' };
      let count = 0;
      db.orders.forEach(o => {
        if (o.date === date && o.shift === shift && o.status === 'PENDING' && !o.isLocked) {
          o.status = 'COOKING';
          count++;
        }
      });
      this._addAudit(db, actor, 'KDS_START_BATCH', `${date} ${shift}`, `Bắt đầu chế biến ca ${shift} (${count} đơn chuyển sang Đang nấu)`);
      this.saveDB(db, 'batch_start', { shift, date, count });
      return { ok: true, count };
    }

    shiftOrderTime(orderId, newShift, actor) {
      if (!['counter', 'kitchen', 'admin'].includes(actor?.role)) {
        return { ok: false, message: 'Không có quyền dời ca nhận món.' };
      }
      const db = this.getDB();
      const order = db.orders.find(o => o.id === orderId);
      if (!order) return { ok: false, message: 'Không tìm thấy đơn.' };
      if (order.isLocked || this.isPeriodLocked(order.date)) return { ok: false, message: 'Kỳ đối soát đã khóa.' };
      if (order.status !== 'PENDING') return { ok: false, message: 'Chỉ dời ca được khi Bếp chưa nấu.' };
      if (!SHIFTS.some(s => s.id === newShift)) return { ok: false, message: 'Khung giờ đích không hợp lệ.' };
      if (order.shift === newShift) return { ok: false, message: 'Đơn đã nằm trong khung giờ này.' };
      const oldShift = order.shift;
      order.shift = newShift;
      this._addAudit(db, actor, 'SHIFT_CHANGE', order.id, `Dời ca nhận từ ${oldShift} -> ${newShift}`);
      this.saveDB(db, 'shift_change', { order });
      return { ok: true, order };
    }

    autoFlagNoShow(actor) {
      if (actor && !['counter', 'admin'].includes(actor.role)) {
        return { ok: false, message: 'Chỉ Quầy hoặc Admin mới có quyền chốt No-show.' };
      }
      const db = this.getDB();
      const today = todayStr(0);
      const now = this.getCurrentClock();
      const curMinutes = now.getHours() * 60 + now.getMinutes();
      let flagged = 0;

      db.orders.forEach(o => {
        if (o.status !== 'READY' || o.isLocked || this.isPeriodLocked(o.date)) return;
        let overdue = false;
        if (o.date < today) {
          overdue = true;
        } else if (o.date === today) {
          const endPart = (o.shift.split('-')[1] || '20:00').trim();
          const [eh, em] = endPart.split(':').map(n => parseInt(n, 10) || 0);
          if (curMinutes > eh * 60 + em + 30) overdue = true;
        }
        if (overdue) {
          o.status = 'NO_SHOW';
          o.noShowAt = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
          this._addAudit(db, actor, 'ORDER_STATUS', o.id, `Ra quầy -> Quá hạn nhận (No-show) tự động (ngày ${formatDateVN(o.date)})`);
          flagged++;
        }
      });

      if (flagged > 0) {
        this.saveDB(db, 'status_change', { flagged });
      }
      return { ok: true, flagged };
    }

    toggleDishOutOfStock(dishId, actor) {
      if (!['kitchen', 'coach', 'admin'].includes(actor?.role)) {
        return { ok: false, message: 'Không có quyền thay đổi trạng thái món.' };
      }
      const db = this.getDB();
      const dish = db.dishes.find(d => d.id === dishId && d.isActive !== false);
      if (!dish) return { ok: false };
      dish.isOutOfStock = !dish.isOutOfStock;
      this._addAudit(db, actor, 'TOGGLE_STOCK', dish.id, `${dish.name}: ${dish.isOutOfStock ? 'Bật TẠM HẾT MÓN' : 'Mở bán lại'}`);
      this.saveDB(db, 'stock_toggle', { dish });
      return { ok: true, dish };
    }

    sellPackageToMember(userId, packageId, actor) {
      if (!['counter', 'admin'].includes(actor?.role)) {
        return { ok: false, message: 'Chỉ Lễ tân Quầy hoặc Admin mới được bán gói suất ăn.' };
      }
      const today = todayStr(0);
      if (this.isPeriodLocked(today)) {
        return { ok: false, message: `Kỳ đối soát hôm nay (${formatDateVN(today)}) đã khóa sổ, không thể ghi nhận bán gói mới.` };
      }
      const db = this.getDB();
      const user = db.users.find(u => u.id === userId && u.role === 'member');
      const pkg = db.packages.find(p => p.id === packageId);
      if (!user || !pkg) return { ok: false, message: 'Hội viên hoặc gói ăn không hợp lệ.' };

      const expiresAt = todayStr(pkg.days);
      const mPkg = {
        id: 'MPKG-' + Date.now(),
        userId: user.id,
        packageId: pkg.id,
        packageName: pkg.name,
        totalCredits: pkg.credits,
        remainingCredits: pkg.credits,
        amount: pkg.price,
        purchasedAt: today,
        expiresAt
      };
      db.memberPackages.push(mPkg);
      this._syncUserCreditsFromPackages(db, user);

      const sale = {
        id: 'SALE-' + Math.floor(100 + Math.random() * 900) + '-' + String(Date.now()).slice(-3),
        userId: user.id,
        userName: user.name,
        packageName: pkg.name,
        credits: pkg.credits,
        amount: pkg.price,
        date: today,
        soldBy: actor?.name || 'Quầy Lounge'
      };
      db.packageSales.unshift(sale);
      this._addAudit(db, actor, 'SELL_PACKAGE', user.memberCode, `Bán ${pkg.name} (${pkg.price.toLocaleString()}đ) cho ${user.name}. Tổng suất còn: ${user.remainingCredits}`);
      this.saveDB(db, 'package_sold', { sale, user });
      return { ok: true, sale, user };
    }

    // ==================== ADMIN & COACH: CRUD DISH, CONFIG, REPORTS, LOCK, RBAC (R30-R41) ====================
    saveDish(dishInput, actor) {
      if (!['admin', 'coach'].includes(actor?.role)) {
        return { ok: false, message: 'Chỉ Quản trị viên hoặc HLV Dinh dưỡng mới được chỉnh sửa món ăn.' };
      }
      if (!dishInput.name || !dishInput.name.trim()) {
        return { ok: false, message: 'Tên món ăn không được để trống.' };
      }
      if ([dishInput.calories, dishInput.protein, dishInput.carb, dishInput.fat].some(v => !Number.isFinite(v) || v < 0)) {
        return { ok: false, message: 'Chỉ số Calo và Macro không hợp lệ.' };
      }
      const db = this.getDB();
      if (dishInput.id) {
        const idx = db.dishes.findIndex(d => d.id === dishInput.id);
        if (idx >= 0) {
          db.dishes[idx] = { ...db.dishes[idx], ...dishInput, isActive: true };
          this._addAudit(db, actor, 'UPDATE_DISH', dishInput.id, `Cập nhật món "${dishInput.name}" (${dishInput.calories} kcal)`);
          this.saveDB(db, 'dish_saved', {});
          return { ok: true, dish: db.dishes[idx] };
        }
      }
      let maxNum = db.dishes.reduce((m, d) => Math.max(m, parseInt((d.id || '').replace('DISH-', ''), 10) || 0), 0);
      const newDish = {
        ...dishInput,
        id: 'DISH-' + String(maxNum + 1).padStart(2, '0'),
        isOutOfStock: false,
        isActive: true
      };
      db.dishes.push(newDish);
      this._addAudit(db, actor, 'CREATE_DISH', newDish.id, `Thêm món mới "${newDish.name}" (${newDish.calories} kcal)`);
      this.saveDB(db, 'dish_saved', {});
      return { ok: true, dish: newDish };
    }

    saveIngredient(ingInput, actor) {
      if (!['admin', 'coach'].includes(actor?.role)) {
        return { ok: false, message: 'Chỉ Quản trị viên hoặc HLV Dinh dưỡng mới được chỉnh sửa nguyên liệu.' };
      }
      const db = this.getDB();
      const lossRatePct = parseFloat(ingInput.lossRatePct);
      const costPerKg = parseFloat(ingInput.costPerKg);
      if (!ingInput.name || !ingInput.name.trim() || !Number.isFinite(lossRatePct) || lossRatePct >= 95 || lossRatePct < -300) {
        return { ok: false, message: 'Tên nguyên liệu hoặc hệ số hao hụt không hợp lệ (-300% đến 94%).' };
      }
      if (!Number.isFinite(costPerKg) || costPerKg < 0) {
        return { ok: false, message: 'Giá nhập nguyên liệu không hợp lệ.' };
      }
      if (ingInput.id) {
        const idx = db.ingredients.findIndex(i => i.id === ingInput.id);
        if (idx >= 0) {
          db.ingredients[idx] = { ...db.ingredients[idx], name: ingInput.name.trim(), lossRatePct, costPerKg };
          this._addAudit(db, actor, 'UPDATE_INGREDIENT', ingInput.id, `Cập nhật nguyên liệu "${ingInput.name}" (hao hụt ${lossRatePct}%, ${costPerKg.toLocaleString()}đ/kg)`);
          this.saveDB(db, 'ingredient_saved', {});
          return { ok: true, ingredient: db.ingredients[idx] };
        }
      }
      const newIng = {
        id: 'ING-' + Date.now().toString(36).toUpperCase(),
        name: ingInput.name.trim(),
        lossRatePct,
        costPerKg
      };
      db.ingredients.push(newIng);
      this._addAudit(db, actor, 'CREATE_INGREDIENT', newIng.id, `Thêm nguyên liệu "${newIng.name}" (hao hụt ${lossRatePct}%)`);
      this.saveDB(db, 'ingredient_saved', {});
      return { ok: true, ingredient: newIng };
    }

    deleteDish(dishId, actor) {
      if (!['admin', 'coach'].includes(actor?.role)) {
        return { ok: false, message: 'Không có quyền xóa món ăn.' };
      }
      const db = this.getDB();
      const dish = db.dishes.find(d => d.id === dishId && d.isActive !== false);
      if (!dish) return { ok: false, message: 'Không tìm thấy món ăn.' };

      const hasPendingOrders = db.orders.some(o => o.dishId === dishId && ['PENDING', 'COOKING', 'COOKED', 'READY'].includes(o.status));
      if (hasPendingOrders) {
        return { ok: false, message: 'Món ăn này đang có đơn đặt chờ phục vụ. Hãy bật "Tạm hết món" thay vì xóa!' };
      }

      // Soft delete để bảo toàn công thức/chi phí cho đơn lịch sử và báo cáo đã khóa
      dish.isActive = false;
      dish.isOutOfStock = true;
      this._addAudit(db, actor, 'DELETE_DISH', dishId, `Ngừng phục vụ (xóa mềm) món "${dish.name}" khỏi thực đơn`);
      this.saveDB(db, 'dish_deleted', {});
      return { ok: true };
    }

    saveNutritionConfig(configInput, actor) {
      if (!['admin', 'coach'].includes(actor?.role)) {
        return { ok: false, message: 'Chỉ Quản trị viên hoặc HLV Dinh dưỡng mới được cấu hình tham số này.' };
      }
      const db = this.getDB();
      const newGoals = configInput.goals || configInput;
      for (const k of ['cut', 'maintain', 'bulk']) {
        const g = newGoals[k];
        if (!g || !g.label || !g.label.trim()) {
          return { ok: false, message: `Tên mục tiêu "${k}" không được để trống.` };
        }
        if (!Number.isFinite(g.kcalMultiplier) || g.kcalMultiplier < 0.5 || g.kcalMultiplier > 1.6) {
          return { ok: false, message: `Hệ số Calo của "${g.label}" phải từ 0.5 đến 1.6.` };
        }
        if (!Number.isFinite(g.mealsPerDay) || g.mealsPerDay < 1 || g.mealsPerDay > 8) {
          return { ok: false, message: `Số bữa/ngày của "${g.label}" phải từ 1 đến 8.` };
        }
        if ([g.proteinPct, g.carbPct, g.fatPct].some(v => !Number.isFinite(v) || v < 0) || (g.proteinPct + g.carbPct + g.fatPct !== 100)) {
          return { ok: false, message: `Tổng tỷ lệ P + C + F của mục tiêu "${g.label}" phải bằng 100%.` };
        }
      }

      if (Array.isArray(configInput.palLevels)) {
        if (configInput.palLevels.length === 0) {
          return { ok: false, message: 'Phải có ít nhất 1 mức hệ số vận động PAL.' };
        }
        for (const p of configInput.palLevels) {
          if (!p.label || !p.label.trim() || !Number.isFinite(p.factor) || p.factor < 1.0 || p.factor > 2.6) {
            return { ok: false, message: 'Thông số PAL không hợp lệ (hệ số từ 1.0 đến 2.6).' };
          }
        }
        db.nutritionConfig.palLevels = configInput.palLevels.map(p => ({
          key: String(p.factor),
          label: p.label.trim(),
          factor: parseFloat(p.factor)
        }));
      }
      if (configInput.bmrFormula && ['mifflin', 'katch'].includes(configInput.bmrFormula)) {
        db.nutritionConfig.bmrFormula = configInput.bmrFormula;
      }

      db.nutritionConfig.goals = newGoals;
      this._addAudit(db, actor, 'UPDATE_MACRO_CONFIG', 'BMR/TDEE/PAL/Macro', `Cập nhật cấu hình dinh dưỡng (Công thức: ${db.nutritionConfig.bmrFormula})`);
      this.saveDB(db, 'config_saved', {});
      return { ok: true };
    }

    lockReconciliationPeriod(periodType, periodKey, notes, actor) {
      if (actor?.role !== 'admin') {
        return { ok: false, message: 'Chỉ Quản trị viên mới được quyền khóa kỳ đối soát.' };
      }
      const db = this.getDB();
      if (db.reconciliationLocks.some(l => l.periodKey === periodKey)) {
        return { ok: false, message: `Kỳ ${periodKey} đã được khóa sổ trước đó.` };
      }
      const matchingOrders = db.orders.filter(o => (periodType === 'day' ? o.date === periodKey : o.date.startsWith(periodKey)) && o.status !== 'CANCELLED');
      const matchingSales = db.packageSales.filter(s => (periodType === 'day' ? s.date === periodKey : s.date.startsWith(periodKey)));
      const totalRevenue = matchingSales.reduce((sum, s) => sum + s.amount, 0);

      // Đóng băng snapshot công thức & chi phí nguyên liệu cho toàn bộ đơn trong kỳ để chống sửa lệch báo cáo cũ
      matchingOrders.forEach(o => {
        if (!Array.isArray(o.recipeSnapshot) || o.recipeSnapshot.length === 0) {
          const dish = db.dishes.find(d => d.id === o.dishId);
          if (dish) {
            const { snapshot, materialCost } = this._buildRecipeSnapshot(dish, db);
            o.recipeSnapshot = snapshot;
            o.materialCost = materialCost;
          }
        }
        o.isLocked = true;
      });

      const lockRec = {
        id: 'LOCK-' + Date.now(),
        periodType,
        periodKey,
        totalOrders: matchingOrders.length,
        totalRevenue,
        lockedBy: actor?.name || 'Admin',
        lockedAt: new Date().toISOString(),
        notes: notes || 'Khóa sổ đối soát định kỳ'
      };
      db.reconciliationLocks.unshift(lockRec);
      this._addAudit(db, actor, 'LOCK_PERIOD', periodKey, `Khóa kỳ đối soát ${periodKey} (${matchingOrders.length} đơn, doanh thu ${totalRevenue.toLocaleString()}đ)`);
      this.saveDB(db, 'period_locked', { lockRec });
      return { ok: true, lockRec };
    }

    saveUserAccount(userInput, actor) {
      if (actor?.role !== 'admin') {
        return { ok: false, message: 'Chỉ Quản trị viên mới được phép quản lý tài khoản & phân quyền.' };
      }
      const db = this.getDB();
      const validRoles = ['member', 'kitchen', 'counter', 'coach', 'admin'];
      if (!validRoles.includes(userInput.role)) {
        return { ok: false, message: 'Vai trò tài khoản không hợp lệ.' };
      }
      const cleanPhone = (userInput.phone || '').trim();
      if (!/^(0[3|5|7|8|9])+([0-9]{8})$/.test(cleanPhone)) {
        return { ok: false, message: 'Số điện thoại phải gồm 10 chữ số hợp lệ.' };
      }
      const cleanCard = userInput.gymCardCode !== undefined ? userInput.gymCardCode.trim().toUpperCase() : undefined;
      if (cleanCard && db.users.some(u => u.id !== userInput.id && (u.gymCardCode || '').toUpperCase() === cleanCard)) {
        return { ok: false, message: `Mã thẻ gym "${cleanCard}" đã được gán cho tài khoản khác.` };
      }

      if (userInput.id) {
        const u = db.users.find(x => x.id === userInput.id);
        if (!u) return { ok: false, message: 'Không tìm thấy tài khoản.' };
        if (db.users.some(x => x.id !== userInput.id && x.phone === cleanPhone)) {
          return { ok: false, message: 'Số điện thoại đã tồn tại ở tài khoản khác.' };
        }
        u.name = userInput.name.trim();
        u.phone = cleanPhone;
        u.role = userInput.role;
        u.status = userInput.status;
        if (cleanCard !== undefined) u.gymCardCode = cleanCard;
        if (userInput.role === 'member' && !u.memberCode) {
          u.memberCode = 'MEM-' + Math.floor(1000 + Math.random() * 9000);
          u.packageName = u.packageName || 'Gói Khởi Động 15 Suất';
          u.remainingCredits = u.remainingCredits ?? 15;
          u.totalCredits = u.totalCredits ?? 15;
          u.packageExpiresAt = u.packageExpiresAt || todayStr(30);
        }
        if (userInput.password) u.passwordHash = hashPasswordClient(userInput.password);
        this._addAudit(db, actor, 'UPDATE_USER', u.email, `Cập nhật tài khoản (${ROLE_LABELS[u.role]}, trạng thái: ${u.status})`);
        this.saveDB(db, 'user_saved', {});
        return { ok: true, user: u };
      }
      const emailLower = (userInput.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower)) {
        return { ok: false, message: 'Email không hợp lệ.' };
      }
      if (db.users.some(u => u.email.toLowerCase() === emailLower)) {
        return { ok: false, message: 'Email đã tồn tại.' };
      }
      if (db.users.some(u => u.phone === cleanPhone)) {
        return { ok: false, message: 'Số điện thoại đã tồn tại.' };
      }
      let num = 0;
      do {
        num = Math.floor(1000 + Math.random() * 9000);
      } while (db.users.some(u => u.id === 'USR-' + num || u.memberCode === 'MEM-' + num));

      const newUser = {
        id: 'USR-' + num,
        name: userInput.name.trim(),
        email: emailLower,
        phone: cleanPhone,
        passwordHash: hashPasswordClient(userInput.password || '123456'),
        role: userInput.role,
        status: userInput.status || 'active',
        memberCode: userInput.role === 'member' ? 'MEM-' + num : null,
        gymCardCode: userInput.role === 'member' ? (cleanCard || null) : null,
        gender: 'male',
        age: 26,
        allergens: [],
        allergyNotes: '',
        packageName: null,
        remainingCredits: 0,
        totalCredits: 0,
        packageExpiresAt: null,
        createdAt: todayStr(0)
      };
      db.users.push(newUser);
      if (newUser.role === 'member') {
        db.inbodyHistory[newUser.id] = [
          { id: 'INB-' + num, date: todayStr(0), height: 170, weight: 68, bodyFat: 18, muscleMass: 31, isEstimated: true, goal: 'maintain', pal: 1.55 }
        ];
      }
      this._addAudit(db, actor, 'CREATE_USER', newUser.email, `Tạo tài khoản mới vai trò ${ROLE_LABELS[newUser.role]}`);
      this.saveDB(db, 'user_saved', {});
      return { ok: true, user: newUser };
    }

    _addAudit(db, actor, action, target, details) {
      db.auditLogs.unshift({
        id: 'AUD-' + Date.now() + '-' + Math.floor(Math.random() * 100),
        actorName: actor?.name || 'Hệ thống',
        actorRole: actor?.role || 'system',
        action,
        target,
        details,
        timestamp: new Date().toISOString()
      });
      if (db.auditLogs.length > 2000) db.auditLogs.length = 2000;
    }
  }

  global.FitLabConst = {
    ROLE_HOME,
    ROLE_LABELS,
    ORDER_STATUS_META,
    ALLERGENS_CATALOG,
    SHIFTS,
    todayStr,
    formatDateVN,
    escapeHtml
  };
  global.FitLabStore = new FitLabStoreClass();
})(window);

