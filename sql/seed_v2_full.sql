-- Project-flood v2 Full Upgrade Seed (Chiang Rai realistic starter data)
-- Safe to run once; uses WHERE NOT EXISTS guards to avoid duplicates.

-- Site settings (emergency banner & hotlines)
INSERT INTO site_settings (key, value) VALUES
  ('alert_banner_active', 'true'),
  ('alert_banner_level', 'warning'),
  ('alert_banner_text', 'เฝ้าระวังระดับน้ำแม่น้ำกกและแม่น้ำสาย จ.เชียงราย — ประชาชนในพื้นที่ลุ่มต่ำติดตามประกาศและจุดปลอดภัยอย่างใกล้ชิด'),
  ('hotline_numbers', 'ปภ.เชียงราย 053-177-318 • สายด่วนนิรภัย 1784 • การแพทย์ฉุกเฉิน 1669'),
  ('donation_center_address', 'ศูนย์บัญชาการรับบริจาค ศาลากลางจังหวัดเชียงราย ถ.แม่ฟ้าหลวง ต.ริมกก อ.เมืองเชียงราย')
ON CONFLICT (key) DO NOTHING;

-- Water reports seed
INSERT INTO water_reports (reporter_name, district, location, water_source_type, water_source_name, water_level, status, latitude, longitude, description)
SELECT 'ทีมเฝ้าระวังชุมชนริมกก', 'เมืองเชียงราย', 'สะพานแม่ฟ้าหลวง ต.ริมกก', 'river', 'แม่น้ำกก', 4.35, 'warning', 19.9195, 99.8325, 'ระดับน้ำเพิ่มสูงขึ้นจากฝนตกเหนือเขื่อน น้ำไหลเชี่ยว ควรเฝ้าระวังพื้นที่ริมตลิ่ง'
WHERE NOT EXISTS (SELECT 1 FROM water_reports WHERE location = 'สะพานแม่ฟ้าหลวง ต.ริมกก');

INSERT INTO water_reports (reporter_name, district, location, water_source_type, water_source_name, water_level, status, latitude, longitude, description)
SELECT 'อาสากู้ภัยแม่สาย', 'แม่สาย', 'ตลาดสายลมจอย สะพานมิตรภาพแห่งที่ 1', 'river', 'แม่น้ำสาย', 5.40, 'danger', 20.4432, 99.8820, 'น้ำล้นตลิ่งเข้าท่วมพื้นที่ผิวจราจรบริเวณตลาด รถเล็กไม่สามารถผ่านได้'
WHERE NOT EXISTS (SELECT 1 FROM water_reports WHERE location = 'ตลาดสายลมจอย สะพานมิตรภาพแห่งที่ 1');

INSERT INTO water_reports (reporter_name, district, location, water_source_type, water_source_name, water_level, status, latitude, longitude, description)
SELECT 'เครือข่าย อสม.เทิง', 'เทิง', 'บ้านเวียง ต.เวียง อ.เทิง', 'river', 'แม่น้ำอิง', 2.80, 'normal', 19.6882, 100.1876, 'ระดับน้ำยังต่ำกว่าตลิ่ง การระบายน้ำปกติ'
WHERE NOT EXISTS (SELECT 1 FROM water_reports WHERE location = 'บ้านเวียง ต.เวียง อ.เทิง');

-- Volunteers seed
INSERT INTO volunteers (full_name, phone, email, district, skills, availability, has_boat, has_vehicle, status, note)
SELECT 'สมชาย กู้ภัยริมกก', '081-234-5678', 'somchai.vol@demo.local', 'เมืองเชียงราย', 'กู้ภัยทางน้ำ, ขับเรือท้องแบน, ปฐมพยาบาลเบื้องต้น', 'พร้อมออกเหตุ 24 ชม.', TRUE, TRUE, 'approved', 'มีเรือท้องแบน 1 ลำ และเสื้อชูชีพ 10 ตัว'
WHERE NOT EXISTS (SELECT 1 FROM volunteers WHERE full_name = 'สมชาย กู้ภัยริมกก');

