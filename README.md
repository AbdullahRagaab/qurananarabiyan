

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
