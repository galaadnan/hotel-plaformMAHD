# AI_AGENT_MVP.md
# وكيل الذكاء الاصطناعي — النطاق والهندسة المعتمدة

---

## 1. النطاق — منصة متعددة القنوات

المنصة صندوق بريد موحد يجمع محادثات العملاء من قنوات متعددة.
الهندسة **مستقلة تماماً عن القناة** — لا قناة تُعامَل كافتراضي معماري.

| القناة | الحالة |
|---|---|
| Website Live Chat | مرشح احتياطي للموصل الحي الأول في الفيز 1 |
| WhatsApp | بعد الحصول على موافقة Business API |
| Instagram | بعد موافقة المزوّد |
| Facebook Messenger | بعد موافقة المزوّد |
| Email | مؤجل |
| قنوات إضافية | عند توفر API رسمي |

**قاعدة ثابتة:** قاعدة البيانات والهندسة تدعم جميع القنوات من الفيز 1 عبر
سجل قنوات قابل للتوسع (channel slug registry). لا enum مغلق للقنوات.
موافقات المزودين الخارجيين تسير **بالتوازي** مع أعمال الأساس.

**ملاحظة Website Live Chat:** موصل Live Chat قد لا يستخدم Webhook بالمعنى التقليدي.
كل موصل يُطبّق آلية مصادقة أصالة خاصة به (مثلاً origin validation، session token، CSRF).
لا يُشترط توقيع Webhook لجميع القنوات — المطلوب هو ضوابط أصالة ملائمة لطبيعة كل قناة.

---

## 2. الأدوار التجارية والنطاق

### الهيكل التنظيمي
- **3 فروع نشطة مؤكدة** — قابل للتوسع بدون تغيير معماري؛ لا ترميز صلب للعدد أو الأسماء.
- **الفرع الرئيسي:** الإدارة، الحجوزات، المبيعات، التسويق وخدمة العملاء، الاستقبال.
- **الفروع الأخرى:** الاستقبال فقط.
- **ملاحظة:** التسويق وخدمة العملاء قسم واحد موحد في الفرع الرئيسي يخدم جميع الفروع. لا يوجد دور "خدمة عملاء" منفصل.

### نطاق الموظف (EmployeeScope)

كل موظف له نطاق محدد يُخزَّن في سجله ويُضمَّن في JWT:

```
EmployeeScope = ORGANIZATION | BRANCH

Employee
  ...
  scope         EmployeeScope   -- ORGANIZATION أو BRANCH
  homeBranchId  UUID NULLABLE   -- مطلوب عند scope = BRANCH
```

- **ORGANIZATION:** الإدارة، الحجوزات، المبيعات، التسويق وخدمة العملاء، System Administrator — يعمل على مستوى المؤسسة بالكامل.
- **BRANCH:** الاستقبال — مقيّد بـ `homeBranchId` فقط في جميع العمليات.

### مصفوفة الصلاحيات الافتراضية

| الدور | النطاق | الصلاحيات الافتراضية |
|---|---|---|
| System Administrator | ORGANIZATION | جميع الصلاحيات التقنية، `system:manage`، `users:manage` |
| Management (الإدارة) | ORGANIZATION | `reports:read`، `branches:read`، `departments:read`، `employees:read`، ملخصات محادثات مقنّعة فقط — `conversations:read` الكامل يتطلب منح صريح |
| Reservations (الحجوزات) | ORGANIZATION | `reservations:read`، `reservations:write`، `conversations:read`، `conversations:write` |
| Sales (المبيعات) | ORGANIZATION | `customers:read`، `customers:write`، `conversations:read`، `conversations:write` — بدون صلاحيات دفع أو هوية أو check-in أو checkout |
| Marketing & Customer Service (التسويق وخدمة العملاء) | ORGANIZATION | `conversations:read`، `conversations:write`، `campaigns:read`، `campaigns:write`، `reports:read`، `customers:read` (الحقول الحساسة مقنّعة) — بدون صلاحيات حجز أو دفع أو هوية أو check-in أو checkout |
| Reception (الاستقبال) | BRANCH (مقيد بـ homeBranchId) | `reservations:read`، `reservations:write`، `guests:read`، `conversations:read`، `conversations:write`، `checkin:write`، `checkout:write` |

