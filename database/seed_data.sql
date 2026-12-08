-- ============================================================================
-- FITLAB MEAL PREP - SEED DATA KHỞI TẠO HỆ THỐNG
-- ============================================================================

-- 1. Khởi tạo 4 tài khoản mẫu theo 4 vai trò RBAC (Mật khẩu chung: 123456)
-- Hash mẫu dùng chuẩn Bcrypt ($2b$10$...)
INSERT INTO users (id, full_name, email, phone, password_hash, role, member_code, gym_card_code, gender, age) VALUES
('USR-ADMIN-01', 'Quản Trị Viên FitLab', 'admin@fitlab.vn', '0900112233', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'admin', NULL, NULL, 'male', 32),
('USR-KITCHEN-01', 'Trần Bếp Trưởng', 'bep@fitlab.vn', '0987654321', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'kitchen', NULL, NULL, 'male', 35),
('USR-COUNTER-01', 'Lê Thu Ngân Quầy', 'quay@fitlab.vn', '0933445566', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'counter', NULL, NULL, 'female', 24),
('USR-COACH-01', 'Nguyễn Gia Bảo (HLV Dinh dưỡng)', 'hlv@fitlab.vn', '0944556677', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'coach', NULL, NULL, 'male', 28),
('USR-MEM-01', 'Nguyễn Minh Khôi', 'hoivien@fitlab.vn', '0912345678', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'member', 'MEM-8899', 'GYM-FIT-8899', 'male', 26),
('USR-MEM-02', 'Phạm Thảo Vy', 'thaovy@fitlab.vn', '0918765432', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'member', 'MEM-8901', 'GYM-FIT-8901', 'female', 24),
('USR-MEM-03', 'Lê Hoàng Nam', 'hoangnam@fitlab.vn', '0915556677', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'member', 'MEM-8902', 'GYM-FIT-8902', 'male', 29);

-- 2. Danh mục chất gây dị ứng
INSERT INTO allergens (code, name_vi) VALUES
('peanut', 'Đậu phộng / Lạc'),
('seafood', 'Hải sản có vỏ'),
('dairy', 'Sữa & Chế phẩm sữa (Lactose)'),
('gluten', 'Gluten (Lúa mì)'),
('egg', 'Trứng'),
('soy', 'Đậu nành');

-- Khai báo dị ứng cho hội viên mẫu (tạo cảnh báo đỏ trên KDS)
INSERT INTO user_allergens (user_id, allergen_code, notes) VALUES
('USR-MEM-01', 'peanut', 'Tuyệt đối không dùng sốt lạc / dầu lạc'),
('USR-MEM-01', 'seafood', 'Dị ứng tôm, cua, hàu'),
('USR-MEM-02', 'dairy', 'Không dùng phô mai, bơ sữa động vật');

-- 3. Cấu hình tham số dinh dưỡng mặc định
INSERT INTO nutrition_configs (goal_key, goal_label, kcal_multiplier, protein_pct, carb_pct, fat_pct, meals_per_day) VALUES
('cut', 'Giảm mỡ siết cơ (Deficit -20%)', 0.80, 40, 35, 25, 3),
('maintain', 'Giữ dáng & Tái tạo cơ (Maintain)', 1.00, 30, 45, 25, 3),
('bulk', 'Tăng cơ nạc (Lean Bulk +10%)', 1.10, 30, 50, 20, 3);

-- 4. Gói suất ăn chuẩn
INSERT INTO meal_packages (id, name, total_credits, duration_days, price_vnd) VALUES
('PKG-15', 'Gói Khởi Động 15 Suất', 15, 30, 1125000),
('PKG-30', 'Gói Fit Pro 30 Suất', 30, 45, 2100000),
('PKG-60', 'Gói Transformation 60 Suất', 60, 90, 3900000);

INSERT INTO member_packages (id, user_id, package_id, total_credits, remaining_credits, amount_paid_vnd, expires_at) VALUES
('MPKG-01', 'USR-MEM-01', 'PKG-30', 30, 18, 2100000, '2026-12-30'),
('MPKG-02', 'USR-MEM-02', 'PKG-15', 15, 9, 1125000, '2026-12-25'),
('MPKG-03', 'USR-MEM-03', 'PKG-60', 60, 45, 3900000, '2027-02-15');

