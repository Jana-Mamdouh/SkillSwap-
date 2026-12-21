# SkillSwap — ابدئي من هنا

هذه النسخة تحتوي على المشروع كاملًا من حيث الكود الأساسي، مع Authentication Service حقيقية وRegister وLogin وربط الـGateway، بالإضافة إلى اختبارات محلية فعلية وقائمة خطوات النشر. ملف ZIP ليس استضافة Online، ولا توجد روابط عامة مثبتة حتى يتم النشر بحساباتكم.

## تشغيل المشروع على جهازك

1. فكّي ضغط الملف وافتحي Folder اسمه SkillSwap_Complete.
2. ثبّتي Node.js 22 وMongoDB Community 7 (أو استخدمي Atlas مخصص للتجربة). لو MongoDB موجودة على الجهاز شغّليها على المنفذ 27017.
3. افتحي Terminal من داخل فولدر المشروع، واكتبي:
   ```bash
   node scripts/build-all.mjs
   node scripts/start-local.mjs
   ```
   الأمر الأول يثبت المكتبات، يبني كل الخدمات، ويشغّل الـTests. الأمر الثاني يشغّل كل الخدمات والواجهة. سيبي التيرمنال مفتوح. لإيقافه Ctrl+C.
4. افتحي http://localhost:3000/register وسجلي حسابين (في متصفحين أو Profile مختلفين). صفحة الدخول http://localhost:3000/login. الـGateway في http://localhost:8080/health لازم يوضح 13 خدمة جاهزة.
5. لو عايزة اختبار متكامل ببيانات اختبار حقيقية، افتحي Terminal تاني داخل المشروع واكتبي:
   ```bash
   node scripts/e2e-real.mjs
   ```
   الـScript ينشئ بيانات وهمية للتحقق من كل جزء، لذلك استخدمي قاعدة اختبار منفصلة فقط.

## النشر المجاني للعرض

- افتحي حساب GitHub واعملي Repository، وارفعوا الملفات من داخل المجلد (بدون node_modules أو .env أو بيانات سرية).
- افتحي MongoDB Atlas وأنشئي Cluster للتجربة، واحتفظي ببيانات الاتصال بشكل خاص.
- افتحي Render واربطي GitHub. أنشئي Blueprint واختاري ملف render.yaml الموجود بالفعل في المشروع. راجعي الـ15 Web Services وتأكدي أن الخطة Free وأنك لا تعتمدين أي رسوم لم توافقي عليها. أدخلي اتصال Atlas في خانة Secret عند طلبه.
- بعد نجاح النشر افتحي الـFrontend وGateway و/health لكل خدمة، واعملي تجربة كاملة بحسابين.
- استخدمي docs/DEPLOYMENT_GUIDE.md للخطوات المفصلة. استخدمي scripts/verify-deployment.mjs لتسجيل الروابط الحقيقية في DEPLOYMENT_LINKS.md.
- النسخة المجانية لـRender قد تتوقف وقت الخمول، وتوجد لها حصة تشغيل مشتركة. افتحي الخدمات واختبريها قبل المناقشة بوقت كاف، ولا تعتمدي على استمرارها Online دائمًا في الخطة المجانية.

## ملفات التسليم

- README.md: شرح المشروع والتشغيل.
- DOCUMENTATION*.md: التوثيق الفردي لكل واحد من الستة.
- docs/API_EXAMPLES.md: أمثلة API كاملة.
- docs/AUTHENTICATION.md: Auth Service وRegister/Login.
- evidence/VERIFICATION.md: نتائج الاختبارات المحلية.
- evidence/e2e-test.log: اختبار فعلي باستخدام MongoDB (28 اختبار قبول ناجح).
- evidence/screenshots: صور التشغيل المحلي ببيانات تجريبية.
- render.yaml: ملف نشر مُجهّز.
- DEPLOYMENT_LINKS.md: الروابط العامة تُضاف بعد النشر الفعلي، وليس روابط وهمية.
- docs/RUBRIC_CHECKLIST.md: المتطلبات وما تم إثباته وما يزال مطلوبًا.

## مهم قبل المسابقة
أكملي أسماء الستة وأرقامهم الجامعية ورابط GitHub، وخدي موافقة الدكتور على تكرار Short Polling لأن طرق الـReal-time المتاحة في ورقة المشروع خمسة وأنتم ستة. افتحي المشروع المنشور أمام اللجنة للتأكد أن كل رابط شغال. الصور المحلية لا تغني عن الـOnline Deployment.