### قواعد تطبيق النطاق
- كل طلب محمي يتحقق من: صلاحية RBAC **+** نطاق الموظف **+** إذا كان BRANCH فيُقيَّد بـ `homeBranchId`.
- `branchId` القادم في الطلب يُعامَل كـ **هدف مطلوب غير موثوق** — يُتحقق منه مقابل نطاق الموظف المصادق عليه، ولا يُطبَّق مباشرة.
- موظف BRANCH يُجبر على `homeBranchId` بغض النظر عن أي `branchId` في الطلب.
- موظف ORGANIZATION يمكنه تحديد أي فرع ضمن مؤسسته، ويُتحقق من انتمائه للمؤسسة.
- لا يُثق بـ `branchId` من العميل أو الطلب على مستوى DB.

---

## 3. هندسة المحادثة الموحدة

### النماذج الأساسية

```
Channel
  id            UUID PK
  slug          TEXT UNIQUE        -- نصي قابل للتوسع، لا enum مغلق
  displayName   TEXT
  isActive      BOOLEAN
  createdAt     TIMESTAMPTZ

ChannelAccount
  id                UUID PK
  channelId         FK → Channel
  organizationId    UUID NOT NULL  -- دائماً مرتبط بالمؤسسة
  branchId          UUID NULLABLE  -- nullable: قد يخدم حساب مركزي جميع الفروع
  externalAccountId TEXT
  secretRef         TEXT           -- مرجع للخزنة فقط، لا credentials هنا أبداً
  config            JSONB          -- إعدادات غير حساسة فقط
  rateLimitConfig   JSONB
  isActive          BOOLEAN

Contact
  id              UUID PK
  organizationId  UUID NOT NULL    -- عزل المستأجر
  displayName     TEXT
  encryptedPhone  TEXT NULLABLE    -- مشفر في الراحة
  encryptedEmail  TEXT NULLABLE    -- مشفر في الراحة
  createdAt       TIMESTAMPTZ

ContactChannelIdentity
  id                    UUID PK
  contactId             FK → Contact
  channelAccountId      FK → ChannelAccount
  identifierHash        TEXT NOT NULL  -- هاش حتمي للبحث (HMAC أو مشتق من مفتاح ثابت)
  encryptedIdentifier   TEXT NOT NULL  -- القيمة الكاملة مشفرة للعرض المصرح به
  UNIQUE (channelAccountId, identifierHash)
  -- لا يُدمج عميلان بتشابه الاسم؛ الدمج عبر معرّف موثق أو تأكيد يدوي مخوّل

Conversation
  id                UUID PK
  channelAccountId  FK → ChannelAccount
  organizationId    UUID NOT NULL  -- عزل المستأجر
  contactId         FK → Contact
  branchId          UUID NULLABLE  -- nullable حتى يُؤكَّد التوجيه
  status            TEXT
  assignedTeam      TEXT NULLABLE
  assignedUserId    UUID NULLABLE
  intentLabel       TEXT NULLABLE
  confidence        NUMERIC NULLABLE
  sourceChannelSlug TEXT
  createdAt         TIMESTAMPTZ

Message
  id                UUID PK
  conversationId    FK → Conversation
  channelAccountId  FK → ChannelAccount
  organizationId    UUID NOT NULL  -- عزل المستأجر
  externalMessageId TEXT
  direction         TEXT           -- INBOUND | OUTBOUND
  contentType       TEXT
  encryptedContent  TEXT           -- مشفر؛ لا يصله النموذج مباشرة
  senderType        TEXT
  timestamp         TIMESTAMPTZ
  metadata          JSONB          -- مُقلَّم ومحجوم عند التخزين (≤ 4KB)
  UNIQUE (channelAccountId, externalMessageId)

ConversationSummary
  id               UUID PK
  conversationId   FK → Conversation
  summaryText      TEXT
  generatedAt      TIMESTAMPTZ
  generatedByModel TEXT

HandoffRecord
  id                   UUID PK
  conversationId       FK → Conversation
  organizationId       UUID NOT NULL
  reason               TEXT
  intentLabel          TEXT NULLABLE
  confidence           NUMERIC NULLABLE
  targetTeam           TEXT
  targetBranchId       UUID NULLABLE
  transferredAt        TIMESTAMPTZ
  transferredByAgentId UUID NULLABLE

AuditLog
  id             UUID PK
  timestamp      TIMESTAMPTZ NOT NULL DEFAULT now()
  organizationId UUID NULLABLE
  actorId        UUID NULLABLE
  actorRole      TEXT NULLABLE
  branchId       UUID NULLABLE
  action         TEXT NOT NULL
  resourceType   TEXT NOT NULL
  resourceId     UUID NULLABLE
  outcome        TEXT NOT NULL
  metadata       JSONB          -- مُقلَّم ≤ 4KB؛ لا كلمات مرور، لا tokens، لا هوية كاملة
  -- لا أعمدة updatedAt أو deletedAt: إلحاقي بالكامل
```

