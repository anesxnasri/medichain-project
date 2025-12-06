# دليل الانتقال إلى شبكة Sepolia Testnet

لجعل بياناتك دائمة، سننتقل إلى شبكة Sepolia. يرجى اتباع الخطوات التالية بدقة:

## الخطوة 1: الحصول على Alchemy API Key (للاتصال بالشبكة)
1. اذهب إلى [https://www.alchemy.com](https://www.alchemy.com) وأنشئ حساباً مجانياً.
2. في لوحة التحكم (Dashboard)، اضغط على **+ Create new app**.
3. اختر:
   - **Chain**: Ethereum
   - **Network**: Sepolia
4. بعد الإنشاء، اضغط على زر **API Key**.
5. انسخ الرابط الموجود تحت **HTTPS**.

## الخطوة 2: الحصول على Private Key (للمحفظة)
1. افتح محفظة **MetaMask**.
2. تأكد من اختيار الحساب الذي تريد استخدامه (يفضل حساب جديد للتطوير).
3. اضغط على الثلاث نقاط (⋮) في الزاوية العلوية اليمنى.
4. اختر **Account Details** ثم **Show Private Key**.
5. أدخل كلمة المرور وانسخ المفتاح الخاص.

## الخطوة 3: تحديث ملف الإعدادات
1. افتح الملف `.env` الموجود في المجلد الرئيسي للمشروع:
   ```bash
   nano /home/anesx/hardhat-fresh-project/.env
   ```
2. استبدل القيم الموجودة بالقيم التي حصلت عليها:
   ```
   SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/YOUR_API_KEY_HERE
   PRIVATE_KEY=YOUR_PRIVATE_KEY_HERE
   ```

## الخطوة 4: الحصول على Sepolia ETH (للدفع مقابل المعاملات)
بما أن الشبكة حقيقية (لكن تجريبية)، تحتاج لعملات لدفع الـ Gas.
1. اذهب إلى [Google Cloud Web3 Faucet](https://cloud.google.com/application/web3/faucet/ethereum/sepolia) أو [Alchemy Faucet](https://sepoliafaucet.com).
2. أدخل عنوان محفظتك واطلب العملات.

---

**بعد إكمال هذه الخطوات، أخبرني لنقوم بنشر المشروع على Sepolia!** 🚀
