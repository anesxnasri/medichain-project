# دليل اختبار IPFS (Pinata)

## الطريقة 1: الاختبار السريع (Standalone Script)

### الخطوات:

#### 1. احصل على Pinata JWT
راجع ملف [`IPFS_SETUP_GUIDE.md`](../IPFS_SETUP_GUIDE.md) للحصول على التعليمات الكاملة.

باختصار:
- اذهب إلى [https://pinata.cloud](https://pinata.cloud)
- سجل حساباً مجانياً
- من **API Keys** → **New Key**
- فعّل `pinFileToIPFS` و `pinJSONToIPFS`
- انسخ الـ **JWT Token**

#### 2. افتح ملف الاختبار
```bash
nano frontend/test-ipfs.js
```

#### 3. ضع JWT الخاص بك
ابحث عن السطر:
```javascript
const PINATA_JWT = "ضع_JWT_هنا_للاختبار";
```

واستبدله بـ:
```javascript
const PINATA_JWT = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."; // الـ JWT الفعلي
```

#### 4. قم بتشغيل الاختبار
```bash
cd frontend
node test-ipfs.js
```

### النتيجة المتوقعة:

إذا كان كل شيء يعمل، ستظهر لك:

```
🧪 Testing IPFS Upload...

📝 Test Data:
{
  "diagnosis": "Test Diagnosis - Flu",
  "medications": "Test Medication - Paracetamol",
  ...
}

⏳ Uploading to IPFS via Pinata...

✅ Upload Successful!
📌 IPFS Hash: QmXyZ123...
🔗 Gateway URL: https://gateway.pinata.cloud/ipfs/QmXyZ123...

⏳ Fetching data back from IPFS...

✅ Fetch Successful!
📥 Retrieved Data:
{
  "diagnosis": "Test Diagnosis - Flu",
  ...
}

==================================================
✅✅✅ TEST PASSED! ✅✅✅
IPFS is working correctly!
==================================================
```

---

## الطريقة 2: الاختبار الكامل عبر التطبيق

### الخطوات:

#### 1. ضع JWT في ملف `.env`
```bash
nano frontend/.env
```

استبدل السطر:
```
VITE_PINATA_JWT=your_pinata_jwt_here
```

بـ:
```
VITE_PINATA_JWT=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9... (الـ JWT الكامل)
```

#### 2. أعد تشغيل Frontend
```bash
# أوقف npm run dev (Ctrl+C)
# ثم شغله من جديد
cd frontend
npm run dev
```

#### 3. افتح المتصفح
```
http://localhost:5173
```

#### 4. سجل دخول بمحفظتك
- اتصل بـ MetaMask
- استخدم محفظتك: `0xe6747b4a26f600739a65a5c3d848c5c79c974b3b`
- ستظهر لك **Hospital Admin Dashboard**

#### 5. سجل طبيباً ومريضاً
من Hospital Admin Dashboard:
1. اذهب لتبويب **Register User**
2. سجل طبيباً (اختر عنوان محفظة مختلف، مثل أحد عناوين Hardhat الافتراضية)
3. سجل مريضاً بنفس الطريقة

**عناوين Hardhat الافتراضية للاختبار:**
```
Doctor: 0x70997970C51812dc3A010C7d01b50e0d17dc79C8
Patient: 0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC
```

#### 6. اختبر إنشاء سجل طبي
1. اخرج من الحساب الحالي (Disconnect)
2. سجل دخول بمحفظة الطبيب
3. اذهب لتبويب **Create Record**
4. املأ البيانات:
   - Patient Address: عنوان المريض
   - Diagnosis: "Test Flu"
   - Medications: "Paracetamol 500mg"
5. اضغط **Create Medical Record**

#### 7. راقب الرسائل
ستظهر لك الرسائل بالترتيب:

```
ℹ️ Uploading to IPFS...          ← يرفع البيانات
ℹ️ Creating record on blockchain... ← يحفظ Hash على البلوكشين
✅ Medical record created successfully!
```

**إذا رأيت هذه الرسائل → IPFS يعمل بنجاح! ✅**

#### 8. تأكد من قراءة السجل
1. اخرج وسجل دخول بمحفظة المريض
2. اذهب لتبويب **My Records**
3. يجب أن ترى السجل الطبي مع التشخيص والأدوية

**إذا ظهرت البيانات → IPFS يعمل بالكامل! 🎉**

---

## استكشاف الأخطاء الشائعة

### 1. خطأ 401 Unauthorized
```
❌ Error: Request failed with status code 401
```

**الحل:**
- تأكد من أن JWT صحيح
- تأكد من عدم وجود مسافات زائدة
- تأكد من أن API Key لم يتم حذفه من Pinata

### 2. خطأ Network
```
❌ No response from server
```

**الحل:**
- تأكد من اتصالك بالإنترنت (IPFS يحتاج إنترنت!)
- تحقق من جدار الحماية

### 3. خطأ "IPFS hash cannot be empty"
```
❌ IPFS hash cannot be empty
```

**الحل:**
- تأكد من أن `.env` محدث
- أعد تشغيل `npm run dev` بعد تغيير `.env`
- تأكد من أن السطر يبدأ بـ `VITE_PINATA_JWT=` (لاحظ `VITE_`)

### 4. خطأ "Error loading data"
```
diagnosis: "Error loading data"
medications: "Error loading data"
```

**الحل:**
- الـ IPFS Hash موجود لكن Gateway لا يستطيع الوصول للملف
- جرب رابط Gateway مباشرة: `https://gateway.pinata.cloud/ipfs/{HASH}`
- قد يستغرق بضع ثوان حتى يُنشر الملف

---

## التحقق من Pinata Dashboard

بعد رفع ملف ناجح:

1. اذهب إلى [https://app.pinata.cloud](https://app.pinata.cloud)
2. سجل دخول
3. من القائمة → **Files**
4. يجب أن ترى الملفات المرفوعة (medical-record.json)

يمكنك:
- ✅ رؤية التفاصيل
- ✅ تحميل الملف
- ✅ مشاركة الرابط
- ✅ حذف الملف (unpin)

---

## الخلاصة

✅ **الطريقة 1**: اختبار سريع ومباشر للـ API  
✅ **الطريقة 2**: اختبار كامل للتطبيق من البداية للنهاية

**إذا مرت الاختبارات بنجاح → IPFS جاهز للاستخدام! 🚀**
