# دليل إعداد IPFS (Pinata)

## الخطوات للحصول على Pinata JWT

### 1. إنشاء حساب على Pinata
1. اذهب إلى [https://pinata.cloud](https://pinata.cloud)
2. انقر على **Sign Up** وأنشئ حساباً جديداً
3. قم بتأكيد بريدك الإلكتروني

### 2. الحصول على API Key (JWT Token)
1. بعد تسجيل الدخول، اذهب إلى **API Keys** من القائمة الجانبية
2. انقر على **New Key** أو **+ Create Key**
3. اختر الصلاحيات التالية:
   - ✅ **pinFileToIPFS** (لرفع الملفات)
   - ✅ **pinJSONToIPFS** (لرفع JSON)
   - ✅ **unpin** (اختياري، لحذف الملفات)
4. اختر اسماً مميزاً للـ API Key (مثل: "Medical DApp")
5. انقر على **Create Key**
6. **مهم جداً**: انسخ الـ **JWT Token** (يظهر مرة واحدة فقط!)
   - يبدأ بـ `eyJhbG...` ويكون طويلاً

### 3. إضافة JWT إلى المشروع
1. افتح الملف `/home/anesx/hardhat-fresh-project/frontend/.env`
2. استبدل `your_pinata_jwt_here` بالـ JWT Token الذي نسخته:
   ```
   VITE_PINATA_JWT=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
   ```

### 4. اختبار الاتصال
بعد إضافة الـ JWT، قم بتشغيل التطبيق وحاول إنشاء سجل طبي جديد.
إذا رأيت رسالة "Uploading to IPFS..." ثم "Creating record on blockchain..."، فهذا يعني أن كل شيء يعمل بنجاح!

## ملاحظات مهمة
- الحساب المجاني في Pinata يعطيك 1GB تخزين
- يمكنك عرض جميع الملفات المرفوعة من داخل لوحة تحكم Pinata
- Gateway الافتراضي: `https://gateway.pinata.cloud/ipfs/{CID}`

## استكشاف الأخطاء
- **خطأ 401 Unauthorized**: تأكد من صحة JWT Token
- **خطأ Network**: تأكد من الاتصال بالإنترنت (IPFS يحتاج اتصال)
- **خطأ CORS**: Pinata API تدعم CORS افتراضياً، لا داعي للقلق

---
تم إعداد هذا الدليل كجزء من مشروع المنصة الطبية اللامركزية
