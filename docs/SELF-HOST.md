# Campaign Gate by Nader Al-Awadi

**نسخة تجريبية Self-Hosted · Beta**

## ابدأ من جهازك

1. **Windows:** اقرأ [دليل Windows السهل](WINDOWS.md). نزّل ZIP من main واستخرجه وافتح Start.cmd؛ هيجهّز Node 24 والحزم تلقائيًا بدون Git. **macOS/Linux:** استخدم Node 24 وشغّل sh Start.command من فولدر المشروع. التثبيت الأول يحتاج الإنترنت.
2. اختار العربي أو الإنجليزي، ثم قاعدة محلية أو رابط PostgreSQL لقاعدة جديدة مخصصة لك. حدّد البورت وكلمة مرور المالك. اختيار QR يثبّت حزم إضافية ويتطلب مسار Chrome أو Chromium. ما تربطش رقم حقيقي في تجربة التثبيت.
3. افتح عنوان اللوحة الظاهر في الطرفية. اسم المساحة الأولى `main`. سيب الإيميل فاضي للمالك واكتب كلمة المرور. احفظ نسخة مشفرة من `.env` خارج الجهاز وخارج Git. الملف فيه مفاتيح الاستعادة. ما تشاركوش مع فريقك أو الدعم.
4. معالج الإعداد بيعرض ١٢ خطوة. اختبر التخزين، اكتب بيانات الشركة، أضف اللوجو بجوار هوية المنتج، واختار مزوّد الذكاء الاصطناعي وأرقام واتساب وحسابات الربط الخاصة بك. افتح التجربة المعزولة قبل استخدام بيانات حقيقية. شاشة التقرير بتراجع وجود الإعدادات. الاتصال الحقيقي لكل مزوّد يحتاج تجربة منفصلة.
5. لإنشاء مساحة عميل، افتح إدارة المساحات واكتب اسمًا مثل `client-a`. لكل مساحة حسابات مستقلة. ابعت اسم المساحة لعضو الفريق مع بيانات دخوله بشكل آمن. المالك مسؤول عن كل المساحات. لا تمنح عميلًا كلمة مرور المالك. بيانات العملاء داخل المساحة الواحدة مشتركة. العزل عن مسؤول التثبيت نفسه يحتاج نشرًا مستقلًا.

```sh
npm ci --ignore-scripts
npm run setup
npm start
```

## Local installation

On Windows, download and extract the official ZIP, then double-click Start.cmd from the project folder. The launcher can install Node.js 24 automatically. See [Windows easy setup](WINDOWS.md). On macOS/Linux, use Node 24 and run sh Start.command from the project folder. The guided installer checks free space, write access, port availability, password confirmation and database initialization. On subsequent runs use `npm start`. The launcher preserves existing configuration. If setup reports a database error after writing `.env`, correct the connection in that file and restart. Never discard a working deployment's keys.

Open the printed loopback URL. Leave email blank for the owner, use `main` for the initial workspace and complete the 12-step checklist. Add your company logo alongside the original branding. The practice demo uses local synthetic fixtures. The final report checks configuration, not live delivery. If the server is offline, stored browser UI alone cannot send or retrieve data.

## Hosting · الاستضافة

| Path | Requirements |
| --- | --- |
| Local or on-premises | Node.js 24 and one process per embedded data directory. Default bind is 127.0.0.1. Put a public deployment behind HTTPS. |
| VPS with Docker Compose | Copy `.env.example` to `.env`. Set `DOMAIN`, `ADMIN_TOKEN`, `DATA_KEY` and optionally `DATABASE_URL`. Run `docker compose up -d --build`. Caddy needs DNS and ports 80 and 443. The dashboard image has no browser. |
| Neon, Supabase or PostgreSQL | Use a dedicated database and an account able to create schemas and tables. Follow the provider's TLS settings. Keep `cg_*` schemas private and outside any public data API. Validate the connection and migration on a copy first. |
| Vercel | Import your own fork and select the intended branch. Configure `DATABASE_URL`, `ADMIN_TOKEN`, `DATA_KEY` and `NODEJS_HELPERS=0`. Previews return 503 until configured with isolated credentials and `ALLOW_ISOLATED_PREVIEW=yes`. Never share a database between previews and production. |
| Optional QR | Use the guided local installer with Chrome, or a persistent worker using the same PostgreSQL database, `DATA_KEY` and separate matching `LINKED_KEY`. Run one worker per installation. Never enable both worker modes. On Vercel the worker can run as a Daemon (beta, off by default, billed while running). See [WhatsApp](WHATSAPP.md). |

للسيرفر اختار قاعدة مستقلة وHTTPS. ولّد مفتاحًا عشوائيًا مختلفًا لكل من `DATA_KEY` و`BACKUP_KEY` و`LINKED_KEY` باستخدام الأمر التالي في طرفية خاصة. حط القيم في مخزن الأسرار الخاص بك. مع Vercel أو Docker شغّل خدمة QR منفصلة على جهاز دائم مع PostgreSQL. تشغيل اللوحة وحدها لا يشغّل Chrome.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

## Workspace controls