### ضمانات نموذج البيانات
- `organizationId` موجود في جميع النماذج المملوكة للمستأجر — يمنع تسرب البيانات بين مؤسسات.
- `ChannelAccount.organizationId` مطلوب؛ `branchId` nullable — حساب مركزي واحد يخدم جميع الفروع.
- `Message` فريد بـ `(channelAccountId, externalMessageId)` — يمنع التكرار على مستوى DB.
- `ContactChannelIdentity` يخزن `identifierHash` للبحث و`encryptedIdentifier` للعرض المصرح به — يحمي PII في المعرّفات.
- `Conversation.branchId` nullable — يُملأ فقط بعد تأكيد التوجيه.
- `Message.metadata` يُقلَّم ويُحجَم (≤ 4KB) قبل التخزين؛ النموذج يستقبل `safeMetadataSummary` فقط.
- `AuditLog` append-only مفروض بصلاحيات DB (لا UPDATE/DELETE لمستخدم التطبيق) وبضوابط طبقة التطبيق.

### مسار الرسالة الواردة
```
قناة خارجية
  → Connector (ضوابط أصالة خاصة بالقناة: توقيع أو origin أو session)
  → Platform Backend (RBAC، organizationId، تحقق، AuditLog)
  → Message Normalizer (NormalizedMessage موحد، metadata مُقلَّم)
  → AI Agent (يستقبل NormalizedMessage فقط)
  → قرار التوجيه / الرد
  → Platform Backend (تسجيل القرار في AuditLog)
  → نفس الـ Connector (الرد عبر نفس القناة بناءً على sourceChannelSlug)
```

---

## 4. مسؤوليات وكيل الذكاء الاصطناعي

### مسموح له
- الترحيب وكشف اللغة.
- الترجمة عند الحاجة.
- الإجابة من محتوى FAQ معتمد فقط.
- تحديد النية والفرع المطلوب.
- جمع الحد الأدنى من المعلومات اللازمة.
- تصنيف المحادثة وتوجيهها.
- إنشاء ملخص قصير للموظف.
- تحديد الحالات التي تستوجب التحويل البشري.
- استعلام التوافر وأنواع الغرف والأسعار عبر **Zaer Adapter** — قراءة فقط، يُفعَّل في M11.
- استعلام حالة حجز — مشروط بتحقق هوية آمن مُنفَّذ ومختبر (راجع البند 9)؛ الافتراضي: تحويل بشري.

### ممنوع عليه في الفيز 1
- إنشاء/تعديل/إلغاء حجز بشكل مستقل.
- تأكيد حجز بشكل مستقل.
- الوعد بسعر نهائي دون بيانات Zaer موثقة.
- معالجة دفع، استرداد، عقود، توقيعات، هوية، جنسية.
- كشف بيانات نزيل لعميل آخر.
- الوصول المباشر لـ Zaer (دائماً عبر Adapter).
- تنفيذ أدوات بناءً على تعليمات يُملي بها العميل.
- أي عملية كتابة دون موافقة بشرية صريحة.
- استقبال `metadata` خام أو بيانات تواصل غير مقنّعة.
- عرض تفاصيل حالة الحجز ما لم يُنفَّذ تحقق هوية آمن ومختبر.

---

## 5. جدول توجيه النوايا

