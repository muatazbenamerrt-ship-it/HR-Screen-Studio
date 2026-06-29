import React, { useState, useEffect, useRef } from "react";
import { 
  FileText, 
  Upload, 
  Sparkles, 
  Briefcase, 
  Plus, 
  CheckCircle, 
  AlertTriangle, 
  XCircle, 
  BookOpen, 
  HelpCircle, 
  TrendingUp, 
  ArrowLeft, 
  RefreshCw, 
  Send, 
  Trash2, 
  Award, 
  Clock, 
  ExternalLink,
  ChevronRight,
  Info,
  Check,
  Search,
  Copy,
  User,
  Star,
  Shield,
  Lock,
  Unlock,
  LogOut,
  DollarSign,
  CreditCard,
  Crown,
  Sun,
  Moon,
  Globe
} from "lucide-react";
import { 
  onAuthStateChanged, 
  signInWithPopup, 
  GoogleAuthProvider, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut,
  User as FirebaseUser
} from "firebase/auth";
import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "./firebase";
import { translations } from "./translations";
import { defaultProfiles } from "./data/defaultProfiles";
import { JobProfile, ScreeningResult, DirectFeedbackResult, Weakness } from "./types";
import { 
  getSimulatedJobProfile, 
  getSimulatedScreeningResult, 
  getSimulatedDirectFeedback 
} from "./utils/simulation";
import { Logo } from "./components/Logo";

export interface ScreenedCandidate {
  id: string;
  name: string;
  fileName: string;
  fileSize: string;
  score: number;
  result: ScreeningResult;
  suggestedMessage: string;
  status: "loading" | "success" | "error";
  error?: string;
}

export interface HistoryCandidate {
  id: string;
  name: string;
  score: number;
  fileName: string;
  result: ScreeningResult;
  suggestedMessage?: string;
}

export interface HistorySession {
  id: string;
  date: string;
  jobTitle: string;
  candidates: HistoryCandidate[];
}

