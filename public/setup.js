// Public shell and setup copy are local. Customer content never goes through translation.
NAV.push(['setup','إعداد النسخة','gear']);
const navEN={home:'Dashboard',inbox:'Inbox',queue:'Approvals',campaigns:'Campaigns',contacts:'Leads',knowledge:'Knowledge & agent',
  learning:'Learning',integrations:'Integrations',protection:'Protection',profile:'Profile',team:'Team & access',settings:'Settings',setup:'Setup'};
function visibleNav(){
  return NAV.filter(([k])=>k==='integrations' ? state.demo || state.user?.builtIn : k!=='setup'|| (!state.demo && state.user?.builtIn)).map(([k,label,ic])=>[k,tr(label,navEN[k]),ic]);
}

function modelPolicy(s,providers){
  const local=input('',{type:'checkbox',checked:s.local_only==='yes'});
  const backup=input('',{type:'checkbox',checked:s.fallback_enabled==='yes'});
  const p=select([['','—'],...providers.filter(x=>x.id!=='custom').map(x=>[x.id,x.label])],s.fallback_provider);
  const m=input(s.fallback_model,{dir:'ltr'}), key=input('',{type:'password',placeholder:s.fallback_saved?'••••••':''});
  const refresh=()=>{if(local.checked) backup.checked=false;backup.disabled=local.checked;};
  local.onchange=refresh;refresh();
  return h('div',{class:'stack'},
    h('label',{class:'row'},local,tr('حصر الذكاء الاصطناعي في Ollama على الجهاز','Local AI only with Ollama on this host')),
    h('p',{class:'muted'},tr('التفعيل يختار Ollama ويحذف مفتاح المزوّد الأساسي. تكاملات واتساب وCRM لها اتصالات منفصلة.',
      'Enabling this selects Ollama and clears the primary API key. WhatsApp and CRM have separate connections.')),
    h('label',{class:'row'},backup,tr('أوافق على مشاركة نفس الطلب مع البديل عند ضغط الخدمة أو تعطلها','Allow the same AI prompt to go to the backup on timeout, overload or provider outage')),
    field(tr('البديل','Backup provider'),p),field(tr('اسم الموديل','Model'),m),field('API key',key),
    btn(tr('حفظ سياسة الذكاء الاصطناعي','Save AI policy'),async()=>{
      await api('settings','PUT',{local_only:local.checked?'yes':'',fallback_enabled:backup.checked?'yes':'',
        fallback_model:m.value.trim(),fallback_provider:p.value,fallback_key:key.value.trim()});
      await render();
    }));
}
pages.setup=async()=>{
  const s=await api('settings'), numbers=await api('numbers'), names=await api('workspaces');
  const progressKey='setup/'+workspace;
  let index=state.step ?? Number(localStorage.getItem(progressKey)||0);
  if(!Number.isInteger(index)||index<0||index>11) index=0;
  state.step=index;
  const jump=i=>{localStorage.setItem(progressKey,String(i));return go('setup',{step:i});};
  const open=(page,section)=>btn(tr('فتح الإعدادات','Configure'),()=>go(page,{section}));
  const text=(ar,en)=>h('p',{class:'muted'},tr(ar,en));
  const space=select(names.map(x=>[x,x]),workspace),newName=input('',{dir:'ltr',placeholder:'client-a'});
  const switchTo=slug=>{
    sessionStorage.setItem('workspace',slug);
    location.replace('/#setup'); location.reload();
  };
  const company=input(s.company),country=input(s.country_code),tz=input(s.timezone,{dir:'ltr'}),market=input(s.market);
  const fields={company,market,country_code:country,timezone:tz};
  const finish=async()=>{await api('settings','PUT',{setup_done:'yes'});localStorage.removeItem(progressKey);state.step=0;history.replaceState(null,'','/');await go('home');};
  const currentNumbers=numbers.filter(n=>!n.paused);
  const labels=[
    tr('التشغيل','Installation'),tr('مساحات العملاء','Workspaces'),tr('حساب المالك','Owner access'),tr('البيانات','Storage'),
    tr('الشركة','Company'),tr('الخصوصية','Privacy'),tr('الذكاء الاصطناعي','AI providers'),tr('أرقام واتساب','WhatsApp'),
    tr('ربط الأدوات','Integrations'),tr('الفريق','Team'),tr('تجربة الحملة','Practice campaign'),tr('تقرير الإعداد','Setup report')];
  const steps=[
    ()=>[text('اللوحة شغالة على جهازك أو سيرفرك. اختار اللغة من أعلى الصفحة. كل عميل له إعدادات ومفاتيح مستقلة.',
      'Your dashboard is running. Change language above. Each client has separate settings and credentials.'),
      h('b',{dir:'ltr'},location.origin),text('المعالج بيحفظ آخر خطوة على المتصفح. تقدر ترجع له في أي وقت.','Your browser saves the current step. You can return anytime.')],
    ()=>[text('اختار مساحة أو أنشئ مساحة فاضية. ابعت اسم المساحة لأعضاء فريق العميل. دخول المالك يشمل كل المساحات.',
      'Select a workspace or create an empty one. Give team members its exact name. The installation owner can access all workspaces.'),
      field(tr('المساحة','Workspace'),space),btn(tr('فتح المساحة','Switch workspace'),()=>switchTo(space.value)),
      field(tr('اسم جديد بالحروف الإنجليزية الصغيرة','New lowercase workspace ID'),newName),
      btn(tr('إنشاء وفتح','Create and switch'),async()=>{
        const name=newName.value.trim();
        if(!slugOK(name)) return toast(tr('ابدأ بحرف واستخدم حروف صغيرة وأرقام وشرطات فقط','Use a letter first, then lowercase letters, digits or hyphens'));
        await api('workspaces/'+name,'POST',{});switchTo(name);
      })],
    ()=>[text('احتفظ بكلمة دخول المالك لنفسك. اعمل حساب لكل عضو من صفحة الفريق.','Keep your owner password private. Create an individual account for every member.'),open('team')],
    ()=>[tag(tr('تمت قراءة بيانات المساحة','Workspace read succeeded'),'ok'),
      text('احتفظ بنسخة مشفرة منفصلة من ملف .env والقاعدة. اختبر الاستعادة قبل إدخال بيانات حقيقية.','Keep separate encrypted backups of .env and your database. Test recovery before entering live data.'),
      btn(tr('اختبار الكتابة والقراءة','Test write and read'),async()=>{await api('storage-check','POST',{});toast(tr('نجح الاختبار','Storage check passed'));})],
    ()=>[field(tr('اسم الشركة','Company'),company),field(tr('السوق','Market'),market),field(tr('كود الدولة','Country code'),country),field(tr('المنطقة الزمنية','Time zone'),tz),
      btn(tr('حفظ','Save'),async()=>{await api('settings','PUT',Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value.trim()])));await jump(5);}),
      text('أضف شعار الشركة بجانب هوية المنتج من إعدادات الشركة.','Add your company logo beside the product identity in company settings.'),open('settings','company')],
    ()=>[text('كل رسالة في الحملات بتتراجع قبل إرسالها، والتزام قوانين التسويق عندك مسؤوليتك. الإلغاء دائم. الرد التلقائي اختياري لكل رقم.',
      'Campaigns require human approval per message, and following your marketing laws is your responsibility. Opt-outs are permanent. Automatic replies are optional per number.'),
      text('الذكاء السحابي يستقبل سياق المحادثة والمعرفة. واتساب يستقبل الرسائل وبيانات التسليم. التكاملات تستقبل حقول الأحداث المفعلة.',
      'Cloud AI receives conversation context and knowledge. WhatsApp processes messages and delivery details. Integrations receive enabled event fields.')],
    async()=>[open('settings','models'),modelPolicy(s,await api('providers'))],
    ()=>[text('اختار Cloud API أو ربط QR لواتساب العادي أو Business. الربط غير رسمي وقد يتوقف أو يؤدي لحظر الرقم. يحتاج خدمة مستمرة ومتصفح Chrome.','Use Cloud API or link regular WhatsApp or Business via QR. QR is unofficial, can fail or lead to account restrictions and needs a persistent Chrome worker.'),
      h('p',{dir:'ltr'},location.origin+workspacePrefix()+'/webhook'),open('settings','numbers')],
    ()=>[text('استخدم حسابك الخاص في Composio. راجع صلاحيات قراءة العملاء وإرسال الرسائل وتحديث CRM قبل تفعيل كل تكامل.',
      'Use your own Composio account. Review access to contacts, messaging and CRM updates before enabling each tool.'),open('integrations')],
    ()=>[text('المشاهد يقدر يقرأ بيانات المساحة. خصص إذن التصدير والموافقة بحذر. لكل عميل مساحة مستقلة.',
      'Viewers can read workspace data. Assign exports and approvals carefully. Use a separate workspace for each client.'),open('team')],
    ()=>[text('جرّب الاستيراد والمراجعة بعينة وهمية في تبويب مستقل من غير إرسال.','Try a synthetic import and review in a separate tab. The demo cannot send.'),
      h('a',{class:'btn',href:'/?demo',target:'_blank',rel:'noopener noreferrer'},tr('فتح التجربة','Open practice demo'))],
    ()=>[...[[tr('الشركة','Company'),!!s.company],[tr('إعداد رقم غير موقوف','Unpaused number configured'),currentNumbers.length>0],
      [tr('مفتاح AI أو Ollama','AI key or Ollama selected'),s.llm_key_saved||s.provider==='ollama'],['Composio',s.composio_key_saved]].map(([name,ok])=>
      h('div',{class:'row'},name,tag(ok?tr('مُعدّ','Configured'):tr('غير مُعدّ','Unset'),ok?'ok':'warn'))),
      text('ده فحص إعدادات فقط. اختبر كل خدمة بحسابك قبل التشغيل. مفيش بيانات تثبيت بتتبعت تلقائيًا.',
        'This checks configuration only. Test each service before going live. No installation report is submitted automatically.'),
      text('تقدر تشارك اسم حسابك علنًا على GitHub لو النقاشات مفعّلة. ما تشاركش بيانات العملاء أو المفاتيح.','You can publicly share your GitHub username if Discussions are enabled. Never post keys or customer data.'),
      h('div',{class:'row'},btn(tr('تخطي وإنهاء','Skip and finish'),finish),h('a',{class:'btn',rel:'noopener noreferrer',target:'_blank',href:'https://github.com/naderalawadii/campaign-gate'},tr('زيارة المشروع على GitHub','Visit project on GitHub')))]
  ];
  return h('div',{class:'setup stack'},head(tr('إعداد النسخة','Set up your installation'),'Campaign Gate by Nader Al-Awadi'),
    h('div',{class:'setup-grid'},h('div',{class:'stack setup-list'},labels.map((l,i)=>btn((i+1)+' · '+l,()=>jump(i),i===index?'go':''))),
      card(labels[index],h('div',{class:'stack'},h('b',{dir:'ltr'},(index+1)+' / 12'),...await steps[index](),
        h('div',{class:'row'},index>0 && btn(tr('السابق','Back'),()=>jump(index-1)),
          index<11 && btn(tr('التالي','Next'),()=>jump(index+1),'go'))))));
};
