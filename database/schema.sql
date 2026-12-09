-- ============================================================================
-- FITLAB MEAL PREP - DATABASE SCHEMA (PostgreSQL / MySQL 8+ Compatible)
-- Hệ thống quản lý đặt suất ăn dinh dưỡng cá nhân hóa & điều phối bếp KDS
-- ============================================================================

-- 1. Bảng người dùng & phân quyền RBAC (R01-R05, R38)
CREATE TABLE users (
    id              VARCHAR(36) PRIMARY KEY,
    full_name       VARCHAR(120) NOT NULL,
    email           VARCHAR(150) NOT NULL UNIQUE,
    phone           VARCHAR(20) NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL, -- Bcrypt / PBKDF2 hash
    role            VARCHAR(20) NOT NULL CHECK (role IN ('member', 'kitchen', 'counter', 'admin')),
    member_code     VARCHAR(30) UNIQUE,
    gym_card_code   VARCHAR(40) UNIQUE,    -- Liên kết mã thẻ tập gym FitLab
    gender          VARCHAR(10) DEFAULT 'male',
    age             INT DEFAULT 25,
    status          VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'locked')),
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. Bảng lịch sử chỉ số InBody (R06-R08, R10-R12)
CREATE TABLE inbody_records (
    id              VARCHAR(36) PRIMARY KEY,
    user_id         VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    measured_date   DATE NOT NULL,
    height_cm       DECIMAL(5,2) NOT NULL,
    weight_kg       DECIMAL(5,2) NOT NULL,
    body_fat_pct    DECIMAL(5,2) NOT NULL,
    muscle_mass_kg  DECIMAL(5,2) NOT NULL,
    is_estimated    BOOLEAN NOT NULL DEFAULT FALSE,
    fitness_goal    VARCHAR(20) NOT NULL CHECK (fitness_goal IN ('cut', 'maintain', 'bulk')),
    pal_factor      DECIMAL(4,3) NOT NULL DEFAULT 1.550,
    bmr_kcal        INT NOT NULL,
    tdee_kcal       INT NOT NULL,
    target_kcal     INT NOT NULL,
    target_protein_g INT NOT NULL,
    target_carb_g   INT NOT NULL,
    target_fat_g    INT NOT NULL,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. Bảng danh mục dị ứng & khai báo dị ứng hội viên (R09)
CREATE TABLE allergens (
    code            VARCHAR(30) PRIMARY KEY,
    name_vi         VARCHAR(100) NOT NULL
);

CREATE TABLE user_allergens (
    user_id         VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    allergen_code   VARCHAR(30) NOT NULL REFERENCES allergens(code) ON DELETE CASCADE,
    notes           VARCHAR(255),
    PRIMARY KEY (user_id, allergen_code)
);

-- 4. Bảng cấu hình tham số dinh dưỡng BMR/TDEE/PAL/Macro (R34-R35)
CREATE TABLE nutrition_configs (
    goal_key        VARCHAR(20) PRIMARY KEY CHECK (goal_key IN ('cut', 'maintain', 'bulk')),
    goal_label      VARCHAR(80) NOT NULL,
    kcal_multiplier DECIMAL(4,2) NOT NULL DEFAULT 1.00, -- cut: 0.80, maintain: 1.00, bulk: 1.10
    protein_pct     INT NOT NULL,
    carb_pct        INT NOT NULL,
    fat_pct         INT NOT NULL,
    meals_per_day   INT NOT NULL DEFAULT 3,
    updated_by      VARCHAR(36) REFERENCES users(id),
    updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (protein_pct + carb_pct + fat_pct = 100)
);

-- 5. Bảng danh mục món ăn dinh dưỡng (R13, R30, R33)
CREATE TABLE dishes (
    id              VARCHAR(36) PRIMARY KEY,
    name            VARCHAR(150) NOT NULL,
    category        VARCHAR(50) NOT NULL, -- 'Ức gà', 'Cá & Hải sản', 'Thịt bò', 'Chay & Đạm thực vật'
    description     TEXT,
    calories        INT NOT NULL,
    protein_g       DECIMAL(6,2) NOT NULL,
    carb_g          DECIMAL(6,2) NOT NULL,
    fat_g           DECIMAL(6,2) NOT NULL,
    allergen_tags   VARCHAR(255), -- JSON/CSV tags: 'seafood,peanut,dairy,gluten,egg,soy'
    is_out_of_stock BOOLEAN NOT NULL DEFAULT FALSE, -- Công tắc tạm hết món (R33)
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 6. Bảng nguyên liệu & định lượng công thức theo hệ số hao hụt (R31-R32)
CREATE TABLE ingredients (
    id              VARCHAR(36) PRIMARY KEY,
    name            VARCHAR(120) NOT NULL,
    unit            VARCHAR(20) NOT NULL DEFAULT 'g',
    loss_rate_pct   DECIMAL(5,2) NOT NULL DEFAULT 0.00, -- % hao hụt khi sơ chế/nấu (vd: 20%)
    cost_per_kg     DECIMAL(12,2) NOT NULL DEFAULT 0.00
);

CREATE TABLE dish_recipes (
    id              VARCHAR(36) PRIMARY KEY,
    dish_id         VARCHAR(36) NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
    ingredient_id   VARCHAR(36) NOT NULL REFERENCES ingredients(id),
    cooked_gram     DECIMAL(8,2) NOT NULL, -- Định lượng gram chín chia khay
    raw_gram        DECIMAL(8,2) NOT NULL  -- Định lượng gram thô cần sơ chế (tính theo hệ số hao hụt)
);

-- 7. Bảng gói suất ăn & số dư suất ăn hội viên (R15-R17)
CREATE TABLE meal_packages (
    id              VARCHAR(36) PRIMARY KEY,
    name            VARCHAR(120) NOT NULL,
    total_credits   INT NOT NULL,
    duration_days   INT NOT NULL,
    price_vnd       DECIMAL(14,2) NOT NULL
);

CREATE TABLE member_packages (
    id              VARCHAR(36) PRIMARY KEY,
    user_id         VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    package_id      VARCHAR(36) NOT NULL REFERENCES meal_packages(id),
    total_credits   INT NOT NULL,
    remaining_credits INT NOT NULL CHECK (remaining_credits >= 0),
    amount_paid_vnd DECIMAL(14,2) NOT NULL,
    purchased_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at      DATE NOT NULL,
    sold_by         VARCHAR(36) REFERENCES users(id)
);

-- 8. Bảng đơn đặt suất ăn & trạng thái KDS/Quầy (R16-R29)
CREATE TABLE orders (
    id              VARCHAR(36) PRIMARY KEY,
    order_code      VARCHAR(20) NOT NULL UNIQUE,
    user_id         VARCHAR(36) NOT NULL REFERENCES users(id),
    dish_id         VARCHAR(36) NOT NULL REFERENCES dishes(id),
    original_dish_id VARCHAR(36) REFERENCES dishes(id), -- Lưu món gốc nếu có hoán đổi ±5%
    meal_date       DATE NOT NULL,
    shift_slot      VARCHAR(30) NOT NULL, -- '11:30 - 12:30', '17:00 - 18:00', '18:00 - 19:00', '19:00 - 20:00'
    dining_mode     VARCHAR(20) NOT NULL CHECK (dining_mode IN ('lounge', 'takeaway')),
    status          VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                    CHECK (status IN ('PENDING', 'COOKING', 'COOKED', 'READY', 'COMPLETED', 'NO_SHOW', 'CANCELLED')),
    pickup_pin      VARCHAR(10) NOT NULL,
    allergen_snapshot VARCHAR(255),
    total_kcal      INT NOT NULL,
    protein_g       DECIMAL(6,2) NOT NULL,
    carb_g          DECIMAL(6,2) NOT NULL,
    fat_g           DECIMAL(6,2) NOT NULL,
    is_locked       BOOLEAN NOT NULL DEFAULT FALSE, -- Khóa khi đã qua kỳ đối soát
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 9. Bảng khóa kỳ đối soát chống gian lận (R41)
CREATE TABLE reconciliation_locks (
    id              VARCHAR(36) PRIMARY KEY,
    period_type     VARCHAR(10) NOT NULL CHECK (period_type IN ('day', 'month')),
    period_key      VARCHAR(20) NOT NULL UNIQUE, -- '2026-12-02' hoặc '2026-12'
    total_orders    INT NOT NULL DEFAULT 0,
    total_revenue   DECIMAL(14,2) NOT NULL DEFAULT 0,
    locked_by       VARCHAR(36) NOT NULL REFERENCES users(id),
    locked_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    notes           VARCHAR(255)
);

-- 10. Bảng Nhật ký Kiểm toán Hệ thống - Audit Log (R39-R40)
CREATE TABLE audit_logs (
    id              VARCHAR(36) PRIMARY KEY,
    actor_id        VARCHAR(36) REFERENCES users(id),
    actor_name      VARCHAR(120) NOT NULL,
    actor_role      VARCHAR(20) NOT NULL,
    action          VARCHAR(80) NOT NULL,
    target_entity   VARCHAR(80) NOT NULL,
    target_id       VARCHAR(60),
    details         TEXT NOT NULL,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_orders_date_shift ON orders(meal_date, shift_slot, status);
CREATE INDEX idx_inbody_user_date ON inbody_records(user_id, measured_date DESC);
CREATE INDEX idx_audit_created_at ON audit_logs(created_at DESC);