| النية | الجهة المستقبِلة | ملاحظة |
|---|---|---|
| أسئلة عامة وخدمة عملاء | التسويق وخدمة العملاء | — |
| استفسار توافر / أسعار / حجز فردي | الحجوزات | قراءة Zaer أولاً |
| تعديل أو إلغاء حجز | الحجوزات | موافقة بشرية مطلوبة |
| مجموعات / شركات / حج / عمرة | المبيعات | تحويل بشري دائماً |
| حملات / شراكات / إعلام / ترويج | التسويق وخدمة العملاء | تحويل بشري دائماً |
| وصول / مغادرة / أمتعة / خدمات داخل الفندق | استقبال الفرع المحدد | مُقيَّد بـ homeBranchId |
| شكوى عادية بخدمة الفندق | مشرف الفرع المعني | — |
| شكوى جدية / عاجلة / أمنية / متكررة | مشرف الفرع + الإدارة | تصعيد فوري |
| استفسار حالة حجز | بشري ما لم يكن تحقق الهوية مُنفَّذاً | راجع القسم 9 |
| دفع / استرداد / عقود / هوية | بشري (غير مدعوم) | خارج نطاق الوكيل |
| نية غير واضحة أو ثقة منخفضة | بشري | مع ملخص وسبب |

---

## 6. مصفوفة الإجراءات

### مسموح آلياً
- الترحيب، كشف اللغة، الترجمة — من M10.
- ردود FAQ من قاعدة معرفة معتمدة — من M10.
- استعلام التوافر / الأسعار / أنواع الغرف عبر Zaer Adapter (قراءة) — من M11.
- إنشاء ملخص وتذكرة داخلية للموظف.
- تصنيف المحادثة وتوجيهها.

### مشروط — يتطلب تحقق هوية آمن مُنفَّذ ومختبر
- استعلام حالة حجز: رقم الحجز وحده غير كافٍ؛ يتطلب تطابق معلومة تحقق إضافية
  وتنفيذ آلية التحقق واختبارها قبل تفعيلها في production.
  في الفيز 1 الافتراضي: يُحوَّل للموظف.

### يتطلب موافقة بشرية
- إنشاء حجز في Zaer.
- تعديل حجز.
- إلغاء حجز.
- إنشاء سجل عميل في Zaer.
- أي رسالة تحمل التزاماً سعرياً أو تشغيلياً.
- الرد الرسمي على الشكاوى.

### محظور أو غير مدعوم
- عمليات الدفع والاسترداد وروابط الدفع.
- العقود والتواقيع.
- بيانات الهوية والجنسية.
- تحديث بيانات عميل قائم في Zaer.
- البحث بعدد الغرف (غير مدعوم في Zaer حالياً).
- كشف بيانات نزيل آخر.
- استدعاء Zaer مباشرة من النموذج اللغوي.

---

## 7. قدرات Zaer وقيوده

### متاح (مؤكد)
- OAuth2 + Bearer Token.
- توثيق API + Postman Collection.
- بحث بتاريخ وصول/مغادرة + عدد أشخاص + نوع الغرفة.
- أنواع الغرف والأسعار.
- إنشاء/تعديل/إلغاء حجز.
- حالة الحجز ورقم مرجعي.
- إنشاء سجل عميل وربطه بحجز.
- الحد: 60 طلب/دقيقة.

### غير متاح أو غير موثق
- Sandbox / بيئة اختبار.
- Webhooks أو إشعارات فورية.
- بحث بعدد الغرف.
- تحديث بيانات عميل قائم.
- بيانات الهوية والجنسية.
- روابط الدفع وحالته.
- العقود والتواقيع.
- قناة تواصل مخصصة للمطورين.
- دعم `updatedSince` — **سؤال تقني معلق**.

### قواعد تكامل Zaer
- البداية بـ mock data واختبارات عقد محلية؛ لا لمس لبيانات إنتاجية حقيقية في البداية.
- بعد اجتياز Mock: pilot إنتاجي واحد محكوم بموافقة بشرية موثقة.
- الفيز 1: عمليات قراءة فقط.
- **Reads:** correlation IDs + caching + request deduplication.
- **Writes:** idempotency key إلزامي + موافقة بشرية (مؤجل لما بعد الفيز 1).
- الطلبات التفاعلية تأخذ أولوية في حصة 60 طلب/دقيقة.
- timeout، exponential backoff، retry، circuit breaker، rate limiting مركزي.

---

## 8. قواعد التحويل البشري

