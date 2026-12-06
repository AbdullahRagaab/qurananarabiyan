

---

Deployed: backend on Render, frontend on Vercel.# قرآناً عربياً (Quran Arabi)

تطبيق قرآناً عربياً: أكاديمية القرآن (الحصص والمتابعة والاشتراكات) + المصحف والتفسير بدون إنترنت للزوار.
The app is called "قرآناً عربياً" (qurananarabiyan). "أكاديمية القرآن" is the academy section inside it (login side). Repo, site and Render service use the new name. The API host (quran-academy-api-9upl.onrender.com) keeps its old name because Render does not allow changing the host of an existing service.

نظام إدارة أكاديمية قرآن كامل: حسابات طالب/معلم/إدارة، جدولة حصص أونلاين بلينك اجتماع، اشتراكات شهرية بفودافون كاش وانستاباي مع رفع سكرين شوت التحويل وتأكيد الإدارة، متابعة تقدم الطلاب (حفظ/مراجعة/تجويد/حضور)، تذكيرات واتساب للحصص القريبة، وتقارير شهرية.

## المشروع

| فولدر | الوصف | النشر |
|---|---|---|
| `backend/` | API بـ Express + MongoDB | Render (root directory: `backend`) |
| `frontend/` | واجهة React (Vite) بالعربي RTL | Vercel (root directory: `frontend`) |

## التشغيل محلياً

```bash
# الباك إند
cd backend
cp .env.example .env   # عدّل القيم
npm install
npm run dev

# الفرونت إند
cd frontend
cp .env.example .env   # VITE_API_URL=http://localhost:5000
npm install
npm run dev
```

## المميزات

- **حسابات**: الطالب يسجل بنفسه، الإدارة تنشئ حسابات المعلمين وتربط كل طالب بمعلم.
- **الحصص**: جدولة بعنوان وتاريخ ووقت ومدة ولينك اجتماع (Meet/Zoom)، محددة لطلاب معينين أو مفتوحة للكل، مع حالة (مجدولة/تمت/ملغية).
- **الاشتراكات**: الطالب يحول بفودافون كاش أو انستاباي ويرفع سكرين شوت؛ الإدارة تراجع وتأكد أو ترفض بملاحظة.
- **متابعة التقدم**: المعلم يسجل حفظ/مراجعة/تجويد/حضور مع السورة والآيات وتقييم من 10 وملاحظات.
- **التقرير الشهري**: عدد الحصص والحضور ومتوسط التقييم وحالة الاشتراك وجداول الحصص والمتابعة لأي طالب وشهر.
- **تذكيرات واتساب**: الحصص خلال 48 ساعة مع زر لكل طالب يفتح واتساب برسالة تذكير جاهزة فيها التفاصيل واللينك.

## النسخ الاحتياطي والاسترجاع

- النسخة اليومية: GitHub Actions في `.github/workflows/backup.yml` بتنادي `GET /api/backup/export` بمفتاح `BACKUP_SECRET` كل يوم الساعة 01:23 UTC، بتضغط الملف وبتحفظه artifact خاص جوه الريبو لمدة 30 يوم.
- الملف بصيغة EJSON: الـObjectId والتواريخ بتتحفظ بأنواعها، فالاسترجاع بيرجّع البيانات زي ما هي.
- الاسترجاع (على داتابيز مؤقتة دايماً، مش على داتابيز السيرفر):

```bash
cd backend
node scripts/restore.mjs --file quran-academy-backup-2026-12-07.json.gz --uri "mongodb://127.0.0.1:27017/restore_test" --drop
```

السكربت بيرفض يشتغل لو الهدف هو نفس داتابيز السيرفر. الفهارس مش جوه النسخة، Mongoose بيبنيها أول ما التطبيق يقوم.
- النسخ القديمة (قبل 7 ديسمبر) بصيغة JSON عادي: الـ_id والتواريخ فيها نص، والسكربت بيرفضها إلا لو اتدفع `--allow-old-format` صريح.
- اختبار الاسترجاع: `npm run test:restore` (بيشتغل على داتابيزين مؤقتتين في الذاكرة، ومش بيلمس أي داتا حقيقية).
