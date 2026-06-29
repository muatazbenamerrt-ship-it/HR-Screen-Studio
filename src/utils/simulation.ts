import { ScreeningResult, DirectFeedbackResult, JobProfile, MatchDetail, Weakness } from "../types";

/**
 * Generates mock job profile details
 */
export function getSimulatedJobProfile(
  title: string, 
  preferences: string,
  yearsOfExperience: number = 3,
  domain: string = "تطوير البرمجيات وتكنولوجيا المعلومات",
  location: string = "الرياض، المملكة العربية السعودية"
): JobProfile {
  const cleanTitle = title.trim() || "مطور برمجيات";
  const desc = preferences ? `دور وظيفي مخصص يركز على: ${preferences}` : `مسؤول عن تصميم وتطوير وصيانة الحلول والأنظمة التقنية عالية الجودة للمشروع.`;
  
  return {
    id: "custom",
    title: cleanTitle,
    yearsOfExperience,
    domain,
    location,
    description: desc,
    skills: ["TypeScript", "React", "Node.js", "REST APIs", "Git", "Docker", "UI/UX Design", "SQL"],
    experience: [
      "بناء واجهات مستخدم متجاوبة وتفاعلية باستخدام أحدث التقنيات",
      "كتابة أكواد نظيفة وقابلة للصيانة والتوسيع واختبارها بانتظام",
      "التعاون مع مهندسي الواجهات الخلفية لتكامل الخدمات والأداء السلس",
      "المشاركة في مراجعة الأكواد البرمجية والمساهمة في تحسين البنية التحتية"
    ],
    education: [
      "درجة البكالوريوس في علوم الحاسوب أو هندسة البرمجيات أو مجال ذي صلة",
      "شهادات احترافية معتمدة تعتبر ميزة إضافية"
    ],
    fullText: `المسمى الوظيفي: ${cleanTitle}
المجال: ${domain}
سنوات الخبرة المطلوبة: ${yearsOfExperience} سنوات
الموقع: ${location}

الوصف العام:
${desc}

المهارات الأساسية المطلوبة:
- خبرة قوية في TypeScript و React.
- إتقان أدوات إدارة الحالة والتحكم بالنسخ (Git).
- معرفة جيدة بالواجهات الخلفية وقواعد البيانات.
- مهارات تواصل مرنة والعمل بروح الفريق الواحد.`
  };
}

/**
 * Simple seeded random helper function using Mulberry32 algorithm
 */