-- 5. Danh mục nguyên liệu & hệ số hao hụt sơ chế/chế biến
INSERT INTO ingredients (id, name, unit, loss_rate_pct, cost_per_kg) VALUES
('ING-CHICKEN', 'Ức gà phi lê tươi', 'g', 20.00, 95000),
('ING-SALMON', 'Cá hồi Nauy phi lê', 'g', 15.00, 420000),
('ING-BEEF', 'Thăn bò Úc', 'g', 22.00, 320000),
('ING-SHRIMP', 'Tôm sú bóc vỏ', 'g', 25.00, 260000),
('ING-PORK', 'Thịt heo thăn nạc', 'g', 18.00, 130000),
('ING-DUCK', 'Ức vịt phi lê', 'g', 22.00, 180000),
('ING-TOFU', 'Đậu hũ non hữu cơ', 'g', 5.00, 45000),
('ING-RICE', 'Gạo lứt hữu cơ', 'g', -120.00, 38000), -- Nở khi nấu (hệ số âm)
('ING-SWEETPOTATO', 'Khoai lang mật Đà Lạt', 'g', 12.00, 32000),
('ING-QUINOA', 'Hạt Diêm mạch (Quinoa)', 'g', -100.00, 165000),
('ING-BROCCOLI', 'Bông cải xanh', 'g', 15.00, 48000),
('ING-ASPARAGUS', 'Măng tây xanh', 'g', 18.00, 140000),
('ING-SALAD', 'Xà lách Roman & Cà chua bi', 'g', 10.00, 55000);

-- 6. 12 Món ăn dinh dưỡng mẫu (Kèm định lượng Calo, Macro và tag dị ứng)
INSERT INTO dishes (id, name, category, description, calories, protein_g, carb_g, fat_g, allergen_tags, is_out_of_stock) VALUES
('DISH-01', 'Ức gà áp chảo thảo mộc & Cơm gạo lứt', 'Ức gà', 'Ức gà ướp hương thảo áp chảo ít dầu, cơm gạo lứt dẻo và bông cải xanh', 520, 48, 55, 11, '', FALSE),
('DISH-02', 'Ức gà nướng mật ong mù tạt & Khoai lang hấp', 'Ức gà', 'Ức gà nướng mềm mọng kết hợp khoai lang mật hấp và măng tây', 510, 46, 54, 10, '', FALSE),
('DISH-03', 'Salad ức gà sốt mè rang & Trứng lòng đào', 'Salad', 'Salad tươi mát giàu chất xơ cùng ức gà xé và trứng gà ta', 495, 44, 38, 18, 'egg,soy', FALSE),
('DISH-04', 'Bò lúc lắc áp chảo tiêu đen & Cơm gạo lứt', 'Thịt bò', 'Thăn bò Úc áp chảo lửa lớn cùng ớt chuông và gạo lứt', 535, 45, 52, 16, 'soy', FALSE),
('DISH-05', 'Thăn bò Úc sốt nấm & Hạt Quinoa', 'Thịt bò', 'Bò thăn mềm kết hợp siêu thực phẩm Quinoa và bông cải xanh', 540, 46, 48, 17, '', FALSE),
('DISH-06', 'Cá hồi Nauy nướng sốt cam & Khoai lang tím', 'Cá & Hải sản', 'Giàu Omega-3 tự nhiên, nướng giữ ẩm cùng khoai lang tím', 560, 42, 48, 22, 'seafood', FALSE),
('DISH-07', 'Cá hồi áp chảo sốt bơ tỏi & Măng tây', 'Cá & Hải sản', 'Cá hồi tươi áp chảo giòn da với sốt bơ nhẹ', 575, 43, 35, 28, 'seafood,dairy', FALSE),
('DISH-08', 'Tôm sú hấp sả chanh & Miến gạo lứt trộn', 'Cá & Hải sản', 'Tôm sú tươi ngọt thịt ít béo, dùng kèm miến gạo lứt', 470, 42, 54, 8, 'seafood,peanut', FALSE),
('DISH-09', 'Thịt heo thăn nướng ngũ vị & Cơm gạo lứt', 'Thịt heo', 'Thăn heo nạc ướp ngũ vị nướng lò không dầu', 525, 44, 56, 13, 'soy', FALSE),
('DISH-10', 'Ức vịt áp chảo sốt cam & Khoai lang mật', 'Gia cầm', 'Ức vịt lọc da áp chảo chuẩn vị nhà hàng Âu', 545, 43, 50, 18, '', FALSE),
('DISH-11', 'Cơm gạo lứt bò băm sốt đậu phộng kiểu Thái', 'Thịt bò', 'Bò băm xào húng quế đậm vị cùng sốt đậu phộng rang', 530, 41, 51, 17, 'peanut,soy', FALSE),
('DISH-12', 'Đậu hũ non sốt nấm Đông Cô & Quinoa (Chay)', 'Món chay', 'Đạm thực vật hoàn chỉnh kết hợp quinoa và bông cải xanh', 485, 32, 60, 13, 'soy,gluten', FALSE);

