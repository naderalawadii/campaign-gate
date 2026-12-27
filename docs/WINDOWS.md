# Campaign Gate — Windows installation | تثبيت Windows المبسط

## سبب ENOENT: الملف package.json غير موجود

لو PowerShell بيقول C:\Users\YourName ويطلع ENOENT، يبقى الأوامر اتنفذت خارج فولدر المشروع. مش مشكلة npm ولا واتساب ولا مفتاح التشفير. كمان ظهور 0 vulnerabilities من فولدر غلط مش دليل نجاح التثبيت.

### الطريقة الأسهل: من غير Git أو أوامر

1. افتح https://github.com/naderalawadii/campaign-gate
2. اضغط **Code → Download ZIP**.
3. اختار **Extract All**. افتح فولدر **campaign-gate-main** المستخرج، مش ملف ZIP المضغوط.
4. اعمل دبل كليك على **Start.cmd**. هيجهّز Node.js 24 من مصدره الرسمي لو مش عندك، ويتحقق من SHA-256، وينزل dependencies، ويفتح Setup Wizard.
5. اختار اللغة والعنوان وقاعدة البيانات، واعمل كلمة مرور المالك. QR اختياري. افتح عنوان التطبيق.
6. من صفحة الدخول اختار **مالك النسخة** وسجل بكلمة مرورك. أعضاء الشركة يستخدموا **عضو الفريق** واسم المساحة والإيميل وكلمة مرورهم.

احتفظ بفولدر التطبيق في مكان دائم. لو حذفته وبياناتك في قاعدة محلية ممكن تفقدها. احتفظ بنسخة احتياطية آمنة.

### بديل: PowerShell من أي فولدر

اقرأ ملف Install-Windows.ps1 الموجود في GitHub قبل تشغيله، وبعدها نفّذ الأمرين دول. هيثبت التطبيق في مجلد المستخدم LOCALAPPDATA، من غير Git أو Administrator.

~~~powershell
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/naderalawadii/campaign-gate/main/Install-Windows.ps1" -OutFile "$env:TEMP\CampaignGate-Install.ps1"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$env:TEMP\CampaignGate-Install.ps1"
~~~

### لو نزلت المشروع بالفعل

افتح PowerShell داخل فولدر المشروع المستخرج، ونفّذ:

~~~powershell
Test-Path .\package.json
.\Start.cmd
~~~

لازم أول أمر يرجّع True. لو رجّع False إنت في الفولدر الغلط. مش محتاج تنفذ npm ci أو npm test أو cd worker بنفسك.

### خصوصية وحل المشاكل

- كل مستخدم يسطب نسخته على حساباته واستضافته وقاعدة بياناته هو. مفيش حساب ناشر مشترك أو تسجيل عام إلزامي.
- كلمات المرور ومفاتيح DATA_KEY وLINKED_KEY ملك المستخدم؛ ما تبعتهاش في GitHub Issues أو رسائل. السكربت لا يستبدل .env أو بيانات نسخة قائمة.
- لو البورت مشغول، اختار غيره أو اقفل التطبيق اللي شغال عليه. لو اللوحة مش بتفتح خلي نافذة السيرفر مفتوحة.
- لو تنزيل npm فشل بسبب الشبكة، شغّل Start.cmd تاني. لو ظهر تنبيه QR، ده يحتاج Worker على جهاز أو VPS دائم، وVercel وحده مش كفاية. Cloud API مسار منفصل.
- دليل الـ Worker المتقدم: https://github.com/naderalawadii/campaign-gate/blob/main/docs/WHATSAPP.md

### الـ QR والقفل على Windows

- الكود ممكن ياخد لحد دقيقة أو أكتر. لو صفحة واتساب فتحت من غير كود، الخدمة بتعيد فتحها لوحدها. لو ظهر فشل، اضغط الزر تاني.
- لو فولدر البرنامج مساره طويل، جلسات واتساب بتتحفظ في فولدر `.campaign-gate` جوه مجلد المستخدم. احميه زي كلمة السر.
- لو البرنامج مش بيفتح وظهر `EEXIST` و`data.cg-lock`، اتأكد إن كل نوافذه مقفولة وامسح فولدر `data.cg-lock` بس. **أوعى تمسح `data`** لأن فيه بياناتك.

## English quick start

Download the official ZIP via **Code → Download ZIP**, extract it and double-click **Start.cmd** inside the extracted folder. The launcher locates or installs verified Node.js 24 per-user, installs application packages, runs the bilingual setup wizard and starts the app. Sign in with **Installation owner** using the password you set during setup, or choose **Team member** if your company administrator invited you. No Git, shared publisher accounts or administrator privileges required.

If Windows reports package.json ENOENT, you are in the wrong directory. Do not run npm commands from your home folder. You can also run the two explicit PowerShell download-and-run commands above after reviewing the script. An existing .env file is never overwritten.

A QR can take a minute or more; the worker reopens WhatsApp Web when it loads without one. When the app folder has a long path, sessions are stored in `.campaign-gate` inside your user folder, so protect it like a password. If startup reports `EEXIST` for `data.cg-lock`, make sure every app window is closed and delete only that folder, never `data`.