function getSeededRandom(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(31, h) + seed.charCodeAt(i) | 0;
  }
  return function() {
    let t = h += 0x6D2B79F5;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates highly polished Arabic simulated screening results based on the actual Job Profile details
 * and applying the specific 4 pillars defined by the user in sequence of importance:
 * 1. Job Title Match (تطابق المسمى الوظيفي)
 * 2. Years of Experience Match (سنوات الخبرة)
 * 3. Domain Match (مطابقة المجال)
 * 4. Skills Match (مطابقة المهارات الأساسية)
 */
export function getSimulatedScreeningResult(
  profile: JobProfile,
  candidateName: string,
  cvContent?: string
): ScreeningResult {
  const targetTitle = profile.title || "مطور ويب فرونت إند (React)";
  const targetYears = profile.yearsOfExperience !== undefined ? profile.yearsOfExperience : 3;
  const targetDomain = profile.domain || "تطوير البرمجيات وتكنولوجيا المعلومات";
  const targetLocation = profile.location || "الرياض";
  const cvText = cvContent || "";
  
  // Seed a random number generator using candidateName + targetTitle + cvText length
  const seedStr = `${candidateName}_${targetTitle}_${cvText.length}_${profile.skills?.join(",") || ""}`;
  const rand = getSeededRandom(seedStr);

  const lowerCV = cvText.toLowerCase();

  // Parse candidate's years of experience from CV if specified, or generate realistic one
  let candidateYears = 0;
  const yearsMatch = cvText.match(/(\d+)\s*(سنوات|سنة|عام|أعوام|years|yrs|year|yr)/i);
  if (yearsMatch) {
    candidateYears = parseInt(yearsMatch[1], 10);
  } else {
    // Generate seeded random years between 1 and 8
    candidateYears = 1 + Math.floor(rand() * 8);
  }

  // Parse candidate's job title from CV if specified, otherwise determine if it matches
  let candidateTitle = "";
  // Check common titles or check if CV text contains target title keywords
  const targetWords = targetTitle.toLowerCase().replace(/[()]/g, "").split(/[\s,،._\-]+/);
  // Filter out short filler words
  const coreKeywords = targetWords.filter(w => w.length > 2 && !["مطور", "ويب", "في", "أخصائي", "مهندس", "مدير", "specialist", "developer", "engineer"].includes(w));
  
  let hasTitleKeywordMatch = false;
  if (cvText.trim().length > 0) {
    if (coreKeywords.length > 0) {
      hasTitleKeywordMatch = coreKeywords.some(kw => lowerCV.includes(kw));
    } else {
      hasTitleKeywordMatch = lowerCV.includes(targetTitle.toLowerCase());
    }
  } else {
    // If empty CV text, let's randomly decide if title matches (70% match rate for simulation)
    hasTitleKeywordMatch = rand() < 0.70;
  }

  // Determine candidate domain based on CV keywords
  let hasDomainMatch = false;
  const techKeywords = ["مطور", "برمجيات", "برمجة", "web", "software", "developer", "backend", "frontend", "react", "node", "typescript", "javascript", "python", "java", "php", "برمجية"];
  const hrKeywords = ["موارد", "بشرية", "hr", "إداري", "إدارة", "توظيف", "recruiter", "talent", "admin", "شؤون"];
  const analystKeywords = ["بيانات", "تحليل", "data", "analyst", "sql", "power bi", "tableau", "محلل"];
  const designKeywords = ["تصميم", "مصمم", "designer", "graphic", "جرافيك", "figma", "فيجما", "واجهات"];

  let candidateDomain = "عام";
  if (techKeywords.some(kw => lowerCV.includes(kw))) {
    candidateDomain = "تطوير البرمجيات وتكنولوجيا المعلومات";
  } else if (hrKeywords.some(kw => lowerCV.includes(kw))) {
    candidateDomain = "الموارد البشرية والإدارة";
  } else if (analystKeywords.some(kw => lowerCV.includes(kw))) {
    candidateDomain = "تحليل البيانات والذكاء الاصطناعي";
  } else if (designKeywords.some(kw => lowerCV.includes(kw))) {
    candidateDomain = "التصميم وتجربة المستخدم";
  } else {
    // Default to the target profile's domain if simulation is empty or matching randomly
    candidateDomain = rand() < 0.75 ? targetDomain : "مجال إداري عام أو مبيعات";
  }

  hasDomainMatch = candidateDomain.toLowerCase().includes(targetDomain.toLowerCase()) || 
                     targetDomain.toLowerCase().includes(candidateDomain.toLowerCase()) ||
                     (rand() < 0.70 && cvText.trim().length === 0);

  // Set candidate title based on the matching results
  if (hasTitleKeywordMatch) {
    candidateTitle = targetTitle;
  } else {
    if (candidateDomain === "تطوير البرمجيات وتكنولوجيا المعلومات") {
      candidateTitle = "مطور تطبيقات جافا سكريبت";
    } else if (candidateDomain === "الموارد البشرية والإدارة") {
      candidateTitle = "أخصائي علاقات موظفين";
    } else if (candidateDomain === "تحليل البيانات والذكاء الاصطناعي") {
      candidateTitle = "مساعد تحليل بيانات إحصائية";
    } else if (candidateDomain === "التصميم وتجربة المستخدم") {
      candidateTitle = "مصمم جرافيك ومطبوعات";
    } else {
      candidateTitle = "مبيعات وتسويق ميداني";
    }
  }

  // Check skills match
  let expectedSkills = [...(profile.skills || [])];
  if (expectedSkills.length === 0) {
    expectedSkills = ["حل المشكلات", "التواصل الفعال", "العمل الجماعي", "المرونة والتكيف"];
  }

  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];

  expectedSkills.forEach(skill => {
    const cleanSkill = skill.toLowerCase().trim();
    const inCV = cleanSkill && (
      lowerCV.includes(cleanSkill) || 
      (cleanSkill.length > 3 && lowerCV.split(/[\s,،._\-()]+/).some(word => word.includes(cleanSkill)))
    );
    if (inCV || (cvText.trim().length === 0 && rand() < 0.65)) {
      matchedSkills.push(skill);
    } else {
      missingSkills.push(skill);
    }
  });

  // Calculate score strictly based on the 4 hierarchical pillars requested:
  // 1. Job Title Match (35 Points)
  // 2. Years of Experience (25 Points)
  // 3. Domain/Field Match (20 Points)
  // 4. Skills Match (20 Points)
  let titleScore = hasTitleKeywordMatch ? 35 : 8; // Heavy penalty for title mismatch
  
  let experienceScore = 0;
  if (candidateYears >= targetYears) {
    experienceScore = 25;
  } else if (candidateYears > 0) {
    // Proportional penalty
    experienceScore = Math.max(5, Math.round((candidateYears / targetYears) * 20));
  } else {
    experienceScore = 5;
  }

  let domainScore = hasDomainMatch ? 20 : 5;

  let skillsRatio = expectedSkills.length > 0 ? (matchedSkills.length / expectedSkills.length) : 0.5;
  let skillsScore = Math.round(skillsRatio * 20);

  const totalScore = titleScore + experienceScore + domainScore + skillsScore;
  const finalScore = Math.min(Math.max(totalScore, 15), 100);

  // Generate 4 detailed cards matching the user's specific requested list
  const matchDetails: MatchDetail[] = [];

  // Pillar 1: Job Title Match
  matchDetails.push({
    category: "1. تطابق المسمى الوظيفي (Job Title Match)",
    expected: [targetTitle],
    actual: [candidateTitle || "غير محدد بوضوح"],
    status: hasTitleKeywordMatch ? "matched" : "missing",
    notes: hasTitleKeywordMatch 
      ? `تطابق تام ومباشر في المسمى الوظيفي للمتقدم مع الوظيفة المطلوبة في البروفايل، مما يؤكد اهتمام المرشح المباشر بالدور.` 
      : `عدم تطابق في المسمى الوظيفي! المتقدم يعمل حالياً كـ (${candidateTitle}) مما قد يشير إلى فجوة في التوقعات المهنية والمسار الوظيفي.`
  });

  // Pillar 2: Years of Experience
  matchDetails.push({
    category: "2. سنوات الخبرة العملية (Years of Experience)",
    expected: [`لا تقل عن ${targetYears} سنوات`],
    actual: [`يمتلك ${candidateYears} سنوات خبرة`],
    status: candidateYears >= targetYears ? "matched" : candidateYears > 0 ? "partially_matched" : "missing",
    notes: candidateYears >= targetYears 
      ? `المرشح يستوفي أو يتجاوز سنوات الخبرة المطلوبة للوظيفة (${candidateYears} من أصل ${targetYears} سنوات).` 
      : `سنوات الخبرة المرصودة (${candidateYears} سنوات) أقل من الحد الأدنى المطلوب للوظيفة (${targetYears} سنوات)، وهو ما قد يؤثر على الكفاءة والاستقلالية.`
  });

  // Pillar 3: Domain Match
  matchDetails.push({
    category: "3. مطابقة مجال العمل (Domain & Field Alignment)",
    expected: [targetDomain],
    actual: [candidateDomain],
    status: hasDomainMatch ? "matched" : "missing",
    notes: hasDomainMatch 
      ? `خبرات المرشح السابقة تتركز بالكامل في نفس المجال الوظيفي وهو (${targetDomain})، مما يضمن سرعة الاندماج والإنتاجية.` 
      : `الخبرة العملية للمرشح تتركز في مجال مغاير تماماً وهو (${candidateDomain}) مما يعني عدم تطابق في الخلفية المعرفية وصعوبة التأقلم.`
  });

  // Pillar 4: Skills Match
  matchDetails.push({
    category: "4. مطابقة المهارات الأساسية (Core Skills Compatibility)",
    expected: expectedSkills.slice(0, 4),
    actual: matchedSkills.length > 0 ? matchedSkills.slice(0, 4) : ["لا توجد مهارات مطابقة واضحة"],
    status: matchedSkills.length >= expectedSkills.length * 0.7 ? "matched" : matchedSkills.length > 0 ? "partially_matched" : "missing",
    notes: `تم رصد مطابقة (${matchedSkills.length} من أصل ${expectedSkills.length}) من المهارات الجوهرية. المهارات المتوفرة: (${matchedSkills.slice(0, 3).join("، ") || "لا يوجد"}).`
  });

  // Strengths
  const strengths: string[] = [];
  if (hasTitleKeywordMatch) {
    strengths.push(`تطابق ممتاز ومباشر في المسمى الوظيفي المستهدف: "${targetTitle}".`);
  }
  if (candidateYears >= targetYears) {
    strengths.push(`يستوفي متطلبات الخبرة العملية المطلوبة تماماً بامتلاكه ${candidateYears} سنوات من العمل الميداني.`);
  }
  if (hasDomainMatch) {
    strengths.push(`تركيز مهني قوي وخبرات متراكمة في نفس مجال العمل المطلوب وهو "${targetDomain}".`);
  }
  if (matchedSkills.length > 0) {
    strengths.push(`إتقان عملي للمهارات الجوهرية الأساسية: (${matchedSkills.slice(0, 3).join("، ")}).`);
  }
  if (strengths.length === 0) {
    strengths.push("الرغبة في التعلم والتحول نحو مسار مهني جديد.");
    strengths.push("تنظيم مقبول لبيانات التواصل والاسم في ملف السيرة الذاتية.");
  }

  // Weaknesses
  const weaknesses: Weakness[] = [];
  if (!hasTitleKeywordMatch) {
    weaknesses.push({
      id: "weakness_title_mismatch",
      title: "عدم تطابق المسمى الوظيفي والمسار المهني",
      description: `المتقدم يعمل كـ "${candidateTitle}" في حين أن الوظيفة المطلوبة هي "${targetTitle}". يمثل هذا اختلافاً في توقعات الدور والمهام اليومية.`,
      impact: "قد يستغرق المرشح وقتاً طويلاً للتكيف وفهم مسؤوليات الدور الجديد وقد تختلف توقعاته المادية والمهنية عن المتاح.",
      recommendation: "ننصح بطلب توضيح من المرشح في المقابلة الأولية حول سبب تقدمه لهذا الدور ورغبته في تغيير المسمى الوظيفي."
    });
  }

  if (candidateYears < targetYears) {
    weaknesses.push({
      id: "weakness_experience_gap",
      title: "نقص سنوات الخبرة العملية المطلوبة",
      description: `يمتلك المرشح ${candidateYears} سنوات خبرة فقط، وهو أقل من الحد المطلوب للوظيفة (${targetYears} سنوات).`,
      impact: "قد يحتاج المرشح إلى توجيه وإشراف مستمر في المهام المعقدة، ولن يكون قادراً على العمل بشكل مستقل تماماً في البداية.",
      recommendation: "إذا تم قبوله، ينبغي وضع المرشح تحت برنامج تدريب وتوجيه مكثف في أول شهرين لسد الفجوة المعرفية."
    });
  }

  if (!hasDomainMatch) {
    weaknesses.push({
      id: "weakness_domain_mismatch",
      title: "عدم مطابقة الخبرات للمجال المستهدف",
      description: `تتركز خبرات المرشح السابقة في مجال "${candidateDomain}" بينما الوظيفة تتبع مجال "${targetDomain}".`,
      impact: "صعوبة فهم بيئة ومصطلحات ومفاهيم العمل الخاصة بالمؤسسة، مما يقلل الكفاءة التشغيلية في المراحل الأولى.",
      recommendation: "يجب التركيز في الاختبار الفني على مدى سرعة استيعابه لمفاهيم وسيناريوهات المجال المستهدف."
    });
  }

  if (missingSkills.length > 0) {
    weaknesses.push({
      id: "weakness_skills_gap",
      title: `غياب بعض المهارات الأساسية للوظيفة`,
      description: `تفتقر السيرة الذاتية لمهارات أساسية وحيوية مثل: (${missingSkills.slice(0, 3).join("، ")}).`,
      impact: "قد يؤدي هذا النقص إلى ارتكاب أخطاء فنية في العمل أو تأخر ملحوظ في تسليم المهام البرمجية/الإدارية المرتبطة بهذه المهارات.",
      recommendation: "الالتحاق بدورة مكثفة وتطبيق مشاريع عملية سريعة لتغطية الأدوات المفقودة."
    });
  }

  // Summary
  let summary = "";
  if (finalScore >= 80) {
    summary = `المرشح (${candidateName}) يعد خياراً ممتازاً ومطابقاً لمتطلبات وظيفة "${targetTitle}". يظهر تطابقاً تاماً في المسمى الوظيفي والمجال المهني المستهدف بـ (${candidateYears} سنوات خبرة) كافية للغاية ومستوفية للشروط. كما يمتلك غالبية المهارات الأساسية المطلوبة. نوصي بشدة بالانتقال الفوري معه إلى مرحلة المقابلة الشخصية الفنية والمباشرة.`;
  } else if (finalScore >= 60) {
    summary = `المرشح (${candidateName}) لديه مواءمة متوسطة بنسبة ${finalScore}% مع متطلبات الوظيفة. يستوفي بعض الجوانب مثل المجال أو المهارات، ولكن هناك فجوة في (${candidateYears < targetYears ? "سنوات الخبرة المطلوبة" : "المسمى الوظيفي أو المهارات المتخصصة"}). ننصح بوضعه في القائمة الاحتياطية ومقابلته في حال عدم العثور على مرشح بمطابقة كاملة.`;
  } else {
    summary = `توافق متدنٍ بنسبة ${finalScore}% للمرشح (${candidateName}). يظهر التحليل عدم تطابق حرج في المسمى الوظيفي (${candidateTitle} بدلاً من ${targetTitle}) بالإضافة إلى نقص واضح في سنوات الخبرة العملية واختلاف كامل في مجال العمل والمهارات الأساسية. من الأفضل استبعاد هذا الملف من هذه الوظيفة والبحث عن خيارات أخرى مطابقة لبيئة العمل.`;
  }

  return {
    score: finalScore,
    candidateName,
    summary,
    strengths,
    matchDetails,
    weaknesses
  };
}

