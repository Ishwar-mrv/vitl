"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { saveOfflineData, getOfflineData, OFFLINE_KEYS } from "@/lib/offline-store";
import { ScreenHeader, InlineFeedback } from "@/components/ui/MobilePrimitives";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import {
  isNotificationSoundEnabled,
  playNotificationSound,
  setNotificationSoundEnabled,
} from "@/lib/notification-sound";
import { 
  Home, 
  ChevronRight, 
  User, 
  UserCheck,
  Camera, 
  Calendar as CalendarIcon, 
  ChevronDown, 
  FileText, 
  Plus, 
  X, 
  ShieldCheck, 
  CheckCircle2, 
  Lock, 
  Download, 
  Check, 
  AlertCircle,
  Bell, 
  Globe, 
  SlidersHorizontal, 
  KeyRound,
  Phone,
  Mail,
  GraduationCap
} from "lucide-react";

const settingsNavItems = [
  { id: "profile", label: "Profile", icon: User },
  { id: "account", label: "Account", icon: UserCheck },
  { id: "preferences", label: "Preferences", icon: SlidersHorizontal },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "security", label: "Privacy & Security", icon: ShieldCheck },
  { id: "connected", label: "Connected Accounts", icon: Globe },
];

interface SettingsClientProps {
  student: any;
  enrollments?: any[];
  course?: any;
}

