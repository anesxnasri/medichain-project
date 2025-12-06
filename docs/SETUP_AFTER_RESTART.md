# دليل إعداد المشروع بعد كل إعادة تشغيل

## المشكلة
عند إعادة تشغيل `npx hardhat node`، يتم مسح جميع البيانات وتحتاج لإعادة النشر والإعداد.

## الحل السريع

### الطريقة 1: Script الإعداد التلقائي (موصى به)

بدلاً من `deploy.js`، استخدم `deploy-and-setup.js` الذي يسجل محفظتك تلقائياً:

```bash
# 1. إيقاف hardhat node القديم (Ctrl+C)

# 2. تشغيل hardhat node جديد
npx hardhat node

# 3. في terminal آخر، نشر العقود مع الإعداد التلقائي
npx hardhat run scripts/deploy-and-setup.js --network localhost

# 4. نسخ ABIs للـ Frontend
cd frontend
npm run copy-abis

# 5. تحديث ملف .env يدوياً بالعناوين الجديدة
# (انظر deployed-addresses.json)
```

### الطريقة 2: التسجيل اليدوي

إذا نشرت بـ `deploy.js` وتحتاج لتسجيل محفظتك:

```bash
npx hardhat run scripts/register-my-wallet.js --network localhost
```

---

## محفظتك المسجلة

**العنوان**: `0xe6747b4a26f600739a65a5c3d848c5c79c974b3b`  
**الدور**: `HOSPITAL_ADMIN`  
**المستشفى**: Main Hospital  
**الموقع**: City Center

### الصلاحيات المتاحة لك:
- ✅ تسجيل أطباء جدد
- ✅ تسجيل مرضى جدد
- ✅ تسجيل أجهزة IoT
- ✅ منح/إلغاء صلاحيات الوصول للسجلات الطبية
- ✅ عرض جميع المستخدمين التابعين لمستشفاك

---

## Scripts المتاحة

| Script | الوظيفة |
|--------|---------|
| `check-wallet.js` | التحقق من تسجيل أي محفظة |
| `register-my-wallet.js` | تسجيل محفظتك كـ Hospital Admin |
| `deploy-and-setup.js` | نشر العقود + تسجيل محفظتك (الكل في واحد) |

---

## ملاحظات مهمة

### 1. Hardhat Local Blockchain خاص للتطوير فقط
- البيانات تُمسح عند كل إعادة تشغيل
- لتخزين دائم، انشر على testnet (مثل Sepolia) أو mainnet

### 2. عناوين Hardhat الافتراضية
عند كل restart، قد تتغير عناوين العقود. تأكد من:
- تحديث `frontend/.env` بالعناوين الجديدة
- نسخ ABIs الجديدة

### 3. استخدام MetaMask مع Hardhat
- تأكد من اتصالك بشبكة "Hardhat Localhost" (Chain ID: 31337)
- إذا واجهت مشاكل، reset حساب MetaMask من: Settings → Advanced → Clear activity tab data

---

## للمستقبل: نشر على Testnet (Sepolia)

عندما تريد بيانات دائمة:

```bash
# 1. احصل على Sepolia ETH مجاناً من faucet
# https://sepoliafaucet.com

# 2. أضف private key في .env (في المجلد الرئيسي)
SEPOLIA_PRIVATE_KEY=your_private_key_here
ALCHEMY_API_KEY=your_alchemy_api_key

# 3. انشر على Sepolia
npx hardhat run scripts/deploy-and-setup.js --network sepolia

# 4. البيانات ستبقى دائماً على Sepolia!
```

---

**تم الإعداد بنجاح! محفظتك الآن مسجلة ويمكنك البدء بالاختبار 🎉**
