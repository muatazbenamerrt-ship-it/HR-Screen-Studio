import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";

dotenv.config();

const app = express();
const PORT = 3000;

// Set up body parsers with limit for PDF uploads (base64 encoding)
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Shared lazy-loaded Gemini client
let geminiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  if (!geminiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not defined in environment secrets.");
    }
    geminiClient = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return geminiClient;
}

// Robust content generation helper with exponential backoff and model fallback (gemini-3.5-flash -> gemini-3.1-flash-lite)
async function generateContentWithRetry(
  ai: any,
  params: {
    model: string;
    contents: any;
    config?: any;
  }
): Promise<any> {
  const maxRetries = 3;
  let delay = 1000; // Start with 1s delay
  const modelsToTry = [params.model, "gemini-3.1-flash-lite"];
  let lastError: any = null;

  for (const model of modelsToTry) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        console.log(`[Gemini API] Requesting model "${model}" (Attempt ${attempt}/${maxRetries})...`);
        const response = await ai.models.generateContent({
          ...params,
          model: model,
        });
        return response;
      } catch (error: any) {
        lastError = error;
        const errorMsg = error?.message || String(error);
        const isTransient = errorMsg.includes("503") || 
                            errorMsg.includes("500") || 
                            errorMsg.includes("temporary") || 
                            errorMsg.includes("demand") || 
                            errorMsg.includes("limit") || 
                            errorMsg.includes("unavailable") ||
                            errorMsg.includes("overloaded");

        console.warn(`[Gemini API Warning] Attempt ${attempt} failed for model "${model}". Error:`, errorMsg);
        
        if (attempt === maxRetries || !isTransient) {
          // If this is the last model and we out of retries, or error is not transient, break to next model or throw
          break;
        }

        // Wait before retrying (exponential backoff)
        console.log(`[Gemini API] Waiting ${delay}ms before retrying...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
        delay *= 2;
      }
    }
    // Reset delay for the fallback model
    delay = 1000;
  }

  throw lastError || new Error("Failed to generate content after trying multiple models and retries.");
}

// 1. Suggest Job Description endpoint
app.post("/api/suggest-jd", async (req, res) => {
  try {
    const { jobTitle, additionalInfo } = req.body;
    if (!jobTitle) {
      res.status(400).json({ error: "اسم الوظيفة مطلوب لتوليد الوصف الوظيفي." });
      return;
    }

    const ai = getGeminiClient();
    const prompt = `أنت خبير موارد بشرية (HR Specialist) محترف وتتحدث العربية بطلاقة. 
يرجى توليد وصف وظيفي متكامل ومثالي باللغة العربية للوظيفة التالية:
الوظيفة: "${jobTitle}"
معلومات إضافية أو تفضيلات: "${additionalInfo || "لا يوجد"}"

يرجى إرجاع النتيجة بصيغة JSON متوافقة تماماً مع المخطط (Schema) المحدد أدناه.`;

    const response = await generateContentWithRetry(ai, {
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        systemInstruction: "أنت خبير موارد بشرية متميز تقوم بمساعدة أصحاب العمل والمسؤولين في كتابة متطلبات العمل بدقة واحترافية باللغة العربية.",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: {
              type: Type.STRING,
              description: "اسم الوظيفة المقترح بشكل دقيق واحترافي",
            },
            yearsOfExperience: {
              type: Type.INTEGER,
              description: "عدد سنوات الخبرة المطلوبة للوظيفة كرقم صحيح (مثال: 3)",
            },
            domain: {
              type: Type.STRING,
              description: "المجال المهني العام للوظيفة (مثال: 'الموارد البشرية والإدارة' أو 'تطوير البرمجيات وتكنولوجيا المعلومات')",
            },
            location: {
              type: Type.STRING,
              description: "مكان العمل المفضل (مثال: 'الرياض، المملكة العربية السعودية' أو 'عن بعد')",
            },
            description: {
              type: Type.STRING,
              description: "ملخص عام وشامل عن دور الوظيفة وأهميتها في الشركة",
            },
            skills: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "قائمة المهارات الأساسية والتقنية والشخصية المطلوبة للوظيفة",
            },
            experience: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "المسؤوليات والخبرات والمهام اليومية المتوقعة للوظيفة",
            },
            education: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "المؤهلات التعليمية أو الشهادات المفضلة أو المطلوبة",
            },
            fullText: {
              type: Type.STRING,
              description: "الوصف الوظيفي الكامل والمنسق بشكل رائع بصيغة Markdown للعرض الجميل",
            },
          },
          required: ["title", "yearsOfExperience", "domain", "location", "description", "skills", "experience", "education", "fullText"],
        },
      },
    });

    const responseText = response.text;
    if (!responseText) {
      throw new Error("لم يتم إرجاع استجابة صالحة من الذكاء الاصطناعي.");
    }

    const result = JSON.parse(responseText.trim());
    res.json(result);
  } catch (error: any) {
    console.error("Error in /api/suggest-jd:", error);
    res.status(500).json({ error: error.message || "حدث خطأ أثناء توليد الوصف الوظيفي." });
  }
});

// 2. Screen CV endpoint (handles PDF base64 file or raw text CV, compared to a JD)
app.post("/api/screen-cv", async (req, res) => {
  try {
    const { cvText, cvFile, jdText } = req.body;

    if (!jdText) {
      res.status(400).json({ error: "الوصف الوظيفي مطلوب لمطابقة السيرة الذاتية." });
      return;
    }

    if (!cvText && !cvFile) {
      res.status(400).json({ error: "يرجى إدخال نص السيرة الذاتية أو رفع ملف سيرة ذاتية." });
      return;
    }

    const ai = getGeminiClient();
    
    let promptParts: any[] = [];
    
    // Construct instructions
    let instruction = `أنت خبير تصفية وفحص سير ذاتية (HR Screening Specialist) محترف جداً ودقيق للغاية. 
مهمتك هي مراجعة السيرة الذاتية المقدمة ومطابقتها بدقة متناهية مع الوصف الوظيفي ومتطلبات العمل النشطة المحددة أدناه.

الوصف الوظيفي ومتطلبات العمل المستهدفة:
"""
${jdText}
"""

الرجاء تحليل السيرة الذاتية المرفقة ومقارنتها بالمتطلبات أعلاه، ثم إرجاع تحليل مفصل ودقيق جداً ومصمم خصيصاً للمسؤول (HR) بصيغة JSON وفقاً للمخطط المحدد.

شروط هامة وقواعد المطابقة الصارمة مرتبة حسب الأولوية القصوى (Matching & Scoring Pillars):
يجب أن ترتكز الدرجة الإجمالية (score) وعملية الفحص بشكل صارم على 4 أركان محددة في الترتيب التالي:

1. تطابق المسمى الوظيفي للمتقدم مع الوظيفة في البروفايل (الأهمية الأولى - 35% من التقييم):
   - قارن بدقة المسمى الوظيفي الحالي أو السابق للمتقدم مع مسمى الوظيفة المطلوبة.
   - إذا كان هناك عدم تطابق صارخ في المسمى والمسار المهني (مثلاً: أخصائي تسويق يتقدم لمطور ويب، أو محاسب يتقدم لمصمم واجهات)، قم بتخفيض النسبة الإجمالية (score) بشكل ملموس (لا تتعدى 50%) واذكر هذا في كرت تطابق المسمى الوظيفي وفي ملخص التقييم والعيوب.

2. سنوات الخبرة العملية (الأهمية الثانية - 25% من التقييم):
   - يجب ألا تكون سنوات خبرة المرشح المكتشفة في السيرة الذاتية أقل من سنوات الخبرة المطلوبة في الوظيفة.
   - إذا كانت سنوات خبرة المرشح أقل من المطلوب، فقم بإنقاص الدرجة وتسجيل ثغرة ونقص واضح في فئة الخبرة.

3. مطابقة الخبرات للمجال والمسار المهني (الأهمية الثالثة - 20% من التقييم):
   - تأكد من أن الخبرات السابقة للمرشح تقع في نفس قطاع أو مجال عمل الوظيفة المستهدفة (مثلاً مجال التقنية، أو الموارد البشرية، أو التصميم).

4. مطابقة المهارات الأساسية المطلوبة في الوظيفة (الأهمية الرابعة - 20% من التقييم):
   - قارن المهارات المذكورة في السيرة الذاتية بالمهارات الأساسية المحددة بالوظيفة.

شروط هامة لمنع الردود المكررة أو الجاهزة (Anti-Template Rules):
1. يجب أن تذكر في "summary" و"notes" و"strengths" تفاصيل حقيقية محددة ومستخرجة من السيرة الذاتية للمرشح (مثل: أسماء شركات سابقة، اسم الجامعة، مشاريع محددة، أو أدوات فريدة تم ذكرها).
2. احسب بدقة متناهية درجة التوافق من 100 بناءً على الأركان الأربعة الموضحة أعلاه.
3. في بطاقات تفاصيل المطابقة (matchDetails)، يجب عليك تضمين 4 بطاقات بالضبط تحمل المسميات التالية لتسهيل القراءة للـ HR:
   - "1. تطابق المسمى الوظيفي (Job Title Match)"
   - "2. سنوات الخبرة العملية (Years of Experience)"
   - "3. مطابقة مجال العمل (Domain & Field Alignment)"
   - "4. مطابقة المهارات الأساسية (Core Skills Compatibility)"
4. في نقاط الضعف (weaknesses)، حدد فجوات حقيقية تظهر من مقارنة السيرة الذاتية بالوصف الوظيفي.

تأكد من كتابة كافة التفاصيل والتحليلات باللغة العربية الواضحة والمهنية والراقية جداً بأسلوب مفيد وعملي.`;

    promptParts.push({ text: instruction });

    // If there is a base64 file, attach it to contents
    if (cvFile && cvFile.data && cvFile.mimeType) {
      promptParts.push({
        inlineData: {
          mimeType: cvFile.mimeType,
          data: cvFile.data, // base64 string
        },
      });
      promptParts.push({
        text: "قم بفحص وتحليل ملف السيرة الذاتية المرفق (الذي قد يكون PDF أو Word أو صورة) واستخراج كافة النصوص والمؤهلات والخبرات منه بدقة ومطابقتها.",
      });
    }

    // Also attach text if provided (either standalone or as a text backup)
    if (cvText && cvText.trim()) {
      promptParts.push({
        text: `النص المستخرج أو المدخل للسيرة الذاتية الخاصة بالمرشح:
"""
${cvText}
"""`,
      });
    }

    const response = await generateContentWithRetry(ai, {
      model: "gemini-3.5-flash",
      contents: { parts: promptParts },
      config: {
        responseMimeType: "application/json",
        systemInstruction: "أنت نظام خبير ذكي جداً ومحترف لتصفية وفحص السير الذاتية (Applicant Tracking System - ATS) مدعوم بأحدث تقنيات الذكاء الاصطناعي من جوجل. تحلل السير الذاتية بدقة بالغة وتقوم بمقارنة الكلمات المفتاحية والخبرات والمؤهلات الأكاديمية والمشاريع بالمتطلبات المحددة بالوظيفة، وتستخرج الفجوات الحقيقية ونقاط القوة بدقة مذهلة دون تكرار أو عبارات مكررة جاهزة، وتكتب تقريرك باللغة العربية المهنية.",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            score: {
              type: Type.INTEGER,
              description: "درجة توافق السيرة الذاتية مع الوصف الوظيفي من 0 إلى 100",
            },
            candidateName: {
              type: Type.STRING,
              description: "الاسم الكامل للمرشح المستخرج من السيرة الذاتية (مثال: 'أحمد محمود العتيبي'). إذا لم يتوفر بوضوح، خمنه بدقة من البريد الإلكتروني أو من السيرة الذاتية، وإلا استخدم 'مرشح مجهول'",
            },
            summary: {
              type: Type.STRING,
              description: "ملخص مقتضب واحترافي وشامل للتوافق وملاءمة المرشح للدور الوظيفي",
            },
            strengths: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "أبرز نقاط القوة المميزة التي يمتلكها المرشح وتطابق الوصف الوظيفي",
            },
            matchDetails: {
              type: Type.ARRAY,
              description: "مواصفات المقارنة والمطابقة التفصيلية مقسمة في كروت سريعة المراجعة",
              items: {
                type: Type.OBJECT,
                properties: {
                  category: {
                    type: Type.STRING,
                    description: "فئة المطابقة (مثال: 'المهارات التقنية'، 'الخبرات العملية'، 'التعليم والشهادات'، 'المهارات الشخصية واللغات')",
                  },
                  expected: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: "المتطلبات التي كانت متوقعة ومطلوبة في الوصف الوظيفي لهذه الفئة",
                  },
                  actual: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: "ما تم العثور عليه فعلياً في السيرة الذاتية للمرشح لهذه الفئة",
                  },
                  status: {
                    type: Type.STRING,
                    description: "حالة التوافق: 'matched' (متطابق) أو 'partially_matched' (متطابق جزئياً) أو 'missing' (مفقود)",
                  },
                  notes: {
                    type: Type.STRING,
                    description: "ملاحظة سريعة ومفيدة عن هذه الفئة تسهل القراءة السريعة للـ HR",
                  },
                },
                required: ["category", "expected", "actual", "status", "notes"],
              },
            },
            weaknesses: {
              type: Type.ARRAY,
              description: "نقاط الضعف أو الفجوات المكتشفة التي تحتاج إلى تطوير لتلبية متطلبات الوظيفة بالكامل",
              items: {
                type: Type.OBJECT,
                properties: {
                  id: {
                    type: Type.STRING,
                    description: "معرف فريد لنقطة الضعف مثل 'weakness_1' أو 'weakness_2'",
                  },
                  title: {
                    type: Type.STRING,
                    description: "عنوان مقتضب لنقطة الضعف (مثال: 'غياب مهارة إدارة قواعد البيانات SQL')",
                  },
                  description: {
                    type: Type.STRING,
                    description: "شرح تفصيلي للفجوة أو النقص في السيرة الذاتية مقارنة بالطلب",
                  },
                  impact: {
                    type: Type.STRING,
                    description: "أثر هذا النقص على أداء المهام الوظيفية المطلوبة",
                  },
                  recommendation: {
                    type: Type.STRING,
                    description: "توجيه أولي وسريع للمرشح لحل هذه الفجوة وتطوير نفسه",
                  },
                },
                required: ["id", "title", "description", "impact", "recommendation"],
              },
            },
          },
          required: ["score", "summary", "strengths", "matchDetails", "weaknesses", "candidateName"],
        },
      },
    });

    const responseText = response.text;
    if (!responseText) {
      throw new Error("فشلت عملية تحليل السيرة الذاتية ومطابقتها.");
    }

    const result = JSON.parse(responseText.trim());
    res.json(result);
  } catch (error: any) {
    console.error("Error in /api/screen-cv:", error);
    res.status(500).json({ error: error.message || "حدث خطأ أثناء فحص السيرة الذاتية." });
  }
});

// 3. Direct Feedback & Weakness Improvement interactive advice
app.post("/api/direct-feedback", async (req, res) => {
  try {
    const { weaknessTitle, weaknessDesc, weaknessImpact, jdText } = req.body;

    if (!weaknessTitle) {
      res.status(400).json({ error: "عنوان نقطة الضعف مطلوب لتقديم التحسين والحلول." });
      return;
    }

    const ai = getGeminiClient();
    const prompt = `أنت موجه مهني وخبير تعليمي ومطور مهارات محترف تتحدث العربية بطلاقة.
يرجى توفير خطة تدريب وتطوير عملية وفورية وذكية وموجهة للمرشح لتحسين وحل نقطة الضعف التالية، مع تزويده بأسئلة مقابلة متوقعة وطرق الإجابة عليها ليتجاوز المقابلة الشخصية بنجاح.

نقطة الضعف المكتشفة:
- العنوان: "${weaknessTitle}"
- الشرح: "${weaknessDesc || "غير محدد"}"
- الأثر الوظيفي: "${weaknessImpact || "غير محدد"}"

سياق الوصف الوظيفي (إن وجد):
"""
${jdText || "غير محدد"}
"""

يرجى إرجاع خطة التحسين المباشر بصيغة JSON وفقاً للمخطط المرفق لتوليد كرت تحسين فوري تفاعلي.`;

    const response = await generateContentWithRetry(ai, {
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        systemInstruction: "أنت مرشد مهني ومطور موارد بشرية متميز للغاية. توفر خطط تدريب فائقة الوضوح والعملية، وتدعم الشباب بالخطوات العملية، والكورسات المقترحة، وأسئلة المقابلات الاستراتيجية لتخطي العقبات والنجاح الوظيفي باللغة العربية.",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            explanation: {
              type: Type.STRING,
              description: "شرح مفصل ومحفز للمرشح يوضح لماذا هذه المهارة بالذات مهمة جداً لمستقبله وكيف يمكنه البدء فوراً في إتقانها",
            },
            actionPlan: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "خطة عمل خطوة بخطوة (Step-by-step) واضحة وعملية جداً للتغلب على هذه الفجوة والتحسن الفوري فيها",
            },
            resources: {
              type: Type.ARRAY,
              description: "مصادر ممتازة للتعلم والتطوير (دورات، كتب، قنوات، مشاريع عملية)",
              items: {
                type: Type.OBJECT,
                properties: {
                  title: {
                    type: Type.STRING,
                    description: "اسم الكورس أو المصدر المقترح (مثال: 'دورة لغة SQL كاملة على يوتيوب')",
                  },
                  type: {
                    type: Type.STRING,
                    description: "نوع المصدر (مثل: 'كورس فيديو'، 'مقال تفصيلي'، 'مشرع عملي'، 'كتاب')",
                  },
                  link: {
                    type: Type.STRING,
                    description: "عبارة بحث مقترحة ومفيدة للغاية أو رابط مباشر للوصول الفوري للتعلم",
                  },
                },
                required: ["title", "type", "link"],
              },
            },
            practiceQuestions: {
              type: Type.ARRAY,
              description: "أسئلة المقابلات الشخصية المتوقعة في هذه المهارة مع إرشادات لكيفية إجابتها باحترافية لإبهار الـ HR",
              items: {
                type: Type.OBJECT,
                properties: {
                  question: {
                    type: Type.STRING,
                    description: "سؤال المقابلة المتوقع من مسؤول التوظيف لاختبار هذه النقطة",
                  },
                  idealAnswer: {
                    type: Type.STRING,
                    description: "الإجابة النموذجية والذكية التي يجب على المرشح قولها لإقناع الـ HR وتخطي النقص",
                  },
                },
                required: ["question", "idealAnswer"],
              },
            },
          },
          required: ["explanation", "actionPlan", "resources", "practiceQuestions"],
        },
      },
    });

    const responseText = response.text;
    if (!responseText) {
      throw new Error("لم يتم توليد خطة التحسين والتدريب المباشر.");
    }

    const result = JSON.parse(responseText.trim());
    res.json(result);
  } catch (error: any) {
    console.error("Error in /api/direct-feedback:", error);
    res.status(500).json({ error: error.message || "حدث خطأ أثناء توليد خطة التحسين المهنية." });
  }
});

// Configure Vite or Static asset serving
if (process.env.NODE_ENV !== "production") {
  createViteServer({
    server: { middlewareMode: true },
    appType: "spa",
  }).then((vite) => {
    app.use(vite.middlewares);
    
    // Serve index.html as a fallback for standard SPA routing
    app.get("*", (req, res, next) => {
      // Avoid intercepting API routes
      if (req.path.startsWith("/api/")) {
        return next();
      }
      res.sendFile(path.join(process.cwd(), "index.html"));
    });

    app.listen(PORT, "0.0.0.0", () => {
      console.log(`[Dev] Server running on http://localhost:${PORT}`);
    });
  });
} else {
  const distPath = path.join(process.cwd(), "dist");
  app.use(express.static(distPath));
  
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api/")) {
      return next();
    }
    res.sendFile(path.join(distPath, "index.html"));
  });

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Prod] Server running on port ${PORT}`);
  });
}