### تحويل فوري بغض النظر عن درجة الثقة
- شكوى جدية، عاجلة، أمنية، أو طبية.
- لهجة غضب أو ضائقة واضحة.
- طلب متكرر للمرة الثالثة دون حل.
- أي طلب يتضمن دفعاً، عقداً، هوية.
- فشل أداة مرتين متتاليتين.
- مجموعات أو استفسارات شركات.
- استفسار حالة حجز ما لم يُنفَّذ تحقق الهوية.

### عتبات الثقة وجودة اللغة
- **قابلة للإعداد** من إعدادات النظام — لا قيم مرمزة في الكود.
- **معايرة أولية** مطلوبة على مجموعة اختبار موسومة قبل الإطلاق المباشر.
- تُراجَع دورياً بعد الإطلاق بناءً على بيانات فعلية.
- لا يُعتمد على درجة ثقة النموذج الذاتية وحدها؛ قواعد حتمية إضافية إلزامية.

### محتوى حزمة التحويل البشري
- ملخص المحادثة.
- القناة المصدر (slug).
- الفرع المحدد (nullable إن لم يُؤكَّد بعد).
- النية المكتشفة.
- سبب التحويل.
- درجة الثقة.
- آخر رسالة للعميل (بيانات حساسة مقنّعة).

---

## 9. ضوابط الأمن والخصوصية

### RBAC + نطاق الموظف + عزل المستأجر
- يجب اجتياز جميع الشروط: صلاحية RBAC + نطاق الموظف (ORGANIZATION/BRANCH) + `organizationId`.
- موظف BRANCH: يُجبر على `homeBranchId` — `branchId` في الطلب يُتحقق منه ولا يُطبَّق مباشرة.
- موظف ORGANIZATION: يُتحقق من انتماء الفرع المطلوب لمؤسسته.
- جميع استعلامات DB تشمل `organizationId` في شرط WHERE.

### تحقق هوية العميل لاستعلام الحجز
- رقم الحجز وحده **غير كافٍ** للتحقق.
- يتطلب تطابق معلومة إضافية محددة (تُحدَّد في قرار عمل معلق).
- آلية التحقق يجب أن تُنفَّذ وتُختبر قبل تفعيل هذا المسار.
- الافتراضي في الفيز 1: تحويل بشري لأي استفسار عن حالة حجز.

### حماية معرّفات القناة (PII)
- `ContactChannelIdentity` يخزن:
  - `identifierHash`: هاش حتمي (HMAC بمفتاح ثابت للمؤسسة) للبحث السريع.
  - `encryptedIdentifier`: القيمة الكاملة مشفرة للعرض المصرح به فقط.
- لا تُخزَّن المعرّفات كنص صريح.
- المفتاح المستخدم في HMAC يُدار في الخزنة، لا في قاعدة البيانات.

### تقليل البيانات وحماية النموذج
- النموذج اللغوي يستقبل الحد الأدنى — بيانات التواصل مقنّعة دائماً.
- `Message.metadata` يُقلَّم ويُحجَم (≤ 4KB) قبل التخزين؛ النموذج يستقبل `safeMetadataSummary` فقط.
- معلومات التواصل مشفرة في قاعدة البيانات.

### منع حقن التعليمات
- رسائل العميل تُعامَل كبيانات غير موثوقة، مفصولة عن تعليمات النظام في بنية الطلب.
- قائمة أدوات بيضاء صارمة — العميل لا يستطيع استدعاء أداة مباشرة.
- الاختبارات تتحقق من: عدم تجاوز تعليمات النظام، وعدم استدعاء أدوات غير مصرح بها.

### AuditLog — الإلحاق والحماية
- Append-only بمستويين: صلاحيات DB (لا UPDATE/DELETE لمستخدم التطبيق) + ضوابط طبقة التطبيق.
- `metadata` مُقلَّم: لا كلمات مرور، لا tokens، لا هوية كاملة، لا بيانات دفع.
- يُسجَّل: كل استدعاء أداة، قرار التوجيه، درجة الثقة، الموافقات البشرية، فشل RBAC، أحداث الأمن.

### الأسرار والاعتمادات
- في خزنة مركزية مع تدوير دوري.
- `ChannelAccount.secretRef` مرجع فقط — لا credentials في DB.
- مفاتيح التشفير و HMAC في الخزنة، لا في DB أو كود المصدر.
- لا تظهر في كود المصدر، سجلات، مطالبات النموذج، أو توثيق.

