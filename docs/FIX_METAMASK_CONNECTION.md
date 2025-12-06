# حل مشكلة الاتصال بشبكة Sepolia

يبدو أن MetaMask يواجه صعوبة في التبديل التلقائي أو أن إعدادات الشبكة القديمة (Localhost) تسبب تضارباً.

## الحل اليدوي (الأكثر ضماناً)

### 1. حذف شبكة Localhost القديمة (اختياري لكن مفضل)
1. افتح MetaMask.
2. اذهب إلى **Settings** > **Networks**.
3. ابحث عن **Localhost 8545** أو أي شبكة محلية قديمة واضغط عليها ثم **Delete**.

### 2. إضافة شبكة Sepolia يدوياً
إذا لم تظهر Sepolia في القائمة، أضفها بهذه الإعدادات:

1. افتح MetaMask > **Settings** > **Networks** > **Add Network** > **Add a network manually**.
2. أدخل البيانات التالية:
   - **Network Name**: Sepolia
   - **New RPC URL**: `https://ethereum-sepolia.publicnode.com`
   - **Chain ID**: `11155111`
   - **Currency Symbol**: `ETH`
   - **Block Explorer URL**: `https://sepolia.etherscan.io`

### 3. التأكد من الاتصال
1. اختر شبكة **Sepolia** من قائمة الشبكات في أعلى MetaMask.
2. تأكد أن لديك رصيد (حتى لو قليل).
3. أعد تحميل صفحة الموقع (`http://localhost:5173`).

---

## لماذا يظهر خطأ `CALL_EXCEPTION`؟
هذا الخطأ يعني أن الموقع يحاول التحدث مع "العقد الذكي" لكنه لا يجده. هذا يحدث لسببين:
1. **الشبكة الخطأ**: أنت متصل بـ Localhost بينما العقد موجود على Sepolia.
2. **العنوان الخطأ**: (مستبعد لأننا حدثنا الملفات، لكن تأكد أنك أعدت تشغيل `npm run dev`).

## خطوة أخيرة: إعادة تشغيل Frontend
لضمان أن التعديلات الجديدة (RPC الأفضل) تعمل:

1. أوقف الـ Terminal (Ctrl+C).
2. شغله مرة أخرى:
   ```bash
   npm run dev
   ```