INSERT INTO volunteers (full_name, phone, email, district, skills, availability, has_boat, has_vehicle, status, note)
SELECT 'นภาวรรณ พยาบาลอาสา', '089-876-5432', 'napawan.med@demo.local', 'แม่สาย', 'พยาบาล/ดูแลผู้ป่วยติดเตียง, ประสานงานศูนย์พักพิง', 'วันเสาร์-อาทิตย์ และช่วงเย็น', FALSE, TRUE, 'deployed', 'ประจำจุดศูนย์พักพิงแม่สาย'
WHERE NOT EXISTS (SELECT 1 FROM volunteers WHERE full_name = 'นภาวรรณ พยาบาลอาสา');

INSERT INTO volunteers (full_name, phone, email, district, skills, availability, has_boat, has_vehicle, status, note)
SELECT 'กิตติพงศ์ ทีมรถยกสูง', '086-555-1212', 'kitti.4x4@demo.local', 'แม่จัน', 'ขนส่งสิ่งของ, รถกระบะยกสูง 4x4, ลำเลียงผู้ประสบภัย', 'พร้อมตลอดสัปดาห์', FALSE, TRUE, 'approved', 'รถกระบะ 4x4 บรรทุกน้ำดื่มและถุงยังชีพได้'
WHERE NOT EXISTS (SELECT 1 FROM volunteers WHERE full_name = 'กิตติพงศ์ ทีมรถยกสูง');

-- Relief Inventory seed
INSERT INTO inventory_items (name, category, unit, quantity, min_threshold, storage_location)
SELECT 'น้ำดื่มบรรจุขวด (แพ็ค 12 ขวด)', 'food_water', 'แพ็ค', 320, 80, 'คลังกลาง ศาลากลาง จ.เชียงราย'
WHERE NOT EXISTS (SELECT 1 FROM inventory_items WHERE name = 'น้ำดื่มบรรจุขวด (แพ็ค 12 ขวด)');

INSERT INTO inventory_items (name, category, unit, quantity, min_threshold, storage_location)
SELECT 'ถุงยังชีพ (ข้าวสาร-อาหารแห้ง)', 'food_water', 'ชุด', 145, 50, 'คลังกลาง ศาลากลาง จ.เชียงราย'
WHERE NOT EXISTS (SELECT 1 FROM inventory_items WHERE name = 'ถุงยังชีพ (ข้าวสาร-อาหารแห้ง)');

INSERT INTO inventory_items (name, category, unit, quantity, min_threshold, storage_location)
SELECT 'ชุดยาสามัญประจำบ้านและยาน้ำกัดเท้า', 'medicine', 'ชุด', 42, 50, 'จุดแพทย์ รพ.เชียงรายประชานุเคราะห์'
WHERE NOT EXISTS (SELECT 1 FROM inventory_items WHERE name = 'ชุดยาสามัญประจำบ้านและยาน้ำกัดเท้า');

INSERT INTO inventory_items (name, category, unit, quantity, min_threshold, storage_location)
SELECT 'เสื้อชูชีพมาตรฐานกู้ภัย', 'boat_rescue', 'ตัว', 28, 20, 'ศูนย์กู้ภัยแม่สาย'
WHERE NOT EXISTS (SELECT 1 FROM inventory_items WHERE name = 'เสื้อชูชีพมาตรฐานกู้ภัย');

INSERT INTO inventory_items (name, category, unit, quantity, min_threshold, storage_location)
SELECT 'ผ้าห่มและชุดเครื่องนอนฉุกเฉิน', 'clothing', 'ชุด', 85, 30, 'ศูนย์พักพิง มรภ.เชียงราย'
WHERE NOT EXISTS (SELECT 1 FROM inventory_items WHERE name = 'ผ้าห่มและชุดเครื่องนอนฉุกเฉิน');