-- 7. Chi tiết định lượng công thức một số món mẫu
INSERT INTO dish_recipes (id, dish_id, ingredient_id, cooked_gram, raw_gram) VALUES
('REC-01', 'DISH-01', 'ING-CHICKEN', 165, 206),
('REC-02', 'DISH-01', 'ING-RICE', 180, 82),
('REC-03', 'DISH-01', 'ING-BROCCOLI', 120, 141),
('REC-04', 'DISH-06', 'ING-SALMON', 150, 176),
('REC-05', 'DISH-06', 'ING-SWEETPOTATO', 160, 182),
('REC-06', 'DISH-06', 'ING-ASPARAGUS', 100, 122),
('REC-07', 'DISH-04', 'ING-BEEF', 160, 205),
('REC-08', 'DISH-04', 'ING-RICE', 175, 80),
('REC-09', 'DISH-04', 'ING-BROCCOLI', 110, 129);

-- 8. Đơn đặt suất ăn mẫu tại các khung giờ (Bao gồm đơn có cảnh báo dị ứng đỏ trên KDS)
INSERT INTO orders (id, order_code, user_id, dish_id, meal_date, shift_slot, dining_mode, status, pickup_pin, allergen_snapshot, total_kcal, protein_g, carb_g, fat_g) VALUES
('ORD-01', 'ORD-1024', 'USR-MEM-01', 'DISH-01', CURRENT_DATE, '17:00 - 18:00', 'takeaway', 'COOKING', '8899', 'Dị ứng Đậu phộng, Dị ứng Hải sản có vỏ', 520, 48, 55, 11),
('ORD-02', 'ORD-1025', 'USR-MEM-02', 'DISH-04', CURRENT_DATE, '17:00 - 18:00', 'lounge', 'PENDING', '4521', 'Dị ứng Sữa (Lactose)', 535, 45, 52, 16),
('ORD-03', 'ORD-1026', 'USR-MEM-03', 'DISH-06', CURRENT_DATE, '17:00 - 18:00', 'lounge', 'COOKED', '7734', '', 560, 42, 48, 22),
('ORD-04', 'ORD-1027', 'USR-MEM-01', 'DISH-05', CURRENT_DATE, '18:00 - 19:00', 'takeaway', 'READY', '9102', 'Dị ứng Đậu phộng, Dị ứng Hải sản có vỏ', 540, 46, 48, 17),
('ORD-05', 'ORD-1028', 'USR-MEM-02', 'DISH-02', CURRENT_DATE, '18:00 - 19:00', 'lounge', 'READY', '3318', 'Dị ứng Sữa (Lactose)', 510, 46, 54, 10),
('ORD-06', 'ORD-1029', 'USR-MEM-03', 'DISH-09', CURRENT_DATE, '11:30 - 12:30', 'lounge', 'NO_SHOW', '6610', '', 525, 44, 56, 13),
('ORD-07', 'ORD-1030', 'USR-MEM-01', 'DISH-02', CURRENT_DATE, '19:00 - 20:00', 'lounge', 'PENDING', '8811', 'Dị ứng Đậu phộng, Dị ứng Hải sản có vỏ', 510, 46, 54, 10);