/**
 * Generates mock career advice and interview prep for a given weakness
 */
export function getSimulatedDirectFeedback(weaknessTitle: string, jobTitle: string): DirectFeedbackResult {
  const title = weaknessTitle || "المهارة المفتقدة";
  
  return {
    explanation: `تعتبر مهارة "${title}" من الركائز الأساسية التي تطلبها الشركات في دور "${jobTitle || "هذه الوظيفة"}". إتقانك لهذه المهارة لن يسد فقط الثغرة المكتشفة في سيرتك الذاتية، بل سيزيد من قيمتك السوقية بنسبة تفوق الـ 35% ويمنحك الثقة الكاملة أثناء نقاش الـ HR والمقابلات الفنية والتقنية الصعبة.`,
    actionPlan: [
      `التعرف على الأساسيات والمصطلحات النظرية للمهارة خلال الأسبوع الأول (تخصيص ساعة واحدة يومياً).`,
      `تنزيل بيئة عمل تجريبية أو أدوات محاكاة والقيام بتطبيق 3 مشاريع عملية صغيرة تبدأ من الصفر تماماً وتدرج في الصعوبة.`,
      `تحديث سيرتك الذاتية وملفك على لينكد إن وإضافة كرت مخصص يوضح أنك تدرس هذه المهارة وتطبقها حالياً مع مشاركة روابط الكود الخاص بك.`,
      `الاشتراك في مجتمعات برمجية أو مهنية ومناقشة الحلول المطروحة لتسريع عملية الفهم واكتساب المعرفة التراكمية.`
    ],
    resources: [
      {
        title: `كورس أساسيات ومفاهيم ${title} للمبتدئين`,
        type: "كورس فيديو مجاني",
        link: `دورات مجانية في ${title}`
      },
      {
        title: `مستندات وشروحات الدليل المهني التفاعلي لـ ${title}`,
        type: "دليل مقروء وموثق",
        link: `شرح تفصيلي ومستندات ${title}`
      },
      {
        title: "مشروع تطبيقي كامل لبناء لوحة تحكم متكاملة",
        type: "مشروع عملي (أكواد جاهزة)",
        link: `مستودع كود جيت هاب لـ ${title}`
      }
    ],
    practiceQuestions: [
      {
        question: `كيف تعوض نقص خبرتك العملية الحالية في "${title}" إذا تم تعيينك معنا في هذا الدور؟`,
        idealAnswer: "أجيب بصدق ووضوح: 'لقد أدركت هذه الفجوة مسبقاً وبدأت بالفعل خطة تدريب ذاتية مكثفة حيث قمت ببناء مشروعين عمليين (أحدهما متاح على حسابي في GitHub) لفهم كيفية معالجة المشكلات وإدارة العمليات. لدي قابلية قصوى للتعلم السريع والاندماج في بيئة العمل لديكم خلال أول أسبوعين وسد النقص تماماً بالاستعانة بمستنداتكم الفنية الرائعة ومساعدة الزملاء المطورين.'"
      },
      {
        question: `اذكر سيناريو أو مثال لمشكلة واجهتك أثناء تجربة تطبيق "${title}" وكيف قمت بحلها؟`,
        idealAnswer: "أجيب بالتركيز على التفكير المنطقي: 'أثناء تطبيق مشروع المحاكاة الخاص بي، واجهت مشكلة في تنظيم تدفق البيانات وتزامنها. قمت بالبحث في المستندات الرسمية والمجتمعات التقنية حتى اكتشفت الطريقة الفضلى لهيكلة المكونات البرمجية وفصل الاهتمامات (Separation of Concerns)، مما أدى لتقليص الأكواد المكررة بنسبة 40% وتحسين الأداء بشكل ملموس.'"
      }
    ]
  };
}