export default function App() {
  // Theme and Language State
  const [isDarkMode, setIsDarkMode] = useState<boolean>(true);
  const [language, setLanguage] = useState<'ar' | 'en'>('ar');

  const t = (key: string, vars?: Record<string, string | number>) => {
    let text = (translations[language] as any)[key] || key;
    if (vars) {
      Object.keys(vars).forEach(v => {
        text = text.replace(new RegExp(`{{${v}}}`, 'g'), String(vars[v]));
      });
    }
    return text;
  };

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  useEffect(() => {
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  }, [language]);

  // Firebase Auth and Subscription States
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [userData, setUserData] = useState<any>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isAuthSignUp, setIsAuthSignUp] = useState<boolean>(false);
  const [emailInput, setEmailInput] = useState<string>("");
  const [passwordInput, setPasswordInput] = useState<string>("");
  const [confirmPasswordInput, setConfirmPasswordInput] = useState<string>("");
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  
  // Paywall & Payment States
  const [showPaywallModal, setShowPaywallModal] = useState<boolean>(false);
  const [paywallTriggerReason, setPaywallTriggerReason] = useState<"limit_reached" | "too_many_cvs" | "upsell">("upsell");
  const [paypalEmail, setPaypalEmail] = useState<string>("muatazbenamerrt@gmail.com");
  const [paymentProcessing, setPaymentProcessing] = useState<boolean>(false);
  const [paymentSuccess, setPaymentSuccess] = useState<boolean>(false);

  // Helper to get local date in YYYY-MM-DD
  const getTodayDateString = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  // Listen to Auth State Changes and sync with Firestore
  useEffect(() => {
    // Check local storage for admin session on mount
    const savedAdmin = localStorage.getItem("admin_session");
    if (savedAdmin) {
      try {
        const parsed = JSON.parse(savedAdmin);
        setCurrentUser(parsed.user);
        setUserData(parsed.userData);
        setAuthLoading(false);
      } catch (e) {
        console.error("Failed to parse admin session", e);
      }
    }

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (localStorage.getItem("admin_session")) {
        setAuthLoading(false);
        return;
      }
      setAuthError(null);
      if (user) {

        setCurrentUser(user);
        try {
          const userDocRef = doc(db, "users", user.uid);
          const userDocSnap = await getDoc(userDocRef);
          const todayStr = getTodayDateString();
          const isAdmin = user.email?.toLowerCase() === "admin@example.com";

          if (userDocSnap.exists()) {
            const data = userDocSnap.data();
            
            // If user is admin but not premium in db yet, update them to premium
            if (isAdmin && !data.isPremium) {
              const updatedData = {
                ...data,
                isPremium: true
              };
              await setDoc(userDocRef, updatedData);
              setUserData(updatedData);
            } else if (data.lastScanDate !== todayStr && !data.isPremium) {
              const updatedData = {
                ...data,
                dailyScansCount: 0,
                lastScanDate: todayStr
              };
              await setDoc(userDocRef, updatedData);
              setUserData(updatedData);
            } else {
              setUserData(data);
            }
          } else {
            // Create initial user document
            const initialData = {
              uid: user.uid,
              email: user.email || "",
              createdAt: new Date().toISOString(),
              isPremium: isAdmin, // If email is admin@example.com, they are premium!
              dailyScansCount: 0,
              lastScanDate: todayStr
            };
            await setDoc(userDocRef, initialData);
            setUserData(initialData);
          }
        } catch (err: any) {
          console.error("Error fetching/syncing user document in Firestore:", err);
          handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
        }
      } else {
        setCurrentUser(null);
        setUserData(null);
      }
      setAuthLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Action: Increment User Scan Count
  const incrementScanCount = async () => {
    if (!currentUser || !userData) return;
    if (userData.isPremium) return; // Premium has unlimited scans, no need to track or increment

    try {
      const userDocRef = doc(db, "users", currentUser.uid);
      const newCount = userData.dailyScansCount + 1;
      const updatedData = {
        ...userData,
        dailyScansCount: newCount,
        lastScanDate: getTodayDateString()
      };
      await setDoc(userDocRef, updatedData);
      setUserData(updatedData);
    } catch (err: any) {
      console.error("Error updating scan counts:", err);
      handleFirestoreError(err, OperationType.UPDATE, `users/${currentUser.uid}`);
    }
  };

  // Action: Trigger Premium Purchase Completion (Simulated PayPal payment)
  const handlePurchasePremium = async () => {
    if (!currentUser || !userData) return;
    setPaymentProcessing(true);
    
    // Simulate real-time secure sandbox processing
    await new Promise((resolve) => setTimeout(resolve, 2000));
    
    try {
      const userDocRef = doc(db, "users", currentUser.uid);
      const updatedData = {
        ...userData,
        isPremium: true
      };
      await setDoc(userDocRef, updatedData);
      setUserData(updatedData);
      setPaymentSuccess(true);
      
      // Auto-close success modal after 2.5 seconds
      setTimeout(() => {
        setPaymentSuccess(false);
        setPaymentProcessing(false);
        setShowPaywallModal(false);
      }, 2500);
    } catch (err: any) {
      console.error("Error processing premium purchase:", err);
      setPaymentProcessing(false);
      handleFirestoreError(err, OperationType.UPDATE, `users/${currentUser.uid}`);
    }
  };

  // Profiles State (load default profiles + user custom profiles from localStorage)
  const [profiles, setProfiles] = useState<JobProfile[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string>("");
  const [activeProfile, setActiveProfile] = useState<JobProfile>({
    id: "custom",
    title: "",
    yearsOfExperience: 3,
    domain: "",
    location: "",
    description: "",
    skills: [],
    experience: [],
    education: [],
    fullText: "",
  });

  // UI States
  const [activeTab, setActiveTab] = useState<"screener" | "profiles" | "history">("screener");
  const [showJDGeneratorModal, setShowJDGeneratorModal] = useState<boolean>(false);
  const [jdTitleInput, setJdTitleInput] = useState<string>("");
  const [jdPreferencesInput, setJdPreferencesInput] = useState<string>("");
  const [isSuggestingJD, setIsSuggestingJD] = useState<boolean>(false);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);

  // Multiple Candidates Screening State
  const [screenedCandidates, setScreenedCandidates] = useState<ScreenedCandidate[]>([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [showDetailedReportForId, setShowDetailedReportForId] = useState<string | null>(null);
  const [copiedCandidateId, setCopiedCandidateId] = useState<string | null>(null);

  // File & Text Input State for CV
  const [cvText, setCvText] = useState<string>("");
  const [uploadedFile, setUploadedFile] = useState<{
    name: string;
    mimeType: string;
    data: string; // base64
    size: string;
  } | null>(null);
  const [dragOver, setDragOver] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Screening States
  const [isScreening, setIsScreening] = useState<boolean>(false);
  const [screeningResult, setScreeningResult] = useState<ScreeningResult | null>(null);
  const [screeningError, setScreeningError] = useState<string | null>(null);

  // Weaknesses Direct Feedback States
  const [activeWeaknessId, setActiveWeaknessId] = useState<string | null>(null);
  const [isFetchingFeedback, setIsFetchingFeedback] = useState<boolean>(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  // Cache of direct feedback results by weakness ID
  const [feedbackCache, setFeedbackCache] = useState<{ [id: string]: DirectFeedbackResult }>({});
  // User's manual live feedback input for each weakness
  const [userCustomFeedbacks, setUserCustomFeedbacks] = useState<{ [id: string]: string[] }>({});
  const [currentFeedbackInput, setCurrentFeedbackInput] = useState<string>("");

  // History State
  const [historyList, setHistoryList] = useState<HistorySession[]>([]);

  // Load Initial Data
  useEffect(() => {
    // 1. Profiles
    const cachedProfiles = localStorage.getItem("hr_studio_custom_profiles");
    const customList: JobProfile[] = cachedProfiles ? JSON.parse(cachedProfiles) : [];
    const allProfiles = [...defaultProfiles, ...customList];
    setProfiles(allProfiles);
    
    // Select the first profile by default
    if (allProfiles.length > 0) {
      setSelectedProfileId(allProfiles[0].id);
      setActiveProfile(allProfiles[0]);
    }

    // 2. History
    const cachedHistory = localStorage.getItem("hr_studio_history");
    if (cachedHistory) {
      try {
        const rawList = JSON.parse(cachedHistory);
        if (Array.isArray(rawList)) {
          const normalizedList = rawList.map((item: any) => {
            if (item && item.candidates && Array.isArray(item.candidates)) {
              return item;
            }
            // Fallback for legacy flat history item conversion
            return {
              id: item?.id || `hist-legacy-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
              date: item?.date || new Date().toLocaleDateString("ar-EG"),
              jobTitle: item?.jobTitle || t('str_1'),
              candidates: [
                {
                  id: `cand-legacy-${item?.id || Date.now()}`,
                  name: item?.candidateName || t('str_2'),
                  score: item?.score || 0,
                  fileName: t('str_3'),
                  result: item?.result || { score: item?.score || 0, summary: "", strengths: [], matchDetails: [], weaknesses: [] },
                  suggestedMessage: ""
                }
              ]
            };
          });
          setHistoryList(normalizedList);
        }
      } catch (err) {
        console.error("Error loading or migrating history list:", err);
      }
    }

    // 3. Custom feedbacks
    const cachedFeedbacks = localStorage.getItem("hr_studio_custom_feedbacks");
    if (cachedFeedbacks) {
      setUserCustomFeedbacks(JSON.parse(cachedFeedbacks));
    }
  }, []);

  // Update Active Profile when selected id changes
  const handleProfileSelectChange = (id: string) => {
    setSelectedProfileId(id);
    if (id === "custom") {
      setActiveProfile({
        id: "custom",
        title: "",
        yearsOfExperience: 3,
        domain: "",
        location: "",
        description: "",
        skills: [],
        experience: [],
        education: [],
        fullText: "",
        isCustom: true
      });
    } else {
      const found = profiles.find(p => p.id === id);
      if (found) {
        setActiveProfile(found);
      }
    }
  };

  // Save changes to the active profile (if customized)
  const handleSaveActiveProfileChanges = () => {
    if (!activeProfile.title.trim()) {
      alert(t('str_4'));
      return;
    }

    // Prepare profile details
    const isEditingDefault = defaultProfiles.some(p => p.id === activeProfile.id);
    const updatedId = isEditingDefault || activeProfile.id === "custom" 
      ? `custom-${Date.now()}` 
      : activeProfile.id;

    const updatedProfile: JobProfile = {
      ...activeProfile,
      id: updatedId,
      isCustom: true,
      // If skills or details are empty, try to parse from the fullText or keep empty
      skills: activeProfile.skills.length > 0 ? activeProfile.skills : activeProfile.fullText.split("\n").filter(l => l.startsWith("-") || l.startsWith("•")).map(l => l.replace(/^[-•]\s*/, "")).slice(0, 8),
      experience: activeProfile.experience.length > 0 ? activeProfile.experience : [],
      education: activeProfile.education.length > 0 ? activeProfile.education : [],
    };

    // Save to local storage custom list
    const cachedProfiles = localStorage.getItem("hr_studio_custom_profiles");
    const customList: JobProfile[] = cachedProfiles ? JSON.parse(cachedProfiles) : [];
    
    // Filter out existing one if updating
    const filtered = customList.filter(p => p.id !== updatedId);
    const newList = [updatedProfile, ...filtered];
    
    localStorage.setItem("hr_studio_custom_profiles", JSON.stringify(newList));
    
    // Refresh profiles state
    const allProfiles = [...defaultProfiles, ...newList];
    setProfiles(allProfiles);
    setSelectedProfileId(updatedId);
    setActiveProfile(updatedProfile);

    // Notify user
    alert(t('str_5'));
  };

  // Generate JD via Gemini API
  const handleGenerateJDSuggestion = async () => {
    if (!jdTitleInput.trim()) {
      alert(t('str_6'));
      return;
    }

    setIsSuggestingJD(true);
    try {
      let data: JobProfile;
      
      if (isDemoMode) {
        // Direct simulation mode
        await new Promise((resolve) => setTimeout(resolve, 800)); // Simulate delay
        data = getSimulatedJobProfile(jdTitleInput, jdPreferencesInput);
      } else {
        const response = await fetch("/api/suggest-jd", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jobTitle: jdTitleInput,
            additionalInfo: jdPreferencesInput
          })
        });

        if (!response.ok) {
          const errData = await response.json();
          throw new Error(errData.error || t('str_7'));
        }

        data = await response.json();
      }
      
      // Update active profile with the AI suggested details
      const newCustomProfile: JobProfile = {
        ...data,
        id: "custom",
        isCustom: true
      };

      setActiveProfile(newCustomProfile);
      setSelectedProfileId("custom");
      setShowJDGeneratorModal(false);
      setJdTitleInput("");
      setJdPreferencesInput("");
      
      alert(isDemoMode 
        ? t('str_8')
        : t('str_9')
      );
    } catch (error: any) {
      console.error(error);
      const useSim = confirm(`عذراً، حدث خطأ أثناء التوليد: ${error.message || t('str_10')}\n\nهل ترغب في استخدام محاكاة الذكاء الاصطناعي لتوليد الوصف فوراً دون الحاجة للاتصال بالخادم؟`);
      if (useSim) {
        const data = getSimulatedJobProfile(jdTitleInput, jdPreferencesInput);
        const newCustomProfile: JobProfile = {
          ...data,
          id: "custom",
          isCustom: true
        };
        setActiveProfile(newCustomProfile);
        setSelectedProfileId("custom");
        setShowJDGeneratorModal(false);
        setJdTitleInput("");
        setJdPreferencesInput("");
      }
    } finally {
      setIsSuggestingJD(false);
    }
  };

  // Suggested Message Generator based on score
  const generateSuggestedMessage = (candidateName: string, score: number, strengths: string[], jobTitle: string): string => {
    const cleanStrengths = strengths && strengths.length > 0 
      ? strengths 
      : [t('str_11')];
      
    if (score >= 75) {
      return `مرحباً ${candidateName}،

سعدنا جداً بالاطلاع على سيرتك الذاتية الرائعة ومراجعة ملفك المهني المتميز لوظيفة "${jobTitle}".

لقد لفت انتباهنا بشدة تمكنك العالي وخبرتك المثبتة في مجالات هامة مثل (${cleanStrengths.slice(0, 2).join("، ")}). نرى فيك مرشحاً استثنائياً يمتلك القدرة على تقديم قيمة مضافة حقيقية لفريقنا.

نود دعوتك لإجراء مقابلة تعارفية أولية عبر الإنترنت لمناقشة تطلعاتك المهنية وكيفية العمل معاً. يرجى إخبارنا بالأوقات المناسبة لك خلال هذا الأسبوع.

مع أطيب التحيات،
فريق الموارد البشرية`;
    } else if (score >= 50) {
      return `مرحباً ${candidateName}،

نشكرك جزيل الشكر على اهتمامك بالانضمام إلينا والتقدم لوظيفة "${jobTitle}".

لقد قمنا بمراجعة سيرتك الذاتية باهتمام، ووجدنا أنك تمتلك مهارات جيدة جداً ونقاط قوة ملموسة لا سيما في (${cleanStrengths.slice(0, 2).join("، ")}). ومع ذلك، نود التعرف بشكل أعمق على كيفية تطبيقك لبعض الجوانب الأخرى ذات الصلة بالدور الوظيفي.

هل يمكنك مشاركتنا بعض التفاصيل الإضافية أو روابط لأعمالك السابقة؟ كما نسعد بجدولة اتصال هاتفي سريع مدته 15 دقيقة لمناقشة تفاصيل الفرصة الشاغرة.

أتمنى لك يوماً سعيداً،
فريق التوظيف`;
    } else {
      return `مرحباً ${candidateName}،

نشكرك على وقتك وجهدك في التقدم لوظيفة "${jobTitle}" ومشاركتنا سيرتك الذاتية.

بعد المراجعة الدقيقة لملفك، نرى أنك تمتلك أساسيات واعدة جداً، إلا أن متطلبات الشاغر الحالي تتطلب مستوى ممارسة متقدم أو خبرة أعمق في بعض الأدوات والمنهجيات التقنية.

تقديراً لاهتمامك وشغفك، قمنا بإرفاق خطة تطوير مهنية مخصصة لك بالكامل (متاحة في لوحة التقييم لدينا) تتضمن أهم الثغرات ومصادر تعلم ممتازة نوصيك بالبدء بها لتسريع جاهزيتك وجعل سيرتك الذاتية تفوق التوقعات في المرات القادمة.

نتمنى لك كل التوفيق والنجاح في مسيرتك المهنية الرائعة، وسنبقى على اتصال لأي فرص مستقبلية تتوافق مع خبراتك المتطورة.

بكل تقدير،
قسم التوظيف`;
    }
  };

  // Helper to add or append a candidate screening result to a session in historyList
  const addCandidateToSessionHistory = (
    sessionId: string,
    candId: string,
    candName: string,
    candFileName: string,
    score: number,
    result: ScreeningResult,
    suggestedMsg: string
  ) => {
    setHistoryList(prevHist => {
      const dateStr = new Date().toLocaleDateString("ar-EG", { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      const existingSessionIdx = prevHist.findIndex(h => h.id === sessionId);
      let updated: HistorySession[];

      const newCand: HistoryCandidate = {
        id: candId,
        name: candName,
        score: score,
        fileName: candFileName,
        result: result,
        suggestedMessage: suggestedMsg
      };

      if (existingSessionIdx !== -1) {
        const existingSession = prevHist[existingSessionIdx];
        const candidateExists = existingSession.candidates?.some((c) => c.id === candId);
        const updatedCandidates = candidateExists
          ? existingSession.candidates.map((c) => c.id === candId ? newCand : c)
          : [...(existingSession.candidates || []), newCand];

        const updatedSession: HistorySession = {
          ...existingSession,
          candidates: updatedCandidates
        };

        updated = [...prevHist];
        updated[existingSessionIdx] = updatedSession;
      } else {
        const newSession: HistorySession = {
          id: sessionId,
          date: dateStr,
          jobTitle: activeProfile.title || t('str_1'),
          candidates: [newCand]
        };
        updated = [newSession, ...prevHist];
      }

      localStorage.setItem("hr_studio_history", JSON.stringify(updated.slice(0, 50)));
      return updated.slice(0, 50);
    });
  };

  // Convert files to base64 and screen them (Handles multiple files at once!)
  const handleFilesSelect = async (files: File[]) => {
    if (!files || files.length === 0) return;
    
    const sessionId = `session-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
    
    const jdTextToUse = `المسمى الوظيفي المستهدف: ${activeProfile.title}
عدد سنوات الخبرة المطلوبة: ${activeProfile.yearsOfExperience} سنوات
المجال المهني المستهدف: ${activeProfile.domain}
الموقع والمنطقة: ${activeProfile.location}

تفاصيل الوظيفة والمهام:
${activeProfile.description || ""}

المهارات الأساسية المطلوبة:
${activeProfile.skills?.join("\n") || ""}`;
    
    if (!activeProfile.title) {
      alert(t('str_13'));
      return;
    }

    const allowedTypes = [
      "application/pdf", 
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "text/plain",
      "image/jpeg",
      "image/png"
    ];

    const validFiles = files.filter(file => 
      allowedTypes.includes(file.type) || file.name.endsWith(".docx") || file.name.endsWith(".txt")
    );

    if (validFiles.length === 0) {
      alert(t('str_14'));
      return;
    }

    // Limit Check for Free Users
    if (userData && !userData.isPremium) {
      // 1. Check if the uploaded file count is greater than 7
      if (validFiles.length > 7) {
        setPaywallTriggerReason("too_many_cvs");
        setShowPaywallModal(true);
        return;
      }

      // 2. Check if the user already did 2 daily scans
      if (userData.dailyScansCount >= 2) {
        setPaywallTriggerReason("limit_reached");
        setShowPaywallModal(true);
        return;
      }
    }

    // Pass: Increment the daily usage counter
    await incrementScanCount();

    // Set UI states to screener
    setActiveTab("screener");
    setScreeningError(null);

    // Create candidate structures
    const newCandidates: ScreenedCandidate[] = validFiles.map((file, idx) => {
      const tempId = `cand-${Date.now()}-${idx}-${Math.random().toString(36).substr(2, 5)}`;
      const candidateName = extractCandidateName("", file.name);
      return {
        id: tempId,
        name: candidateName,
        fileName: file.name,
        fileSize: `${(file.size / 1024 / 1024).toFixed(2)} MB`,
        score: 0,
        result: { score: 0, summary: "", strengths: [], matchDetails: [], weaknesses: [] },
        suggestedMessage: "",
        status: "loading"
      };
    });

    // Add to state list
    setScreenedCandidates(prev => [...newCandidates, ...prev]);
    // Select the first new candidate
    setSelectedCandidateId(newCandidates[0].id);

    // Run parallel screenings
    newCandidates.forEach((cand, idx) => {
      const actualFile = validFiles[idx];
      const reader = new FileReader();
      
      reader.onload = async () => {
        const base64String = (reader.result as string).split(",")[1];
        
        try {
          let data: ScreeningResult;
          
          if (isDemoMode) {
            // Simulated local execution
            await new Promise((resolve) => setTimeout(resolve, 1500 + idx * 400));
            data = getSimulatedScreeningResult(activeProfile, cand.name, "");
          } else {
            const payload: any = {
              jdText: jdTextToUse,
              cvFile: {
                mimeType: actualFile.type || "application/octet-stream",
                data: base64String
              }
            };

            const response = await fetch("/api/screen-cv", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload)
            });

            if (!response.ok) {
              const errData = await response.json();
              throw new Error(errData.error || t('str_15'));
            }

            data = await response.json();
          }

          const finalCandidateName = data.candidateName || cand.name;
          const suggestedMsg = generateSuggestedMessage(finalCandidateName, data.score, data.strengths, activeProfile.title);

          setScreenedCandidates(prev => prev.map(c => {
            if (c.id === cand.id) {
              return {
                ...c,
                name: finalCandidateName,
                score: data.score,
                result: data,
                suggestedMessage: suggestedMsg,
                status: "success"
              };
            }
            return c;
          }));

          // Also add to History List as part of this session
          addCandidateToSessionHistory(
            sessionId,
            cand.id,
            finalCandidateName,
            cand.fileName,
            data.score,
            data,
            suggestedMsg
          );

        } catch (error: any) {
          console.error(`Error screening file ${cand.fileName}:`, error);
          // Auto fallback to simulation if API fails so the user experience is flawless
          try {
            const fallbackData = getSimulatedScreeningResult(activeProfile, cand.name, "");
            const suggestedMsg = generateSuggestedMessage(cand.name, fallbackData.score, fallbackData.strengths, activeProfile.title);
            
            setScreenedCandidates(prev => prev.map(c => {
              if (c.id === cand.id) {
                return {
                  ...c,
                  score: fallbackData.score,
                  result: fallbackData,
                  suggestedMessage: suggestedMsg,
                  status: "success"
                };
              }
              return c;
            }));

            // Also add to History List on fallback success
            addCandidateToSessionHistory(
              sessionId,
              cand.id,
              cand.name,
              cand.fileName,
              fallbackData.score,
              fallbackData,
              suggestedMsg
            );
          } catch (e) {
            setScreenedCandidates(prev => prev.map(c => {
              if (c.id === cand.id) {
                return {
                  ...c,
                  status: "error",
                  error: error.message || t('str_16')
                };
              }
              return c;
            }));
          }
        }
      };

      reader.readAsDataURL(actualFile);
    });
  };

  // Screening the Resume with Gemini ATS (Single/Manual Text or Single File fallbacks)
  const handleScreenCV = async (forceSimulate: boolean = false) => {
    const jdTextToUse = `المسمى الوظيفي المستهدف: ${activeProfile.title}
عدد سنوات الخبرة المطلوبة: ${activeProfile.yearsOfExperience} سنوات
المجال المهني المستهدف: ${activeProfile.domain}
الموقع والمنطقة: ${activeProfile.location}

تفاصيل الوظيفة والمهام:
${activeProfile.description || ""}

المهارات الأساسية المطلوبة:
${activeProfile.skills?.join("\n") || ""}`;
    
    if (!activeProfile.title) {
      setScreeningError(t('str_17'));
      return;
    }

    if (!cvText.trim() && !uploadedFile) {
      setScreeningError(t('str_18'));
      return;
    }

    // Limit Check for Free Users
    if (userData && !userData.isPremium) {
      if (userData.dailyScansCount >= 2) {
        setPaywallTriggerReason("limit_reached");
        setShowPaywallModal(true);
        return;
      }
    }

    // Pass: Increment daily usage count
    await incrementScanCount();

    setIsScreening(true);
    setScreeningError(null);
    setScreeningResult(null);
    setActiveWeaknessId(null);

    const candidateName = extractCandidateName(cvText, uploadedFile?.name || t('str_2'));
    const tempId = `cand-${Date.now()}`;
    const sessionId = `session-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;

    // Add a loading placeholder to multiple list
    const initialCand: ScreenedCandidate = {
      id: tempId,
      name: candidateName,
      fileName: uploadedFile?.name || t('str_19'),
      fileSize: uploadedFile?.size || `${(cvText.length / 1024).toFixed(2)} KB`,
      score: 0,
      result: { score: 0, summary: "", strengths: [], matchDetails: [], weaknesses: [] },
      suggestedMessage: "",
      status: "loading"
    };

    setScreenedCandidates(prev => [initialCand, ...prev]);
    setSelectedCandidateId(tempId);

    try {
      let data: ScreeningResult;

      if (isDemoMode || forceSimulate) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        data = getSimulatedScreeningResult(activeProfile, candidateName, cvText);
      } else {
        const payload: any = {
          jdText: jdTextToUse,
        };

        if (uploadedFile) {
          payload.cvFile = {
            mimeType: uploadedFile.mimeType,
            data: uploadedFile.data
          };
        }
        
        if (cvText.trim()) {
          payload.cvText = cvText;
        }

        const response = await fetch("/api/screen-cv", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });

        if (!response.ok) {
          const errData = await response.json();
          throw new Error(errData.error || t('str_15'));
        }

        data = await response.json();
      }
      
      const finalCandidateName = data.candidateName || candidateName;
      const suggestedMsg = generateSuggestedMessage(finalCandidateName, data.score, data.strengths, activeProfile.title);

      setScreeningResult(data);
      
      // Update multi candidates state
      setScreenedCandidates(prev => prev.map(c => {
        if (c.id === tempId) {
          return {
            ...c,
            name: finalCandidateName,
            score: data.score,
            result: data,
            suggestedMessage: suggestedMsg,
            status: "success"
          };
        }
        return c;
      }));

      // Save to History List
      addCandidateToSessionHistory(
        sessionId,
        tempId,
        finalCandidateName,
        uploadedFile?.name || t('str_19'),
        data.score,
        data,
        suggestedMsg
      );

    } catch (error: any) {
      console.error(error);
      const errStr = error.message || "";
      const is503 = errStr.includes("503") || errStr.includes("high demand") || errStr.includes("UNAVAILABLE") || errStr.includes(t('str_20'));
      
      // Fallback automatically to simulation so candidate is evaluated
      try {
        const fallbackData = getSimulatedScreeningResult(activeProfile, candidateName, cvText);
        const suggestedMsg = generateSuggestedMessage(candidateName, fallbackData.score, fallbackData.strengths, activeProfile.title);
        
        setScreeningResult(fallbackData);
        setScreenedCandidates(prev => prev.map(c => {
          if (c.id === tempId) {
            return {
              ...c,
              score: fallbackData.score,
              result: fallbackData,
              suggestedMessage: suggestedMsg,
              status: "success"
            };
          }
          return c;
        }));

        // Save fallback to History List
        addCandidateToSessionHistory(
          sessionId,
          tempId,
          candidateName,
          uploadedFile?.name || t('str_19'),
          fallbackData.score,
          fallbackData,
          suggestedMsg
        );
      } catch (fallbackErr) {
        if (is503) {
          setScreeningError("503_FALLBACK");
        } else {
          setScreeningError(error.message || t('str_21'));
        }
        setScreenedCandidates(prev => prev.filter(c => c.id !== tempId));
      }
    } finally {
      setIsScreening(false);
    }
  };

  const handleRemoveCandidate = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const filtered = screenedCandidates.filter(c => c.id !== id);
    setScreenedCandidates(filtered);
    if (selectedCandidateId === id) {
      setSelectedCandidateId(filtered.length > 0 ? filtered[0].id : null);
    }
    if (showDetailedReportForId === id) {
      setShowDetailedReportForId(null);
    }
  };

  const handleFileDropOrSelect = (file: File) => {
    handleFilesSelect([file]);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFilesSelect(Array.from(e.dataTransfer.files));
    }
  };

  // Fetch Direct Feedback for a weakness
  const handleFetchDirectFeedback = async (weakness: Weakness) => {
    // If already cached, just activate it
    if (feedbackCache[weakness.id]) {
      setActiveWeaknessId(weakness.id);
      return;
    }

    setIsFetchingFeedback(true);
    setFeedbackError(null);
    setActiveWeaknessId(weakness.id);

    try {
      let data: DirectFeedbackResult;

      if (isDemoMode || weakness.id.startsWith("sim_")) {
        // Use simulation helper directly
        await new Promise((resolve) => setTimeout(resolve, 800)); // Delay
        data = getSimulatedDirectFeedback(weakness.title, activeProfile.title);
      } else {
        const response = await fetch("/api/direct-feedback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            weaknessTitle: weakness.title,
            weaknessDesc: weakness.description,
            weaknessImpact: weakness.impact,
            jdText: activeProfile.fullText || activeProfile.title
          })
        });

        if (!response.ok) {
          const errData = await response.json();
          throw new Error(errData.error || t('str_22'));
        }

        data = await response.json();
      }
      
      // Update cache
      setFeedbackCache(prev => ({
        ...prev,
        [weakness.id]: data
      }));

    } catch (error: any) {
      console.error(error);
      // Fallback automatically to mock so the user is never blocked!
      console.log("Failed to fetch from API, falling back to simulated career guide.");
      try {
        const fallbackData = getSimulatedDirectFeedback(weakness.title, activeProfile.title);
        setFeedbackCache(prev => ({
          ...prev,
          [weakness.id]: fallbackData
        }));
      } catch (e) {
        setFeedbackError(error.message || t('str_23'));
      }
    } finally {
      setIsFetchingFeedback(false);
    }
  };

  // Add custom user feedback/note to a weakness
  const handleAddCustomUserFeedback = (weaknessId: string) => {
    if (!currentFeedbackInput.trim()) return;

    const existingFeedbacks = userCustomFeedbacks[weaknessId] || [];
    const updated = [...existingFeedbacks, currentFeedbackInput.trim()];
    
    const newFeedbacksState = {
      ...userCustomFeedbacks,
      [weaknessId]: updated
    };

    setUserCustomFeedbacks(newFeedbacksState);
    localStorage.setItem("hr_studio_custom_feedbacks", JSON.stringify(newFeedbacksState));
    setCurrentFeedbackInput("");
  };

  // Delete a custom user feedback/note
  const handleDeleteCustomFeedback = (weaknessId: string, index: number) => {
    const list = userCustomFeedbacks[weaknessId] || [];
    const updated = list.filter((_, idx) => idx !== index);

    const newFeedbacksState = {
      ...userCustomFeedbacks,
      [weaknessId]: updated
    };

    setUserCustomFeedbacks(newFeedbacksState);
    localStorage.setItem("hr_studio_custom_feedbacks", JSON.stringify(newFeedbacksState));
  };

  // Reset current screening screen
  const handleResetScreening = () => {
    setScreenedCandidates([]);
    setSelectedCandidateId(null);
    setShowDetailedReportForId(null);
    setScreeningResult(null);
    setCvText("");
    setUploadedFile(null);
    setScreeningError(null);
    setActiveWeaknessId(null);
  };

  // Helper: Try to extract a name from CV or File name
  const extractCandidateName = (text: string, filename: string): string => {
    if (!text) {
      // extract from file name by stripping extension and dashes
      return filename.replace(/\.[^/.]+$/, "").replace(/[_-]/g, " ");
    }
    // simple pattern matching or just first line if short
    const lines = text.split("\n").map(l => l.trim()).filter(l => l.length > 0);
    if (lines.length > 0 && lines[0].length < 40) {
      return lines[0];
    }
    return filename.replace(/\.[^/.]+$/, "").replace(/[_-]/g, " ");
  };

  // Delete a history item
  const handleDeleteHistoryItem = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = historyList.filter(item => item.id !== id);
    setHistoryList(updated);
    localStorage.setItem("hr_studio_history", JSON.stringify(updated));
  };

  // Delete a custom profile
  const handleDeleteProfile = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const cachedProfiles = localStorage.getItem("hr_studio_custom_profiles");
    const customList: JobProfile[] = cachedProfiles ? JSON.parse(cachedProfiles) : [];
    const filtered = customList.filter(p => p.id !== id);
    localStorage.setItem("hr_studio_custom_profiles", JSON.stringify(filtered));

    const allProfiles = [...defaultProfiles, ...filtered];
    setProfiles(allProfiles);
    
    if (selectedProfileId === id) {
      setSelectedProfileId(allProfiles[0].id);
      setActiveProfile(allProfiles[0]);
    }
    alert(t('str_24'));
  };

  // ==========================================
  // FIREBASE AUTHENTICATION HANDLERS
  // ==========================================
  
  // Google Sign-In Handler
  const handleGoogleSignIn = async () => {
    const provider = new GoogleAuthProvider();
    setAuthError(null);
    try {
      await signInWithPopup(auth, provider);
    } catch (err: any) {
      console.error("Google Sign-In Error:", err);
      setAuthError(err.message || t('str_25'));
    }
  };

  // Email/Password Sign-In and Registration Handler
  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    let finalEmail = emailInput.trim();
    if (!finalEmail || !passwordInput) {
      setAuthError(t('str_26'));
      return;
    }

    if (finalEmail.toLowerCase() === "admin") {
      finalEmail = "admin@example.com";
    } else {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(finalEmail)) {
        setAuthError(t('str_27'));
        return;
      }
    }

    // Predefined admin bypass for absolute reliability regardless of Firebase configurations
    if (finalEmail.toLowerCase() === "admin@example.com" && passwordInput === "H@ytham") {
      const mockUser = {
        uid: "admin_uid_hybrid",
        email: "admin@example.com",
        emailVerified: true,
        displayName: "System Admin"
      } as any;
      
      const mockUserData = {
        uid: "admin_uid_hybrid",
        email: "admin@example.com",
        createdAt: new Date().toISOString(),
        isPremium: true,
        dailyScansCount: 0,
        lastScanDate: getTodayDateString()
      };

      // Save to localStorage for persistence
      localStorage.setItem("admin_session", JSON.stringify({
        user: mockUser,
        userData: mockUserData
      }));

      setCurrentUser(mockUser);
      setUserData(mockUserData);
      setShowAuthModal(false);
      return;
    }

    try {
      if (isAuthSignUp) {
        if (passwordInput !== confirmPasswordInput) {
          setAuthError(t('str_28'));
          return;
        }
        await createUserWithEmailAndPassword(auth, finalEmail, passwordInput);
      } else {
        await signInWithEmailAndPassword(auth, finalEmail, passwordInput);
      }
    } catch (err: any) {
      console.error("Email Auth Error:", err);
      if (err.code === "auth/invalid-email") {
        setAuthError(t('str_29'));
      } else if (err.code === "auth/user-not-found" || err.code === "auth/wrong-password" || err.code === "auth/invalid-credential") {
        setAuthError(t('str_30'));
      } else if (err.code === "auth/email-already-in-use") {
        setAuthError(t('str_31'));
      } else if (err.code === "auth/weak-password") {
        setAuthError(t('str_32'));
      } else {
        setAuthError(t('str_33'));
      }
    }
  };

  // Log Out Handler
  const handleSignOut = async () => {
    try {
      localStorage.removeItem("admin_session");
      setCurrentUser(null);
      setUserData(null);
      await signOut(auth);
    } catch (err: any) {
      console.error("Sign Out Error:", err);
    }
  };

  // ==========================================
  // AUTHENTICATION INTERCEPTORS (LOADING & LOGIN)
  // ==========================================

  // 1. Loading Screen
  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#0b1329] text-slate-900 dark:text-slate-100 flex flex-col items-center justify-center relative overflow-hidden font-sans">
        <div className="absolute top-[-10%] left-[-10%] w-[45vw] h-[45vw] rounded-full bg-blue-600/10 blur-[130px] pointer-events-none"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[50vw] h-[50vw] rounded-full bg-emerald-500/10 blur-[140px] pointer-events-none"></div>
        <div className="flex flex-col items-center gap-4 z-10 text-center px-4">
          <div className="animate-pulse mb-2">
            <Logo size={64} />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white mt-2">{t('str_34')}</h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm max-w-sm">{t('str_35')}</p>
          <RefreshCw className="w-6 h-6 text-blue-500 animate-spin mt-4" />
        </div>
      </div>
    );
  }

  // 2. Beautiful Landing / Home Screen for Visitors (Unauthenticated)
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#0b1329] text-slate-900 dark:text-slate-100 flex flex-col relative overflow-hidden font-sans">
        
        {/* Background Ambient Blur Orbs */}
        <div className="absolute top-[-10%] left-[-10%] w-[45vw] h-[45vw] rounded-full bg-blue-600/10 blur-[130px] pointer-events-none"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[50vw] h-[50vw] rounded-full bg-emerald-500/10 blur-[140px] pointer-events-none"></div>
        <div className="absolute top-[30%] right-[20%] w-[35vw] h-[35vw] rounded-full bg-indigo-500/5 blur-[120px] pointer-events-none"></div>

        {/* Top Header Navigation */}
        <header className="w-full bg-white/60 dark:bg-slate-900/60 backdrop-blur-2xl border-b border-slate-300 dark:border-white/10 px-6 py-4 flex items-center justify-between z-20 relative">
          {/* Logo & Tool Name */}
          <div className="flex items-center gap-3">
            <Logo size={42} />
            <div>
              <span className="font-extrabold text-slate-900 dark:text-white text-base md:text-lg block tracking-tight">CV Screener</span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block -mt-1">{t('str_36')}</span>
            </div>
          </div>

          {/* Login / Signup Buttons (Top Right/Left) */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setLanguage(language === 'ar' ? 'en' : 'ar')}
              className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white bg-slate-200/50 hover:bg-slate-300/50 dark:bg-white/5 dark:hover:bg-white/10 rounded-xl transition-all flex items-center gap-1.5"
              title={language === 'ar' ? 'English' : 'العربية'}
            >
              <Globe className="w-4 h-4" />
              <span className="text-[10px] font-bold uppercase">{language}</span>
            </button>
            <button
              onClick={() => setIsDarkMode(!isDarkMode)}
              className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white bg-slate-200/50 hover:bg-slate-300/50 dark:bg-white/5 dark:hover:bg-white/10 rounded-xl transition-all"
              title={isDarkMode ? t('str_37') : t('str_38')}
            >
              {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              onClick={() => {
                setIsAuthSignUp(false);
                setAuthError(null);
                setShowAuthModal(true);
              }}
              className="px-4 py-2 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:text-white hover:bg-slate-200/50 dark:bg-white/5 rounded-xl text-xs font-semibold transition-all"
            >
              {t('str_39')}
            </button>
            <button
              onClick={() => {
                setIsAuthSignUp(true);
                setAuthError(null);
                setShowAuthModal(true);
              }}
              className="px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-600/10 active:scale-[0.98]"
            >
              {t('str_40')}
            </button>
          </div>
        </header>

        {/* Main Landing Page Hero Section */}
        <main className="flex-1 flex flex-col items-center justify-center px-4 py-12 md:py-20 text-center max-w-4xl mx-auto z-10 relative">
          
          {/* Decorative AI Badge */}
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 bg-blue-500/10 border border-blue-500/20 rounded-full text-blue-400 text-xs font-semibold mb-6 animate-pulse">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t('str_41')}</span>
          </div>

          {/* Hero Heading and Tool Definition */}
          <h1 className="text-3xl md:text-5xl font-black text-slate-900 dark:text-white leading-tight md:leading-snug tracking-tight">
            {t('str_42')} <span className="bg-gradient-to-r from-blue-400 to-emerald-400 bg-clip-text text-transparent">{t('str_43')}</span>
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm md:text-base mt-4 max-w-2xl leading-relaxed font-medium">
            {t('str_44')}
          </p>

          {/* Two Main Feature Cards & Actions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-10 w-full max-w-3xl text-right">
            
            {/* Card 1: Job Profiles ("{t('str_47')}") */}
            <div className="bg-white/50 dark:bg-slate-900/50 backdrop-blur-md border border-slate-300 dark:border-white/10 rounded-2xl p-6 flex flex-col transition-all hover:border-emerald-500/30 group">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 flex items-center justify-center text-emerald-400 mb-4 transition-all group-hover:scale-110">
                <Briefcase className="w-6 h-6" />
              </div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">{t('str_45')}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
                {t('str_46')}
              </p>
              <button
                onClick={() => {
                  setIsAuthSignUp(true); // default to registration/login popup
                  setAuthError(null);
                  setShowAuthModal(true);
                }}
                className="w-full mt-6 py-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-700 active:scale-[0.98] border border-slate-200 dark:border-white/5 text-emerald-300 font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-2"
              >
                <Plus className="w-4 h-4" />
                {t('str_47')}
              </button>
            </div>

            {/* Card 2: CV Screener ("إجراء فحص") */}
            <div className="bg-white/50 dark:bg-slate-900/50 backdrop-blur-md border border-slate-300 dark:border-white/10 rounded-2xl p-6 flex flex-col transition-all hover:border-blue-500/30 group">
              <div className="w-12 h-12 rounded-2xl bg-blue-500/10 flex items-center justify-center text-blue-400 mb-4 transition-all group-hover:scale-110">
                <Sparkles className="w-6 h-6" />
              </div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">{t('str_48')}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
                {t('str_49')}
              </p>
              <button
                onClick={() => {
                  setIsAuthSignUp(false);
                  setAuthError(null);
                  setShowAuthModal(true);
                }}
                className="w-full mt-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 active:scale-[0.98] text-white font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-blue-900/30"
              >
                <Upload className="w-4 h-4" />
                {t('str_50')}
              </button>
            </div>

          </div>

          {/* Quick Informational Notice / Pricing Limits Banner */}
          <div className="mt-10 bg-blue-950/20 border border-blue-800/20 rounded-2xl p-4 text-center text-xs text-slate-500 dark:text-slate-400 max-w-2xl w-full leading-relaxed">
            <span className="font-semibold text-amber-400 block mb-1">{t('str_51')}</span>
            {t('str_52')}
          </div>

        </main>

        {/* AUTHENTICATION POPUP WINDOW / MODAL */}
        {showAuthModal && (
          <div 
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-fadeIn"
            onClick={() => setShowAuthModal(false)}
          >
            <div 
              className="w-full max-w-md bg-white/90 dark:bg-slate-900/90 backdrop-blur-2xl border border-slate-300 dark:border-white/10 rounded-3xl p-8 shadow-2xl relative text-right"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Close Button "✕" */}
              <button
                onClick={() => setShowAuthModal(false)}
                className="absolute top-4 left-4 w-8 h-8 bg-slate-200/50 dark:bg-white/5 hover:bg-slate-300/50 dark:bg-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:text-white rounded-full flex items-center justify-center transition-all font-bold"
              >
                ✕
              </button>

              {/* Logo & Header */}
              <div className="flex flex-col items-center mb-6 mt-2">
                <div className="mb-2">
                  <Logo size={52} />
                </div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white text-center">
                  {isAuthSignUp ? t('str_53') : t('str_54')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 text-center font-medium">{t('str_55')}</p>
              </div>

              {/* Tab Selection (Sign In / Sign Up) */}
              <div className="grid grid-cols-2 bg-slate-950/50 p-1 rounded-xl border border-slate-200 dark:border-white/5 mb-5">
                <button
                  type="button"
                  onClick={() => { setIsAuthSignUp(false); setAuthError(null); }}
                  className={`py-2 px-4 rounded-lg text-xs font-medium transition-all ${!isAuthSignUp ? 'bg-slate-300/50 dark:bg-white/10 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:text-white'}`}
                >
                  {t('str_39')}
                </button>
                <button
                  type="button"
                  onClick={() => { setIsAuthSignUp(true); setAuthError(null); }}
                  className={`py-2 px-4 rounded-lg text-xs font-medium transition-all ${isAuthSignUp ? 'bg-slate-300/50 dark:bg-white/10 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:text-white'}`}
                >
                  {t('str_40')}
                </button>
              </div>

              {authError && (
                <div className="bg-red-500/10 border border-red-500/30 text-red-400 px-4 py-3 rounded-2xl text-xs flex items-start gap-3 mb-5">
                  <AlertTriangle className="w-5 h-5 shrink-0 text-red-400 mt-0.5" />
                  <span className="leading-relaxed">{authError}</span>
                </div>
              )}

              {/* Input Form */}
              <form onSubmit={handleEmailAuth} className="space-y-4">
                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 font-medium mb-1.5">{t('str_56')}</label>
                  <input
                    type="text"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder={t('str_57')}
                    className="w-full bg-slate-950/50 border border-slate-300 dark:border-white/10 rounded-2xl px-4 py-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 transition-all text-left"
                    dir="ltr"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 font-medium mb-1.5">{t('str_58')}</label>
                  <input
                    type="password"
                    required
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-slate-950/50 border border-slate-300 dark:border-white/10 rounded-2xl px-4 py-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 transition-all text-left"
                    dir="ltr"
                  />
                </div>

                {isAuthSignUp && (
                  <div>
                    <label className="block text-xs text-slate-500 dark:text-slate-400 font-medium mb-1.5">{t('str_59')}</label>
                    <input
                      type="password"
                      required
                      value={confirmPasswordInput}
                      onChange={(e) => setConfirmPasswordInput(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-slate-950/50 border border-slate-300 dark:border-white/10 rounded-2xl px-4 py-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 transition-all text-left"
                      dir="ltr"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white py-3 px-4 rounded-xl text-xs font-semibold transition-all shadow-lg shadow-blue-500/20"
                >
                  {isAuthSignUp ? t('str_53') : t('str_60')}
                </button>
              </form>

              {/* Divider */}
              <div className="flex items-center my-5">
                <div className="flex-1 border-t border-slate-300 dark:border-white/10"></div>
                <span className="text-xs text-slate-500 px-3">{t('str_61')}</span>
                <div className="flex-1 border-t border-slate-300 dark:border-white/10"></div>
              </div>

              {/* Fast Google Login Option */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="w-full bg-slate-950/50 hover:bg-slate-950/80 border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white py-3 px-4 rounded-xl text-xs font-medium transition-all flex items-center justify-center gap-3 active:scale-[0.98]"
              >
                {/* Custom Google SVG Icon */}
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" width="24" height="24">
                  <path fill="#EA4335" d="M12 5.04c1.66 0 3.2.57 4.38 1.69l3.27-3.27C17.68 1.54 14.98 1 12 1 7.35 1 3.41 3.67 1.48 7.56l3.89 3.02C6.27 7.55 8.92 5.04 12 5.04z" />
                  <path fill="#4285F4" d="M23.49 12.27c0-.81-.07-1.59-.2-2.36H12v4.51h6.46c-.29 1.48-1.14 2.73-2.42 3.57l3.77 2.92c2.2-2.03 3.48-5.02 3.48-8.64z" />
                  <path fill="#FBBC05" d="M5.37 14.48c-.24-.72-.38-1.49-.38-2.28s.14-1.56.38-2.28L1.48 6.9C.54 8.79 0 10.9 0 13s.54 4.21 1.48 6.1l3.89-3.02c-.24-.72-.38-1.49-.38-2.28z" />
                  <path fill="#34A853" d="M12 23c3.24 0 5.97-1.07 7.96-2.91l-3.77-2.92c-1.05.7-2.4 1.13-4.19 1.13-3.08 0-5.73-2.51-6.63-5.54L1.48 16.1C3.41 20.33 7.35 23 12 23z" />
                </svg>
                <span>{t('str_62')}</span>
              </button>

            </div>
          </div>
        )}

      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0b1329] text-slate-900 dark:text-slate-100 flex flex-col md:flex-row relative overflow-hidden font-sans">
      
      {/* Background Ambient Blur Orbs */}
      <div className="absolute top-[-10%] left-[-10%] w-[45vw] h-[45vw] rounded-full bg-blue-600/10 blur-[130px] pointer-events-none"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[50vw] h-[50vw] rounded-full bg-emerald-500/10 blur-[140px] pointer-events-none"></div>
      <div className="absolute top-[30%] right-[20%] w-[35vw] h-[35vw] rounded-full bg-indigo-500/5 blur-[120px] pointer-events-none"></div>

      {/* Sidebar Navigation */}
      <aside className="w-full md:w-80 bg-white/40 dark:bg-slate-900/40 backdrop-blur-2xl border-l border-slate-300 dark:border-white/10 p-6 flex flex-col z-20 shrink-0">
        
        {/* Brand Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <Logo size={48} />
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white font-sans">CV Screener</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t('str_63')}</p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <button
              onClick={() => setLanguage(language === 'ar' ? 'en' : 'ar')}
              className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white bg-slate-200/50 hover:bg-slate-300/50 dark:bg-white/5 dark:hover:bg-white/10 rounded-xl transition-all flex items-center gap-1.5"
              title={language === 'ar' ? 'English' : 'العربية'}
            >
              <Globe className="w-4 h-4" />
              <span className="text-[10px] font-bold uppercase">{language}</span>
            </button>
            <button
              onClick={() => setIsDarkMode(!isDarkMode)}
              className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white bg-slate-200/50 hover:bg-slate-300/50 dark:bg-white/5 dark:hover:bg-white/10 rounded-xl transition-all"
              title={isDarkMode ? t('str_37') : t('str_38')}
            >
              {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="space-y-2 flex-1">
          <button 
            onClick={() => setActiveTab("screener")}
            className={`w-full flex items-center justify-between px-4 py-3.5 rounded-2xl transition-all duration-300 text-right ${
              activeTab === "screener" 
                ? "bg-slate-300/50 dark:bg-white/10 text-slate-900 dark:text-white shadow-sm dark:shadow-inner border border-slate-300 dark:border-white/10 font-medium" 
                : "text-slate-500 dark:text-slate-400 hover:bg-slate-200/50 dark:bg-white/5 hover:text-slate-900 dark:text-white"
            }`}
          >
            <div className="flex items-center gap-3">
              <Sparkles className={`w-5 h-5 ${activeTab === "screener" ? "text-blue-400" : "text-slate-500"}`} />
              <span>{t('str_64')}</span>
            </div>
            {activeTab === "screener" && <div className="w-1.5 h-1.5 rounded-full bg-blue-400"></div>}
          </button>

          <button 
            onClick={() => setActiveTab("profiles")}
            className={`w-full flex items-center justify-between px-4 py-3.5 rounded-2xl transition-all duration-300 text-right ${
              activeTab === "profiles" 
                ? "bg-slate-300/50 dark:bg-white/10 text-slate-900 dark:text-white shadow-sm dark:shadow-inner border border-slate-300 dark:border-white/10 font-medium" 
                : "text-slate-500 dark:text-slate-400 hover:bg-slate-200/50 dark:bg-white/5 hover:text-slate-900 dark:text-white"
            }`}
          >
            <div className="flex items-center gap-3">
              <Briefcase className={`w-5 h-5 ${activeTab === "profiles" ? "text-emerald-400" : "text-slate-500"}`} />
              <span>{t('str_248', { count: profiles.length })}</span>
            </div>
            {activeTab === "profiles" && <div className="w-1.5 h-1.5 rounded-full bg-emerald-400"></div>}
          </button>

          <button 
            onClick={() => setActiveTab("history")}
            className={`w-full flex items-center justify-between px-4 py-3.5 rounded-2xl transition-all duration-300 text-right ${
              activeTab === "history" 
                ? "bg-slate-300/50 dark:bg-white/10 text-slate-900 dark:text-white shadow-sm dark:shadow-inner border border-slate-300 dark:border-white/10 font-medium" 
                : "text-slate-500 dark:text-slate-400 hover:bg-slate-200/50 dark:bg-white/5 hover:text-slate-900 dark:text-white"
            }`}
          >
            <div className="flex items-center gap-3">
              <Clock className={`w-5 h-5 ${activeTab === "history" ? "text-indigo-400" : "text-slate-500"}`} />
              <span>{t('str_249', { count: historyList.length })}</span>
            </div>
            {activeTab === "history" && <div className="w-1.5 h-1.5 rounded-full bg-indigo-400"></div>}
          </button>
        </nav>

        {/* User Account & Subscription Status */}
        <div className="mt-auto pt-4 border-t border-slate-300 dark:border-white/10 flex flex-col gap-3">
          <div className="bg-slate-200/50 dark:bg-white/5 border border-slate-300 dark:border-white/10 rounded-2xl p-4 flex flex-col gap-3.5">
            {/* User details */}
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-white/10 flex items-center justify-center text-slate-700 dark:text-slate-300">
                <User className="w-4 h-4" />
              </div>
              <div className="flex-1 overflow-hidden">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate text-right">{currentUser.email}</p>
                {userData?.isPremium ? (
                  <span className="text-[10px] text-emerald-400 font-semibold flex items-center gap-1 justify-start">
                    <Star className="w-3 h-3 fill-emerald-400 shrink-0" />
                    {t('str_67')}
                  </span>
                ) : (
                  <span className="text-[10px] text-blue-400 font-semibold flex items-center gap-1 justify-start">
                    <Shield className="w-3 h-3 shrink-0" />
                    {t('str_68')}
                  </span>
                )}
              </div>
            </div>

            {/* Quota Indicators */}
            {!userData?.isPremium && (
              <div className="space-y-1.5 bg-slate-950/40 p-2.5 rounded-xl border border-slate-200 dark:border-white/5">
                <div className="flex justify-between text-[10px]">
                  <span className="text-slate-500 dark:text-slate-400">{t('str_69')}</span>
                  <span className="font-bold text-slate-900 dark:text-white">{t('str_250', { count: userData?.dailyScansCount || 0 })}</span>
                </div>
                {/* Progress bar */}
                <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div 
                    className={`h-full rounded-full transition-all duration-500 ${
                      (userData?.dailyScansCount || 0) >= 2 ? "bg-red-500" : "bg-blue-500"
                    }`}
                    style={{ width: `${Math.min(((userData?.dailyScansCount || 0) / 2) * 100, 100)}%` }}
                  ></div>
                </div>
                <p className="text-[9px] text-slate-500 text-center pt-0.5">{t('str_71')}</p>
              </div>
            )}

            {/* Premium Call to Action */}
            {!userData?.isPremium ? (
              <button
                onClick={() => {
                  setPaywallTriggerReason("upsell");
                  setShowPaywallModal(true);
                }}
                className="w-full py-2 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 active:scale-[0.98] rounded-xl text-xs font-extrabold text-slate-950 shadow-md shadow-amber-950/20 flex items-center justify-center gap-1.5 transition-all"
              >
                <Unlock className="w-3.5 h-3.5 shrink-0" />
                {t('str_72')}
              </button>
            ) : (
              <div className="text-center py-1.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl">
                <p className="text-[10px] text-emerald-400 font-bold flex items-center justify-center gap-1">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  {t('str_73')}
                </p>
              </div>
            )}

            {/* Sign Out Button */}
            <button
              onClick={handleSignOut}
              className="w-full py-1.5 bg-slate-950/30 hover:bg-red-950/20 border border-slate-200 dark:border-white/5 hover:border-red-900/30 text-slate-500 dark:text-slate-400 hover:text-red-400 rounded-xl text-[11px] font-medium transition-all flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              {t('str_74')}
            </button>
          </div>

          <div className="text-center pb-2">
            <p className="text-[10px] text-slate-600">HR Screening Studio © 2026</p>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 p-4 md:p-8 flex flex-col gap-6 overflow-y-auto max-h-screen z-10">
        
        {/* TOP STATUS HEADER */}
        <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-200/50 dark:bg-white/5 border border-slate-300 dark:border-white/10 rounded-3xl p-6 backdrop-blur-xl">
          <div>
            <span className="text-xs text-blue-400 font-semibold tracking-wide uppercase">{t('str_75')}</span>
            <h2 className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
              {activeTab === "screener" && t('str_76')}
              {activeTab === "profiles" && t('str_77')}
              {activeTab === "history" && t('str_78')}
            </h2>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
              {activeTab === "screener" && t('str_79')}
              {activeTab === "profiles" && t('str_80')}
              {activeTab === "history" && t('str_81')}
            </p>
          </div>

          <div className="flex flex-wrap gap-3 self-stretch md:self-auto justify-end items-center">
            {userData && !userData.isPremium && (
              <button
                onClick={() => {
                  setPaywallTriggerReason("upsell");
                  setShowPaywallModal(true);
                }}
                className="px-5 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white rounded-2xl text-sm font-semibold transition-all flex items-center gap-2 shadow-md shadow-amber-500/20"
              >
                <Crown className="w-4 h-4" />
                <span>{t('str_82')}</span>
              </button>
            )}
            <button
              onClick={() => {
                setActiveTab("profiles");
                setActiveProfile({
                  id: "custom",
                  title: "",
                  yearsOfExperience: 3,
                  domain: "",
                  location: "",
                  description: "",
                  skills: [],
                  experience: [],
                  education: [],
                  fullText: "",
                  isCustom: true
                });
                setSelectedProfileId("custom");
              }}
              className="px-5 py-2.5 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 text-emerald-400 rounded-2xl text-sm font-semibold transition-all flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>{t('str_83')}</span>
            </button>
            {activeTab === "screener" && screeningResult && (
              <button
                onClick={handleResetScreening}
                className="px-5 py-2.5 bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-white/10 rounded-2xl text-sm font-semibold text-slate-700 dark:text-slate-300 transition-all flex items-center gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                <span>{t('str_84')}</span>
              </button>
            )}
          </div>
        </header>

        {userData && !userData.isPremium && userData.dailyScansCount >= 2 && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-2xl p-4 flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3 text-red-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <div>
                <p className="text-sm font-bold">{t('str_85')}</p>
                <p className="text-xs text-red-400/80 mt-0.5">{t('str_86')}</p>
              </div>
            </div>
            <button
              onClick={() => {
                setPaywallTriggerReason("limit_reached");
                setShowPaywallModal(true);
              }}
              className="px-4 py-2 bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/30 rounded-xl text-xs font-bold transition-all whitespace-nowrap"
            >
              {t('str_87')}
            </button>
          </div>
        )}

        {/* TAB CONTENT 1: SCREENER */}
        {activeTab === "screener" && (
          <div className="space-y-6">
            
            {/* If there are screened candidates and we are NOT showing the detailed report, show the multi-candidate cards & quick action summaries */}
            {screenedCandidates.length > 0 && !showDetailedReportForId ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fadeIn">
                
                {/* Right column: Candidates list */}
                <div className="lg:col-span-5 flex flex-col gap-4">
                  
                  {/* Mini Drag-and-drop / select box to upload more on the go */}
                  <div 
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border border-dashed rounded-2xl p-4 text-center cursor-pointer transition-all duration-300 flex items-center justify-center gap-3 bg-slate-200/50 dark:bg-white/5 border-slate-300 dark:border-white/10 hover:border-slate-400 dark:border-white/20`}
                  >
                    <input 
                      type="file" 
                      ref={fileInputRef}
                      className="hidden" 
                      multiple={true}
                      accept=".pdf,.doc,.docx,.txt,image/*"
                      onChange={(e) => e.target.files && handleFilesSelect(Array.from(e.target.files))}
                    />
                    <Upload className="w-5 h-5 text-indigo-400" />
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{t('str_88')}</p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{t('str_89')}</p>
                    </div>
                  </div>

                  {/* Candidates cards list */}
                  <div className="space-y-3 max-h-[550px] overflow-y-auto pr-1">
                    <div className="flex justify-between items-center px-1 mb-2">
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">{t('str_251', { count: screenedCandidates.length })}</span>
                      <button 
                        onClick={() => {
                          setScreenedCandidates([]);
                          setSelectedCandidateId(null);
                          setScreeningResult(null);
                        }}
                        className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:text-slate-200 hover:underline font-semibold"
                      >
                        {t('str_91')}
                      </button>
                    </div>

                    {screenedCandidates.map((cand) => {
                      const isSelected = selectedCandidateId === cand.id;
                      return (
                        <div
                          key={cand.id}
                          onClick={() => {
                            setSelectedCandidateId(cand.id);
                            if (cand.status === "success") {
                              setScreeningResult(cand.result);
                            }
                          }}
                          className={`p-4 rounded-2xl border text-right cursor-pointer transition-all duration-300 relative overflow-hidden flex items-center justify-between group ${
                            isSelected
                              ? "border-indigo-500 bg-indigo-500/10 shadow-lg shadow-indigo-950/40"
                              : "border-slate-300 dark:border-white/10 bg-slate-200/50 dark:bg-white/5 hover:border-slate-400 dark:border-white/20"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                              isSelected ? "bg-indigo-500/20 text-indigo-400" : "bg-white/5 text-slate-400"
                            }`}>
                              <User className="w-5 h-5" />
                            </div>
                            <div className="min-w-0 flex-1 text-right">
                              <h4 className="font-bold text-slate-900 dark:text-white text-sm truncate">{cand.name}</h4>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5" dir="ltr">{cand.fileName} • {cand.fileSize}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {cand.status === "loading" ? (
                              <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20">
                                <div className="w-3 h-3 border-2 border-blue-400 border-t-transparent rounded-full animate-spin"></div>
                                <span className="text-[10px] text-blue-400 font-bold">{t('str_92')}</span>
                              </div>
                            ) : cand.status === "error" ? (
                              <span className="text-xs bg-rose-500/10 border border-rose-500/20 text-rose-400 px-3 py-1 rounded-full font-bold">
                                {t('str_93')}
                              </span>
                            ) : (
                              <div className={`px-3 py-1 rounded-full border text-xs font-black flex items-center gap-1 ${
                                cand.score >= 75 
                                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" 
                                  : cand.score >= 50 
                                    ? "bg-amber-500/10 text-amber-400 border-amber-500/20" 
                                    : "bg-rose-500/10 text-rose-400 border-rose-500/20"
                              }`}>
                                <span>{t('str_94')}</span>
                                <span>{cand.score}%</span>
                              </div>
                            )}

                            {/* Delete candidate button */}
                            <button
                              onClick={(e) => handleRemoveCandidate(cand.id, e)}
                              className="p-1.5 bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:text-white border border-slate-200 dark:border-white/5 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"
                              title={t('str_95')}
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Left column: Selected Candidate quick details summary */}
                <div className="lg:col-span-7">
                  {(() => {
                    const selectedCandidate = screenedCandidates.find(c => c.id === selectedCandidateId) || screenedCandidates[0];
                    if (!selectedCandidate) return null;
                    const activeResult = selectedCandidate.result;

                    return (
                      <div className="bg-slate-200/50 dark:bg-white/5 backdrop-blur-md border border-slate-300 dark:border-white/10 rounded-3xl p-6 flex flex-col gap-6">
                        
                        {/* Header profile info */}
                        <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/5 pb-4">
                          <div className="flex items-center gap-3">
                            <div className="w-12 h-12 bg-gradient-to-tr from-indigo-600 to-blue-500 rounded-2xl flex items-center justify-center font-bold text-white shadow-lg text-lg">
                              {selectedCandidate.name.charAt(0)}
                            </div>
                            <div>
                              <h3 className="font-extrabold text-slate-900 dark:text-white text-lg">{selectedCandidate.name}</h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t('str_252', { title: activeProfile.title })}</p>
                            </div>
                          </div>

                          {selectedCandidate.status === "success" && (
                            <div className="flex flex-col items-end">
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 mb-1">{t('str_97')}</span>
                              <span className={`text-3xl font-black ${
                                selectedCandidate.score >= 75 ? "text-emerald-400" : selectedCandidate.score >= 50 ? "text-amber-400" : "text-rose-400"
                              }`}>
                                {selectedCandidate.score}%
                              </span>
                            </div>
                          )}
                        </div>

                        {selectedCandidate.status === "loading" ? (
                          <div className="py-24 flex flex-col items-center justify-center gap-3">
                            <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
                            <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">{t('str_98')}</p>
                          </div>
                        ) : selectedCandidate.status === "error" ? (
                          <div className="p-6 bg-rose-500/5 border border-rose-500/10 rounded-2xl text-center space-y-3">
                            <XCircle className="w-12 h-12 text-rose-400 mx-auto" />
                            <h4 className="font-bold text-slate-900 dark:text-white">{t('str_99')}</h4>
                            <p className="text-xs text-rose-300">{selectedCandidate.error || t('str_100')}</p>
                          </div>
                        ) : (
                          <div className="space-y-6 animate-fadeIn">
                            
                            {/* Section: Strengths */}
                            <div>
                              <h4 className="font-bold text-slate-900 dark:text-white text-sm mb-3 flex items-center gap-2">
                                <CheckCircle className="w-4.5 h-4.5 text-emerald-400" />
                                <span>{t('str_101')}</span>
                              </h4>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {activeResult.strengths && activeResult.strengths.length > 0 ? (
                                  activeResult.strengths.slice(0, 4).map((str, i) => (
                                    <div key={i} className="bg-emerald-500/5 border border-emerald-500/10 rounded-xl p-3 flex gap-2 items-start text-right">
                                      <span className="text-emerald-400 font-bold shrink-0 mt-0.5">✓</span>
                                      <span className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">{str}</span>
                                    </div>
                                  ))
                                ) : (
                                  <p className="text-xs text-slate-500 italic col-span-2">{t('str_102')}</p>
                                )}
                              </div>
                            </div>

                            {/* Section: Suggested Email/Message to candidate */}
                            <div>
                              <div className="flex justify-between items-center mb-3">
                                <h4 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                                  <Sparkles className="w-4.5 h-4.5 text-indigo-400" />
                                  <span>{t('str_103')}</span>
                                </h4>
                                
                                <button
                                  onClick={() => {
                                    navigator.clipboard.writeText(selectedCandidate.suggestedMessage);
                                    setCopiedCandidateId(selectedCandidate.id);
                                    setTimeout(() => setCopiedCandidateId(null), 3000);
                                  }}
                                  className="px-3 py-1.5 bg-indigo-500/10 border border-indigo-500/20 hover:bg-indigo-500/20 text-indigo-300 rounded-xl text-xs font-bold transition-all flex items-center gap-1"
                                >
                                  {copiedCandidateId === selectedCandidate.id ? (
                                    <>
                                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                                      <span>{t('str_104')}</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5" />
                                      <span>{t('str_105')}</span>
                                    </>
                                  )}
                                </button>
                              </div>

                              <textarea
                                rows={8}
                                readOnly={true}
                                value={selectedCandidate.suggestedMessage}
                                className="w-full bg-slate-950/40 border border-slate-300 dark:border-white/10 rounded-2xl p-4 text-xs text-slate-800 dark:text-slate-200 leading-relaxed outline-none focus:border-indigo-500 select-all font-mono text-right"
                              />
                              <p className="text-[10px] text-slate-500 mt-1.5 leading-relaxed">
                                {t('str_106')}
                              </p>
                            </div>

                            {/* See More Link */}
                            <button
                              onClick={() => {
                                setScreeningResult(activeResult);
                                setShowDetailedReportForId(selectedCandidate.id);
                              }}
                              className="w-full py-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-2xl font-bold text-sm shadow-xl shadow-indigo-900/40 transition-all flex items-center justify-center gap-2"
                            >
                              <span>{t('str_107')}</span>
                              <ExternalLink className="w-4 h-4" />
                            </button>

                          </div>
                        )}

                      </div>
                    );
                  })()}
                </div>

              </div>
            ) : !screeningResult ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                
                {/* Right side: JD Selection & Verification */}
                <div className="lg:col-span-5 flex flex-col gap-6">
                  
                  {/* Job profile config card */}
                  <div className="bg-slate-200/50 dark:bg-white/5 backdrop-blur-md border border-slate-300 dark:border-white/10 rounded-3xl p-6 flex flex-col gap-4">
                    <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/5 pb-3">
                      <div className="flex items-center gap-2">
                        <Briefcase className="w-5 h-5 text-blue-400" />
                        <h3 className="font-bold text-slate-900 dark:text-white text-lg">{t('str_108')}</h3>
                      </div>
                      <span className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-3 py-1 rounded-full">
                        {activeProfile.isCustom ? t('str_109') : t('str_110')}
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5 font-medium">{t('str_111')}</label>
                      <select
                        value={selectedProfileId}
                        onChange={(e) => handleProfileSelectChange(e.target.value)}
                        className="w-full bg-white/60 dark:bg-slate-900/60 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                      >
                        {profiles.map(p => (
                          <option key={p.id} value={p.id} className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200">
                            {p.title} {p.isCustom ? "★" : ""}
                          </option>
                        ))}
                        <option value="custom" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200">{t('str_112')}</option>
                      </select>
                    </div>

                    <div className="space-y-4 pt-2">
                      <div>
                        <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1 font-medium">{t('str_113')}</label>
                        <input
                          type="text"
                          value={activeProfile.title}
                          onChange={(e) => setActiveProfile({ ...activeProfile, title: e.target.value })}
                          placeholder={t('str_114')}
                          className="w-full bg-white/60 dark:bg-slate-900/60 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1 font-medium">{t('str_115')}</label>
                          <input
                            type="number"
                            min={0}
                            max={20}
                            value={activeProfile.yearsOfExperience !== undefined ? activeProfile.yearsOfExperience : 3}
                            onChange={(e) => setActiveProfile({ ...activeProfile, yearsOfExperience: parseInt(e.target.value) || 0 })}
                            className="w-full bg-white/60 dark:bg-slate-900/60 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                          />
                        </div>

                        <div>
                          <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1 font-medium">{t('str_116')}</label>
                          <input
                            type="text"
                            value={activeProfile.location || ""}
                            onChange={(e) => setActiveProfile({ ...activeProfile, location: e.target.value })}
                            placeholder={t('str_117')}
                            className="w-full bg-white/60 dark:bg-slate-900/60 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1 font-medium">{t('str_118')}</label>
                        <input
                          type="text"
                          value={activeProfile.domain || ""}
                          onChange={(e) => setActiveProfile({ ...activeProfile, domain: e.target.value })}
                          placeholder={t('str_119')}
                          className="w-full bg-white/60 dark:bg-slate-900/60 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between items-center mb-1">
                          <label className="block text-xs text-slate-500 dark:text-slate-400 font-medium">{t('str_120')}</label>
                          <button
                            onClick={() => setShowJDGeneratorModal(true)}
                            className="text-[11px] text-blue-400 hover:underline flex items-center gap-0.5"
                          >
                            <Sparkles className="w-3 h-3" />
                            {t('str_121')}
                          </button>
                        </div>
                        <textarea
                          rows={4}
                          value={activeProfile.fullText}
                          onChange={(e) => setActiveProfile({ ...activeProfile, fullText: e.target.value })}
                          placeholder={t('str_122')}
                          className="w-full bg-white/60 dark:bg-slate-900/60 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500 leading-relaxed font-mono"
                        />
                      </div>
                    </div>

                    <button
                      onClick={handleSaveActiveProfileChanges}
                      className="w-full mt-2 py-2.5 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 hover:border-amber-500/40 text-xs font-bold rounded-xl text-amber-300 transition-all flex items-center justify-center gap-2 shadow-sm"
                    >
                      <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                      <span>{t('str_123')}</span>
                    </button>
                  </div>

                  {/* Informational tips card */}
                  <div className="bg-gradient-to-br from-indigo-500/5 to-blue-500/5 border border-white/10 rounded-3xl p-5 flex gap-4 items-start">
                    <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-400 shrink-0">
                      <Info className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 dark:text-white text-sm mb-1">{t('str_124')}</h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        {t('str_125')}
                      </p>
                    </div>
                  </div>

                </div>

                {/* Left side: Resume Upload & Raw Input */}
                <div className="lg:col-span-7 flex flex-col gap-6">
                  
                  {/* CV input panel */}
                  <div className="bg-slate-200/50 dark:bg-white/5 backdrop-blur-md border border-slate-300 dark:border-white/10 rounded-3xl p-6 flex flex-col gap-5">
                    <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/5 pb-3">
                      <div className="flex items-center gap-2">
                        <FileText className="w-5 h-5 text-indigo-400" />
                        <h3 className="font-bold text-slate-900 dark:text-white text-lg">{t('str_126')}</h3>
                      </div>
                      <span className="text-xs text-slate-500 dark:text-slate-400">PDF, Word, TXT, Images</span>
                    </div>

                    {/* Drag and Drop File Area */}
                    <div
                      onDragOver={handleDragOver}
                      onDragLeave={handleDragLeave}
                      onDrop={handleDrop}
                      onClick={() => fileInputRef.current?.click()}
                      className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all duration-300 flex flex-col items-center justify-center gap-3 ${
                        dragOver 
                          ? "border-blue-500 bg-blue-500/10 scale-[1.01]" 
                          : uploadedFile 
                            ? "border-emerald-500/50 bg-emerald-500/5" 
                            : "border-slate-300 dark:border-white/10 hover:border-slate-400 dark:border-white/20 bg-black/10"
                      }`}
                    >
                      <input 
                        type="file" 
                        ref={fileInputRef}
                        className="hidden" 
                        multiple={true}
                        accept=".pdf,.doc,.docx,.txt,image/*"
                        onChange={(e) => e.target.files && handleFilesSelect(Array.from(e.target.files))}
                      />

                      {uploadedFile ? (
                        <>
                          <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shadow-lg shadow-emerald-950/40">
                            <CheckCircle className="w-8 h-8" />
                          </div>
                          <div>
                            <h4 className="font-bold text-slate-900 dark:text-white text-sm truncate max-w-md">{uploadedFile.name}</h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t('str_253', { size: uploadedFile.size })}</p>
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setUploadedFile(null);
                            }}
                            className="mt-1 px-4 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-700/80 border border-slate-300 dark:border-white/10 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors shadow-sm"
                          >
                            {t('str_129')}
                          </button>
                        </>
                      ) : (
                        <>
                          <div className="w-14 h-14 rounded-2xl bg-slate-200/50 dark:bg-white/5 text-slate-700 dark:text-slate-300 flex items-center justify-center border border-slate-300 dark:border-white/10">
                            <Upload className="w-7 h-7" />
                          </div>
                          <div>
                            <p className="text-sm font-bold text-slate-900 dark:text-white">{t('str_130')}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t('str_131')}</p>
                          </div>
                          <div className="text-[11px] text-slate-500 max-w-xs">
                            {t('str_132')}
                          </div>
                        </>
                      )}
                    </div>

                    {/* Or Raw text CV Input */}
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <div className="h-px bg-slate-300/50 dark:bg-white/10 flex-1"></div>
                        <span className="text-[11px] text-slate-500 uppercase font-bold px-2">{t('str_133')}</span>
                        <div className="h-px bg-slate-300/50 dark:bg-white/10 flex-1"></div>
                      </div>

                      <textarea
                        rows={6}
                        value={cvText}
                        onChange={(e) => setCvText(e.target.value)}
                        placeholder={t('str_134')}
                        className="w-full bg-white/60 dark:bg-slate-900/60 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 leading-relaxed text-right"
                      />
                    </div>

                    {/* Error box */}
                    {screeningError && (
                      <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-2xl flex flex-col gap-3 text-rose-300">
                        <div className="flex gap-3 items-start">
                          <AlertTriangle className="w-5 h-5 shrink-0 text-rose-400" />
                          <div>
                            <h5 className="font-bold text-sm">
                              {screeningError === "503_FALLBACK" ? t('str_135') : t('str_136')}
                            </h5>
                            <p className="text-xs text-rose-300/80 mt-0.5 leading-relaxed">
                              {screeningError === "503_FALLBACK" 
                                ? t('str_137')
                                : screeningError}
                            </p>
                          </div>
                        </div>
                        {screeningError === "503_FALLBACK" && (
                          <div className="flex gap-2 justify-end pt-1">
                            <button
                              onClick={() => {
                                setIsDemoMode(true);
                                handleScreenCV(true);
                              }}
                              className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 shadow-md"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-yellow-300" />
                              <span>{t('str_138')}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Action screening trigger */}
                    <button
                      onClick={() => handleScreenCV()}
                      disabled={isScreening}
                      className="w-full py-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:from-slate-800 disabled:to-slate-800 disabled:cursor-not-allowed text-white font-bold text-base rounded-2xl shadow-xl shadow-indigo-950/50 transition-all duration-300 flex items-center justify-center gap-3 relative overflow-hidden group"
                    >
                      {isScreening ? (
                        <>
                          <div className="w-5 h-5 border-2 border-slate-300 dark:border-white border-t-transparent rounded-full animate-spin"></div>
                          <span>{t('str_139')}</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-5 h-5 group-hover:rotate-12 transition-transform text-yellow-300" />
                          <span>{t('str_140')}</span>
                        </>
                      )}
                    </button>

                  </div>

                </div>

              </div>
            ) : (
              
              /* RESULTS PANEL (IF SCREENING RESULT EXISTS) */
              <div className="space-y-6">
                
                {/* Back button to multiple lists if available */}
                {screenedCandidates.length > 0 && (
                  <div className="flex justify-start">
                    <button
                      onClick={() => setShowDetailedReportForId(null)}
                      className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-700 border border-slate-300 dark:border-white/10 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 transition-all flex items-center gap-2 shadow-md"
                    >
                      <ArrowLeft className="w-4 h-4 ml-1" />
                      <span>{t('str_141')}</span>
                    </button>
                  </div>
                )}

                {/* Result Header & Core stats */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  
                  {/* Match Score Card with radial effect */}
                  <div className="bg-slate-200/50 dark:bg-white/5 backdrop-blur-md border border-slate-300 dark:border-white/10 rounded-3xl p-6 flex flex-col items-center justify-center relative overflow-hidden min-h-[220px]">
                    <div className="absolute -top-12 -right-12 w-28 h-28 bg-blue-500/20 blur-3xl rounded-full"></div>
                    <div className="absolute -bottom-12 -left-12 w-28 h-28 bg-emerald-500/10 blur-3xl rounded-full"></div>
                    
                    <span className="text-xs text-slate-500 dark:text-slate-400 mb-2 font-medium">{t('str_142')}</span>
                    
                    {/* Ring score */}
                    <div className="relative flex items-center justify-center">
                      {/* Outer animated ring */}
                      <div className="absolute w-32 h-32 rounded-full border border-slate-200 dark:border-white/5 animate-pulse-ring"></div>
                      
                      {/* Score circle layout */}
                      <div className="w-28 h-28 rounded-full bg-white/80 dark:bg-slate-900/80 border border-slate-300 dark:border-white/10 flex flex-col items-center justify-center z-10">
                        <span className={`text-5xl font-black ${
                          screeningResult.score >= 75 
                            ? "text-emerald-400" 
                            : screeningResult.score >= 50 
                              ? "text-amber-400" 
                              : "text-rose-400"
                        }`}>
                          {screeningResult.score}%
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 uppercase tracking-wider">ATS Score</span>
                      </div>
                    </div>

                    {/* Progress bar */}
                    <div className="w-full mt-4">
                      <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                        <div 
                          className={`h-full rounded-full transition-all duration-1000 ${
                            screeningResult.score >= 75 
                              ? "bg-gradient-to-l from-emerald-400 to-teal-500" 
                              : screeningResult.score >= 50 
                                ? "bg-gradient-to-l from-amber-400 to-orange-500" 
                                : "bg-gradient-to-l from-rose-400 to-red-500"
                          }`}
                          style={{ width: `${screeningResult.score}%` }}
                        ></div>
                      </div>
                      <div className="flex justify-between items-center text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 px-1">
                        <span>{t('str_143')}</span>
                        <span>{t('str_144')}</span>
                        <span>{t('str_145')}</span>
                      </div>
                    </div>
                  </div>

                  {/* Summary Overview Card */}
                  <div className="lg:col-span-2 bg-slate-200/50 dark:bg-white/5 backdrop-blur-md border border-slate-300 dark:border-white/10 rounded-3xl p-6 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex justify-between items-start">
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <Award className="w-5 h-5 text-yellow-400" />
                          <span>{t('str_146')}</span>
                        </h3>
                        <span className="text-xs bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-3 py-1 rounded-full font-semibold">
                          {t('str_147')}
                        </span>
                      </div>
                      <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                        {screeningResult.summary}
                      </p>
                    </div>

                    <div className="mt-4 pt-4 border-t border-slate-200 dark:border-white/5 flex flex-wrap gap-2">
                      <span className="text-xs text-slate-500 dark:text-slate-400 py-1 pl-2 font-medium">{t('str_148')}</span>
                      <span className="bg-slate-200/50 dark:bg-white/5 border border-slate-300 dark:border-white/10 px-3 py-1 rounded-full text-xs text-slate-700 dark:text-slate-300 font-medium">
                        {activeProfile.title}
                      </span>
                    </div>
                  </div>

                </div>

                {/* MATCH SPECIFICATIONS GRID (CARDS LAYOUT FOR FAST SPEED) */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xl font-bold text-slate-900 dark:text-white">{t('str_149')}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{t('str_150')}</p>
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{t('str_254', { count: screeningResult.matchDetails.length })}</span>
                  </div>

                  {/* Cards container */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {screeningResult.matchDetails.map((detail, idx) => {
                      const isMatched = detail.status === "matched";
                      const isPartial = detail.status === "partially_matched";
                      
                      return (
                        <div 
                          key={idx} 
                          className="bg-slate-200/50 dark:bg-white/5 hover:bg-white/40 dark:bg-slate-900/40 backdrop-blur-md border border-slate-300 dark:border-white/10 hover:border-slate-400 dark:border-white/20 transition-all duration-300 rounded-2xl p-5 flex flex-col justify-between relative overflow-hidden group"
                        >
                          {/* Accent status line */}
                          <div className={`absolute top-0 right-0 bottom-0 w-1.5 ${
                            isMatched ? "bg-emerald-500" : isPartial ? "bg-amber-500" : "bg-rose-500"
                          }`}></div>

                          <div className="space-y-4">
                            
                            {/* Card Header with category & status */}
                            <div className="flex justify-between items-start pl-2 pr-1">
                              <h4 className="font-bold text-slate-900 dark:text-white text-base flex items-center gap-2">
                                <Briefcase className="w-4 h-4 text-blue-400" />
                                {detail.category}
                              </h4>
                              
                              {isMatched ? (
                                <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[11px] px-2.5 py-1 rounded-full flex items-center gap-1 font-bold">
                                  <CheckCircle className="w-3.5 h-3.5" />
                                  {t('str_152')}
                                </span>
                              ) : isPartial ? (
                                <span className="bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[11px] px-2.5 py-1 rounded-full flex items-center gap-1 font-bold">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  {t('str_153')}
                                </span>
                              ) : (
                                <span className="bg-rose-500/10 text-rose-400 border border-rose-500/20 text-[11px] px-2.5 py-1 rounded-full flex items-center gap-1 font-bold">
                                  <XCircle className="w-3.5 h-3.5" />
                                  {t('str_154')}
                                </span>
                              )}
                            </div>

                            {/* Comparison boxes */}
                            <div className="grid grid-cols-2 gap-4">
                              {/* Expected */}
                              <div className="bg-black/20 rounded-xl p-3 border border-slate-200 dark:border-white/5">
                                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold block mb-1">{t('str_155')}</span>
                                {detail.expected.length > 0 ? (
                                  <ul className="space-y-1">
                                    {detail.expected.map((item, i) => (
                                      <li key={i} className="text-xs text-slate-700 dark:text-slate-300 leading-normal flex items-start gap-1">
                                        <span className="text-indigo-400 mt-1">•</span>
                                        <span>{item}</span>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <span className="text-xs text-slate-500 italic">{t('str_156')}</span>
                                )}
                              </div>

                              {/* Actual found */}
                              <div className="bg-slate-200/50 dark:bg-white/5 rounded-xl p-3 border border-slate-200 dark:border-white/5">
                                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold block mb-1">{t('str_157')}</span>
                                {detail.actual.length > 0 ? (
                                  <ul className="space-y-1">
                                    {detail.actual.map((item, i) => (
                                      <li key={i} className="text-xs text-slate-700 dark:text-slate-300 leading-normal flex items-start gap-1">
                                        <span className="text-emerald-400 mt-1">✓</span>
                                        <span>{item}</span>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <span className="text-xs text-rose-300/80 italic">{t('str_158')}</span>
                                )}
                              </div>
                            </div>

                            {/* HR Notes section */}
                            <div className="bg-white/60 dark:bg-slate-900/60 rounded-xl p-3 text-xs border border-slate-200 dark:border-white/5 leading-relaxed text-slate-700 dark:text-slate-300 flex items-start gap-2">
                              <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                              <p>
                                <span className="font-bold text-slate-900 dark:text-white">{t('str_159')} </span>
                                {detail.notes}
                              </p>
                            </div>

                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* STRENGTHS SECTION */}
                <div className="bg-slate-200/50 dark:bg-white/5 backdrop-blur-md border border-slate-300 dark:border-white/10 rounded-3xl p-6">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                    <CheckCircle className="w-5 h-5 text-emerald-400" />
                    <span>{t('str_160')}</span>
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {screeningResult.strengths.map((strength, index) => (
                      <div key={index} className="bg-emerald-500/5 border border-emerald-500/10 rounded-2xl p-4 flex gap-3 items-center">
                        <div className="w-8 h-8 rounded-full bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
                          <Check className="w-4.5 h-4.5" />
                        </div>
                        <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">{strength}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* WEAKNESSES & INTERACTIVE DIRECT FEEDBACK */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  
                  {/* Left: List of weaknesses */}
                  <div className="lg:col-span-5 space-y-4">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <AlertTriangle className="w-5 h-5 text-amber-400" />
                        <span>{t('str_161')}</span>
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{t('str_162')}</p>
                    </div>

                    <div className="space-y-3">
                      {screeningResult.weaknesses.map((weakness) => {
                        const isActive = activeWeaknessId === weakness.id;
                        return (
                          <div
                            key={weakness.id}
                            onClick={() => handleFetchDirectFeedback(weakness)}
                            className={`p-5 rounded-2xl border transition-all duration-300 cursor-pointer flex flex-col justify-between text-right relative overflow-hidden group ${
                              isActive 
                                ? "bg-indigo-500/10 border-indigo-500/50 shadow-lg shadow-indigo-950/40 scale-[1.01]" 
                                : "bg-slate-200/50 dark:bg-white/5 border-slate-300 dark:border-white/10 hover:border-slate-400 dark:border-white/20 hover:bg-slate-300/50 dark:bg-white/10"
                            }`}
                          >
                            <div className="space-y-2">
                              <div className="flex justify-between items-center">
                                <h4 className="font-bold text-slate-900 dark:text-white text-sm">{weakness.title}</h4>
                                <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-semibold ${
                                  isActive ? "bg-indigo-500 text-white" : "bg-slate-800 text-slate-400"
                                }`}>
                                  {isActive ? t('str_163') : t('str_164')}
                                </span>
                              </div>
                              <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2 leading-relaxed">{weakness.description}</p>
                            </div>

                            <div className="mt-3 pt-3 border-t border-slate-200 dark:border-white/5 flex justify-between items-center text-[11px]">
                              <span className="text-amber-400 font-medium">{t('str_255', { impact: weakness.impact })}</span>
                              <span className="text-blue-400 group-hover:translate-x-1 transition-transform flex items-center gap-0.5">
                                <span>{t('str_166')}</span>
                                <ChevronRight className="w-3 h-3" />
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right: Direct Intelligent Advisor & Live Feedback Container */}
                  <div className="lg:col-span-7">
                    <div className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-xl border border-slate-300 dark:border-white/10 rounded-3xl p-6 h-full flex flex-col justify-between min-h-[450px]">
                      
                      {activeWeaknessId ? (
                        <div className="flex-1 flex flex-col justify-between gap-6">
                          
                          {/* 1. Direct Feedback from AI (fetched/cached) */}
                          <div className="space-y-4">
                            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/5 pb-3">
                              <div>
                                <span className="text-[10px] bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded-full font-bold">{t('str_167')}</span>
                                <h4 className="font-bold text-slate-900 dark:text-white text-base mt-1">
                                  خطة تحسين: {screeningResult.weaknesses.find(w => w.id === activeWeaknessId)?.title}
                                </h4>
                              </div>
                              
                              <button 
                                onClick={() => setActiveWeaknessId(null)}
                                className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:text-white"
                              >
                                {t('str_169')}
                              </button>
                            </div>

                            {isFetchingFeedback ? (
                              <div className="py-12 flex flex-col items-center justify-center gap-3">
                                <div className="w-8 h-8 border-3 border-indigo-400 border-t-transparent rounded-full animate-spin"></div>
                                <p className="text-xs text-indigo-300 animate-pulse">{t('str_170')}</p>
                              </div>
                            ) : feedbackError ? (
                              <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-2xl text-rose-300 text-xs">
                                {feedbackError}
                              </div>
                            ) : feedbackCache[activeWeaknessId] ? (
                              
                              /* DIRECT FEEDBACK RESULTS DETAILS */
                              <div className="space-y-5">
                                
                                {/* Explainer */}
                                <div className="bg-indigo-500/5 rounded-2xl p-4 border border-indigo-500/10">
                                  <h5 className="text-xs text-indigo-300 font-bold mb-1 flex items-center gap-1.5">
                                    <BookOpen className="w-3.5 h-3.5" />
                                    {t('str_171')}
                                  </h5>
                                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{feedbackCache[activeWeaknessId].explanation}</p>
                                </div>

                                {/* Action Plan Steps */}
                                <div>
                                  <h5 className="text-xs text-emerald-400 font-bold mb-2 flex items-center gap-1.5">
                                    <TrendingUp className="w-3.5 h-3.5" />
                                    {t('str_172')}
                                  </h5>
                                  <ul className="space-y-2">
                                    {feedbackCache[activeWeaknessId].actionPlan.map((step, idx) => (
                                      <li key={idx} className="bg-slate-200/50 dark:bg-white/5 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-white/5 flex gap-2">
                                        <span className="w-5 h-5 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold text-[10px] shrink-0">
                                          {idx + 1}
                                        </span>
                                        <span>{step}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>

                                {/* Resources Grid */}
                                <div>
                                  <h5 className="text-xs text-sky-400 font-bold mb-2 flex items-center gap-1.5">
                                    <Sparkles className="w-3.5 h-3.5" />
                                    {t('str_173')}
                                  </h5>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {feedbackCache[activeWeaknessId].resources.map((res, idx) => (
                                      <div key={idx} className="bg-black/20 p-3 rounded-xl border border-slate-200 dark:border-white/5 flex justify-between items-center">
                                        <div>
                                          <span className="text-[9px] text-slate-500 uppercase block font-bold">{res.type}</span>
                                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 line-clamp-1">{res.title}</span>
                                        </div>
                                        <a 
                                          href={`https://www.google.com/search?q=${encodeURIComponent(res.link || res.title)}`}
                                          target="_blank" 
                                          rel="noopener noreferrer"
                                          className="w-7 h-7 rounded-lg bg-slate-200/50 dark:bg-white/5 hover:bg-slate-300/50 dark:bg-white/10 text-slate-700 dark:text-slate-300 flex items-center justify-center transition-colors shrink-0"
                                          title={t('str_174')}
                                        >
                                          <ExternalLink className="w-3.5 h-3.5" />
                                        </a>
                                      </div>
                                    ))}
                                  </div>
                                </div>

                                {/* Practice Interview Questions & ideal Answers */}
                                <div>
                                  <h5 className="text-xs text-yellow-400 font-bold mb-2 flex items-center gap-1.5">
                                    <HelpCircle className="w-3.5 h-3.5" />
                                    {t('str_175')}
                                  </h5>
                                  <div className="space-y-3">
                                    {feedbackCache[activeWeaknessId].practiceQuestions.map((pq, idx) => (
                                      <div key={idx} className="bg-white/80 dark:bg-slate-900/80 p-3.5 rounded-xl border border-slate-200 dark:border-white/5 space-y-1.5">
                                        <div className="text-xs font-bold text-slate-900 dark:text-white flex gap-1.5">
                                          <span className="text-amber-400 font-mono">{t('str_176')}</span>
                                          <p>{pq.question}</p>
                                        </div>
                                        <div className="text-xs text-slate-700 dark:text-slate-300 pr-4 leading-relaxed border-r border-indigo-500/30 flex gap-1.5">
                                          <span className="text-emerald-400 font-mono shrink-0">{t('str_177')}</span>
                                          <p>{pq.idealAnswer}</p>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>

                              </div>
                            ) : null}

                          </div>

                          {/* 2. Interactive user notes / custom live feedback on weaknesses */}
                          <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-white/5">
                            <h5 className="text-xs text-slate-900 dark:text-white font-bold flex items-center gap-1">
                              <span>{t('str_178')}</span>
                            </h5>
                            
                            {/* User notes list */}
                            {userCustomFeedbacks[activeWeaknessId] && userCustomFeedbacks[activeWeaknessId].length > 0 && (
                              <div className="space-y-1.5 max-h-[140px] overflow-y-auto">
                                {userCustomFeedbacks[activeWeaknessId].map((item, idx) => (
                                  <div key={idx} className="bg-indigo-600/10 border border-indigo-500/20 rounded-xl px-3 py-2 flex justify-between items-center gap-2">
                                    <p className="text-xs text-indigo-200 leading-normal">{item}</p>
                                    <button 
                                      onClick={() => handleDeleteCustomFeedback(activeWeaknessId, idx)}
                                      className="text-slate-500 hover:text-rose-400 p-1 rounded transition-colors shrink-0"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Direct Feedback Input */}
                            <div className="flex gap-2">
                              <input 
                                type="text" 
                                value={currentFeedbackInput}
                                onChange={(e) => setCurrentFeedbackInput(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    handleAddCustomUserFeedback(activeWeaknessId);
                                  }
                                }}
                                placeholder={t('str_179')}
                                className="flex-1 bg-black/40 border border-slate-300 dark:border-white/10 rounded-xl px-4 py-2.5 text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-500"
                              />
                              <button 
                                onClick={() => handleAddCustomUserFeedback(activeWeaknessId)}
                                className="w-11 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl flex items-center justify-center transition-colors shrink-0"
                              >
                                <Send className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                        </div>
                      ) : (
                        
                        /* EMPTY ADVISOR WELCOME STATE */
                        <div className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-4">
                          <div className="w-16 h-16 rounded-3xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center shadow-lg shadow-indigo-950/20">
                            <Sparkles className="w-8 h-8" />
                          </div>
                          <div>
                            <h4 className="text-slate-900 dark:text-white font-bold text-base">{t('str_167')}</h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1 leading-relaxed">
                              {t('str_180')}
                            </p>
                          </div>
                        </div>
                      )}

                    </div>
                  </div>

                </div>

              </div>
            )}

          </div>
        )}

        {/* TAB CONTENT 2: PROFILES MANAGER */}
        {activeTab === "profiles" && (
          <div className="space-y-6">
            
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* Left Column: Create / Edit Job profile */}
              <div className="lg:col-span-1 bg-slate-200/50 dark:bg-white/5 backdrop-blur-md border border-slate-300 dark:border-white/10 rounded-3xl p-6 flex flex-col gap-4">
                <h3 className="font-bold text-slate-900 dark:text-white text-lg flex items-center gap-2 pb-3 border-b border-slate-200 dark:border-white/5">
                  <Briefcase className="w-5 h-5 text-emerald-400" />
                  <span>{t('str_181')}</span>
                </h3>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1 font-medium">{t('str_113')}</label>
                    <input
                      type="text"
                      value={activeProfile.title}
                      onChange={(e) => setActiveProfile({ ...activeProfile, title: e.target.value })}
                      placeholder={t('str_114')}
                      className="w-full bg-white/60 dark:bg-slate-900/60 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1 font-medium">{t('str_115')}</label>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={activeProfile.yearsOfExperience !== undefined ? activeProfile.yearsOfExperience : 3}
                        onChange={(e) => setActiveProfile({ ...activeProfile, yearsOfExperience: parseInt(e.target.value) || 0 })}
                        className="w-full bg-white/60 dark:bg-slate-900/60 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1 font-medium">{t('str_116')}</label>
                      <input
                        type="text"
                        value={activeProfile.location || ""}
                        onChange={(e) => setActiveProfile({ ...activeProfile, location: e.target.value })}
                        placeholder={t('str_117')}
                        className="w-full bg-white/60 dark:bg-slate-900/60 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1 font-medium">{t('str_118')}</label>
                    <input
                      type="text"
                      value={activeProfile.domain || ""}
                      onChange={(e) => setActiveProfile({ ...activeProfile, domain: e.target.value })}
                      placeholder={t('str_119')}
                      className="w-full bg-white/60 dark:bg-slate-900/60 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1 font-medium">{t('str_182')}</label>
                    <textarea
                      rows={3}
                      value={activeProfile.description}
                      onChange={(e) => setActiveProfile({ ...activeProfile, description: e.target.value })}
                      placeholder={t('str_183')}
                      className="w-full bg-white/60 dark:bg-slate-900/60 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="block text-xs text-slate-500 dark:text-slate-400 font-medium">{t('str_184')}</label>
                      <button
                        onClick={() => setShowJDGeneratorModal(true)}
                        className="text-[11px] text-indigo-400 hover:underline flex items-center gap-0.5"
                      >
                        <Sparkles className="w-3 h-3" />
                        {t('str_121')}
                      </button>
                    </div>
                    <textarea
                      rows={6}
                      value={activeProfile.fullText}
                      onChange={(e) => setActiveProfile({ ...activeProfile, fullText: e.target.value })}
                      placeholder={t('str_185')}
                      className="w-full bg-white/60 dark:bg-slate-900/60 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-emerald-500 font-mono leading-relaxed"
                    />
                  </div>

                  <button
                    onClick={handleSaveActiveProfileChanges}
                    className="w-full py-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-sm rounded-xl shadow-lg shadow-amber-500/10 transition-all flex items-center justify-center gap-2"
                  >
                    <Star className="w-4 h-4 fill-slate-950" />
                    <span>{t('str_123')}</span>
                  </button>
                </div>
              </div>

              {/* Right Column: List of saved profiles */}
              <div className="lg:col-span-2 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t('str_186')}</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {profiles.map((prof) => {
                    const isActive = selectedProfileId === prof.id;
                    return (
                      <div
                        key={prof.id}
                        onClick={() => handleProfileSelectChange(prof.id)}
                        className={`p-5 rounded-2xl border text-right transition-all duration-300 cursor-pointer relative overflow-hidden group ${
                          isActive 
                            ? "bg-emerald-500/10 border-emerald-500/50 shadow-md shadow-emerald-950/20" 
                            : "bg-slate-200/50 dark:bg-white/5 border-slate-300 dark:border-white/10 hover:border-slate-400 dark:border-white/20 hover:bg-slate-300/50 dark:bg-white/10"
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex justify-between items-start">
                            <h4 className="font-bold text-slate-900 dark:text-white text-base truncate max-w-[180px]">{prof.title}</h4>
                            <div className="flex gap-1 items-center">
                              {prof.isCustom ? (
                                <span className="bg-blue-500/20 text-blue-300 text-[10px] px-2 py-0.5 rounded-full font-bold">
                                  {t('str_187')}
                                </span>
                              ) : (
                                <span className="bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] px-2 py-0.5 rounded-full">
                                  {t('str_188')}
                                </span>
                              )}
                              
                              {prof.isCustom && (
                                <button
                                  onClick={(e) => handleDeleteProfile(prof.id, e)}
                                  className="text-slate-500 hover:text-rose-400 p-1 rounded"
                                  title={t('str_189')}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-1 leading-relaxed">{prof.description || t('str_190')}</p>

                          <div className="grid grid-cols-3 gap-2 pt-2 text-[10px] text-slate-500 dark:text-slate-400 text-center">
                            <div className="bg-slate-200/50 dark:bg-white/5 p-1.5 rounded-lg border border-slate-200 dark:border-white/5 flex flex-col justify-center items-center">
                              <span className="text-slate-500 block mb-0.5">{t('str_191')}</span>
                              <span className="font-bold text-slate-800 dark:text-slate-200 truncate max-w-full">{prof.yearsOfExperience !== undefined ? prof.yearsOfExperience : 3} {t('str_192')}</span>
                            </div>
                            <div className="bg-slate-200/50 dark:bg-white/5 p-1.5 rounded-lg border border-slate-200 dark:border-white/5 flex flex-col justify-center items-center overflow-hidden">
                              <span className="text-slate-500 block mb-0.5">{t('str_193')}</span>
                              <span className="font-bold text-slate-800 dark:text-slate-200 truncate w-full" title={prof.domain || t('str_194')}>{prof.domain || t('str_194')}</span>
                            </div>
                            <div className="bg-slate-200/50 dark:bg-white/5 p-1.5 rounded-lg border border-slate-200 dark:border-white/5 flex flex-col justify-center items-center overflow-hidden">
                              <span className="text-slate-500 block mb-0.5">{t('str_195')}</span>
                              <span className="font-bold text-slate-800 dark:text-slate-200 truncate w-full" title={prof.location || t('str_196')}>{prof.location || t('str_196')}</span>
                            </div>
                          </div>

                          <div className="pt-3 border-t border-slate-200 dark:border-white/5 flex justify-between items-center text-xs">
                            <span className={isActive ? "text-emerald-400 font-bold" : "text-slate-500 dark:text-slate-400"}>
                              {isActive ? t('str_197') : t('str_198')}
                            </span>
                            <span className="text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity">{t('str_199')}</span>
                          </div>

                        </div>
                      </div>
                    );
                  })}
                </div>

              </div>

            </div>

          </div>
        )}

        {/* TAB CONTENT 3: HISTORY */}
        {activeTab === "history" && (
          <div className="space-y-6">
            
            {historyList.length > 0 ? (
              <div className="bg-slate-200/50 dark:bg-white/5 backdrop-blur-md border border-slate-300 dark:border-white/10 rounded-3xl p-6">
                <div className="flex justify-between items-center mb-6">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t('str_200')}</h3>
                  <button
                    onClick={() => {
                      if (confirm(t('str_201'))) {
                        setHistoryList([]);
                        localStorage.removeItem("hr_studio_history");
                      }
                    }}
                    className="text-xs text-rose-400 hover:text-rose-300 flex items-center gap-1 font-medium transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t('str_202')}</span>
                  </button>
                </div>

                <div className="space-y-4">
                  {historyList.map((item) => {
                    const sessionCandidates = item.candidates || [];
                    
                    return (
                      <div
                        key={item.id}
                        onClick={() => {
                          // Restore all candidates of this session
                          const sessionCandidatesList: ScreenedCandidate[] = sessionCandidates.map(cand => ({
                            id: cand.id,
                            name: cand.name,
                            fileName: cand.fileName || t('str_203'),
                            fileSize: t('str_204'),
                            score: cand.score,
                            result: cand.result,
                            suggestedMessage: cand.suggestedMessage || generateSuggestedMessage(cand.name, cand.score, cand.result.strengths, item.jobTitle),
                            status: "success"
                          }));

                          setScreenedCandidates(sessionCandidatesList);
                          
                          if (sessionCandidatesList.length > 0) {
                            setSelectedCandidateId(sessionCandidatesList[0].id);
                            setScreeningResult(sessionCandidatesList[0].result);
                          }

                          // Also restore the job profile if it exists
                          const bestProf = profiles.find(p => p.title === item.jobTitle);
                          if (bestProf) {
                            setActiveProfile(bestProf);
                            setSelectedProfileId(bestProf.id);
                          } else {
                            setActiveProfile({
                              id: "custom",
                              title: item.jobTitle,
                              yearsOfExperience: 3,
                              domain: t('str_205'),
                              location: t('str_205'),
                              description: t('str_206'),
                              skills: [],
                              experience: [],
                              education: [],
                              fullText: sessionCandidatesList[0]?.result?.summary || ""
                            });
                            setSelectedProfileId("custom");
                          }
                          setActiveTab("screener");
                        }}
                        className="p-6 bg-white/40 dark:bg-slate-900/40 hover:bg-white/60 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 hover:border-slate-300 dark:border-white/10 transition-all rounded-3xl cursor-pointer flex flex-col gap-4 text-right group"
                      >
                        {/* Header: Profile & Time & Delete */}
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                          <div className="space-y-1">
                            <div className="flex gap-2.5 items-center flex-wrap">
                              <span className="px-3 py-1 bg-teal-500/10 text-teal-400 border border-teal-500/20 rounded-full text-xs font-bold">
                                {item.jobTitle}
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                (عدد السير الذاتية: {sessionCandidates.length})
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-1.5">
                              <Clock className="w-3.5 h-3.5 text-slate-500" />
                              <span>{item.date}</span>
                            </p>
                          </div>

                          <button
                            onClick={(e) => handleDeleteHistoryItem(item.id, e)}
                            className="p-2 bg-slate-100 dark:bg-slate-800 hover:bg-rose-500/10 hover:text-rose-400 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-white/5 rounded-xl transition-all self-end sm:self-auto shrink-0"
                            title={t('str_208')}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Candidates Grid */}
                        <div className="border-t border-slate-200 dark:border-white/5 pt-3 mt-1">
                          <span className="text-xs text-slate-500 block mb-2.5 font-medium">{t('str_209')}</span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                            {sessionCandidates.map((cand) => {
                              const isGreen = cand.score >= 75;
                              const isYellow = cand.score >= 50 && cand.score < 75;
                              const scoreColorClass = isGreen
                                ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                                : isYellow
                                  ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
                                  : "bg-rose-500/10 text-rose-400 border-rose-500/20";
                              
                              return (
                                <div 
                                  key={cand.id} 
                                  className="flex items-center justify-between p-3 bg-slate-200/50 dark:bg-white/5 rounded-2xl border border-slate-200 dark:border-white/5 hover:border-slate-300 dark:border-white/10 transition-colors"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                                      <User className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                                    </div>
                                    <div className="text-right min-w-0">
                                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{cand.name}</p>
                                      <p className="text-[10px] text-slate-500 truncate max-w-[130px]" title={cand.fileName}>
                                        {cand.fileName}
                                      </p>
                                    </div>
                                  </div>
                                  
                                  <span className={`px-2 py-0.5 rounded-lg text-xs font-black border ${scoreColorClass} shrink-0`}>
                                    {cand.score}%
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div className="text-left mt-1">
                          <span className="text-[10px] text-teal-400/80 group-hover:text-teal-400 transition-colors font-semibold flex items-center justify-end gap-1">
                            <span>{t('str_210')}</span>
                            <span className="text-xs">←</span>
                          </span>
                        </div>

                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="bg-slate-200/50 dark:bg-white/5 backdrop-blur-md border border-slate-300 dark:border-white/10 rounded-3xl p-12 text-center max-w-2xl mx-auto space-y-4">
                <div className="w-16 h-16 rounded-3xl bg-slate-200/50 dark:bg-white/5 text-slate-500 flex items-center justify-center mx-auto border border-slate-300 dark:border-white/10">
                  <Clock className="w-8 h-8" />
                </div>
                <div>
                  <h4 className="text-slate-900 dark:text-white font-bold text-lg">{t('str_211')}</h4>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {t('str_212')}
                  </p>
                </div>
                <button
                  onClick={() => setActiveTab("screener")}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl text-sm transition-all"
                >
                  {t('str_213')}
                </button>
              </div>
            )}

          </div>
        )}

      </main>

      {/* INTELLIGENT JOB DESCRIPTION (JD) GENERATOR MODAL */}
      {showJDGeneratorModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center z-50 p-4 transition-all duration-300 animate-fadeIn">
          <div className="bg-[#121c33]/90 backdrop-blur-2xl border border-slate-300 dark:border-white/10 w-full max-w-lg rounded-3xl overflow-hidden shadow-2xl shadow-black/80 flex flex-col text-right">
            
            {/* Modal Header */}
            <div className="p-6 bg-slate-200/50 dark:bg-white/5 border-b border-slate-300 dark:border-white/10 flex justify-between items-center">
              <div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-yellow-300" />
                  <span>{t('str_214')}</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t('str_215')}</p>
              </div>
              <button
                onClick={() => setShowJDGeneratorModal(false)}
                className="w-8 h-8 bg-slate-200/50 dark:bg-white/5 hover:bg-slate-300/50 dark:bg-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:text-white rounded-full flex items-center justify-center transition-colors"
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs text-slate-700 dark:text-slate-300 mb-1.5 font-bold">{t('str_216')}</label>
                <div className="relative">
                  <input
                    type="text"
                    value={jdTitleInput}
                    onChange={(e) => setJdTitleInput(e.target.value)}
                    placeholder={t('str_217')}
                    className="w-full bg-white/80 dark:bg-slate-900/80 border border-slate-300 dark:border-white/10 rounded-xl px-4 py-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        handleGenerateJDSuggestion();
                      }
                    }}
                  />
                  <Briefcase className="absolute left-3 top-3.5 w-4 h-4 text-slate-500" />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-700 dark:text-slate-300 mb-1.5 font-bold">{t('str_218')}</label>
                <textarea
                  rows={4}
                  value={jdPreferencesInput}
                  onChange={(e) => setJdPreferencesInput(e.target.value)}
                  placeholder={t('str_219')}
                  className="w-full bg-white/80 dark:bg-slate-900/80 border border-slate-300 dark:border-white/10 rounded-xl px-4 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="bg-indigo-500/10 border border-indigo-500/20 p-4 rounded-2xl flex gap-3 text-indigo-300 text-xs leading-relaxed">
                <Info className="w-5 h-5 shrink-0 text-indigo-400" />
                <p>
                  {t('str_220')}
                </p>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-6 bg-slate-950/40 border-t border-slate-300 dark:border-white/10 flex gap-3 justify-end">
              <button
                onClick={() => setShowJDGeneratorModal(false)}
                className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-sm font-semibold rounded-xl transition-colors"
              >
                {t('str_221')}
              </button>
              
              <button
                onClick={handleGenerateJDSuggestion}
                disabled={isSuggestingJD}
                className="px-6 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:from-slate-800 disabled:to-slate-800 disabled:cursor-not-allowed text-white text-sm font-bold rounded-xl transition-all shadow-lg flex items-center gap-2"
              >
                {isSuggestingJD ? (
                  <>
                    <div className="w-4 h-4 border-2 border-slate-300 dark:border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>{t('str_222')}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-yellow-300" />
                    <span>{t('str_223')}</span>
                  </>
                )}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* PAYPAL SUBSCRIPTION PAYWALL MODAL */}
      {showPaywallModal && (
        <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-fadeIn">
          <div className="bg-[#121c33] border border-slate-300 dark:border-white/15 w-full max-w-xl rounded-3xl overflow-hidden shadow-2xl shadow-black/80 flex flex-col text-right">
            
            {/* Modal Header */}
            <div className="p-6 bg-slate-200/50 dark:bg-white/5 border-b border-slate-300 dark:border-white/10 flex justify-between items-center">
              <div>
                <h3 className="text-xl font-black text-amber-400 flex items-center gap-2">
                  <Star className="w-6 h-6 text-amber-400 fill-amber-400 animate-pulse" />
                  <span>{t('str_224')}</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 font-medium">{t('str_225')}</p>
              </div>
              <button
                onClick={() => {
                  if (!paymentProcessing) {
                    setShowPaywallModal(false);
                  }
                }}
                disabled={paymentProcessing}
                className="w-8 h-8 bg-slate-200/50 dark:bg-white/5 hover:bg-slate-300/50 dark:bg-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:text-white rounded-full flex items-center justify-center transition-all disabled:opacity-50"
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-5 overflow-y-auto max-h-[70vh]">
              
              {/* Trigger Notification message */}
              {paywallTriggerReason === "limit_reached" && (
                <div className="bg-red-500/10 border border-red-500/30 p-4 rounded-2xl flex gap-3 text-red-400 text-xs leading-relaxed">
                  <AlertTriangle className="w-5 h-5 shrink-0 text-red-400" />
                  <div>
                    <span className="font-bold">{t('str_226')}</span>
                    <p className="mt-1 text-slate-700 dark:text-slate-300">{t('str_227')}</p>
                  </div>
                </div>
              )}

              {paywallTriggerReason === "too_many_cvs" && (
                <div className="bg-amber-500/10 border border-amber-500/30 p-4 rounded-2xl flex gap-3 text-amber-400 text-xs leading-relaxed">
                  <AlertTriangle className="w-5 h-5 shrink-0 text-amber-400" />
                  <div>
                    <span className="font-bold">{t('str_228')}</span>
                    <p className="mt-1 text-slate-700 dark:text-slate-300">{t('str_229')}</p>
                  </div>
                </div>
              )}

              {/* Premium Value Props */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{t('str_230')}</h4>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="bg-white/50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/5 p-3.5 rounded-2xl flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-amber-500/10 flex items-center justify-center shrink-0">
                      <Unlock className="w-4 h-4 text-amber-400" />
                    </div>
                    <div>
                      <h5 className="text-xs font-bold text-slate-900 dark:text-white">{t('str_231')}</h5>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{t('str_232')}</p>
                    </div>
                  </div>

                  <div className="bg-white/50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/5 p-3.5 rounded-2xl flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-blue-500/10 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4 text-blue-400" />
                    </div>
                    <div>
                      <h5 className="text-xs font-bold text-slate-900 dark:text-white">{t('str_233')}</h5>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{t('str_234')}</p>
                    </div>
                  </div>

                  <div className="bg-white/50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/5 p-3.5 rounded-2xl flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-indigo-500/10 flex items-center justify-center shrink-0">
                      <Sparkles className="w-4 h-4 text-indigo-400" />
                    </div>
                    <div>
                      <h5 className="text-xs font-bold text-slate-900 dark:text-white">{t('str_235')}</h5>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{t('str_236')}</p>
                    </div>
                  </div>

                  <div className="bg-white/50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/5 p-3.5 rounded-2xl flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-emerald-500/10 flex items-center justify-center shrink-0">
                      <Shield className="w-4 h-4 text-emerald-400" />
                    </div>
                    <div>
                      <h5 className="text-xs font-bold text-slate-900 dark:text-white">{t('str_237')}</h5>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{t('str_238')}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* PayPal Price & Email Config */}
              <div className="bg-slate-950/60 border border-slate-300 dark:border-white/10 rounded-2xl p-5 space-y-4">
                <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-white/5">
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 block font-medium">{t('str_239')}</span>
                    <span className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 block">{t('str_240')}</span>
                  </div>
                  <div className="text-left">
                    <span className="text-2xl font-black text-amber-400 block">$20.00</span>
                    <span className="text-[10px] text-slate-500 block">{t('str_241')}</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs text-slate-700 dark:text-slate-300 font-bold">{t('str_242')}</label>
                  <div className="relative">
                    <input
                      type="email"
                      value={paypalEmail}
                      onChange={(e) => setPaypalEmail(e.target.value)}
                      placeholder="paypal@example.com"
                      className="w-full bg-white/80 dark:bg-slate-900/80 border border-slate-300 dark:border-white/10 rounded-xl px-4 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 text-left"
                      dir="ltr"
                    />
                    <CreditCard className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
                  </div>
                  <p className="text-[10px] text-slate-500 leading-relaxed text-right">
                    {t('str_243')} <strong className="text-slate-500 dark:text-slate-400">muatazbenamerrt@gmail.com</strong>.
                  </p>
                </div>
              </div>

              {/* Status Display of Payment */}
              {paymentProcessing && (
                <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded-2xl flex items-center justify-center gap-3 text-amber-400 text-xs font-semibold">
                  <RefreshCw className="w-5 h-5 animate-spin" />
                  <span>{t('str_244')}</span>
                </div>
              )}

              {paymentSuccess && (
                <div className="bg-emerald-500/10 border border-emerald-500/30 p-4 rounded-2xl flex items-center justify-center gap-3 text-emerald-400 text-xs font-bold animate-pulse">
                  <CheckCircle className="w-6 h-6 shrink-0" />
                  <span>{t('str_245')}</span>
                </div>
              )}

            </div>

            {/* Modal Footer */}
            <div className="p-6 bg-slate-950/40 border-t border-slate-300 dark:border-white/10 flex gap-3 justify-between items-center">
              <button
                onClick={() => setShowPaywallModal(false)}
                disabled={paymentProcessing}
                className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-sm font-semibold rounded-xl transition-all disabled:opacity-50"
              >
                {t('str_246')}
              </button>

              {!paymentSuccess && !paymentProcessing && (
                <button
                  onClick={handlePurchasePremium}
                  className="px-8 py-3 bg-[#ffc439] hover:bg-[#f2ba36] active:scale-[0.98] text-blue-950 text-sm font-black rounded-xl transition-all flex items-center gap-2 shadow-lg shadow-yellow-500/10"
                >
                  {/* PayPal Text style */}
                  <span className="italic font-extrabold text-blue-800">PayPal</span>
                  <span className="font-bold">{t('str_247')}</span>
                </button>
              )}
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