### أمن Caddy (production)
- TLS مفعّل مع HSTS.
- Content-Security-Policy مُعدَّ مناسباً.
- رأس `X-XSS-Protection` محذوف (مهجور).
- إعداد development منفصل عن production — لا يُطبَّق إعداد development في production.

### تحديد معدل تسجيل الدخول
- تحديد معدل المحاولات على نقطة login بمستويين: IP + معرّف المستخدم.
- استراتيجية access token آمنة في المتصفح موثقة ومُنفَّذة (httpOnly cookies أو ما يعادلها).

---

## 10. الاستعلام عند الطلب والمطابقة

### الاستعلامات
- **Reads:** correlation IDs + caching + request deduplication.
- **Writes (مؤجلة):** idempotency key إلزامي + موافقة بشرية.

### حقول الوقت في نتائج Zaer
- `retrievedAt`: وقت جلب البيانات من Zaer في هذا الطلب.
- `cachedAt`: وقت تخزين البيانات في الكاش (إن كانت مأخوذة منه).
- `sourceUpdatedAt`: وقت آخر تحديث في Zaer إن أعاده الـ API (معلق على إجابة Zaer).
- لا يُعرض `lastUpdatedAt` وحده دون تحديد مصدره.

### المطابقة (Reconciliation)
- **قابلة للإعداد:** التكرار والنطاق يُضبطان من إعدادات النظام — لا جدول ليلي ثابت في الكود.
- **محافظة:** تبدأ بتكرار منخفض وتُكثَّف عند الحاجة.
- تقرير فروقات يراجعه موظف مخوّل — لا تصحيح تلقائي.
- لا polling متكرر للحفاظ على حصة الـ 60 طلب/دقيقة للطلبات التفاعلية.
- Circuit breaker عند فشل Zaer المتكرر.
- سؤال معلق: هل يدعم Zaer `updatedSince`؟

---

## 11. الحد الأدنى من حالة المحادثة

| الحقل | الغرض |
|---|---|
| `channelSlug` + `conversationId` | تتبع المحادثة والقناة |
| `organizationId` | عزل المستأجر |
| `contactId` (مقنّع للنموذج) | ربط العميل |
| `detectedLanguage` | الترجمة |
| `targetBranchId` (nullable) | التوجيه |
| `intent` + `intentConfidence` | القرار |
| `checkIn` / `checkOut` / `guestCount` / `roomType` | بيانات الطلب |
| `reservationRef` | استعلام الحجز |
| `routingStatus` | حالة التوجيه |
| `conversationSummary` | التحويل البشري |
| `lastZaerRetrievedAt` | شفافية وقت الجلب |

**لا يُخزَّن في حالة المحادثة:** بيانات هوية كاملة، معلومات دفع، مرفقات، `rawMetadata`.
**مدة الاحتفاظ:** قرار قانوني معلق — يُحدَّد قبل الإطلاق.

---

## 12. قرارات معلقة تحتاج إجابة بشرية

| القرار | الأثر | ضروري قبل |
|---|---|---|
| مزوّد النموذج اللغوي | التكامل والتكلفة | M10 |
| أي موصل قناة يُفعَّل أولاً | تحديد M13 | يسير بالتوازي مع M1 |
| موافقات مزودي القنوات الخارجية | جدول تفعيل الموصلات | M13 |
| هل يدعم Zaer `updatedSince`؟ | استراتيجية المطابقة | M11 |
| معلومة التحقق الإضافية لاستعلام الحجز | تفعيل مسار حالة الحجز فقط | M11 |
| ساعات التغطية البشرية واتفاقية زمن الاستجابة | SLA التحويل | قبل الإطلاق |
| سياسة الاحتفاظ بالبيانات وامتثال الخصوصية | مدة التخزين | M5 |
| من يعتمد محتوى FAQ ومن يجدّده؟ | صحة ردود الوكيل | M10 |
| هل تُعرض الأسعار مباشرة للعميل أم عبر موظف؟ | نطاق Zaer | M11 |
| مالك حساب القناة التجارية الرسمي | تفعيل الموصل | M13 |
| خطة اختبار Zaer بديلاً عن Sandbox | استراتيجية الاختبار | M11 |