INSERT INTO inventory_items (name, category, unit, quantity, min_threshold, storage_location)
SELECT 'พาวเวอร์แบงก์และไฟฉายโซลาร์เซลล์', 'equipment', 'ชุด', 18, 25, 'คลังกลาง ศาลากลาง จ.เชียงราย'
WHERE NOT EXISTS (SELECT 1 FROM inventory_items WHERE name = 'พาวเวอร์แบงก์และไฟฉายโซลาร์เซลล์');

-- Initial stock-in movement log if empty
INSERT INTO inventory_movements (inventory_item_id, movement_type, quantity, recipient_name, recipient_district, reason)
SELECT i.id, 'in', i.quantity, 'คลังกลาง จ.เชียงราย', 'เมืองเชียงราย', 'ยอดรับเข้าเริ่มต้นจากศูนย์รับบริจาค'
FROM inventory_items i
WHERE NOT EXISTS (SELECT 1 FROM inventory_movements WHERE inventory_item_id = i.id);

-- Forum & Official News/Alerts seed
INSERT INTO forum_posts (author_name, title, content, post_type, district, is_pinned)
SELECT 'ศูนย์บัญชาการเหตุการณ์ จ.เชียงราย',
       '[ประกาศเตือนภัย] เฝ้าระวังระดับน้ำแม่น้ำกก-แม่น้ำสาย ตลอด 24 ชั่วโมง',
       'ขอให้ประชาชนที่อาศัยอยู่ในพื้นที่ลุ่มต่ำริมแม่น้ำกก แม่น้ำสาย และลำน้ำสาขา ยกสิ่งของขึ้นที่สูง เตรียมเอกสารสำคัญ ยาประจำตัว และตรวจสอบเส้นทางอพยพไปยังจุดปลอดภัยที่ใกล้ที่สุด หากต้องการความช่วยเหลือเร่งด่วนสามารถกดแจ้งเหตุผ่านหน้าแรกได้ทันทีโดยไม่ต้องสมัครสมาชิก',
       'alert', 'เมืองเชียงราย', TRUE
WHERE NOT EXISTS (SELECT 1 FROM forum_posts WHERE title LIKE '[ประกาศเตือนภัย]%');

INSERT INTO forum_posts (author_name, title, content, post_type, district, is_pinned)
SELECT 'ทีมประสานงานศูนย์บริจาค',
       'เปิดรับบริจาคชุดยารักษาน้ำกัดเท้า พาวเวอร์แบงก์ และน้ำดื่มสะอาดด่วน',
       'ขณะนี้ศูนย์พักพิงในพื้นที่ อ.แม่สาย และ อ.เมืองเชียงราย มีความต้องการชุดยาสามัญ ยาน้ำกัดเท้า ไฟฉาย และพาวเวอร์แบงก์เพิ่มเติม สามารถแจ้งความจำนงบริจาคได้ที่เมนู "บริจาค/ของขาดแคลน" หรือนำมาส่งที่ศาลากลาง จ.เชียงราย',
       'news', 'แม่สาย', FALSE
WHERE NOT EXISTS (SELECT 1 FROM forum_posts WHERE title LIKE 'เปิดรับบริจาคชุดยารักษาน้ำกัดเท้า%');

INSERT INTO forum_posts (author_name, title, content, post_type, district, is_pinned)
SELECT 'เครือข่ายอาสาเชียงราย',
       'แชร์เส้นทางเลี่ยงน้ำท่วมและจุดจอดรถปลอดภัยในเขตเทศบาลนครเชียงราย',
       'เพื่อนๆ สามารถคอมเมนต์อัปเดตสภาพถนนที่รถเล็กผ่านได้/ผ่านไม่ได้ในกระทู้นี้ได้เลยครับ ล่าสุดบริเวณถนนพหลโยธินสายหลักยังสัญจรได้ตามปกติ ส่วนซอยย่อยฝั่งริมกกมีน้ำท่วมขังบางจุด',
       'forum', 'เมืองเชียงราย', FALSE
WHERE NOT EXISTS (SELECT 1 FROM forum_posts WHERE title LIKE 'แชร์เส้นทางเลี่ยงน้ำท่วม%');
