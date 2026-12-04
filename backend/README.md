# قرآناً عربياً - Backend (Quran Academy API)

API لنظام إدارة أكاديمية قرآن: حسابات (طالب/معلم/أدمن)، جدولة حصص أونلاين، اشتراكات بفودافون كاش وانستاباي مع تأكيد الأدمن، متابعة تقدم، وتقارير شهرية.

## التشغيل محلياً

```bash
cp .env.example .env   # عدّل القيم
npm install
npm run dev
```

## متغيرات البيئة

| متغير | وصف |
|---|---|
| `PORT` | منفذ السيرفر (افتراضي 5000) |
| `MONGO_URI` | رابط MongoDB |
| `JWT_SECRET` | مفتاح توقيع الجلسات |
| `CORS_ORIGINS` | روابط الفرونت إند المسموحة، مفصولة بفواصل |
| `ADMIN_NAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` | يتم إنشاء حساب الأدمن تلقائياً عند أول تشغيل لو مفيش أدمن |
| `VODAFONE_CASH_NUMBER` / `INSTAPAY_HANDLE` | تظهر للطالب في صفحة الاشتراك |

## أهم المسارات

- `POST /api/auth/register` - تسجيل طالب جديد (بيستنى موافقة الأدمن قبل الدخول)
- `POST /api/auth/login` - تسجيل دخول
- `GET/POST/PATCH/DELETE /api/sessions` - الحصص (حسب الصلاحية)
- `POST /api/subscriptions` - الطالب يرفع سكرين شوت التحويل
- `PATCH /api/subscriptions/:id` - الأدمن يؤكد أو يرفض
- `GET/POST /api/progress` - متابعة التقدم
- `GET /api/reports/monthly?studentId&month=YYYY-MM` - التقرير الشهري
- `GET /api/reports/reminders/upcoming` - الحصص القريبة مع تليفونات الطلاب للتذكير