export default function SettingsClient({ student: initialStudent, enrollments: initialEnrollments = [], course: initialCourse }: SettingsClientProps) {
  const [cachedOfflineState, setCachedOfflineState] = useState<{
    student: any;
    enrollments: any[];
    course: any;
  } | null>(null);

  useEffect(() => {
    if (initialStudent?.id) {
      const prev = getOfflineData<any>(OFFLINE_KEYS.PROFILE) || {};
      saveOfflineData(OFFLINE_KEYS.PROFILE, {
        ...prev,
        ...initialStudent,
        enrollments: initialEnrollments.length > 0 ? initialEnrollments : prev.enrollments || [],
        course: initialCourse || prev.course || null,
      });
      return;
    }

    const cachedProfile = getOfflineData<any>(OFFLINE_KEYS.PROFILE);
    const cachedDash = getOfflineData<any>(OFFLINE_KEYS.DASHBOARD);
    if (cachedProfile || cachedDash?.student) {
      setCachedOfflineState({
        student: cachedProfile || cachedDash?.student,
        enrollments: cachedProfile?.enrollments || cachedDash?.enrolledCourses || [],
        course: cachedProfile?.course || cachedDash?.mainCourse || null,
      });
    }
  }, [initialStudent, initialEnrollments, initialCourse]);

  const student = initialStudent?.id ? initialStudent : (cachedOfflineState?.student || initialStudent);
  const enrollments =
    initialEnrollments.length > 0
      ? initialEnrollments
      : (cachedOfflineState?.enrollments || []);
  const course = initialCourse || cachedOfflineState?.course;

  // Active Tab state
  const [activeTab, setActiveTab] = useState<string>("profile");

  const isUnadmitted = Boolean(
    student?.is_unadmitted ||
    student?.admission_status === "unadmitted" ||
    student?.admission_status === "pending" ||
    student?.status === "unadmitted" ||
    student?.status === "pending" ||
    enrollments.length === 0
  );

  const formatForDateInput = (val?: string | null): string => {
    if (!val) return "";
    try {
      const parsed = new Date(val);
      if (!isNaN(parsed.getTime())) {
        const year = parsed.getFullYear();
        const month = String(parsed.getMonth() + 1).padStart(2, "0");
        const day = String(parsed.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
      }
    } catch {}
    return "";
  };

  // Form states with actual student data
  const [name, setName] = useState(student?.name || "");
  const studentId = student?.student_id || "";
  const [email, setEmail] = useState(student?.email || "");
  const [phone, setPhone] = useState(student?.phone || "");
  const [isEditingPhone, setIsEditingPhone] = useState(false);
  const phoneInputRef = React.useRef<HTMLInputElement>(null);
  const [dob, setDob] = useState(formatForDateInput(student?.dob));
  const dateInputRef = React.useRef<HTMLInputElement>(null);
  const [gender, setGender] = useState(
    student?.gender
      ? (student.gender.charAt(0).toUpperCase() + student.gender.slice(1).toLowerCase())
      : "Not Specified"
  );

  const resolveInitialClass = () => {
    const val = student?.education || student?.qualification || student?.course || "";
    if (val === "College Student") return "Graduation / UG";
    if (val === "Working Professional") return "Professional";
    return val;
  };

  const [studentClass, setStudentClass] = useState(resolveInitialClass());
  const [batch] = useState(
    student?.batch || enrollments[0]?.batch || ""
  );

  // Bio & Interests state
  const [bio, setBio] = useState(student?.bio || "");
  const [interests, setInterests] = useState<string[]>(
    student?.interests && Array.isArray(student.interests) && student.interests.length > 0
      ? student.interests
      : student?.category
      ? [student.category]
      : ["Computer Basics", "AI"]
  );
  const [newInterestInput, setNewInterestInput] = useState("");
  const [showInterestInput, setShowInterestInput] = useState(false);

  // Learning & Notification Preferences
  const [language, setLanguage] = useState("English");
  const [theme, setTheme] = useState("Light");
  const [contentNotifications, setContentNotifications] = useState(true);
  const {
    permission: pushPermission,
    isSubscribed: isPushSubscribed,
    isLoading: isPushLoading,
    error: pushError,
    requestPermission: enablePushNotifications,
    unsubscribePush: disablePushNotifications,
  } = usePushNotifications(student?.id ?? null);
  const isPushActive = pushPermission === "granted" && isPushSubscribed;
  const [soundEnabled, setSoundEnabled] = useState(true);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      setSoundEnabled(isNotificationSoundEnabled());
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  const applyTheme = (t: string) => {
    if (typeof window === "undefined") return;
    const root = document.documentElement;
    if (t === "Dark") {
      root.classList.add("dark");
      root.removeAttribute("data-theme");
      root.style.colorScheme = "dark";
    } else if (t === "Light") {
      root.classList.remove("dark");
      root.setAttribute("data-theme", "light");
      root.style.colorScheme = "light";
    } else {
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      if (prefersDark) {
        root.classList.add("dark");
        root.removeAttribute("data-theme");
        root.style.colorScheme = "dark";
      } else {
        root.classList.remove("dark");
        root.setAttribute("data-theme", "light");
        root.style.colorScheme = "light";
      }
    }
    window.dispatchEvent(new CustomEvent("vision_theme_change", { detail: { theme: t } }));
  };

  // Load preferences from localStorage if available
  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedLang = localStorage.getItem("vision_pref_lang");
      if (savedLang) setLanguage(savedLang);
      const savedTheme = localStorage.getItem("vision_pref_theme");
      if (savedTheme) {
        setTheme(savedTheme);
        applyTheme(savedTheme);
      }
      const savedContentNotif = localStorage.getItem("vision_pref_content_notif");
      if (savedContentNotif !== null) setContentNotifications(savedContentNotif === "true");
    }
  }, []);

  const handleLanguageChange = (newLang: string) => {
    setLanguage(newLang);
    if (typeof window !== "undefined") {
      localStorage.setItem("vision_pref_lang", newLang);
    }
    setToastMessage(`Language set to ${newLang}`);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  const handleThemeChange = (newTheme: string) => {
    setTheme(newTheme);
    if (typeof window !== "undefined") {
      localStorage.setItem("vision_pref_theme", newTheme);
      applyTheme(newTheme);
    }
    setToastMessage(`Theme switched to ${newTheme}`);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  const handleToggleContentNotif = () => {
    const next = !contentNotifications;
    setContentNotifications(next);
    if (typeof window !== "undefined") {
      localStorage.setItem("vision_pref_content_notif", String(next));
      window.dispatchEvent(new Event("vision:preferences-updated"));
    }
    setToastMessage(`In-app notice banners ${next ? "enabled" : "hidden"}`);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  const handleTogglePushAlerts = async () => {
    setSaveError("");
    if (pushPermission === "denied") {
      setSaveError("Browser push permissions are blocked. Please allow notifications for this site in your browser settings.");
      return;
    }

    if (isPushActive) {
      const ok = await disablePushNotifications();
      if (ok) {
        setToastMessage("Device push notifications disabled");
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 2500);
      }
    } else {
      const ok = await enablePushNotifications();
      if (ok) {
        setToastMessage("Device push notifications enabled");
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 2500);
      } else if (
        typeof window !== "undefined" &&
        "Notification" in window &&
        window.Notification.permission === "granted" &&
        process.env.NODE_ENV === "development"
      ) {
        setToastMessage("Permission granted (push service activates in production PWA)");
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 2500);
      } else {
        setSaveError(
          pushError ||
            "Could not enable push alerts. Please allow browser notification permission when prompted."
        );
      }
    }
  };

  // Save changes feedback state
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [toastMessage, setToastMessage] = useState("Settings updated successfully!");
  const [isSaving, setIsSaving] = useState(false);

  // Password Modal State
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordState, setPasswordState] = useState({ current: "", newPass: "", confirm: "" });
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  // Avatar Photo handling
  const [avatarPreview, setAvatarPreview] = useState<string | null>(student?.photo_url || null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    if (!cachedOfflineState?.student) return;
    const s = cachedOfflineState.student;
    if (s.name && !name) setName(s.name);
    if (s.email && !email) setEmail(s.email);
    if (s.phone && !phone) setPhone(s.phone);
    if (s.bio && !bio) setBio(s.bio);
    if (s.photo_url && !avatarPreview) setAvatarPreview(s.photo_url);
  }, [cachedOfflineState]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setSaveError("Offline mode: connect to internet to update your photo.");
        return;
      }
      if (file.size > 2 * 1024 * 1024) {
        setSaveError("File size exceeds 2MB limit. Please choose a smaller image.");
        return;
      }
      setSaveError("");
      const reader = new FileReader();
      reader.onload = async (event) => {
        const base64 = event.target?.result as string;
        setAvatarPreview(base64);
        try {
          const res = await fetch("/api/auth/profile", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ photo_url: base64 })
          });
          if (res.ok) {
            const data = await res.json();
            if (data.student) {
              saveOfflineData(OFFLINE_KEYS.PROFILE, data.student);
            }
            setToastMessage("Profile photo updated!");
            setSaveSuccess(true);
            setTimeout(() => setSaveSuccess(false), 2500);
          } else {
            setSaveError("Could not upload profile photo. Please try again.");
          }
        } catch (err) {
          console.warn("Avatar upload error:", err);
          setSaveError("Network error while uploading photo.");
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveInterest = (tag: string) => {
    setInterests(prev => prev.filter(t => t !== tag));
  };

  const handleAddInterest = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newInterestInput.trim();
    if (trimmed && !interests.includes(trimmed)) {
      setInterests(prev => [...prev, trimmed]);
      setNewInterestInput("");
      setShowInterestInput(false);
    }
  };

  const handleSaveChanges = async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setSaveError("Offline mode: connect to internet to save profile changes.");
      return;
    }
    setIsSaving(true);
    setSaveError("");
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim() || null,
          phone: phone.trim() || null,
          gender: gender === "Not Specified" ? null : gender,
          dob: dob.trim() || null,
          bio: bio.trim() || null,
          interests,
          course: studentClass || null,
          education: studentClass || null,
          qualification: studentClass || null
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.student) {
          const prevProfile = getOfflineData<Record<string, unknown>>(OFFLINE_KEYS.PROFILE) || {};
          saveOfflineData(OFFLINE_KEYS.PROFILE, { ...prevProfile, ...data.student });
        }
        setToastMessage("Profile settings saved successfully!");
        setSaveSuccess(true);
        setIsEditingPhone(false);
        setTimeout(() => setSaveSuccess(false), 3000);
      } else {
        const err = await res.json().catch(() => ({}));
        setSaveError(err.error || "Failed to save profile settings.");
      }
    } catch (e) {
      console.error("Save profile error:", e);
      setSaveError("Network error while saving profile. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError("");

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setPasswordError("Offline mode: connect to internet to update your password.");
      return;
    }

    if (passwordState.newPass !== passwordState.confirm) {
      setPasswordError("New passwords do not match");
      return;
    }

    if (passwordState.newPass.length < 6) {
      setPasswordError("Password must be at least 6 characters");
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const res = await fetch("/api/auth/profile/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: passwordState.current,
          newPassword: passwordState.newPass
        })
      });

      const data = await res.json();
      if (!res.ok) {
        setPasswordError(data.error || "Failed to update password");
        return;
      }

      setPasswordSuccess(true);
      setPasswordState({ current: "", newPass: "", confirm: "" });
    } catch (err) {
      setPasswordError("Network error. Please try again.");
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleDownloadData = () => {
    const data = {
      profile: {
        name,
        studentId,
        email: email || "Not Provided",
        phone: phone || "Not Provided",
        dob: dob || "Not Provided",
        gender,
        course: studentClass || "Not Selected",
        class: studentClass || "Not Selected",
        batch,
        bio: bio || "None",
        interests
      },
      accountStatus: {
        isAdmitted: !isUnadmitted,
        enrolledCoursesCount: enrollments.length,
        status: student?.status || "Active"
      },
      preferences: {
        language,
        theme,
        contentNotifications,
        pushNotifications: isPushActive
      },
      exportedAt: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vision_learn_profile_${studentId || "student"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Student initials calculation
  const initials = name
    ? name.trim().split(/\s+/).map((n: string) => n[0]).join("").substring(0, 2).toUpperCase()
    : "ST";

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      <ScreenHeader
        title="Settings"
        backHref="/dashboard"
      />

      {/* 1. Breadcrumb navigation (desktop) */}
      <nav className="hidden sm:flex items-center gap-2 text-xs font-medium text-slate-600">
        <Link href="/dashboard" className="text-slate-600 hover:text-blue-600 transition-colors flex items-center gap-1">
          <Home size={13} />
          <span>Dashboard</span>
        </Link>
        <ChevronRight size={12} className="text-slate-400" />
        <span className="text-slate-800 font-semibold">Settings</span>
      </nav>

      {/* Save Feedback Banners */}
      {saveSuccess && (
        <InlineFeedback
          type="success"
          message={toastMessage}
        />
      )}
      {saveError && (
        <InlineFeedback
          type="error"
          message={saveError}
        />
      )}

      {/* Settings Layout */}
      <div className="flex flex-col lg:flex-row gap-4 sm:gap-5 items-start">
        {/* Navigation Menu */}
        <aside className="w-full lg:w-56 shrink-0 bg-white rounded-2xl border border-slate-200/80 p-2 shadow-2xs flex flex-row overflow-x-auto scrollbar-hide lg:flex-col gap-1.5 sticky top-2 z-10 lg:static">
          {settingsNavItems.map((item) => {
            const isActive = activeTab === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[44px] px-3.5 rounded-xl font-semibold text-xs sm:text-sm transition-colors duration-150 text-left shrink-0 whitespace-nowrap lg:w-full flex items-center gap-2 touch-manipulation cursor-pointer ${
                  isActive
                    ? "bg-blue-500/15 text-blue-600 dark:text-[#60A5FA] border border-blue-500/30 font-bold"
                    : "text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] border border-transparent"
                }`}
              >
                <Icon size={16} className={isActive ? "text-blue-600 dark:text-[#60A5FA] stroke-[2.2] shrink-0" : "text-[var(--text-muted)] shrink-0"} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Settings Content Area */}
        <div className="flex-1 min-w-0 w-full">
          {/* TAB 1: PROFILE */}
          {activeTab === "profile" && (
            <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-150">
              <div className="bg-[var(--surface)] rounded-[14px] border border-[var(--border)] p-4 sm:p-6 space-y-5">
                {/* Header */}
                <div className="flex items-center gap-3">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: "color-mix(in srgb, var(--primary) 14%, transparent)",
                      color: "#60A5FA",
                    }}
                  >
                    <User size={18} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-bold text-[var(--text)] leading-snug">
                      Profile information
                    </h3>
                  </div>
                </div>

                {/* Avatar Section (single clear action) */}
                <div className="flex items-center gap-4 pt-1 pb-2 border-b border-[var(--border)]">
                  <div className="w-16 h-16 rounded-full bg-[var(--primary)] text-white flex items-center justify-center font-bold text-xl overflow-hidden border-2 border-[var(--border)] shrink-0">
                    {avatarPreview && !avatarFailed ? (
                      <img
                        src={avatarPreview}
                        alt={name || "Student avatar"}
                        width={64}
                        height={64}
                        loading="lazy"
                        decoding="async"
                        onError={() => setAvatarFailed(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span>{initials}</span>
                    )}
                  </div>
                  <input
                    type="file"
                    id="avatar-upload"
                    accept="image/png, image/jpeg"
                    className="hidden"
                    onChange={handlePhotoUpload}
                  />

                  <div className="space-y-1">
                    <label
                      htmlFor="avatar-upload"
                      className="min-h-[44px] px-4 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] hover:border-[var(--primary)] text-xs sm:text-sm font-semibold text-[var(--text)] inline-flex items-center gap-2 cursor-pointer transition-colors touch-manipulation"
                    >
                      <Camera size={15} className="text-[#60A5FA]" />
                      <span>Change photo</span>
                    </label>
                    <p className="text-xs text-[var(--text-muted)]">
                      JPG or PNG, max 2 MB
                    </p>
                  </div>
                </div>

                {/* Form Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Full Name */}
                  <div className="space-y-1.5">
                    <label htmlFor="profile-full-name" className="text-xs font-semibold text-[var(--text)] block">
                      Full name
                    </label>
                    <input
                      id="profile-full-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-sm font-medium text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[var(--primary)] transition-colors touch-manipulation"
                      placeholder="Enter full name"
                    />
                  </div>

                  {/* Student ID (Readonly) */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="profile-student-id" className="text-xs font-semibold text-[var(--text)] block">
                        Student ID
                      </label>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
                        <Lock size={11} />
                        Read-only
                      </span>
                    </div>
                    <input
                      id="profile-student-id"
                      type="text"
                      value={studentId}
                      readOnly
                      disabled
                      style={{ backgroundColor: "var(--bg)", color: "var(--text-muted)" }}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[var(--border)] text-sm font-medium cursor-not-allowed select-none font-mono opacity-80"
                    />
                  </div>

                  {/* Email Address */}
                  <div className="space-y-1.5">
                    <label htmlFor="profile-email" className="text-xs font-semibold text-[var(--text)] block">
                      Email address
                    </label>
                    <input
                      id="profile-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-sm font-medium text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[var(--primary)] transition-colors touch-manipulation"
                      placeholder="Enter email address"
                    />
                  </div>

                  {/* Phone Number */}
                  <div className="space-y-1.5">
                    <label htmlFor="profile-phone" className="text-xs font-semibold text-[var(--text)] block">
                      Phone number
                    </label>
                    <div className="relative flex items-center">
                      <input
                        id="profile-phone"
                        ref={phoneInputRef}
                        type="tel"
                        inputMode="numeric"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        disabled={!isEditingPhone && Boolean(phone)}
                        style={
                          !isEditingPhone && Boolean(phone)
                            ? { backgroundColor: "var(--bg)", color: "var(--text-muted)" }
                            : undefined
                        }
                        className="w-full min-h-[44px] px-3.5 py-2.5 pr-20 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-sm font-medium text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[var(--primary)] transition-colors touch-manipulation"
                        placeholder="Enter 10-digit mobile number"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = !isEditingPhone;
                          setIsEditingPhone(next);
                          if (next) {
                            setTimeout(() => phoneInputRef.current?.focus(), 0);
                          }
                        }}
                        className={`absolute right-1.5 min-h-[34px] min-w-[54px] px-3 text-xs font-semibold rounded-lg transition-colors touch-manipulation flex items-center justify-center cursor-pointer ${
                          isEditingPhone
                            ? "bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)]"
                            : "bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] hover:border-[var(--primary)]"
                        }`}
                      >
                        {isEditingPhone ? "Done" : !phone ? "Add" : "Edit"}
                      </button>
                    </div>
                  </div>

                  {/* Date of Birth */}
                  <div className="space-y-1.5">
                    <label htmlFor="profile-dob" className="text-xs font-semibold text-[var(--text)] block">
                      Date of birth
                    </label>
                    <div className="relative flex items-center">
                      <input
                        id="profile-dob"
                        ref={dateInputRef}
                        type="date"
                        value={dob}
                        onChange={(e) => setDob(e.target.value)}
                        onClick={() => {
                          try {
                            dateInputRef.current?.showPicker();
                          } catch {}
                        }}
                        max={new Date().toISOString().split("T")[0]}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-sm font-medium text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[var(--primary)] transition-colors touch-manipulation cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Gender Select */}
                  <div className="space-y-1.5">
                    <label htmlFor="profile-gender" className="text-xs font-semibold text-[var(--text)] block">
                      Gender
                    </label>
                    <div className="relative flex items-center">
                      <select
                        id="profile-gender"
                        value={gender}
                        onChange={(e) => setGender(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 pr-10 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-sm font-medium text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[var(--primary)] transition-colors appearance-none cursor-pointer touch-manipulation"
                      >
                        <option value="Not Specified">Not Specified</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </select>
                      <ChevronDown size={15} className="absolute right-3 text-[var(--text-muted)] pointer-events-none" />
                    </div>
                  </div>

                  {/* Class */}
                  <div className={`space-y-1.5 ${!isUnadmitted && batch ? "" : "sm:col-span-2"}`}>
                    <label htmlFor="profile-class" className="text-xs font-semibold text-[var(--text)] block">
                      Class
                    </label>
                    <div className="relative flex items-center">
                      <select
                        id="profile-class"
                        value={studentClass}
                        onChange={(e) => setStudentClass(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 pr-10 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-sm font-medium text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[var(--primary)] transition-colors appearance-none cursor-pointer touch-manipulation"
                      >
                        <option value="">Select class</option>
                        <option value="Class 6th">Class 6th</option>
                        <option value="Class 7th">Class 7th</option>
                        <option value="Class 8th">Class 8th</option>
                        <option value="Class 9th">Class 9th</option>
                        <option value="Class 10th">Class 10th</option>
                        <option value="Class 11th">Class 11th</option>
                        <option value="Class 12th">Class 12th</option>
                        <option value="Graduation / UG">Graduation / UG</option>
                        <option value="Post Graduation (PG)">Post Graduation (PG)</option>
                        <option value="Professional">Professional</option>
                        <option value="Other">Other</option>
                      </select>
                      <ChevronDown size={15} className="absolute right-3 text-[var(--text-muted)] pointer-events-none" />
                    </div>
                  </div>

                  {/* Batch - only shown when an active batch is allocated */}
                  {!isUnadmitted && batch && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="profile-batch" className="text-xs font-semibold text-[var(--text)] block">
                          Batch
                        </label>
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
                          <Lock size={11} />
                          Read-only
                        </span>
                      </div>
                      <input
                        id="profile-batch"
                        type="text"
                        value={batch}
                        readOnly
                        disabled
                        style={{ backgroundColor: "var(--bg)", color: "var(--text-muted)" }}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[var(--border)] text-sm font-medium cursor-not-allowed select-none opacity-80"
                      />
                    </div>
                  )}
                </div>

                {/* Save Changes Button */}
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={handleSaveChanges}
                    disabled={isSaving}
                    className="btn-app-primary w-full sm:w-auto px-6 text-xs sm:text-sm"
                  >
                    {isSaving ? "Saving..." : "Save changes"}
                  </button>
                </div>
              </div>

              {/* Card 2: About You */}
              <div className="bg-[var(--surface)] rounded-[14px] border border-[var(--border)] p-4 sm:p-6 space-y-4">
                <div className="flex items-center gap-3">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: "color-mix(in srgb, var(--primary) 14%, transparent)",
                      color: "#60A5FA",
                    }}
                  >
                    <FileText size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-[var(--text)] leading-snug">
                      About you
                    </h3>
                  </div>
                </div>

                {/* Bio Field */}
                <div className="space-y-1.5 pt-1">
                  <label htmlFor="profile-bio" className="text-xs font-semibold text-[var(--text)] block">
                    Bio <span className="text-[var(--text-muted)] font-normal">(Optional)</span>
                  </label>
                  <textarea
                    id="profile-bio"
                    value={bio}
                    onChange={(e) => setBio(e.target.value.substring(0, 300))}
                    rows={3}
                    maxLength={300}
                    className="w-full min-h-[88px] px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-sm font-medium text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[var(--primary)] transition-colors resize-none touch-manipulation"
                    placeholder="Short summary about your background and interests..."
                  />
                  <div className="text-right text-xs text-[var(--text-muted)]">
                    {bio.length}/300
                  </div>
                </div>

                {/* Interests Section */}
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <label className="text-xs font-semibold text-slate-700 block">
                    Interests
                  </label>
                  
                  <div className="flex flex-wrap items-center gap-2">
                    {interests.map((tag) => (
                      <span
                        key={tag}
                        className="min-h-[38px] pl-3 pr-1.5 rounded-xl bg-blue-50/70 border border-blue-200/80 text-blue-700 text-xs font-medium inline-flex items-center gap-1"
                      >
                        <span>{tag}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveInterest(tag)}
                          aria-label={`Remove interest ${tag}`}
                          className="min-h-[32px] min-w-[32px] flex items-center justify-center text-blue-600 hover:text-blue-900 cursor-pointer touch-manipulation"
                        >
                          <X size={14} className="stroke-[2.5]" />
                        </button>
                      </span>
                    ))}

                    {showInterestInput ? (
                      <form onSubmit={handleAddInterest} className="inline-flex items-center gap-1.5">
                        <input 
                          type="text"
                          autoFocus
                          value={newInterestInput}
                          onChange={(e) => setNewInterestInput(e.target.value)}
                          placeholder="e.g. Tally"
                          className="min-h-[44px] px-3 text-sm border border-blue-400 rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500 w-32 bg-white touch-manipulation"
                        />
                        <button 
                          type="submit" 
                          className="btn-app-primary px-3.5 text-xs"
                        >
                          Add
                        </button>
                        <button 
                          type="button"
                          onClick={() => setShowInterestInput(false)}
                          aria-label="Cancel adding interest"
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-slate-700 touch-manipulation cursor-pointer"
                        >
                          <X size={16} />
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowInterestInput(true)}
                        className="min-h-[44px] px-3.5 rounded-xl border border-dashed border-blue-400 text-blue-600 hover:bg-blue-50 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-2xs touch-manipulation cursor-pointer"
                      >
                        <Plus size={14} className="stroke-[2.5]" />
                        <span>Add interest</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ACCOUNT */}
          {activeTab === "account" && (
            <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-200">
              <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-2xs space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
                    <ShieldCheck size={18} />
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-none">
                    Account Status
                  </h3>
                </div>

                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                    <span className="text-xs font-semibold text-slate-800">
                      Mobile Verified ({phone || studentId})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                    <span className="text-xs font-semibold text-slate-800">
                      Profile Active
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 size={16} className={isUnadmitted ? "text-amber-500 shrink-0" : "text-emerald-600 shrink-0"} />
                    <span className="text-xs font-semibold text-slate-800">
                      {isUnadmitted ? "Admission Pending (0 Enrolled)" : `Enrolled in ${enrollments.length} Course(s)`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                    <span className="text-xs font-semibold text-slate-800">
                      Account Status: {student?.status || "Active"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Data Export Card */}
              <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-2xs space-y-3.5">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
                    <Download size={17} />
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-none">
                    Export Learning Data
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadData}
                  className="w-full min-h-[46px] p-3 sm:p-3.5 rounded-xl border border-slate-200/80 hover:bg-slate-50/80 active:bg-slate-100 flex items-center justify-between transition-all touch-manipulation group cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <Download size={15} />
                    </div>
                    <div className="text-left min-w-0">
                      <p className="text-xs font-bold text-slate-800 group-hover:text-blue-600 transition-colors truncate">
                        Download My Data (JSON)
                      </p>
                    </div>
                  </div>
                  <ChevronRight size={14} className="text-slate-400 group-hover:text-blue-600 transition-colors shrink-0" />
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: PREFERENCES */}
          {activeTab === "preferences" && (
            <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-200">
              <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-2xs space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
                    <SlidersHorizontal size={17} />
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-none">
                    Learning Preferences
                  </h3>
                </div>

                {/* Dropdowns row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 pt-1">
                  {/* Language */}
                  <div className="space-y-1 sm:space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 block">
                      Language
                    </label>
                    <div className="relative flex items-center">
                      <select
                        value={language}
                        onChange={(e) => handleLanguageChange(e.target.value)}
                        className="w-full min-h-[42px] px-3.5 py-2 sm:py-2.5 pr-10 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 appearance-none cursor-pointer touch-manipulation"
                      >
                        <option value="English">English</option>
                        <option value="Hindi">Hindi</option>
                      </select>
                      <ChevronDown size={14} className="absolute right-3 text-slate-400 pointer-events-none" />
                    </div>
                  </div>

                  {/* Theme */}
                  <div className="space-y-1 sm:space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 block">
                      Theme
                    </label>
                    <div className="relative flex items-center">
                      <select
                        value={theme}
                        onChange={(e) => handleThemeChange(e.target.value)}
                        className="w-full min-h-[42px] px-3.5 py-2 sm:py-2.5 pr-10 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 appearance-none cursor-pointer touch-manipulation"
                      >
                        <option value="Light">Light</option>
                        <option value="Dark">Dark</option>
                        <option value="System">System</option>
                      </select>
                      <ChevronDown size={14} className="absolute right-3 text-slate-400 pointer-events-none" />
                    </div>
                  </div>
                </div>

                {/* Toggles */}
                <div className="space-y-3.5 pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between gap-3 min-h-[44px]">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-800">
                        Content Notifications
                      </p>
                      <p className="hidden sm:block text-[10px] text-slate-400 leading-tight mt-0.5">
                        Get notified about new lectures, materials, and batch updates
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleToggleContentNotif}
                      className={`w-11 h-6 rounded-full relative p-0.5 transition-colors cursor-pointer shrink-0 min-h-[26px] touch-manipulation ${
                        contentNotifications ? "bg-blue-600" : "bg-slate-300"
                      }`}
                      aria-label="Toggle content notifications"
                    >
                      <div 
                        className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform transform ${
                          contentNotifications ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 min-h-[44px]">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-800">
                        Device Push Alerts
                      </p>
                      <p className="hidden sm:block text-[10px] text-slate-400 leading-tight mt-0.5">
                        {pushPermission === "denied"
                          ? "Blocked in browser settings — allow notifications to enable"
                          : "Receive instant alerts for classes, tests, and fee notices"}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isPushLoading}
                      onClick={handleTogglePushAlerts}
                      className={`w-11 h-6 rounded-full relative p-0.5 transition-colors cursor-pointer shrink-0 min-h-[26px] touch-manipulation disabled:opacity-50 ${
                        isPushActive ? "bg-blue-600" : "bg-slate-300"
                      }`}
                      aria-label="Toggle push alerts"
                    >
                      <div 
                        className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform transform ${
                          isPushActive ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: NOTIFICATIONS */}
          {activeTab === "notifications" && (
            <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-200">
              <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-2xs space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
                    <Bell size={17} />
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-none">
                    Notification Preferences
                  </h3>
                </div>

                <div className="space-y-3.5 pt-2">
                  <div className="flex items-center justify-between gap-3 min-h-[44px]">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-800">
                        In-App Content Alerts
                      </p>
                      <p className="hidden sm:block text-[10px] text-slate-400 leading-tight mt-0.5">
                        New lessons, test schedules, and assignment releases
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleToggleContentNotif}
                      className={`w-11 h-6 rounded-full relative p-0.5 transition-colors cursor-pointer shrink-0 min-h-[26px] touch-manipulation ${
                        contentNotifications ? "bg-blue-600" : "bg-slate-300"
                      }`}
                      aria-label="Toggle in-app alerts"
                    >
                      <div 
                        className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform transform ${
                          contentNotifications ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 min-h-[44px] pt-2 border-t border-slate-100">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-bold text-slate-800">
                          Browser Push Notifications
                        </p>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            isPushActive
                              ? "bg-emerald-50 text-emerald-700"
                              : pushPermission === "denied"
                                ? "bg-rose-50 text-rose-700"
                                : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {isPushActive
                            ? "Active"
                            : pushPermission === "denied"
                              ? "Blocked"
                              : "Off"}
                        </span>
                      </div>
                      <p className="hidden sm:block text-[10px] text-slate-400 leading-tight mt-0.5">
                        Instant notifications even when Vision Learn is closed
                      </p>
                      {pushError && (
                        <p className="text-[11px] font-semibold text-rose-600 mt-1">
                          {pushError}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={isPushLoading}
                      onClick={handleTogglePushAlerts}
                      className={`w-11 h-6 rounded-full relative p-0.5 transition-colors cursor-pointer shrink-0 min-h-[26px] touch-manipulation disabled:opacity-50 ${
                        isPushActive ? "bg-blue-600" : "bg-slate-300"
                      }`}
                      aria-label="Toggle browser push notifications"
                    >
                      <div 
                        className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform transform ${
                          isPushActive ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Notification Sound Toggle */}
                <div className="pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-bold text-slate-800">
                          Notification Sound
                        </p>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            soundEnabled
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {soundEnabled ? "On" : "Muted"}
                        </span>
                      </div>
                      <p className="hidden sm:block text-[10px] text-slate-400 leading-tight mt-0.5">
                        Play a chime when floating alerts arrive inside the app
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !soundEnabled;
                        setSoundEnabled(next);
                        setNotificationSoundEnabled(next);
                        if (next) playNotificationSound("success", true);
                      }}
                      className={`w-11 h-6 rounded-full relative p-0.5 transition-colors cursor-pointer shrink-0 min-h-[26px] touch-manipulation ${
                        soundEnabled ? "bg-blue-600" : "bg-slate-300"
                      }`}
                      aria-label="Toggle notification sound"
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform transform ${
                          soundEnabled ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100">
                  <Link
                    href="/notifications"
                    className="w-full min-h-[46px] p-3 rounded-xl bg-blue-50/70 border border-blue-200/70 hover:bg-blue-100/70 flex items-center justify-between text-blue-900 transition-all touch-manipulation"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
                        <Bell size={15} />
                      </div>
                      <div className="text-left min-w-0">
                        <p className="text-xs font-bold text-blue-950 truncate">
                          Open Notification Inbox
                        </p>
                        <p className="text-[10px] text-blue-700/80 truncate">
                          View all official messages and updates
                        </p>
                      </div>
                    </div>
                    <ChevronRight size={15} className="text-blue-600 shrink-0" />
                  </Link>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: PRIVACY & SECURITY */}
          {activeTab === "security" && (
            <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-200">
              <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-2xs space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
                    <ShieldCheck size={18} />
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-none">
                    Privacy & Security
                  </h3>
                </div>

                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPasswordError("");
                      setPasswordSuccess(false);
                      setShowPasswordModal(true);
                    }}
                    className="w-full min-h-[46px] p-3 sm:p-3.5 rounded-xl border border-slate-200/80 hover:bg-slate-50/80 active:bg-slate-100 flex items-center justify-between transition-all touch-manipulation group cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <Lock size={15} />
                      </div>
                      <div className="text-left min-w-0">
                        <p className="text-xs font-bold text-slate-800 group-hover:text-blue-600 transition-colors truncate">
                          Change Password
                        </p>
                      </div>
                    </div>
                    <ChevronRight size={14} className="text-slate-400 group-hover:text-blue-600 transition-colors shrink-0" />
                  </button>
                </div>

                <div className="bg-slate-50 rounded-xl p-3 sm:p-4 space-y-2 border border-slate-200/60 mt-3">
                  <h4 className="text-xs font-bold text-slate-800">Security Safeguards</h4>
                  <div className="space-y-1.5 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                      <span>Encrypted Session Authentication</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                      <span>Protected Student Data Isolation</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: CONNECTED ACCOUNTS */}
          {activeTab === "connected" && (
            <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-200">
              <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-2xs space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
                    <Globe size={18} />
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-none">
                    Connected Accounts & Identity
                  </h3>
                </div>

                <div className="divide-y divide-slate-100">
                  <div className="py-3 flex items-center justify-between gap-3 min-h-[48px]">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800">Vision Student ID</p>
                      <p className="text-xs text-slate-500 font-mono">{studentId}</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/60 shrink-0">
                      Primary
                    </span>
                  </div>

                  <div className="py-3 flex items-center justify-between gap-3 min-h-[48px]">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800">Mobile Number</p>
                      <p className="text-xs text-slate-500">{phone || "Not Added"}</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200/60 shrink-0">
                      {phone ? "Verified" : "Pending"}
                    </span>
                  </div>

                  <div className="py-3 flex items-center justify-between gap-3 min-h-[48px]">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800">Email Address</p>
                      <p className="text-xs text-slate-500">{email || "Not Provided"}</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 shrink-0">
                      {email ? "Linked" : "Optional"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* MODAL: Change Password Modal */}
      {showPasswordModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <KeyRound size={17} />
                </div>
                <h3 className="text-sm font-bold text-slate-900">Change password</h3>
              </div>
              <button 
                type="button"
                onClick={() => { setShowPasswordModal(false); setPasswordSuccess(false); setPasswordError(""); }}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-slate-700 rounded-xl touch-manipulation cursor-pointer"
                aria-label="Close password modal"
              >
                <X size={18} />
              </button>
            </div>

            {passwordSuccess ? (
              <div className="py-6 text-center space-y-2.5">
                <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                  <Check size={24} />
                </div>
                <h4 className="text-sm font-bold text-slate-900">Password updated</h4>
                <p className="text-xs text-slate-600">Your account password has been changed successfully.</p>
                <button
                  type="button"
                  onClick={() => { setShowPasswordModal(false); setPasswordSuccess(false); }}
                  className="btn-app-primary mt-2 px-6 text-xs"
                >
                  Close
                </button>
              </div>
            ) : (
              <form onSubmit={handlePasswordSubmit} className="space-y-3.5">
                {passwordError && (
                  <InlineFeedback type="error" message={passwordError} />
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Current password</label>
                  <input 
                    type="password" 
                    required
                    value={passwordState.current}
                    onChange={(e) => setPasswordState(prev => ({ ...prev, current: e.target.value }))}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:outline-none touch-manipulation"
                    placeholder="Enter current password"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">New password</label>
                  <input 
                    type="password" 
                    required
                    value={passwordState.newPass}
                    onChange={(e) => setPasswordState(prev => ({ ...prev, newPass: e.target.value }))}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:outline-none touch-manipulation"
                    placeholder="At least 6 characters"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Confirm new password</label>
                  <input 
                    type="password" 
                    required
                    value={passwordState.confirm}
                    onChange={(e) => setPasswordState(prev => ({ ...prev, confirm: e.target.value }))}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:outline-none touch-manipulation"
                    placeholder="Repeat new password"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowPasswordModal(false)}
                    className="btn-app-secondary px-4 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isUpdatingPassword}
                    className="btn-app-primary px-5 text-xs"
                  >
                    {isUpdatingPassword ? "Updating..." : "Update password"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