The installation owner can create and switch workspaces. Members sign in with their workspace ID, email and password. Team admins manage members and campaigns. Campaign managers can edit knowledge. Sales managers cannot edit knowledge or model settings. Reps can handle messages and leads. Viewers can read workspace data. Custom roles start from viewer access and can add lead intake, campaign management, replies including approvals, or export. Use a separate deployment for mutual distrust of database operators. Never give clients the installation owner token.

- Give each workspace its own Meta app or isolated webhook configuration, Composio account and provider keys. Copy the exact webhook shown in Settings, such as `https://your-domain/w/client-a/webhook`. Use `/w/client-a/api/v1/leads` for private imports. The original main routes still work.
- The QR connector is unofficial. It may stop working or cause account restrictions. Each eligible user has four numbered slots. The default worker capacity is **four total**, adjustable via `LINKED_CAPACITY` according to memory. Keep the browser sandbox enabled. Protect the session directory with private filesystem permissions and encrypted storage. Do not sync or clone profiles yourself. With `SESSION_STORE=database` the worker keeps one encrypted copy in PostgreSQL.
- Campaigns need human review of each opening message. The app does not check recipient consent: the sender is responsible for it. Fresh inbound auto-reply is a separate per-number choice. Review unconfirmed sends on the phone. Never retry them blindly.
- Model keys are configured per workspace. Old environment provider keys are ignored by the dashboard. Local AI selects the loopback Ollama endpoint on the **server** and disables cloud fallback. Select an installed model in Settings. Optional fallback shares the original prompt with one chosen provider on timeout, HTTP 429 or 5xx. This policy governs model calls only. WhatsApp, webhooks, external CRM and Composio still process their configured data.
- No installation telemetry, registration service or publisher API key is required. The GitHub link is voluntary and opens the project only. If Discussions is enabled, users may choose to post a public acknowledgement. Repository owners can review aggregate clones under Insights → Traffic and release-asset downloads separately. Neither measure counts active users or identifies installers.

## Recovery · الاستعادة

قبل ترقية أي نسخة قديمة أوقف اللوحة وخدمة الربط وخد نسخة من القاعدة وملف الإعدادات والإصدار الحالي. جرّب الاستعادة في مكان منفصل. أول تشغيل ينقل جداول النسخة القديمة المعروفة من `public` إلى `cg_main` ويشفّر بيانات الربط. فكّر في المفاتيح الموجودة في النسخ الاحتياطية القديمة وبدّلها عند الحاجة. لا تبدأ إصدارًا قديمًا على قاعدة اتغيّر شكلها.

For embedded storage, stop the app and worker. Keep `BACKUP_KEY` independent from `DATA_KEY`. Keep both in a separate secure location. Use an output outside the project. The backup uses an in-memory compressed snapshot, so allow space and RAM. It excludes environment files and browser sessions. If the old worker kept profiles inside `data/whatsapp`, move those profiles to private external storage before backup. Test on a copy.

```sh
node scripts/maintenance.js backup ../before.cgbackup
node scripts/maintenance.js restore ../before.cgbackup ../recovered
```

Restore requires a new destination. Set `DATA_DIR` to the absolute path of `recovered/data` on a clean test instance with the matching `DATA_KEY`. Review pending sends, sessions, integrations and opt-outs before resuming. Recoveries invalidate team sessions, remove QR slot records, disable automation rules and automatic replies, pause numbers and active campaigns, and flag approved or in-flight messages as unconfirmed. Keep network ingress and external tools disabled while testing. If a process crashed, confirm every writer stopped before removing its stale `.cg-lock` directory.

For hosted PostgreSQL, use your provider's isolated snapshot or PostgreSQL backup and restore tools. Confirm the backup contains all `cg_*` schemas and the pre-migration public tables when applicable. Stop all deployments and worker processes before rotation. After a verified backup, supply `NEXT_DATA_KEY` privately, run `node scripts/maintenance.js rotate --offline` once, then replace `DATA_KEY` on all services and remove `NEXT_DATA_KEY`. Never put keys in command arguments.

## Updates · التحديثات

Get the approved archive, detached Ed25519 signature `FILE.sig` and signed UTF-8 manifest `FILE.json`. The manifest has `version`, `minNode`, `sha256` and `notes`. Configure `RELEASE_PUBLIC_KEY` as the path to a trusted PEM public key obtained independently. In a clean Git checkout run `node scripts/maintenance.js verify FILE`. Local changes block the check. This command never downloads or executes a release.

No signing key or production package is distributed in this preview. After owner approval, test the new version and a **copy** of the database together. Cut over only after checks pass. Keep the former version and matching database snapshot for rollback. If a migration or health check fails, stop the new version, keep sends disabled, restore the previous matching pair and reconcile any events since the snapshot. Automatic deployment and rollback remain outstanding.

التوقيع والفحص متاحان من سطر الأوامر. لا يوجد مفتاح نشر معتمد في المسودة. اعتمد الحزمة أولًا وجرّبها على نسخة منفصلة. عند الفشل ارجع للكود والقاعدة المتوافقين وراجع الرسائل المعلقة قبل تشغيل الإرسال.
